"""출장 신청서 검증."""

REQUIRED_FIELDS = ("employee_id", "destination", "start_date", "end_date", "purpose")


def validate_request(req: dict) -> list[str]:
    """출장 신청서의 오류 메시지 목록을 반환한다. 비어 있으면 정상."""
    errors = []
    for field in REQUIRED_FIELDS:
        if not req.get(field):
            errors.append(f"필수 항목 누락: {field}")
    return errors
