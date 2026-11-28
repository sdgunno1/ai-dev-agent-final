"""출장 경비 정산."""


def _truncate_10(amount: int) -> int:
    """10원 미만 절사."""
    return amount // 10 * 10


def settle(expenses: list[dict]) -> int:
    """경비 목록의 정산 금액 합계(원)를 반환한다."""
    total = 0
    for item in expenses:
        if item["amount"] < 0:
            raise ValueError("amount must be >= 0")
        if item.get("payment") == "corporate_card":  # R2
            continue
        total += _truncate_10(item["amount"])  # R1
    return total
