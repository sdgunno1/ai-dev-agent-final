"""접수 단계 개인정보 마스킹 (규칙 + 인사 디렉터리 대조)."""
import re

PATTERNS = [
    ("주민등록번호", re.compile(r"\b\d{6}-[1-4]\d{6}\b"), "[주민번호]"),
    ("휴대전화", re.compile(r"\b01[016789]-?\d{3,4}-?\d{4}\b"), "[전화번호]"),
    ("이메일", re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "[이메일]"),
    ("사번", re.compile(r"\bE\d{4}\b"), "[사번]"),
]


def mask(text: str, directory_names: list[str]) -> dict:
    """text의 개인정보를 가린 결과와 찾은 항목 목록을 돌려준다.

    이름은 인사 디렉터리(가상) 목록과 대조해 [이름1], [이름2] … 로 바꾼다(같은 사람은 같은 번호).
    """
    findings = []
    spans = []
    for kind, pattern, label in PATTERNS:
        for m in pattern.finditer(text):
            spans.append((m.start(), m.end(), kind, label))
    name_no: dict[str, int] = {}
    for name in sorted(directory_names, key=len, reverse=True):
        for m in re.finditer(re.escape(name), text):
            if any(s <= m.start() < e for s, e, *_ in spans):
                continue
            no = name_no.setdefault(name, len(name_no) + 1)
            spans.append((m.start(), m.end(), "이름", f"[이름{no}]"))
    spans.sort()
    out, pos = [], 0
    for start, end, kind, label in spans:
        if start < pos:
            continue
        out.append(text[pos:start])
        out.append(label)
        findings.append({"type": kind, "original": text[start:end], "replacement": label})
        pos = end
    out.append(text[pos:])
    return {"masked": "".join(out), "findings": findings}
