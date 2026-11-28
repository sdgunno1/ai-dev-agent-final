"""샘플 이슈 전체를 공정에 실제로 돌리고, 웹 화면이 재생할 기록(JSON)을 내보낸다.

사용: python -m agentflow.export [--out ../app/src/recorded/runs.json]
"""
import argparse
import json
import shutil
from pathlib import Path

from .llm import get_llm
from .pipeline import run_issue

HERE = Path(__file__).resolve().parent.parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(HERE.parent / "app" / "src" / "recorded" / "runs.json"))
    args = ap.parse_args()
    data = HERE / "sample_data"
    issues = json.loads((data / "issues.json").read_text(encoding="utf-8"))
    names = json.loads((data / "directory.json").read_text(encoding="utf-8"))["names"]
    human = json.loads((data / "human_inputs.json").read_text(encoding="utf-8"))
    chat = json.loads((data / "chat_recorded.json").read_text(encoding="utf-8"))
    llm = get_llm(data / "demo_script")
    work = HERE / "_work"
    runs = []
    for issue in issues:
        r = run_issue(issue, llm, HERE / "sample_target", data / "hidden_checks", work, names,
                      human.get(issue["issue_id"], {}), chat.get(issue["issue_id"], {}))
        runs.append(r)
        hid = r.get("hidden")
        print(f"{issue['issue_id']}: {r['status']}"
              + (f" · 숨은 테스트 {hid['passed']}/{hid['total']}" if hid else ""))
    shutil.rmtree(work, ignore_errors=True)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(runs, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"저장: {out}")


if __name__ == "__main__":
    main()
