"""작업 공간과 역할별 쓰기 권한 (역할 분리).

- 테스트 작성 역할: tests/acceptance/ 에만 쓸 수 있다.
- 코딩 역할: trip_app/ 에만 쓸 수 있다. 테스트는 읽기만 가능 → 테스트를 고쳐서 통과시키는 일을 막는다.
- 리뷰 역할: 아무 것도 쓸 수 없다.
"""
import hashlib
import shutil
from pathlib import Path

ROLE_WRITE = {
    "test_writer": ("tests/acceptance/",),
    "coder": ("trip_app/",),
    "reviewer": (),
}

ROLE_LABEL = {
    "test_writer": "테스트 작성 AI",
    "coder": "코딩 AI",
    "reviewer": "리뷰 AI",
}


class Workspace:
    def __init__(self, source: Path, root: Path):
        if root.exists():
            shutil.rmtree(root)
        shutil.copytree(source, root, ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache"))
        self.root = root

    def _norm(self, rel: str) -> str:
        rel = rel.replace("\\", "/").lstrip("./")
        if ".." in rel.split("/") or rel.startswith("/"):
            raise ValueError(f"잘못된 경로: {rel}")
        return rel

    def can_write(self, role: str, rel: str) -> bool:
        rel = self._norm(rel)
        return any(rel.startswith(p) for p in ROLE_WRITE[role])

    def write(self, role: str, rel: str, content: str) -> dict:
        """권한이 있으면 쓰고, 없으면 쓰지 않고 차단 기록을 돌려준다."""
        rel = self._norm(rel)
        if not self.can_write(role, rel):
            allowed = ", ".join(ROLE_WRITE[role]) or "없음"
            return {"path": rel, "allowed": False,
                    "reason": f"{ROLE_LABEL[role]}는 {rel} 에 쓸 수 없음 (쓰기 허용: {allowed})"}
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8", newline="\n")
        return {"path": rel, "allowed": True, "reason": ""}

    def read(self, rel: str) -> str:
        path = self.root / self._norm(rel)
        return path.read_text(encoding="utf-8") if path.exists() else ""

    def digest(self, prefix: str) -> str:
        h = hashlib.sha256()
        for p in sorted((self.root / prefix).rglob("*.py")):
            h.update(p.relative_to(self.root).as_posix().encode())
            h.update(p.read_bytes())
        return h.hexdigest()[:12]
