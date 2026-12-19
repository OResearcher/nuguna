"""대본 AI 의 답 읽기. AI 는 가짜다."""
import json
import unittest

from easyread.study.visuals.film import scripting
from easyread.study.visuals.film.model import Issue


def answers(*texts):
    left, asked = list(texts), []

    def ask(prompt, images=()):
        asked.append(prompt)
        return left.pop(0)
    return {"ask": ask, "scene": "concept/film", "known": [{"id": "c9", "name": "비율", "one": ""}]}, asked


class ScriptingTest(unittest.TestCase):
    def test_write_arranges_and_keeps_known_tools(self):
        raw = {**json.loads(scripting.EXAMPLE), "order": [], "tools": ["formula", "nope"]}
        ctx, asked = answers("못 쓰는 답", "```json\n" + json.dumps(raw) + "\n```")
        s = scripting.write({"brief": {"question": "왜"}}, ctx)
        self.assertEqual((s.order, s.tools, len(asked)), (["area", "factor"], ["formula"], 2))
        self.assertIn("c9: 비율", asked[0])

    def test_write_gives_up_after_two(self):
        ctx, asked = answers("{}", "x")
        with self.assertRaises(RuntimeError):
            scripting.write({}, ctx)
        self.assertEqual(len(asked), 2)

    def test_mend_applies_only_changes(self):
        ctx, _ = answers(scripting.EXAMPLE)
        s = scripting.write({}, ctx)
        change = {"nodes": [{"id": "area", "title": "넓이", "how": "swap", "say": "새 자막", "change": "c", "swap": "w"}],
                  "remove": ["zero"], "close": {"say": "새 답"}}
        ctx, asked = answers(json.dumps(change))
        m = scripting.mend(s, [Issue("tree", "자막을 고치세요", node="area")], ctx)
        self.assertIn("[area] 자막을 고치세요", asked[0])
        self.assertEqual((m.node("area").say, m.node("zero"), m.node("factor").needs), ("새 자막", None, ["area"]))
        self.assertEqual((m.close.say, m.open.say, m.order), ("새 답", s.open.say, ["area", "factor"]))

    def test_mend_keeps_script_on_bad_answer(self):
        for answer in ("모르겠습니다", '{"remove": ["area", "factor"]}'):
            ctx, _ = answers(scripting.EXAMPLE, answer)
            s = scripting.write({}, ctx)
            self.assertIs(scripting.mend(s, [], ctx), s)


if __name__ == "__main__":
    unittest.main()
