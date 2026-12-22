import json
import shutil
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

from easyread.engines import engines
from easyread.library.store import Workspace
from easyread.study import generate, pictures
from tests.study import sample

FIX = Path(__file__).resolve().parent / "fixtures"
BY = {"model": "Claude Sonnet", "engine": "claude", "effort": "low"}


def fixture(name):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def cfg(engine="claude", **extra):
    return {"engine": engine, "claude": {}, "codex": {}, "openai": {"vision": False}, **extra}


class Run:
    """engines.run 대역: 부른 내용을 모으고 준비한 답을 차례로 돌려준다."""

    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []

    def __call__(self, ecfg, prompt, cwd, images=None, cancel=None, meter=None):
        self.calls.append({"cfg": ecfg, "prompt": prompt, "cwd": cwd, "images": images, "meter": meter})
        a = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        if isinstance(a, Exception):
            raise a
        return a if isinstance(a, str) else json.dumps(a, ensure_ascii=False)


TEMPLATE = None


def setUpModule():  # 예제 문서(진짜 PDF)는 한 번만 만들고 시험마다 복사한다
    global TEMPLATE, _tmp
    _tmp = tempfile.TemporaryDirectory()
    TEMPLATE = sample.make(Path(_tmp.name), with_study=False)


def tearDownModule():
    _tmp.cleanup()


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name) / TEMPLATE.name
        shutil.copytree(TEMPLATE, root)
        self.ws = Workspace(root)
        self.saved = {}

    def patch_files(self, **fn):
        for name in ("topics", "save_page", "problem", "concepts", "save_lesson", "set_ai_answer", "load_state", "load_lesson"):
            default = {"topics": [], "concepts": {}}.get(name)
            p = mock.patch.object(generate.files, name, create=True, **({"side_effect": fn[name]} if name in fn else {"return_value": default}))
            self.addCleanup(p.stop)
            self.saved[name] = p.start()

    def run_engine(self, *answers):
        run = Run(*answers)
        p = mock.patch.object(generate.engines, "run", run)
        self.addCleanup(p.stop)
        p.start()
        return run


class ScanTest(Base):
    def setUp(self):
        super().setUp()
        self.patch_files()
        (self.ws.root / "extract").mkdir(exist_ok=True)
        (self.ws.root / "extract" / "page-012.txt").write_text("1. 저항 50 Ω과 코일", encoding="utf-8")

    def scan(self, ecfg, *answers):
        run = self.run_engine(*(answers or (fixture("model-scan.json"),)))
        generate.scan_page(self.ws, 12, ecfg, BY, threading.Event(), "meter")
        return run

    def test_claude_mode_puts_relative_path_in_prompt_and_no_images(self):
        run = self.scan(cfg("claude"))
        self.assertEqual(len(run.calls), 1)
        c = run.calls[0]
        self.assertIn("extract/page-012.jpg", c["prompt"])
        self.assertEqual(c["images"], [])
        self.assertEqual(c["cwd"], self.ws.root)
        self.assertEqual(c["meter"], "meter")
        self.assertTrue((self.ws.root / "extract" / "page-012.jpg").is_file())

    def test_attached_mode_sends_the_page_image(self):
        run = self.scan(cfg("codex"))
        c = run.calls[0]
        self.assertEqual(c["images"], [self.ws.root / "extract" / "page-012.jpg"])
        self.assertNotIn("extract/page-012.jpg", c["prompt"])
        self.assertIn("첨부한 그림", c["prompt"])

    def test_text_mode_puts_page_text_in_prompt(self):
        c = self.scan(cfg("none")).calls[0]
        self.assertEqual(c["images"], [])
        self.assertIn("1. 저항 50 Ω과 코일", c["prompt"])

    def test_openai_turns_vision_on_for_this_call_only(self):
        ecfg = cfg("openai")
        c = self.scan(ecfg).calls[0]
        self.assertIs(c["cfg"]["openai"]["vision"], True)
        self.assertEqual(len(c["images"]), 1)
        self.assertIs(ecfg["openai"]["vision"], False)

    def test_saves_normalized_problems(self):
        self.scan(cfg())
        args = self.saved["save_page"].call_args.args
        self.assertEqual(args[1], 12)
        self.assertEqual([p["id"] for p in args[2]], ["p012-01", "p012-02", "p012-03"])
        self.assertEqual(args[3], BY)

    def test_known_topics_go_into_prompt(self):
        self.saved["topics"].return_value = ["시정수"]
        self.assertIn("시정수", self.scan(cfg()).calls[0]["prompt"])

    def test_chars_snap_problem_boxes(self):
        chars = [["가", 0.10 + i * 0.01, 0.12, 0.11 + i * 0.01, 0.14] for i in range(6)]
        (self.ws.root / "extract" / "page-012.chars.json").write_text(json.dumps(chars), encoding="utf-8")
        self.scan(cfg())
        self.assertEqual(self.saved["save_page"].call_args.args[2][0]["boxes"], [[0.094, 0.114, 0.166, 0.146]])

    def test_broken_json_is_retried_once_with_same_prompt(self):
        run = self.scan(cfg(), "여기 {깨진", fixture("model-scan.json"))
        self.assertEqual(len(run.calls), 2)
        self.assertEqual(run.calls[0]["prompt"], run.calls[1]["prompt"])
        self.saved["save_page"].assert_called_once()

    def test_broken_twice_raises_and_saves_nothing(self):
        run = self.run_engine("{깨진 json")
        with self.assertRaises(engines.EngineError):
            generate.scan_page(self.ws, 12, cfg(), BY, threading.Event())
        self.assertEqual(len(run.calls), 2)
        self.saved["save_page"].assert_not_called()

    def test_engine_error_is_not_retried(self):
        run = self.run_engine(engines.EngineError("boom"))
        with self.assertRaises(engines.EngineError):
            generate.scan_page(self.ws, 12, cfg(), BY, threading.Event())
        self.assertEqual(len(run.calls), 1)

    def test_empty_page_is_saved_as_empty(self):
        self.scan(cfg(), {"problems": []})
        self.assertEqual(self.saved["save_page"].call_args.args[2], [])


