"""G1 보조: 실제 AI(Pollinations 무료 공개 API, 키 없음)에게 인수 테스트 목록이 놓친 경계 사례를 묻는다.

웹 화면(src/liveAi.ts runTestPlanReview)과 같은 질문이다. 결과는 sample_data/live_ai/ 에 기록으로 저장한다.
사용: python -m agentflow.testplan_review ISSUE-1053
"""
import json
import random
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

ENDPOINT = "https://text.pollinations.ai/openai"
MODEL = "openai-fast"
HERE = Path(__file__).resolve().parent.parent


def build_messages(requirements: list[dict], cases: list[dict]) -> list[dict]:
    req = "\n".join(f"{r['id']} {r['text']}" for r in requirements)
    tc = "\n".join(f"- {c['name']} ({', '.join(c['covers'])}): {c['desc']}" for c in cases)
    return [
        {"role": "system", "content": "너는 사내 'AI 개발 공정 에이전트'의 테스트 검토 담당이다. 반드시 한국어로, 설명 없이 JSON 객체 하나만 출력한다."},
        {"role": "user", "content": "\n".join([
            "[요구사항]", req, "", "[인수 테스트 목록]", tc, "",
            "[할 일] 요구사항 문장을 한 단어씩 따져 보고, 위 테스트 목록이 놓친 경계 사례를 최대 3개 찾는다.",
            "각 항목: req(관련 요구사항 id), case(입력과 기대 결과를 숫자로), why(놓치면 생기는 결함 한 문장).",
            '[출력 형식] {"missing":[{"req":"R1","case":"","why":""}]}',
        ])},
    ]


def main(issue_id: str):
    runs = json.loads((HERE.parent / "app/src/recorded/runs.json").read_text(encoding="utf-8"))
    run = next(r for r in runs if r["issue"]["issue_id"] == issue_id)
    msgs = build_messages(run["steps"]["P2"]["requirements"], run["steps"]["P4"]["cases"])
    body = {"model": MODEL, "reasoning_effort": "low", "seed": random.randint(1, 10**9), "messages": msgs}
    req = urllib.request.Request(ENDPOINT, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "User-Agent": "course-demo"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=90) as res:
        content = json.loads(res.read())["choices"][0]["message"]["content"]
    ms = int((time.time() - t0) * 1000)
    out = {"issue_id": issue_id, "model": "GPT-OSS 20B (Pollinations openai-fast)", "called_at": datetime.now().isoformat(timespec="seconds"),
           "elapsed_ms": ms, "raw": content}
    dst = HERE / "sample_data/live_ai" / f"{issue_id}_testplan_review.json"
    dst.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(content)


if __name__ == "__main__":
    main(sys.argv[1])
