"""ISSUE-1052 인수 테스트 — 테스트 작성 AI가 코딩 전에 작성 (코딩 AI는 읽기만 가능)."""
from trip_app.request import validate_request

BASE = {"employee_id": "E0001", "destination": "부산", "purpose": "고객 미팅"}


# covers: R1
def test_r1_end_before_start_is_error():
    req = dict(BASE, start_date="2026-12-05", end_date="2026-12-03")
    assert "종료일은 시작일 이후여야 합니다" in validate_request(req)


# covers: R1
def test_r1_same_day_trip_is_ok():
    req = dict(BASE, start_date="2026-12-05", end_date="2026-12-05")
    assert validate_request(req) == []


# covers: R2
def test_r2_bad_date_format():
    req = dict(BASE, start_date="2026/12/01", end_date="2026-12-03")
    assert "날짜 형식 오류: start_date" in validate_request(req)


# covers: R1, R2
def test_r2_bad_format_no_order_error():
    req = dict(BASE, start_date="2026-12-05", end_date="12/03")
    errors = validate_request(req)
    assert errors == ["날짜 형식 오류: end_date"]
