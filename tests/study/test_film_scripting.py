"""대본 AI 의 답 읽기. AI 는 가짜다."""
import json

import pytest

from easyread.study.visuals.film import scripting
from easyread.study.visuals.film.model import Issue


def answers(*texts):
    left, asked = list(texts), []

    def ask(prompt, images=()):
        asked.append(prompt)
        return left.pop(0)
    return {"ask": ask, "scene": "concept/film", "known": [{"id": "c9", "name": "비율", "one": ""}]}, asked


def test_write_arranges_and_keeps_known_tools():
    raw = {**json.loads(scripting.EXAMPLE), "order": [], "tools": ["formula", "nope"]}
    ctx, asked = answers("못 쓰는 답", "```json\n" + json.dumps(raw) + "\n```")
    s = scripting.write({"brief": {"question": "왜"}}, ctx)
    assert s.order == ["area", "factor"] and s.tools == ["formula"]
    assert len(asked) == 2 and "c9: 비율" in asked[0]


def test_write_gives_up_after_two():
    ctx, asked = answers("{}", "x")
    with pytest.raises(RuntimeError):
        scripting.write({}, ctx)
    assert len(asked) == 2


def test_mend_applies_only_changes():
    ctx, _ = answers(scripting.EXAMPLE)
    s = scripting.write({}, ctx)
    change = {"nodes": [{"id": "area", "title": "넓이", "how": "swap", "say": "새 자막", "change": "c", "swap": "w"}],
              "remove": ["zero"], "close": {"say": "새 답"}}
    ctx, asked = answers(json.dumps(change))
    m = scripting.mend(s, [Issue("tree", "자막을 고치세요", node="area")], ctx)
    assert "[area] 자막을 고치세요" in asked[0]
    assert m.node("area").say == "새 자막" and m.node("zero") is None and m.node("factor").needs == ["area"]
    assert m.close.say == "새 답" and m.open.say == s.open.say and m.order == ["area", "factor"]


@pytest.mark.parametrize("answer", ["모르겠습니다", '{"remove": ["area", "factor"]}'])
def test_mend_keeps_script_on_bad_answer(answer):
    ctx, _ = answers(scripting.EXAMPLE, answer)
    s = scripting.write({}, ctx)
    assert scripting.mend(s, [], ctx) is s
