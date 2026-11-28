import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "sample_data"


@pytest.fixture(scope="session")
def issues():
    return {i["issue_id"]: i for i in json.loads((DATA / "issues.json").read_text(encoding="utf-8"))}


@pytest.fixture(scope="session")
def names():
    return json.loads((DATA / "directory.json").read_text(encoding="utf-8"))["names"]


@pytest.fixture(scope="session")
def runs(issues, names, tmp_path_factory):
    from agentflow.llm import DemoLLM
    from agentflow.pipeline import run_issue
    llm = DemoLLM(DATA / "demo_script")
    work = tmp_path_factory.mktemp("work")
    return {k: run_issue(v, llm, ROOT / "sample_target", DATA / "hidden_checks", work, names) for k, v in issues.items()}
