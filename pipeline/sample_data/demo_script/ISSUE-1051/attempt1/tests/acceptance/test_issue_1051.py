"""ISSUE-1051 인수 테스트 — 테스트 작성 AI가 코딩 전에 작성 (코딩 AI는 읽기만 가능)."""
from trip_app.allowance import calc_allowance


# covers: R1
def test_r1_asia_daily_allowance():
    assert calc_allowance(1, "overseas_asia", "staff") == 50000


# covers: R1
def test_r1_other_overseas_daily_allowance():
    assert calc_allowance(2, "overseas_other", "staff") == 140000


# covers: R2
def test_r2_legacy_overseas_is_other():
    assert calc_allowance(1, "overseas", "staff") == 70000


# covers: R3
def test_r3_day15_is_full_rate():
    assert calc_allowance(15, "domestic", "staff") == 14 * 25000 + 12500


# covers: R3
def test_r3_day16_onward_half_rate():
    assert calc_allowance(17, "domestic", "staff") == 15 * 25000 + 2 * 12500


# covers: R1, R3
def test_r1_r3_grade_rate_applies_to_total():
    assert calc_allowance(16, "overseas_asia", "manager") == int((15 * 50000 + 25000) * 1.2)
