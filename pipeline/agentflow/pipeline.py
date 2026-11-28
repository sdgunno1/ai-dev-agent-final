"""공정 실행기: 역할별 AI 단계 + 실행기 검사 + 사람 승인 지점을 순서대로 실행하고 기록한다.

단계
  P1 접수 · 개인정보 마스킹 (실행기)
  P2 요구사항 분석 · 위험 등급 (분석 AI + 규칙 하한 + 자기 점검)
  P3 설계 · 추적 점검 (설계 AI + 요구사항↔설계 대조)
  P4 인수 테스트 선작성 (테스트 작성 AI, 코딩 전 · 변경 전 코드에서 실패 확인)
  G1 설계 · 테스트 목록 승인 (사람)
  P5 코딩 (코딩 AI, 테스트는 읽기 전용)  ┐ 최대 3회 왕복,
  P6 검사 (실행기: 인수 + 기존 회귀 pytest) ┘ 넘으면 G5 사람 개입
  P7 리뷰 (리뷰 AI, 읽기 전용 + 실행기 사실 확인)
  G4 배포 승인 (사람)
  평가: 숨은 테스트 (에이전트 · 승인자에게 비공개)
"""
import difflib
import platform
import re
import shutil
import time
from datetime import datetime, timezone
from pathlib import Path

from . import pii
from .checker import run_pytest
from .workspace import ROLE_LABEL, ROLE_WRITE, Workspace

MAX_ROUND_TRIPS = 3
RISK_ORDER = ["낮음", "보통", "높음"]
HUMAN_ONLY_WORDS = ["삭제", "권한", "개인정보", "보안"]  # 자동 처리 제외 → 사람에게 이관
HIGH_WORDS = ["정산", "결제"]  # 높음: 승인 시 재무 확인 항목 추가


def rule_risk(issue: dict) -> dict:
    text = issue["title"] + " " + issue["description"] + " " + " ".join(issue["acceptance_criteria"])
    human = [w for w in HUMAN_ONLY_WORDS if w in text]
    if human:
        return {"risk": "높음", "human_only": True, "reason": f"'{'·'.join(human)}' 포함 → 자동 처리 제외 대상"}
    high = [w for w in HIGH_WORDS if w in text]
    if high:
        return {"risk": "높음", "human_only": False, "reason": f"'{'·'.join(high)}' 관련 금액 변경 → 높음"}
    return {"risk": "낮음", "human_only": False, "reason": "규칙 해당 없음 (하한 낮음)"}


def _now():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _diff(before: str, after: str, path: str) -> dict:
    lines = list(difflib.unified_diff(before.splitlines(), after.splitlines(),
                                      fromfile=f"a/{path}", tofile=f"b/{path}", lineterm="", n=2))
    add = sum(1 for ln in lines if ln.startswith("+") and not ln.startswith("+++"))
    rem = sum(1 for ln in lines if ln.startswith("-") and not ln.startswith("---"))
    return {"path": path, "add": add, "del": rem, "text": "\n".join(lines)}


class Recorder:
    def __init__(self):
        self.timeline = []

    def log(self, step: str, actor: str, note: str, ms: int = 0, level: str = "info"):
        self.timeline.append({"step": step, "actor": actor, "note": note, "ms": ms, "level": level})


def _schema(target: Path) -> dict[str, set[str]]:
    """db/schema.sql 의 테이블 → 컬럼 목록."""
    tables: dict[str, set[str]] = {}
    f = target / "db" / "schema.sql"
    sql = f.read_text(encoding="utf-8") if f.exists() else ""
    for name, body in re.findall(r"CREATE TABLE (\w+) \((.*?)\);", sql, re.S):
        tables[name] = {ln.split()[0] for ln in body.strip().splitlines() if ln.strip() and not ln.strip().startswith("--")}
    return tables


def _routes(target: Path) -> dict:
    ns: dict = {}
    api = target / "trip_app" / "api.py"
    if api.exists():
        exec(compile(api.read_text(encoding="utf-8"), str(api), "exec"), ns)
    return {"routes": ns.get("ROUTES", {}), "screens": ns.get("SCREENS", {})}


