"""화면 캡처 (제출용 서비스 화면 · PPT 그림).

사전: app 에서 `npm run build && npx vite preview --port 4791` 실행
사용: python tools/capture_screens.py <출력 폴더> [<PPT용 잘라낸 그림 폴더>]
환경변수: BASE_URL (기본 http://127.0.0.1:4791/ai-dev-agent-final/), CHROME_PATH (설치된 Chromium 경로, 선택)
"""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:4791/ai-dev-agent-final/")
OUT = Path(sys.argv[1])
CROP = Path(sys.argv[2]) if len(sys.argv) > 2 else None
OUT.mkdir(parents=True, exist_ok=True)
if CROP:
    CROP.mkdir(parents=True, exist_ok=True)
captions: list[tuple[str, str]] = []


def shot(page, name: str, caption: str, crop: str | None = None):
    # 고정 머리줄이 전체 화면 캡처 중간에 끼지 않도록 일반 배치로 바꾸고 맨 위에서 찍는다
    page.add_style_tag(content=".topnav{position:static !important}")
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(350)
    page.screenshot(path=str(OUT / f"{name}.png"), full_page=True)
    captions.append((f"{name}.png", caption))
    if CROP and crop:
        loc = page.locator(crop).first
        loc.scroll_into_view_if_needed()
        loc.screenshot(path=str(CROP / f"{name}.png"))


def crop_region(page, name: str, top_sel: str, bottom_sel: str):
    """top_sel 위쪽부터 bottom_sel 아래쪽까지 잘라 PPT용으로 저장."""
    if not CROP:
        return
    a = page.locator(top_sel).first.bounding_box()
    b = page.locator(bottom_sel).first.bounding_box()
    page.screenshot(path=str(CROP / f"{name}.png"), full_page=True,
                    clip={"x": 0, "y": a["y"] - 12, "width": 1280, "height": b["y"] + b["height"] - a["y"] + 24})


def nav(page, label: str):
    page.locator(".tabs button", has_text=label).click()
    page.wait_for_timeout(300)


def next_step(page, times=1):
    for _ in range(times):
        page.get_by_role("button", name="다음 단계", exact=True).click()
        page.wait_for_timeout(150)


