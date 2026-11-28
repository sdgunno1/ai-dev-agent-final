"""출장 일비 계산."""

DAILY_ALLOWANCE = {"domestic": 25000, "overseas": 60000}
GRADE_RATE = {"staff": 1.0, "manager": 1.2, "executive": 1.5}


def calc_allowance(days: int, region: str, grade: str) -> int:
    """출장 일수, 지역, 직급으로 일비 합계(원)를 계산한다."""
    if days <= 0:
        raise ValueError("days must be positive")
    if region not in DAILY_ALLOWANCE:
        raise ValueError(f"unknown region: {region}")
    if grade not in GRADE_RATE:
        raise ValueError(f"unknown grade: {grade}")
    return int(DAILY_ALLOWANCE[region] * days * GRADE_RATE[grade])
