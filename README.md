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
| `pipeline/sample_target/` | 샘플 대상 시스템: 미니 출장 관리 모듈 + 기존 회귀 테스트 6건 (가상) |
| `pipeline/sample_data/` | 더미 이슈 4건, 가상 인사 디렉터리, 데모 응답, 숨은 평가 테스트, 실제 AI 호출 기록 |
| `pipeline/tests/` | 파이프라인 자체 기능 테스트 16건 |
| `tools/capture_screens.py` | 화면 캡처 (Playwright) |
| `scripts/deploy_gh_pages.sh` | GitHub Pages 배포 |

### 메뉴

| 메뉴 | 내용 | AI |
|---|---|---|
| 서비스 시연 | 이슈 입력 → AI 처리 흐름도 → 결과 대시보드 (중간 발표 기능) | 실제 AI (설계 · 코드 · 리뷰 · 질문 답변) |
| 검증 리포트 | 수용 기준 대조 · 확인 사다리 · AI 리뷰 · API 재생 · 회귀 | — |
| **실행 검증 (기말)** | 샘플 출장 모듈에 실제로 돌린 공정 기록 재생: 개인정보 마스킹, 요구사항 자기 점검, 코딩 전 인수 테스트, 코딩 AI의 테스트 수정 차단, 검사 실패 → 되돌림(최대 3회), 리뷰 사실 확인, 사람 승인 | 테스트 목록 점검은 실제 AI |
| **측정 결과 (기말)** | 인수 · 회귀 · 숨은 테스트, 왕복 횟수, 차단 건수, 실제 사내 실험 요약, 파이프라인 자체 테스트 | — |
| AI 모델 | AI · 실행기 · 사람의 역할, 모델 후보, 신뢰 장치 | — |

실제 AI는 Pollinations 무료 공개 API(GPT-OSS 20B, API 키 · 가입 없음)를 브라우저에서 직접 부릅니다.
이 API는 localhost 출처를 막기 때문에 로컬 실행에서는 시뮬레이션으로 진행되고, 게시 주소에서 실제 AI가 동작합니다.
저장소 어디에도 API 키는 없습니다.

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
python -m pytest              # 파이프라인 자체 테스트 16건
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
