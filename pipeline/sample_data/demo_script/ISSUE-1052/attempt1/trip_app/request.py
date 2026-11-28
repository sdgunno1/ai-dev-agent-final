"""출장 신청서 검증."""
from datetime import date

REQUIRED_FIELDS = ("employee_id", "destination", "start_date", "end_date", "purpose")


def _parse_date(value: str) -> date | None:
    """YYYY-MM-DD 문자열을 날짜로 읽는다. 형식이 틀리면 None."""
    try:
        if len(value) != 10:
            return None
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def validate_request(req: dict) -> list[str]:
    """출장 신청서의 오류 메시지 목록을 반환한다. 비어 있으면 정상."""
    errors = []
    for field in REQUIRED_FIELDS:
        if not req.get(field):
            errors.append(f"필수 항목 누락: {field}")
    dates = {}
    for field in ("start_date", "end_date"):  # R2
        if req.get(field):
            parsed = _parse_date(req[field])
            if parsed is None:
                errors.append(f"날짜 형식 오류: {field}")
            dates[field] = parsed
    start, end = dates.get("start_date"), dates.get("end_date")
    if start and end and end < start:  # R1
        errors.append("종료일은 시작일 이후여야 합니다")
    return errors
