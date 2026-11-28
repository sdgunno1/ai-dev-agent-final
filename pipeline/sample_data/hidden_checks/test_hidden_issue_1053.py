"""숨은 평가 테스트 — 에이전트·승인자에게 보이지 않음. 품질 측정용."""
import pytest

from trip_app.settlement import settle


def test_hidden_truncate_on_total_not_each_item():
    # 요구사항은 "합계"를 절사: 15 + 15 = 30원 → 30원 (항목별 절사면 20원이 됨)
    assert settle([{"amount": 15}, {"amount": 15}]) == 30


def test_hidden_only_corporate_card_is_zero():
    assert settle([{"amount": 9990, "payment": "corporate_card"}]) == 0


def test_hidden_negative_still_rejected():
    with pytest.raises(ValueError):
        settle([{"amount": -10}])


def test_hidden_round_amount_unchanged():
    assert settle([{"amount": 10000}, {"amount": 2500}]) == 12500
