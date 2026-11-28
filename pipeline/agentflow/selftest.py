"""파이프라인 자체 기능 테스트(tests/)를 실행하고 결과 요약을 웹 화면용 JSON으로 저장한다.

사용: python -m agentflow.selftest
"""
import json
from datetime import datetime
from pathlib import Path

from .checker import run_pytest

HERE = Path(__file__).resolve().parent.parent


def main():
    r = run_pytest(HERE, ["tests"])
    out = {"ran_at": datetime.now().isoformat(timespec="seconds"), "passed": r["passed"], "failed": r["failed"],
           "total": r["total"], "seconds": round(r["ms"] / 1000, 1),
           "cases": [{"name": f"{Path(c['file']).stem}::{c['name']}", "outcome": c["outcome"]} for c in r["cases"]]}
    dst = HERE.parent / "app" / "src" / "recorded" / "selftest.json"
    dst.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{r['passed']}/{r['total']} 통과 ({out['seconds']}초) → {dst}")


if __name__ == "__main__":
    main()
