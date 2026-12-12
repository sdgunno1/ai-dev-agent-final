# AI 개발 공정 에이전트 — 기말 최종본

기능 요청(이슈) 한 건을 받아 **요구사항 분석 → 설계 → 인수 테스트(코딩 전) → 코딩 → 검사 → 리뷰 → 사람 승인**까지
역할별 AI · 실행기 · 사람이 나눠 맡아 처리하는 사내 개발 지원 서비스의 프로토타입입니다.

- 서비스 주소: **https://sdgunno1.github.io/ai-dev-agent-final/**
- 중간 발표 버전(참고): https://sdgunno1.github.io/ai-dev-agent-demo/

## 구성

| 폴더 | 내용 |
|---|---|
| `app/` | 웹 서비스 (React + TypeScript + Vite, 서버 없이 브라우저에서 동작하는 정적 사이트) |
| `pipeline/` | 실행 검증 파이프라인 (Python). 샘플 대상 코드에 공정을 실제로 돌려 기록(JSON)을 만든다 |
| `pipeline/sample_target/` | 샘플 대상 시스템: 미니 출장 관리 모듈 + API 연결표(api.py) + 테이블 정의(db/schema.sql) + 기존 회귀 테스트 6건 (가상) |
| `pipeline/sample_data/` | 더미 요청 4건, 가상 인사 디렉터리, 녹화 AI 응답, 사람 승인 입력, 챗봇 녹화 답변, 숨은 평가 테스트, 실제 AI 호출 기록 |
| `pipeline/tests/` | 파이프라인 자체 기능 테스트 18건 |
| `tools/capture_screens.py` | 화면 캡처 (Playwright) |
| `scripts/deploy_gh_pages.sh` | GitHub Pages 배포 |

### 화면

| 메뉴 | 내용 |
|---|---|
| 공정 현황 | **▶ 자동 진행 보기** (ISSUE-1051을 접수부터 완료까지 자동 재생, 약 80초) · 요청별 현재 단계 (사람 차례 · AI 진행 중 · 완료) → 누르면 요청 상세 |
| 요청 접수 | 입력하는 동안 개인정보를 가린 'AI에 전달될 내용'과 규칙 등급 표시 |
| 전체 요청 | 요청 목록 → 요청 상세 |
| 측정 결과 | 인수 · 회귀 · 숨은 테스트, 테스트 수정 차단, 사람 추가 케이스, 실제 사내 실험 요약 |
| (오른쪽 위 v1) | 중간 발표 버전 화면 |

**자동 진행 데모**: 첫 화면 버튼, 오른쪽 위 `▶ 자동 진행`, 또는 주소 끝 `#auto`. 단계가 차례로 켜지고 그림 · AI 터미널 · pytest 결과가 들어오며,
테스트 1차 실패 → 자가 수정 → 2차 통과를 거쳐, 사람 승인 2회(설계 · 배포)는 "데모: 자동 승인"으로 누른다. 일시 정지 · 1x/2x · 처음부터 · 끝내기.

**요청 상세** (중심 화면): 지금 필요한 일 → 단계 표시줄(접수 · AI 분석 · 설계 · 테스트 작성 · 설계 승인 · 구현 · 테스트 · AI 리뷰 · 배포 승인)
→ 단계 화면(그림 먼저: 개인정보 가림 · 요구사항/등급 · 시퀀스 다이어그램 · ERD(PK/FK · 변경 컬럼 이전→이후 · 1:1/1:N) · 테스트 케이스 · diff · AI 터미널 · pytest 결과 · 인용 코드 확인)
→ 확인할 일 · 테스트 목록 · 실행 로그, 오른쪽 **공정 챗봇**(녹화 답변 + 실제 AI, 인용 코드 줄 확인, 지시서 초안, 그림으로).

AI 단계 응답은 **녹화**(미리 기록한 응답)이고, 테스트 실행 · 변경 내용 · 권한 차단 · 숨은 테스트는 실제 실행 결과입니다.
챗봇 질문과 설계 승인 화면의 경계 사례 점검은 Pollinations 무료 공개 API(`openai-fast`, 키 · 가입 없음)를 브라우저에서 직접 부릅니다.
이 이름이 가리키는 실제 모델은 업체가 정합니다. 11월 기록 당시에는 GPT-OSS 20B로 안내되었지만, 2026-12-12에 업체 모델 목록을 확인했을 때는 다른 모델(GPT-6 Luna)로 바뀌어 있었습니다. 사내 도입 시 모델을 고정해야 하는 이유입니다.
이 API는 localhost 출처를 막기 때문에 로컬 실행에서는 챗봇이 "AI 호출 실패"로 표시되고, 게시 주소에서 동작합니다. 저장소 어디에도 API 키는 없습니다.

## 실행 방법

### 1) 웹 서비스

```bash
cd app
npm ci
npm run dev                 # 개발 서버 → http://localhost:5173/ai-dev-agent-final/
npm run build               # dist/ 생성
npx vite preview --port 4791  # 빌드 결과 미리보기 → http://127.0.0.1:4791/ai-dev-agent-final/
```

### 2) 실행 검증 파이프라인 (선택 — 웹 화면의 기록을 다시 만들 때)

Python 3.11 이상.

```bash
python -m venv .venv
.venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cd pipeline
python -m pytest              # 파이프라인 자체 테스트 18건
python -m agentflow.export    # 샘플 이슈 4건을 실제로 실행 → app/src/recorded/runs.json
python -m agentflow.selftest  # 자체 테스트 결과 → app/src/recorded/selftest.json
```

- AI 단계 응답은 기본값이 **데모 응답(사전 작성 시나리오)** 이라 키 없이 항상 같은 결과가 나옵니다.
  테스트 실행 · 변경 내용(diff) · 권한 차단 · 숨은 평가는 매번 실제로 실행됩니다.
- OpenAI 호환 API를 쓰려면 `AGENTFLOW_LLM_BASE_URL`, `AGENTFLOW_LLM_MODEL`, (필요하면) `AGENTFLOW_LLM_API_KEY` 환경변수를 지정합니다. 키는 코드에 적지 않습니다.
- `python -m agentflow.testplan_review ISSUE-1053`: 실제 AI에게 인수 테스트 목록이 놓친 경계 사례를 묻고 `sample_data/live_ai/`에 기록합니다 (무료 한도: 30초에 1회).

## 배포 (GitHub Pages)

`app/vite.config.ts`의 `base`가 `/ai-dev-agent-final/`입니다. 저장소 이름을 바꾸면 이 값도 바꿉니다.

```bash
bash scripts/deploy_gh_pages.sh   # app 빌드 → dist 를 gh-pages 브랜치에 push
```

GitHub 저장소 설정 → Pages → Branch: `gh-pages` / `(root)`. 반영까지 1~2분.

## 데이터

모든 이슈 · 인물 · 조직 · 코드는 가상 데이터입니다. 이름 · 전화번호 · 이메일 · 사번 · 주민번호는 마스킹 시연용 더미 값입니다.