def main():
    launch = {"headless": True}
    if os.environ.get("CHROME_PATH"):
        launch["executable_path"] = os.environ["CHROME_PATH"]
    with sync_playwright() as p:
        browser = p.chromium.launch(**launch)
        page = browser.new_page(viewport={"width": 1280, "height": 860}, device_scale_factor=1.5, locale="ko-KR")
        # 캡처 중에는 외부 AI 호출을 보내지 않는다 (로컬 주소는 어차피 막힘 → 시뮬레이션으로 진행)
        page.route("**/text.pollinations.ai/**", lambda route: route.abort())
        page.goto(BASE)
        page.wait_for_selector(".topnav")
        page.wait_for_timeout(800)

        # 중간 발표 기능 (서비스 시연)
        shot(page, "01_서비스시연_이슈입력", "서비스 시연 ① 이슈 입력 — 샘플 이슈 선택 또는 한 문장 요청 입력 (중간 발표 기능)")
        page.get_by_role("button", name="AI 공정 시작").first.click()
        page.wait_for_timeout(6000)
        shot(page, "02_서비스시연_처리흐름", "서비스 시연 ② AI 처리 흐름도 — 단계별 진행과 사람 승인 지점 (로컬 주소라 AI 서버가 막혀 시뮬레이션으로 진행)")
        page.get_by_role("button", name="결과 바로 보기").click()
        page.wait_for_timeout(1500)
        shot(page, "03_서비스시연_결과", "서비스 시연 ③ 결과 대시보드 — 수용 기준 · 회귀 · AI 출력 검사")

        # 기말 고도화: 실행 검증
        nav(page, "실행 검증")
        shot(page, "04_실행검증_P1_접수마스킹", "실행 검증 P1 — 요청 원문의 개인정보(이름 · 전화 · 이메일)를 가리고 AI에는 마스킹본만 전달", ".vf-ctrl + .card")
        crop_region(page, "04b_실행검증_상단", ".vf-issues", ".vf-ctrl")
        next_step(page)
        shot(page, "05_실행검증_P2_분석등급", "실행 검증 P2 — 요구사항(R1~R3)과 수용 기준 연결, 위험 등급(AI 판단 → 규칙 하한 → 최종), 요구사항 자기 점검", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "06_실행검증_P3_설계추적", "실행 검증 P3 — 설계 변경과 추적표(요구사항 → 설계 → 테스트), 설계 속 파일 실존 대조", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "07_실행검증_P4_인수테스트", "실행 검증 P4 — 테스트 작성 AI가 코딩 전에 인수 테스트 6건 작성, 변경 전 코드에서 5건 실패(테스트가 변경을 실제로 검사)", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "08_실행검증_G1_승인대기", "실행 검증 G1 — 사람이 설계와 인수 테스트 목록을 확인하고 승인 (AI 가정 확인 항목 포함)", ".vf-ctrl + .card")
        page.get_by_role("button", name="승인하고 코딩 시작").click()
        page.wait_for_timeout(200)
        shot(page, "09_실행검증_P5_코딩1차_차단", "실행 검증 P5 1차 — 코딩 AI가 실패 테스트의 기대값을 고치려 했으나 권한 가드가 차단, 코드 변경 diff", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "10_실행검증_P6_검사1차_실패", "실행 검증 P6 1차 — pytest 실제 실행: 인수 3/6 실패 → 실패 로그를 코딩 AI에 전달(되돌림, 왕복 1/3)", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "11_실행검증_P5_코딩2차", "실행 검증 P5 2차 — 실패 로그를 보고 감액 시작일(16일째)을 고친 diff", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "12_실행검증_P6_검사2차_통과", "실행 검증 P6 2차 — 인수 6/6 · 기존 회귀 6/6 통과", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "13_실행검증_P7_리뷰", "실행 검증 P7 — 리뷰 AI 지적(인용 코드 실존 확인) + 실행기 사실 확인(계획 파일 · 테스트 해시 · 차단 기록)", ".vf-ctrl + .card")
        next_step(page)
        shot(page, "14_실행검증_G4_배포승인", "실행 검증 G4 — 배포 승인 화면: 검증 수치와 요청자 답변 초안", ".vf-ctrl + .card")
        page.get_by_role("button", name="배포 승인", exact=True).click()
        page.wait_for_timeout(200)
        shot(page, "15_실행검증_완료_실행기록", "실행 검증 완료 — 배포 승인 후 실행 기록 전체(차단 · 되돌림 포함)와 역할별 쓰기 권한", ".vf-two")

        # ISSUE-1053: 위험 등급 상향 + 실제 AI 테스트 목록 점검
        page.locator(".vf-issue", has_text="ISSUE-1053").click()
        next_step(page)
        shot(page, "16_실행검증_1053_위험등급상향", "ISSUE-1053 P2 — AI는 '보통'으로 판단했지만 규칙 하한(정산 · 결제)으로 '높음' 상향", ".vf-ctrl + .card")
        next_step(page, 3)
        shot(page, "17_실행검증_1053_G1_AI테스트점검", "ISSUE-1053 G1 — 실제 AI(GPT-OSS 20B, 키 없는 무료 API)의 테스트 목록 점검 기록과 실행기 검사", ".vf-ctrl + .card")

        # ISSUE-1054: 사람 이관
        page.locator(".vf-issue", has_text="ISSUE-1054").click()
        next_step(page, 2)
        shot(page, "18_실행검증_1054_사람이관", "ISSUE-1054 — 데이터 삭제 · 권한 변경 요청은 AI가 코드를 고치지 않고 사람에게 이관 (주민번호도 마스킹)", ".vf-ctrl + .card")

        nav(page, "측정 결과")
        shot(page, "19_측정결과", "측정 결과 — 인수 · 회귀 · 숨은 테스트, 왕복 횟수, 차단 건수, 실제 사내 실험 요약, 파이프라인 자체 테스트 16/16", ".content")

        nav(page, "AI 모델")
        shot(page, "20_AI모델", "AI 모델 안내 — AI · 실행기 · 사람의 역할, 모델 후보와 선택 이유")

        # 모바일 폭 확인
        m = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
        m.goto(BASE)
        m.wait_for_selector(".topnav")
        m.locator(".tabs button", has_text="실행 검증").click()
        m.wait_for_timeout(400)
        overflow = m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        m.screenshot(path=str(OUT / "21_모바일_실행검증.png"), full_page=False)
        captions.append(("21_모바일_실행검증.png", f"휴대폰 폭(390px) 화면 — 가로 넘침 {overflow}px"))
        browser.close()

    lines = ["# 서비스 화면 캡처 설명", "",
             "서비스 주소: https://sdgunno1.github.io/ai-dev-agent-final/ (캡처는 같은 빌드를 로컬 미리보기로 실행해 촬영)", "",
             "| 파일 | 설명 |", "|---|---|"]
    lines += [f"| {f} | {c} |" for f, c in captions]
    (OUT / "설명.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{len(captions)}장 저장 → {OUT}")


if __name__ == "__main__":
    main()
