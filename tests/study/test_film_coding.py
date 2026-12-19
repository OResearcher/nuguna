"""장면 코드를 쓰는 AI 와의 주고받기(visuals/film/coding.py). AI 는 가짜다."""
import unittest
from pathlib import Path

from easyread.study.visuals import manim
from easyread.study.visuals.film import coding
from easyread.study.visuals.film.model import Issue, Script
from tests.study.test_visuals_manim import CODE, CODE2

EDIT = "고쳤습니다.\n<<<<\n{}\n====\n{}\n>>>>"
SCRIPT = Script.from_json({"question": "왜 63% 인가", "answer": "남은 만큼만 채워서", "order": ["b", "a"],
                           "nodes": [{"id": "a", "title": "남은 만큼", "say": "남은 것만 채워요", "change": "토막이 준다"},
                                     {"id": "b", "title": "점 하나", "say": "점을 봐요", "change": "점이 오른다"}]})


class Ask:
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []

    def __call__(self, prompt, images=()):
        self.calls.append((prompt, list(images)))
        return self.answers.pop(0)


class CodingTest(unittest.TestCase):
    def test_write_lists_chapters_and_asks_once_more(self):
        ask = Ask("못 하겠습니다", f"```python\n{CODE}```")
        self.assertEqual(coding.write(SCRIPT, {"ask": ask}), CODE.strip())
        prompt = ask.calls[0][0]
        at = [prompt.index(line) for line in ('1. "물음" — 왜 63% 인가', '2. "점 하나" — 점을 봐요 — 점이 오른다',
                                              '3. "남은 만큼" — 남은 것만 채워요 — 토막이 준다', '4. "답" — 남은 만큼만 채워서')]
        self.assertEqual(at, sorted(at))
        with self.assertRaises(RuntimeError):
            coding.write(SCRIPT, {"ask": Ask("?", "class Lesson(Film):\n" + "#" * manim.MAX_CODE)})

    def test_mend_takes_edits_and_rejects_the_rest(self):
        fixed = coding.mend(CODE, 'lesson.py", line 3: boom', {"ask": Ask(EDIT.format("self.wait(1)", "self.wait(3)"))})
        self.assertIn("self.wait(3)", fixed)
        self.assertIsNone(coding.mend(CODE, "boom", {"ask": Ask("모르겠습니다")}))

    def test_apply_edits(self):
        code = "class Lesson(Film):\n    def construct(self):\n        a = 1\n        self.wait(1)\n        self.wait(1)\n"
        got = coding.apply(code, EDIT.format("  3|         a = 1", "        a = 2\n        b = 3"))
        self.assertIn("        a = 2\n        b = 3\n        self.wait(1)", got)
        self.assertIn("        a = 5\n", coding.apply(code, EDIT.format("a = 1", "a = 5")))  # 들여쓰기를 빠뜨린 답
        self.assertNotIn("a = 1", coding.apply(code, EDIT.format("        a = 1", "")))
        for lost in ("        self.wait(1)", "        없는 줄"):  # 두 곳이거나 없으면 손대지 않는다
            self.assertIsNone(coding.apply(code, EDIT.format(lost, "x")))
        self.assertIsNone(coding.apply(code, "OK"))

    def test_review_needs_a_picture_or_an_issue(self):
        blind = {"see": lambda p: None, "ask": Ask()}
        self.assertIsNone(coding.review(CODE, SCRIPT, [], Path("s.png"), blind))
        self.assertEqual(blind["ask"].calls, [])
        ask = Ask("OK")
        self.assertIsNone(coding.review(CODE, SCRIPT, [Issue("layout", "글자가 겹칩니다", beat=2)], None, {"ask": ask}))
        self.assertIn("글자가 겹칩니다", ask.calls[0][0])
        ask = Ask(CODE2)
        see = {"see": lambda p: ("첨부한 그림을 보세요.", [p]), "ask": ask}
        self.assertEqual(coding.review(CODE, SCRIPT, [], Path("s.png"), see), CODE2.strip())
        self.assertEqual(ask.calls[0][1], [Path("s.png")])


if __name__ == "__main__":
    unittest.main()
