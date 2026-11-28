"""숨은 평가 테스트 — 에이전트·승인자에게 보이지 않음. 품질 측정용."""
import pytest

from trip_app.allowance import calc_allowance


def test_hidden_day16_exactly():
    assert calc_allowance(16, "domestic", "staff") == 15 * 25000 + 12500


def test_hidden_executive_overseas_other():
    assert calc_allowance(1, "overseas_other", "executive") == 105000


def test_hidden_unknown_region_still_rejected():
    with pytest.raises(ValueError):
        calc_allowance(1, "moon", "staff")


def test_hidden_zero_days_rejected():
    with pytest.raises(ValueError):
        calc_allowance(0, "overseas_asia", "staff")
