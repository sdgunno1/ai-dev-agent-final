"""출장 경비 정산."""


def settle(expenses: list[dict]) -> int:
    """경비 목록의 정산 금액 합계(원)를 반환한다."""
    total = 0
    for item in expenses:
        if item["amount"] < 0:
            raise ValueError("amount must be >= 0")
        total += item["amount"]
    return total