class ChatContextTest(Base):
    def setUp(self):
        super().setUp()
        self.board = sample.board("p012-01")
        self.patch_files(problem=lambda ws, pid: fixture("page-012.json")["problems"][0] if pid == "p012-01" else None)
        p = mock.patch.object(generate.boards, "load", lambda ws, pid: self.board)
        self.addCleanup(p.stop)
        p.start()

    def context(self, tools=False, **where):
        return generate.chat_context(self.ws, generate.chat_study(self.ws, {"problem": "p012-01", **where}), tools)

    def test_the_problem_and_the_step_on_screen_go_into_the_prompt(self):
        prompt = self.context(step="tau", values={"L": 300}, picked="반대로 짧아져요")
        self.assertIn(fixture("page-012.json")["problems"][0]["text"][:4], prompt)
        source = self.board["source"]
        self.assertIn("2번째 「시정수는 코일 나누기 저항이에요」", prompt)
        self.assertIn(source[source.index("=== tau"):source.index("=== solve")].strip(), prompt)
        self.assertIn(source.splitlines()[1], prompt)  # 모두가 쓰는 정의
        self.assertNotIn(source[source.index("=== solve"):].splitlines()[2], prompt)
        self.assertIn('"L": 300', prompt)
        self.assertIn("반대로 짧아져요", prompt)

    def test_unknown_step_or_no_lesson_still_answers(self):
        self.assertNotIn("지금 보는 단계", self.context(step="nowhere"))
        self.board = None
        self.assertIn("아직 해설이 없습니다", self.context(tools=True))

    def test_editing_is_offered_only_with_the_tools(self):
        self.assertIn("# 해설 고치기", self.context(tools=True))
        self.assertIn("고칠 수 없습니다", self.context())

    def test_bad_input_adds_nothing(self):
        for bad in (None, "p012-01", {}, {"problem": "p999-01"}, {"problem": 3}, {"problem": "../x"}):
            self.assertIsNone(generate.chat_study(self.ws, bad), bad)
        got = generate.chat_study(self.ws, {"problem": "p012-01", "step": 3, "values": {"a": True, "b": "x", "c": 1.23456789}, "picked": "가\n나" + "x" * 200})
        self.assertEqual(got["values"], {"c": 1.234568})
        self.assertNotIn("step", got)
        self.assertEqual((got["picked"][:3], len(got["picked"])), ("가 나", 120))


class PicturesTest(Base):
    def test_problem_image_covers_boxes_with_margin(self):
        problem = fixture("page-012.json")["problems"][0]
        path, box = pictures.problem_image(self.ws, problem)
        want = pictures.wrap_box(problem["boxes"])
        for got, w in zip(box, want):
            self.assertAlmostEqual(got, w, delta=0.002)
        with Image.open(path) as im:
            W, H = im.size
        # 쪽은 3배(A4 약 1.5배 → 약 1.9~3배) 렌더링이므로 자른 크기가 상자 비율과 맞는지만 본다
        self.assertAlmostEqual(W / H, ((box[2] - box[0]) * sample.W) / ((box[3] - box[1]) * sample.H), delta=0.02)

    def test_wrap_box_clamps(self):
        self.assertEqual(pictures.wrap_box([[0.0, 0.01, 0.5, 0.2], [0.4, 0.3, 0.99, 0.5]]), [0.0, 0.0, 1.0, 0.515])

    def test_page_text_and_chars_optional(self):
        self.assertEqual(pictures.page_text(self.ws, 12), "")
        self.assertEqual(pictures.page_chars(self.ws, 12), [])
        (self.ws.root / "extract").mkdir(exist_ok=True)
        (self.ws.root / "extract" / "page-012.chars.json").write_text("not json", encoding="utf-8")
        self.assertEqual(pictures.page_chars(self.ws, 12), [])

    def test_no_boxes(self):
        with self.assertRaises(ValueError):
            pictures.problem_image(self.ws, {"id": "p012-09", "page": 12, "boxes": []})


if __name__ == "__main__":
    unittest.main()
