"""기존 회귀 테스트 (대상 시스템이 원래 가지고 있던 테스트)."""
import pytest

from trip_app.allowance import calc_allowance
from trip_app.request import validate_request
from trip_app.settlement import settle


def test_domestic_allowance_staff():
    assert calc_allowance(2, "domestic", "staff") == 50000


def test_allowance_grade_rate():
    assert calc_allowance(1, "domestic", "executive") == 37500


def test_allowance_rejects_zero_days():
    with pytest.raises(ValueError):
        calc_allowance(0, "domestic", "staff")


def test_request_required_fields():
    errors = validate_request({"employee_id": "E1"})
    assert "필수 항목 누락: destination" in errors


def test_request_ok():
    req = {"employee_id": "E1", "destination": "부산", "start_date": "2026-12-01",
           "end_date": "2026-12-03", "purpose": "고객 미팅"}
    assert validate_request(req) == []


def test_settle_rejects_negative():
    with pytest.raises(ValueError):
        settle([{"amount": -1}])
