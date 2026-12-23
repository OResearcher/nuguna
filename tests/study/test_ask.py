"""문제집에서 "AI에게 질문"할 때 함께 보내는 것."""
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from easyread.chat import answer_styles, chat_store
from easyread.library.store import Workspace
from easyread.study import ask, files, pictures
from tests.study import sample

SEES = {"engine": "claude", "claude": {}}
ATTACHES = {"engine": "openai", "openai": {"vision": True}}
BLIND = {"engine": "openai", "openai": {"vision": False}}


class AskTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.ws = Workspace(sample.make(Path(cls.tmp.name)))

    def build(self, text="왜 이래요?", study=None, ecfg=SEES, style="standard", before=(), **more):
        study = {"problem": "p012-01"} if study is None else study
        talk = [*before, {"role": "user", "content": text}]
        return ask.build(self.ws, ask.where(self.ws, study), talk, answer_styles.text(style, {"target": "ko"}, "study"), ecfg, **more)

    def test_only_the_problem_goes_and_not_the_paper_rules(self):
        prompt, images = self.build()
        self.assertIn(files.problem(self.ws, "p012-01")["text"][:6], prompt)
        for other in ("논문", "#tab:3", "지금까지 들여온 본문", "질문에 나온 듯한 다른 문제", "# 책 "):
            self.assertNotIn(other, prompt)
        self.assertNotRegex(prompt.split("# 지금 보는 문제")[0], "[\u4e00-\u9fff]")
        self.assertEqual([p.name for p in images], ["p012-01.jpg"])
        self.assertIn("이 문제만 다시 읽기", prompt)

    def test_each_style_reaches_the_prompt(self):
        for style, text in answer_styles.PROMPTS["study"].items():
            self.assertIn(text.strip(), self.build(style=style)[0])

    def test_pictures_follow_what_the_model_can_do(self):
        prompt, images = self.build(ecfg=BLIND)
        self.assertEqual(images, [])
        self.assertNotIn("붙인 그림", prompt)
        self.assertIn("몇 쪽이 필요한지", prompt)
        prompt, images = self.build(seen=True)
        self.assertEqual(images, [])
        self.assertIn("p012-01.jpg", prompt)
        self.assertEqual(len(self.build(ecfg=ATTACHES, seen=True)[1]), 1)  # 앞 그림을 기억하지 못하는 모델
        with mock.patch.object(pictures, "problem_image", side_effect=OSError("열 수 없음")), mock.patch.object(ask.log, "exception"):
            self.assertEqual(self.build()[1], [])

    def test_the_step_on_screen(self):
        source = files and ask.boards.load(self.ws, "p012-01")["source"]
        prompt = self.build(study={"problem": "p012-01", "step": "tau", "values": {"L": 300}, "picked": "반대로 짧아져요"}, tools=True)[0]
        self.assertIn("2번째 「시정수는 코일 나누기 저항이에요」", prompt)
        self.assertIn(source[source.index("=== tau"):source.index("=== solve")].strip(), prompt)
        self.assertNotIn(source[source.index("=== solve"):].splitlines()[2], prompt)
        for part in ('"L": 300', "반대로 짧아져요", "# 해설 고치기"):
            self.assertIn(part, prompt)
        self.assertIn("고칠 수 없습니다", self.build()[0])
        self.assertNotIn("지금 보는 단계", self.build(study={"problem": "p012-01", "step": "nowhere"})[0])
        self.assertIn("아직 해설이 없습니다", self.build(study={"problem": "p012-02"}, tools=True)[0])

    def named(self, text, pid="p012-01"):
        return [(p["id"], sure) for p, sure in ask.others(self.ws, files.problem(self.ws, pid), text)]

    def test_other_problems_in_the_question(self):
        self.assertEqual(self.named("2번 문제랑 뭐가 달라?"), [("p012-02", True)])
        self.assertEqual(self.named("12쪽 3번이랑 비교해 줘"), [("p012-03", True)])
        self.assertEqual(self.named("다음 문제도 같은 방식이야?"), [("p012-02", True)])
        self.assertEqual(self.named("앞 문제랑 이어져?", "p012-03"), [("p012-02", True)])
        self.assertEqual(self.named("第2题怎么做"), [("p012-02", False)])
        self.assertEqual(self.named("how is problem 2 different"), [("p012-02", True)])
        self.assertEqual(self.named("2번은 왜 안 돼?"), [("p012-02", False)])  # 보기 번호일 수도 있다
        for text in ("보기 2번은 왜 틀려?", "2번 보기는?", "1번 문제 다시", "두 번째 줄이 왜 이래?", "2번째 줄은?", "전류가 3 A 면?", "99번 문제"):
            self.assertEqual(self.named(text), [], text)

    def test_a_page_goes_only_when_the_question_needs_the_book(self):
        def pages(text, named=()):
            return ask.pages(self.ws, files.problem(self.ws, "p012-01"), text, list(named))
        self.assertEqual([pages("책에는 뭐라고 나와?"), pages("이 쪽 전체를 정리해 줘"), pages("13쪽 풀이 봐 줘")], [[12], [12], [13]])
        self.assertEqual([pages("왜 짧아져요?"), pages("500쪽은?"), pages("정책이 뭐야?")], [[], [], []])
        prompt = self.build("책에는 뭐라고 나와?")[0]
        self.assertIn("책 12쪽", prompt)

    def test_a_scanned_page_goes_as_a_picture(self):
        with mock.patch.object(pictures, "page_text", return_value=""):
            prompt, images = self.build("책에는 뭐라고 나와?")
            self.assertEqual([p.name for p in images], ["p012-01.jpg", "page-012.jpg"])
            self.assertIn("책 12쪽 전체", prompt)
            self.assertIn("글자를 뽑지 못했습니다", self.build("책에는 뭐라고 나와?", ecfg=BLIND)[0])

    def test_without_a_problem_the_list_of_problems_goes(self):
        prompt, images = ask.build(self.ws, None, [{"role": "user", "content": "시정수 문제 어디 있어?"}], "짧게", SEES)
        self.assertEqual(images, [])
        self.assertIn("12쪽 1번", prompt)
        self.assertNotIn("# 지금 보는 문제", prompt)

    def test_where_checks_the_request(self):
        for bad in (None, "p012-01", {}, {"problem": "p999-01"}, {"problem": 3}, {"problem": "../x"}):
            self.assertIsNone(ask.where(self.ws, bad), bad)
        got = ask.where(self.ws, {"problem": "p012-01", "step": 3, "values": {"a": True, "b": "x", "c": 1.23456789}, "picked": "가\n나" + "x" * 200})
        self.assertEqual(got["values"], {"c": 1.234568})
        self.assertNotIn("step", got)
        self.assertEqual((got["picked"][:3], len(got["picked"])), ("가 나", 120))
        self.assertEqual(ask.anchored(self.ws, [{"anchor": "p1-2"}, {"anchor": "study/p/p012-01/tau"}]), {"problem": "p012-01", "step": "tau"})
        self.assertIsNone(ask.anchored(self.ws, [{"anchor": "study/p/p999-01/tau"}]))


if __name__ == "__main__":
    unittest.main()
