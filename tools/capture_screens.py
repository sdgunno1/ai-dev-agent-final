"""화면 캡처 (제출용 서비스 화면 · PPT 그림).

사전: app 에서 `npm run build && npx vite preview --port 4791`
사용: python tools/capture_screens.py <출력 폴더> [<PPT용 잘라낸 그림 폴더>]
환경변수: BASE_URL (기본 http://127.0.0.1:4791/ai-dev-agent-final/), CHROME_PATH (설치된 Chromium 경로, 선택)
캡처 중에는 외부 AI 호출을 막는다.
"""
import os
import re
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


def shot(page, name: str, caption: str, crops: dict[str, str] | None = None):
    page.add_style_tag(content=".x-top{position:static !important}.x-chat{position:static !important;max-height:none !important}")
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(300)
    page.screenshot(path=str(OUT / f"{name}.png"), full_page=True)
    captions.append((f"{name}.png", caption))
    for suffix, sel in (crops or {}).items():
        if CROP:
            loc = page.locator(sel).first
            loc.scroll_into_view_if_needed()
            loc.screenshot(path=str(CROP / f"{name}{suffix}.png"))


def nav(page, label):
    page.locator(".x-top nav button", has_text=label).click()
    page.wait_for_timeout(250)


def open_req(page, issue):
    nav(page, "공정 현황")
    page.locator(".x-req-card", has_text=issue).click()
    page.wait_for_timeout(300)


def step(page, label):
    page.locator(".x-st").filter(has=page.locator("span", has_text=re.compile(f"^{label}$"))).first.click()
    page.wait_for_timeout(250)


def nxt(page, n=1):
    for _ in range(n):
        page.locator(".x-now .x-btn.gray", has_text="다음").click()
        page.wait_for_timeout(150)


def approve(page):
    page.locator(".x-now .x-btn.blue").click()
    page.wait_for_timeout(200)


