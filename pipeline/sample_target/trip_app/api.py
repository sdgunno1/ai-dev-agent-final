"""API 경로 → 처리 함수 연결표 (샘플 대상 시스템의 화면이 부르는 API)."""

ROUTES = {
    "POST /api/trips/allowance": "trip_app.allowance.calc_allowance",
    "POST /api/trips/validate": "trip_app.request.validate_request",
    "POST /api/settlements": "trip_app.settlement.settle",
}

SCREENS = {
    "출장 정산 화면": ["POST /api/trips/allowance", "POST /api/settlements"],
    "출장 신청 화면": ["POST /api/trips/validate"],
}
