"""AI 호출 어댑터.

- DemoLLM (기본): 키 없이 동작. sample_data/demo_script/<이슈>/ 에 미리 작성한 시나리오 응답을 돌려준다.
  화면을 언제든 똑같이 재현하기 위한 모드이며, 테스트 실행 · diff · 권한 차단 · 숨은 평가는 실제로 실행된다.
- OpenAICompatibleLLM (선택): OpenAI 호환 /chat/completions 주소를 환경변수로 받는다.
  예) AGENTFLOW_LLM_BASE_URL=https://text.pollinations.ai/openai  AGENTFLOW_LLM_MODEL=openai-fast
  API 키가 필요한 서비스라면 AGENTFLOW_LLM_API_KEY 에 넣는다(코드 · 저장소에 키를 적지 않는다).
"""
import json
import os
import urllib.request
from pathlib import Path


class DemoLLM:
    name = "데모 응답 (사전 작성 시나리오)"

    def __init__(self, script_root: Path):
        self.script_root = script_root

    def ask(self, task: str, ctx: dict) -> dict:
        base = self.script_root / ctx["issue_id"]
        script = json.loads((base / "script.json").read_text(encoding="utf-8"))
        if task in ("analysis", "design", "review"):
            return script[task]
        if task == "tests":
            meta = script["tests"]
            content = (base / "tests" / Path(meta["file"]).name).read_text(encoding="utf-8")
            return {"files": {meta["file"]: content}, "cases": meta["cases"]}
        if task == "coding":
            n = ctx["attempt"]
            attempts = script["coding_attempts"]
            if n > len(attempts):
                return {"note": "새 수정안 없음", "files": {}}
            meta = attempts[n - 1]
            files = {p: (base / f"attempt{n}" / p).read_text(encoding="utf-8") for p in meta["files"]}
            return {"note": meta["note"], "files": files}
        if task == "answer":
            return {"answer": script.get("answer", "")}
        raise ValueError(task)


PROMPTS = {
    "analysis": "이슈를 요구사항으로 나눠라. 각 요구사항은 id(R1..), text, ac(관련 수용 기준 id 목록). "
                "risk는 낮음/보통/높음, risk_reason, 가정한 내용은 questions에. "
                'JSON: {"summary":"","requirements":[{"id":"R1","text":"","ac":["AC-1"]}],"risk":"","risk_reason":"","questions":[]}',
    "design": "요구사항별로 바꿀 파일과 변경 내용을 써라. 모든 요구사항이 covers에 한 번 이상 나와야 한다. "
              'JSON: {"approach":"","changes":[{"file":"","change":"","covers":["R1"]}],"out_of_scope":[]}',
    "tests": "코딩 전에 pytest 인수 테스트를 tests/acceptance/ 아래 한 파일로 써라. 각 테스트 위에 # covers: R1 주석. "
             'JSON: {"files":{"tests/acceptance/test_x.py":"..."},"cases":[{"name":"","covers":["R1"],"desc":""}]}',
    "coding": "trip_app/ 아래 파일만 바꿔라(테스트는 읽기 전용). 파일 전체 내용을 써라. "
              'JSON: {"note":"","files":{"trip_app/x.py":"..."}}',
    "review": "변경 diff만 보고 결함을 지적하라. 지적마다 근거 코드를 그대로 인용(quote). "
              'JSON: {"verdict":"approve|changes","findings":[{"severity":"","text":"","quote":""}]}',
    "answer": '요청자에게 보낼 한국어 답변 3문장. JSON: {"answer":""}',
}


class OpenAICompatibleLLM:
    def __init__(self):
        self.base_url = os.environ["AGENTFLOW_LLM_BASE_URL"].rstrip("/")
        self.model = os.environ.get("AGENTFLOW_LLM_MODEL", "openai-fast")
        self.name = f"OpenAI 호환 API ({self.model})"

    def ask(self, task: str, ctx: dict) -> dict:
        url = self.base_url if self.base_url.endswith("/chat/completions") or self.base_url.endswith("/openai") \
            else self.base_url + "/chat/completions"
        body = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": "너는 사내 'AI 개발 공정 에이전트'의 한 역할이다. 한국어로, JSON 객체 하나만 출력한다."},
                {"role": "user", "content": PROMPTS[task] + "\n\n[입력]\n" + json.dumps(ctx, ensure_ascii=False)[:24000]},
            ],
        }
        headers = {"Content-Type": "application/json"}
        key = os.environ.get("AGENTFLOW_LLM_API_KEY")
        if key:
            headers["Authorization"] = f"Bearer {key}"
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers)
        with urllib.request.urlopen(req, timeout=120) as res:
            content = json.loads(res.read())["choices"][0]["message"]["content"]
        start, end = content.find("{"), content.rfind("}")
        return json.loads(content[start:end + 1])


def get_llm(script_root: Path):
    if os.environ.get("AGENTFLOW_LLM_BASE_URL"):
        return OpenAICompatibleLLM()
    return DemoLLM(script_root)
