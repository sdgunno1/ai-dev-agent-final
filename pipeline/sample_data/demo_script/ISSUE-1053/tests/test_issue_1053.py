"""ISSUE-1053 인수 테스트 — 테스트 작성 AI가 코딩 전에 작성 (코딩 AI는 읽기만 가능)."""
from trip_app.settlement import settle


# covers: R1
def test_r1_truncate_below_10_won():
    assert settle([{"amount": 12345}]) == 12340


# covers: R2
def test_r2_corporate_card_excluded():
    items = [{"amount": 10000, "payment": "corporate_card"}, {"amount": 5000, "payment": "personal"}]
    assert settle(items) == 5000


# covers: R1, R2
def test_r1_r2_empty_is_zero():
    assert settle([]) == 0
