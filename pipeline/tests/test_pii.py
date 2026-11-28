from agentflow.pii import mask


def test_masks_phone_email_name(names):
    r = mask("김민수 대리(010-2345-6789, minsu.kim@example.com)", names)
    assert r["masked"] == "[이름1] 대리([전화번호], [이메일])"
    assert [f["type"] for f in r["findings"]] == ["이름", "휴대전화", "이메일"]


def test_masks_resident_number_and_employee_no(names):
    r = mask("사번 E1031, 주민번호 900101-2345678", names)
    assert "[사번]" in r["masked"] and "[주민번호]" in r["masked"]
    assert "900101" not in r["masked"]


def test_same_person_same_label(names):
    r = mask("이서연 요청, 이서연 확인", names)
    assert r["masked"] == "[이름1] 요청, [이름1] 확인"


def test_text_without_pii_unchanged(names):
    assert mask("출장 목록 화면 개선", names)["findings"] == []
