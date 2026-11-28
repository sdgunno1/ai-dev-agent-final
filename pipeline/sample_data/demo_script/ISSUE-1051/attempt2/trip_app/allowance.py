"""출장 일비 계산."""

DAILY_ALLOWANCE = {"domestic": 25000, "overseas_asia": 50000, "overseas_other": 70000}
REGION_ALIASES = {"overseas": "overseas_other"}  # R2 하위 호환
GRADE_RATE = {"staff": 1.0, "manager": 1.2, "executive": 1.5}
LONG_TRIP_DAYS = 15
LONG_TRIP_RATE = 0.5


def calc_allowance(days: int, region: str, grade: str) -> int:
    """출장 일수, 지역, 직급으로 일비 합계(원)를 계산한다."""
    if days <= 0:
        raise ValueError("days must be positive")
    region = REGION_ALIASES.get(region, region)
    if region not in DAILY_ALLOWANCE:
        raise ValueError(f"unknown region: {region}")
    if grade not in GRADE_RATE:
        raise ValueError(f"unknown grade: {grade}")
    base = DAILY_ALLOWANCE[region]
    full_days = min(days, LONG_TRIP_DAYS)
    reduced_days = max(days - LONG_TRIP_DAYS, 0)  # R3: 16일째부터 감액
    total = base * full_days + base * LONG_TRIP_RATE * reduced_days
    return int(total * GRADE_RATE[grade])