def main():
    launch = {"headless": True}
    if os.environ.get("CHROME_PATH"):
        launch["executable_path"] = os.environ["CHROME_PATH"]
    with sync_playwright() as p:
        browser = p.chromium.launch(**launch)
        page = browser.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=1.5, locale="ko-KR")
        page.route("**/text.pollinations.ai/**", lambda route: route.abort())
        page.goto(BASE)
        page.wait_for_selector(".x-top")
        page.wait_for_timeout(600)

        shot(page, "01_공정현황", "공정 현황 — 자동 진행 데모 버튼, 요청 4건의 현재 단계(사람 차례 · AI 진행 중 · 완료)", {"": ".x-page"})
        nav(page, "전체 요청")
        shot(page, "02_전체요청", "전체 요청 — 요청 목록, 누르면 상세로", {"": ".x-page"})
        nav(page, "요청 접수")
        page.fill(".x-intake input", "출장 일비 계산에 반일 규칙 추가")
        page.fill(".x-intake textarea", "반일 출장은 일비를 절반만 주세요. 문의: 정다은 사원 010-9876-5432, daeun.jung@example.com")
        shot(page, "03_요청접수_마스킹", "요청 접수 — 입력하는 동안 개인정보를 가린 'AI에 전달될 내용'과 규칙 등급 표시", {"": ".x-page"})

        open_req(page, "ISSUE-1051")
        shot(page, "04_상세_구현중", "요청 상세 (ISSUE-1051) — 지금 필요한 일 · 단계 표시줄 · 현재 단계(구현 1차) · 확인할 일 · 공정 챗봇",
             {"": ".x-wrap", "_step": ".x-step", "_chat": ".x-chat"})
        for label, name, cap in [
            ("접수", "05_접수", "접수 — 요청 원문의 개인정보(빨강)를 가린 내용(초록)만 AI에 전달"),
            ("AI 분석", "06_AI분석", "AI 분석 — 요구사항 R1~R3 ↔ 수용 기준, 등급(AI 판단 → 규칙 하한 → 최종)"),
            ("설계", "07_설계", "설계 — 시퀀스 다이어그램(화면 → API → 서비스 → 테이블) · ERD(PK/FK · READ/WRITE · 변경 컬럼 이전→이후 · 1:1/1:N) · 파일 지도, 레포 대조"),
            ("테스트 작성", "08_테스트작성", "테스트 작성 — 요구사항별 테스트 케이스(C1~, 사람 추가 P1), 변경 전 코드에서 실패 확인"),
            ("설계 승인", "09_설계승인", "설계 승인 — 사람이 설계와 테스트 목록 확인, PL이 경계 케이스 P1 추가 후 승인"),
            ("구현", "10_구현1차_차단", "구현 1차 — 변경 파일 · diff · AI 터미널(테스트 파일 수정 시도 BLOCK)"),
        ]:
            step(page, label)
            shot(page, name, cap, {"": ".x-step"})
        nxt(page)
        shot(page, "11_테스트1차_실패", "테스트 1차 — pytest 실제 실행: 인수 3/7 → 구현으로 되돌림 (1/3)", {"": ".x-step"})
        nxt(page)
        shot(page, "12_구현2차_자가수정", "구현 2차 — 실패 원인을 받아 스스로 고침 (FIX), 16일째부터 감액", {"": ".x-step"})
        nxt(page)
        shot(page, "13_테스트2차_통과", "테스트 2차 — 인수 7/7 · 기존 회귀 6/6 통과 (사람 추가 P1 포함)", {"": ".x-step"})
        nxt(page)
        shot(page, "14_AI리뷰", "AI 리뷰 — 지적한 코드 줄을 실제 코드에서 확인, 실행기 사실 확인", {"": ".x-step"})
        nxt(page)
        shot(page, "15_배포승인_대기", "배포 승인 — 결과 숫자 · 요청자 답변 초안, 사람이 승인", {"": ".x-step", "_full": ".x-wrap"})
        approve(page)
        shot(page, "16_완료", "배포 승인 완료 — 단계 모두 완료, 실행 로그", {"": ".x-wrap"})

        # 챗봇: 녹화 답변 + 지시서 + 그림
        step(page, "테스트")
        page.locator(".x-tabs button", has_text="1차").click()
        page.wait_for_timeout(200)
        page.fill(".x-box textarea", "반일만 있는 출장도 테스트에 넣어 줘")
        page.locator(".x-box .x-btn", has_text="지시서로").click()
        page.locator(".x-box .x-btn", has_text="그림으로").click()
        page.wait_for_timeout(300)
        shot(page, "17_챗봇_녹화답변_지시서", "공정 챗봇 — 녹화 답변(인용 코드 줄 확인 ✓) · 지시서 초안 · 그림으로", {"": ".x-chat"})

        open_req(page, "ISSUE-1053")
        shot(page, "18_1053_설계승인대기", "ISSUE-1053 설계 승인 대기 — 실제 AI 경계 사례 점검 기록(여러 항목 합계는 못 찾음)",
             {"": ".x-step", "_full": ".x-wrap"})
        step(page, "AI 분석")
        shot(page, "19_1053_등급상향", "ISSUE-1053 AI 분석 — AI 판단 T2 → 규칙 하한(정산 · 결제) T3", {"": ".x-step"})
        step(page, "설계")
        shot(page, "20_1053_설계", "ISSUE-1053 설계 — 정산 시퀀스 · ERD(TB_EXPENSE READ · TB_SETTLEMENT WRITE)", {"": ".x-step"})

        open_req(page, "ISSUE-1054")
        shot(page, "21_1054_사람처리", "ISSUE-1054 — 데이터 삭제 · 권한 변경은 정책상 AI가 고치지 않고 사람 처리 (주민번호 가림)",
             {"": ".x-wrap"})

        nav(page, "측정 결과")
        shot(page, "22_측정결과", "측정 결과 — 인수 · 회귀 · 숨은 테스트, 차단 · 사람 추가 케이스, 실제 사내 실험 요약(수치만)", {"": ".x-page"})

        # 자동 진행 데모: 첫 화면 버튼 → 재생 중 (2배속으로 빨리 감기)
        nav(page, "공정 현황")
        page.locator(".x-hero-btn").click()
        page.locator(".x-demo .x-btn.gray", has_text="1x").click()
        page.wait_for_selector(".x-rerun.ok", timeout=120000)
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "27_자동진행_챗봇지시.png"))
        captions.append(("27_자동진행_챗봇지시.png", "자동 진행 데모 — 설계 승인 단계에서 사람이 공정 챗봇에 지시를 입력 → [지시서로] → 지시서 확인(데모: 자동) → 테스트 작성이 다시 실행되어 P1 케이스가 목록에 들어옴 (설계 승인 기록과 같은 내용)"))
        page.wait_for_function("document.querySelectorAll('.x-diff pre .add.done').length >= 6 && !!document.querySelector('.x-diff pre .add.typing')", timeout=120000, polling=50)
        page.screenshot(path=str(OUT / "28_자동진행_코드스트림.png"))
        captions.append(("28_자동진행_코드스트림.png", "자동 진행 데모 — 구현 1차: 코딩 AI가 쓰는 코드가 한 글자씩 들어오고(커서), 다 쓴 줄은 초록으로 바뀜 · 이어서 테스트 파일 쓰기 시도는 차단"))
        page.wait_for_function("document.querySelector('.x-demo-cap b')?.textContent.includes('구현 2차')", timeout=120000)
        page.wait_for_timeout(2400)
        page.screenshot(path=str(OUT / "24_자동진행_구현2차.png"))
        captions.append(("24_자동진행_구현2차.png", "자동 진행 데모 — 테스트 1차 실패 후 코딩 AI가 바뀐 줄만 다시 씀(2차), 오른쪽 공정 챗봇에는 사람의 질문 '왜 테스트가 실패했어?'와 녹화 답변(인용 줄 allowance.py:20 확인 ✓)이 남아 있음 (아래 재생 막대: 단계별 진행)"))
        page.wait_for_function("document.querySelector('.x-demo-cap b')?.textContent.includes('배포 승인')", timeout=120000)
        page.wait_for_selector(".x-press.on", timeout=20000)
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "25_자동진행_자동승인.png"))
        captions.append(("25_자동진행_자동승인.png", "자동 진행 데모 — 사람 승인 지점에서 멈추고 '데모: 자동 승인'으로 배포 승인 버튼을 누름"))
        page.locator(".x-demo .x-btn.ghost", has_text="끝내기").click()
        page.wait_for_timeout(300)
        open_req(page, "ISSUE-1051")
        step(page, "설계")
        page.locator(".x-erd2").screenshot(path=str(OUT / "26_ERD.png"))
        captions.append(("26_ERD.png", "ERD (ISSUE-1051) — 테이블 카드 · PK/FK · 컬럼 타입 · READ/WRITE, 변경 컬럼(주황) 이전 → 이후, 1:1 · 1:N 직각 관계선"))

        m = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
        m.route("**/text.pollinations.ai/**", lambda route: route.abort())
        m.goto(BASE)
        m.wait_for_selector(".x-top")
        m.locator(".x-req-card", has_text="ISSUE-1051").click()
        m.wait_for_timeout(400)
        overflow = m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        m.screenshot(path=str(OUT / "23_모바일_상세.png"), full_page=False)
        captions.append(("23_모바일_상세.png", f"휴대폰 폭(390px) 요청 상세 — 가로 넘침 {overflow}px"))
        browser.close()

    lines = ["# 서비스 화면 캡처 설명", "",
             "서비스 주소: https://sdgunno1.github.io/ai-dev-agent-final/ (캡처는 같은 빌드를 로컬 미리보기로 실행해 촬영, 외부 AI 호출은 막은 상태)", "",
             "| 파일 | 설명 |", "|---|---|"]
    lines += [f"| {f} | {c} |" for f, c in sorted(captions)]
    (OUT / "설명.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{len(captions)}장 저장 → {OUT}")


if __name__ == "__main__":
    main()
