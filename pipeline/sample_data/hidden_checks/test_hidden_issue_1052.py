"""숨은 평가 테스트 — 에이전트·승인자에게 보이지 않음. 품질 측정용."""
from trip_app.request import validate_request


def test_hidden_missing_dates_only_required_errors():
    errors = validate_request({"employee_id": "E0001", "destination": "부산", "purpose": "점검"})
    assert errors == ["필수 항목 누락: start_date", "필수 항목 누락: end_date"]


def test_hidden_impossible_date():
    req = {"employee_id": "E0001", "destination": "부산", "purpose": "점검",
           "start_date": "2026-02-30", "end_date": "2026-03-01"}
    assert "날짜 형식 오류: start_date" in validate_request(req)


def test_hidden_year_boundary_ok():
    req = {"employee_id": "E0001", "destination": "부산", "purpose": "점검",
           "start_date": "2026-12-31", "end_date": "2027-01-02"}
    assert validate_request(req) == []