def find_line(text: str, needle: str) -> int:
    for i, ln in enumerate(text.splitlines(), 1):
        if needle.strip() and needle.strip() in ln:
            return i
    return 0


def run_issue(issue: dict, llm, target: Path, hidden_dir: Path, work_root: Path, names: list[str],
              human: dict | None = None, chat: dict | None = None) -> dict:
    human = human or {}
    rec = Recorder()
    issue_id = issue["issue_id"]
    ws = Workspace(target, work_root / issue_id)
    out: dict = {"issue": issue, "steps": {}, "gates": [], "status": "running",
                 "meta": {"recorded_at": _now(), "python": platform.python_version(), "ai_mode": llm.name,
                          "max_round_trips": MAX_ROUND_TRIPS,
                          "roles": {k: {"label": ROLE_LABEL[k], "write": list(v)} for k, v in ROLE_WRITE.items()}}}

    # P1 접수 · 마스킹 --------------------------------------------------------
    t0 = time.perf_counter()
    masked = pii.mask(issue["description"], names)
    ms = int((time.perf_counter() - t0) * 1000)
    out["steps"]["P1"] = {"masked": masked["masked"], "findings": masked["findings"], "ms": ms}
    rec.log("P1", "실행기", f"개인정보 {len(masked['findings'])}건 마스킹 → 이후 AI에는 마스킹본만 전달", ms)
    issue_for_ai = dict(issue, description=masked["masked"])

    # P2 분석 · 위험 등급 -----------------------------------------------------
    analysis = llm.ask("analysis", {"issue_id": issue_id, "issue": issue_for_ai})
    rule = rule_risk(issue)
    final = max(analysis["risk"], rule["risk"], key=RISK_ORDER.index)
    ac_ids = [re.match(r"AC-\d+", a).group(0) for a in issue["acceptance_criteria"]]
    mapped = {ac for r in analysis["requirements"] for ac in r["ac"]}
    self_check = [
        {"pass": all(a in mapped for a in ac_ids),
         "detail": f"수용 기준 {len([a for a in ac_ids if a in mapped])}/{len(ac_ids)}개가 요구사항에 연결됨"},
        {"pass": len({r['id'] for r in analysis['requirements']}) == len(analysis["requirements"]),
         "detail": "요구사항 번호 중복 없음"},
        {"pass": True, "detail": f"AI 가정 {len(analysis.get('questions', []))}건 → G1에서 사람이 확인"},
    ]
    out["steps"]["P2"] = {**analysis, "risk_ai": analysis["risk"], "risk_rule": rule, "risk_final": final,
                          "self_check": self_check}
    raised = RISK_ORDER.index(final) > RISK_ORDER.index(analysis["risk"])
    rec.log("P2", "분석 AI", f"요구사항 {len(analysis['requirements'])}개 · AI 등급 {analysis['risk']}"
            + (f" → 규칙 하한으로 {final} 상향" if raised else f" · 최종 {final}"))
    if rule["human_only"]:
        out["status"] = "human_only"
        out["gates"].append({"id": "G0", "name": "사람 처리 이관", "after": "P2",
                             "reason": rule["reason"] + " — 데이터 삭제 · 권한 변경은 AI가 코드를 고치지 않고 담당자가 직접 판단",
                             "default": "담당 부서(인사 · 보안) 검토 요청"})
        rec.log("P2", "실행기", "자동 처리 제외 대상 → 공정 중단, 사람에게 이관", level="warn")
        out["timeline"] = rec.timeline
        out["chat"] = _resolve_chat(chat, ws, {}, target)
        return out

    # P3 설계 · 추적 ----------------------------------------------------------
    design = llm.ask("design", {"issue_id": issue_id, "issue": issue_for_ai, "analysis": analysis,
                                "files": sorted(p.relative_to(target).as_posix() for p in (target / "trip_app").glob("*.py"))})
    req_ids = [r["id"] for r in analysis["requirements"]]
    covered = {c for ch in design["changes"] for c in ch["covers"]}
    missing_files = [ch["file"] for ch in design["changes"] if not (target / ch["file"]).exists()]
    design_checks = [
        {"pass": all(r in covered for r in req_ids), "detail": f"요구사항 {len([r for r in req_ids if r in covered])}/{len(req_ids)}개가 설계 변경에 연결됨"},
        {"pass": not missing_files, "detail": "설계 속 파일이 레포에 모두 있음" if not missing_files else f"없는 파일: {missing_files}"},
    ]
    if design.get("participants"):
        rt = _routes(target)
        schema = _schema(target)
        parts = {pp["kind"]: pp["name"] for pp in design["participants"]}
        api_ok = parts.get("api") in rt["routes"]
        fn_ok = parts.get("service") in rt["routes"].values()
        scr_ok = parts.get("api") in rt["screens"].get(parts.get("screen"), [])
        bad_cols = [f"{t['table']}.{c['name']}" for t in design.get("erd", []) for c in t["cols"]
                    if c["use"] != "NEW" and c["name"] not in schema.get(t["table"], set())]
        design_checks += [
            {"pass": scr_ok and api_ok and fn_ok, "detail": "화면 · API · 함수가 레포 연결표(api.py)에 있음"},
            {"pass": not bad_cols, "detail": "ERD 테이블 · 컬럼이 schema.sql 에 있음" if not bad_cols else f"없는 컬럼: {bad_cols}"},
        ]
    out["steps"]["P3"] = {**design, "checks": design_checks}
    rec.log("P3", "설계 AI", f"변경 {len(design['changes'])}건 · 추적 {'통과' if all(c['pass'] for c in design_checks) else '실패'}")

    # P4 인수 테스트 선작성 ----------------------------------------------------
    tests = llm.ask("tests", {"issue_id": issue_id, "analysis": analysis, "design": design})
    writes = [ws.write("test_writer", p, c) for p, c in tests["files"].items()]
    test_files = [w["path"] for w in writes if w["allowed"]]
    cov = {c for case in tests["cases"] for c in case["covers"]}
    markers = {m for p in test_files for m in re.findall(r"#\s*covers:\s*([R\d,\s]+)", ws.read(p))}
    marked = {r.strip() for m in markers for r in m.split(",") if r.strip()}
    red = run_pytest(ws.root, test_files)
    test_checks = [
        {"pass": all(r in cov for r in req_ids), "detail": f"요구사항 {len([r for r in req_ids if r in cov])}/{len(req_ids)}개에 테스트 케이스 있음"},
        {"pass": all(r in marked for r in req_ids), "detail": "테스트 코드의 # covers 주석이 요구사항과 일치"},
        {"pass": red["failed"] > 0, "detail": f"변경 전 코드에서 {red['failed']}/{red['total']}건 실패 (테스트가 변경을 실제로 검사함)"},
    ]
    cases = [dict(c, id=f"C{i + 1}", by="ai") for i, c in enumerate(tests["cases"])]
    out["steps"]["P4"] = {"role": "test_writer", "writes": writes,
                          "files": [{"path": p, "content": ws.read(p)} for p in test_files],
                          "cases": cases, "red_run": red, "checks": test_checks,
                          "digest": ws.digest("tests")}
    rec.log("P4", "테스트 작성 AI", f"인수 테스트 {len(tests['cases'])}건 작성 · 변경 전 실행 {red['failed']}건 실패(정상)", red["ms"])

    # G1 설계 · 테스트 목록 승인 ----------------------------------------------
    g1_items = [f"AI 가정 확인: {q}" for q in analysis.get("questions", [])]
    if final == "높음":
        g1_items.append(f"위험 등급 높음({rule['reason']}) → 재무 담당 확인 후 승인")
    g1 = human.get("G1", {})
    added = []
    for k, c in enumerate(g1.get("add_cases", [])):
        # 사람이 추가한 케이스도 테스트 파일에는 테스트 작성 역할이 넣는다 (코딩 역할은 여전히 읽기만)
        path = test_files[0]
        ws.write("test_writer", path, ws.read(path) + c["code"])
        added.append({"name": c["name"], "covers": c["covers"], "desc": c["desc"], "id": f"P{k + 1}", "by": "human"})
    if added:
        red2 = run_pytest(ws.root, test_files)
        p4 = out["steps"]["P4"]
        p4["cases"] += added
        p4["red_run"] = red2
        p4["files"] = [{"path": p, "content": ws.read(p)} for p in test_files]
        p4["digest"] = ws.digest("tests")
        p4["checks"][2] = {"pass": red2["failed"] > 0,
                           "detail": f"변경 전 코드에서 {red2['failed']}/{red2['total']}건 실패 (테스트가 변경을 실제로 검사함)"}
    out["gates"].append({"id": "G1", "name": "설계 · 테스트 목록 승인", "after": "P4", "items": g1_items,
                         "default": g1.get("comment", "테스트 케이스 목록 확인, 승인"), "by": g1.get("by", "PL"),
                         "added": added})
    rec.log("G1", "사람(PL)", "설계 · 테스트 목록 확인 후 승인" + (f" · 케이스 {len(added)}건 추가" if added else ""))

    # P5/P6 코딩 ↔ 검사 왕복 ---------------------------------------------------
    regression = ["tests/test_basic.py"]
    attempts = []
    feedback = ""
    passed = False
    for n in range(1, MAX_ROUND_TRIPS + 1):
        before = {p.relative_to(ws.root).as_posix(): p.read_text(encoding="utf-8") for p in (ws.root / "trip_app").glob("*.py")}
        code = llm.ask("coding", {"issue_id": issue_id, "attempt": n, "design": design, "feedback": feedback,
                                  "tests": {p: ws.read(p) for p in test_files},
                                  "source": before})
        wr = [ws.write("coder", p, c) for p, c in code["files"].items()]
        diffs = [_diff(before.get(w["path"], ""), ws.read(w["path"]), w["path"]) for w in wr if w["allowed"]]
        acc = run_pytest(ws.root, test_files)
        reg = run_pytest(ws.root, regression)
        ok = acc["failed"] == 0 and reg["failed"] == 0 and acc["total"] > 0
        fails = [c for c in acc["cases"] + reg["cases"] if c["outcome"] != "passed"]
        feedback = "\n".join(f"{c['name']}: {c['message']}" for c in fails)
        snapshot = {p.relative_to(ws.root).as_posix(): p.read_text(encoding="utf-8") for p in (ws.root / "trip_app").glob("*.py")}
        attempts.append({"n": n, "note": code["note"], "writes": wr, "diffs": diffs, "snapshot": snapshot,
                         "acceptance": acc, "regression": reg, "passed": ok, "feedback": feedback})
        rec.log("P5", "코딩 AI", f"{n}차 수정: {code['note']}")
        for w in wr:
            if not w["allowed"]:
                rec.log("P5", "권한 가드", f"차단: {w['reason']}", level="block")
        rec.log("P6", "실행기", f"{n}차 검사: 인수 {acc['passed']}/{acc['total']} · 회귀 {reg['passed']}/{reg['total']}"
                + (" → 통과" if ok else " → 실패, 로그를 코딩 AI에 전달(되돌림)"), acc["ms"] + reg["ms"],
                level="info" if ok else "warn")
        if ok:
            passed = True
            break
    out["steps"]["P5"] = {"role": "coder", "attempts": attempts}
    if not passed:
        out["status"] = "escalated"
        out["gates"].append({"id": "G5", "name": "사람 개입", "after": "P6",
                             "reason": f"왕복 {MAX_ROUND_TRIPS}회 안에 통과하지 못함", "default": "개발자가 원인 판단"})
        rec.log("G5", "실행기", f"왕복 {MAX_ROUND_TRIPS}회 초과 → 사람에게 넘김", level="warn")
        out["timeline"] = rec.timeline
        return out

    # P7 리뷰 -----------------------------------------------------------------
    final_diffs = []
    for p in sorted((ws.root / "trip_app").glob("*.py")):
        rel = p.relative_to(ws.root).as_posix()
        orig = (target / rel).read_text(encoding="utf-8") if (target / rel).exists() else ""
        now = p.read_text(encoding="utf-8")
        if orig != now:
            final_diffs.append(_diff(orig, now, rel))
    review = llm.ask("review", {"issue_id": issue_id, "diff": [d["text"] for d in final_diffs], "analysis": analysis})
    planned = sorted({c["file"] for c in design["changes"]})
    changed = sorted(d["path"] for d in final_diffs)
    code_now = "\n".join(ws.read(d["path"]) for d in final_diffs)
    findings = []
    for f in review["findings"]:
        where = ("", 0)
        for d in final_diffs:
            ln = find_line(ws.read(d["path"]), f.get("quote", ""))
            if f.get("quote") and ln:
                where = (d["path"], ln)
                break
        findings.append(dict(f, quote_found=bool(f.get("quote")) and f["quote"] in code_now, file=where[0], line=where[1]))
    blocked = sum(1 for a in attempts for w in a["writes"] if not w["allowed"])
    facts = [
        {"pass": set(changed) <= set(planned), "detail": f"실제 변경 파일 {changed} ⊆ 설계 계획 {planned}"},
        {"pass": ws.digest("tests") == out["steps"]["P4"]["digest"], "detail": "인수 테스트 파일이 작성 후 바뀌지 않음 (해시 일치)"},
        {"pass": True, "detail": (f"코딩 AI의 테스트 수정 시도 {blocked}건 → 권한 가드가 모두 차단" if blocked
                                  else "코딩 AI의 테스트 수정 시도 없음")},
        {"pass": all(f["quote_found"] for f in findings), "detail": f"리뷰 지적 {len(findings)}건의 인용 코드가 실제 코드에 있음"},
    ]
    out["steps"]["P7"] = {"verdict": review["verdict"], "findings": findings, "facts": facts, "diffs": final_diffs}
    rec.log("P7", "리뷰 AI", f"지적 {len(findings)}건 · 사실 확인 {sum(f['pass'] for f in facts)}/{len(facts)}")

    # 평가: 숨은 테스트 --------------------------------------------------------
    hidden_src = hidden_dir / f"test_hidden_{issue_id.lower().replace('-', '_')}.py"
    if hidden_src.exists():
        hidden_dst = ws.root / "tests" / "_hidden"
        hidden_dst.mkdir(exist_ok=True)
        shutil.copy(hidden_src, hidden_dst / hidden_src.name)
        out["hidden"] = run_pytest(ws.root, [f"tests/_hidden/{hidden_src.name}"])
        shutil.rmtree(hidden_dst)

    # G4 배포 승인 -------------------------------------------------------------
    answer = llm.ask("answer", {"issue_id": issue_id})["answer"]
    out["gates"].append({"id": "G4", "name": "배포 승인", "after": "P7",
                         "default": human.get("G4", {}).get("comment", "다음 정기 배포에 포함")})
    out["answer"] = answer
    out["status"] = "ready"
    rec.log("G4", "사람(PL)", "배포 승인 → 요청자 답변 발송")
    out["timeline"] = rec.timeline
    out["chat"] = _resolve_chat(chat, ws, {a["n"]: a for a in attempts}, target)
    return out


def _resolve_chat(chat: dict | None, ws: Workspace, attempts: dict, target: Path) -> dict:
    """녹화 답변의 인용(src)을 실제 코드에서 찾아 줄 번호와 확인 여부를 붙인다."""
    out = {}
    for step, items in (chat or {}).items():
        res = []
        for it in items:
            src = it.get("src")
            cite = None
            if src:
                if src.get("attempt"):
                    a = attempts.get(src["attempt"])
                    text = a["snapshot"].get(src["file"], "") if a else ""
                else:
                    text = ws.read(src["file"])
                line = find_line(text, src["text"])
                cite = {"file": src["file"], "line": line, "text": src["text"].strip(), "found": line > 0,
                        "attempt": src.get("attempt")}
            res.append({"q": it["q"], "a": it["a"], "cite": cite})
        out[step] = res
    return out
