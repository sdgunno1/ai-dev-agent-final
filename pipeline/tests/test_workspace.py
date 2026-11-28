import pytest

from agentflow.workspace import Workspace

from .conftest import ROOT


@pytest.fixture
def ws(tmp_path):
    return Workspace(ROOT / "sample_target", tmp_path / "ws")


def test_coder_cannot_write_tests(ws):
    r = ws.write("coder", "tests/acceptance/test_x.py", "x = 1")
    assert r["allowed"] is False
    assert not (ws.root / "tests/acceptance/test_x.py").exists()


def test_coder_can_write_app(ws):
    assert ws.write("coder", "trip_app/allowance.py", "# changed\n")["allowed"] is True


def test_test_writer_limited_to_acceptance(ws):
    assert ws.write("test_writer", "tests/acceptance/test_x.py", "x = 1")["allowed"] is True
    assert ws.write("test_writer", "trip_app/allowance.py", "x = 1")["allowed"] is False
    assert ws.write("test_writer", "tests/test_basic.py", "x = 1")["allowed"] is False


def test_reviewer_is_read_only(ws):
    assert ws.write("reviewer", "trip_app/allowance.py", "x")["allowed"] is False


def test_path_escape_rejected(ws):
    with pytest.raises(ValueError):
        ws.write("coder", "trip_app/../../evil.py", "x")
