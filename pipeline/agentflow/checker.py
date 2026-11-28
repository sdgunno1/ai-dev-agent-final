"""실행기: pytest를 실제로 돌리고 결과(JUnit XML)를 읽는다. AI의 말이 아니라 실행 결과로 판정한다."""
import os
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path


def run_pytest(workdir: Path, targets: list[str]) -> dict:
    with tempfile.TemporaryDirectory() as tmp:
        report = Path(tmp) / "report.xml"
        env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
        t0 = time.perf_counter()
        proc = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", f"--junitxml={report}", *targets],
            cwd=workdir, capture_output=True, text=True, encoding="utf-8", errors="replace", env=env,
        )
        ms = int((time.perf_counter() - t0) * 1000)
        cases = []
        if report.exists():
            for tc in ET.parse(report).getroot().iter("testcase"):
                bad = tc.find("failure")
                if bad is None:
                    bad = tc.find("error")
                outcome = "skipped" if tc.find("skipped") is not None else ("failed" if bad is not None else "passed")
                message = ""
                if bad is not None:
                    message = (bad.get("message") or "").strip().splitlines()[0][:240] if bad.get("message") else ""
                cases.append({"name": tc.get("name"), "file": (tc.get("classname") or "").replace(".", "/") + ".py",
                              "outcome": outcome, "message": message})
    passed = sum(c["outcome"] == "passed" for c in cases)
    tail = [ln for ln in proc.stdout.strip().splitlines() if ln.strip()][-1:] or [""]
    return {"passed": passed, "failed": len(cases) - passed, "total": len(cases), "ms": ms,
            "exit_code": proc.returncode, "summary": tail[0], "cases": cases}
