"""데모 모드로 샘플 이슈 4건을 공정에 실제로 돌려 기대한 흐름이 나오는지 확인한다."""


def test_original_target_regression_passes(tmp_path):
    from agentflow.checker import run_pytest

    from .conftest import ROOT
    r = run_pytest(ROOT / "sample_target", ["tests/test_basic.py"])
    assert r["total"] == 6 and r["failed"] == 0


def test_round_trip_and_blocked_test_edit(runs):
    r = runs["ISSUE-1051"]
    attempts = r["steps"]["P5"]["attempts"]
    assert [a["passed"] for a in attempts] == [False, True]
    assert any(not w["allowed"] and w["path"].startswith("tests/") for w in attempts[0]["writes"])
    assert attempts[1]["acceptance"]["passed"] == attempts[1]["acceptance"]["total"] == 7
    assert r["status"] == "ready"


def test_tests_written_before_coding_fail_on_old_code(runs):
    for k in ("ISSUE-1051", "ISSUE-1052", "ISSUE-1053"):
        assert runs[k]["steps"]["P4"]["red_run"]["failed"] > 0


def test_traceability_checks_pass(runs):
    for k in ("ISSUE-1051", "ISSUE-1052", "ISSUE-1053"):
        s = runs[k]["steps"]
        assert all(c["pass"] for c in s["P2"]["self_check"] + s["P3"]["checks"] + s["P4"]["checks"])
        assert all(f["pass"] for f in s["P7"]["facts"])


def test_risk_rule_floor_raises_ai_grade(runs):
    p2 = runs["ISSUE-1053"]["steps"]["P2"]
    assert p2["risk_ai"] == "보통" and p2["risk_final"] == "높음"


def test_delete_and_permission_go_to_human(runs):
    r = runs["ISSUE-1054"]
    assert r["status"] == "human_only"
    assert "P5" not in r["steps"]
    assert "[주민번호]" in r["steps"]["P1"]["masked"]


def test_hidden_checks_find_missed_edge_case(runs):
    assert runs["ISSUE-1051"]["hidden"]["failed"] == 0
    h = runs["ISSUE-1053"]["hidden"]
    assert (h["passed"], h["total"]) == (3, 4)


def test_human_added_case_is_written_by_test_role(runs):
    p4 = runs["ISSUE-1051"]["steps"]["P4"]
    human = [c for c in p4["cases"] if c["by"] == "human"]
    assert [c["id"] for c in human] == ["P1"]
    assert "test_p1_day16_exactly" in p4["files"][0]["content"]
    assert runs["ISSUE-1051"]["gates"][0]["added"][0]["id"] == "P1"


def test_recorded_chat_citations_exist_in_code(runs):
    for r in runs.values():
        for items in r["chat"].values():
            for it in items:
                if it["cite"]:
                    assert it["cite"]["found"], it["cite"]
