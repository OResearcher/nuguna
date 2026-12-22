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
from easyread.study import files, generate, pictures, prompts
from tests.study import sample
from tests.study.fake_teacher import TEXT, Teacher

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


class LessonTest(Base):
    """종전 생성 경로의 모델 부르기·책 그림·정답 저장의 이음매."""

    def setUp(self):
        super().setUp()
        legacy = mock.patch.object(generate, "_structured", return_value=False)
        legacy.start()
        self.addCleanup(legacy.stop)
        self.problem = fixture("page-012.json")["problems"][0]
        p = mock.patch.object(generate.files, "problem", side_effect=lambda ws, pid: self.problem if pid == self.problem["id"] else None)
        self.addCleanup(p.stop)
        p.start()

    def make(self, ecfg=None, **answers):
        teacher = Teacher(**answers)
        with mock.patch.object(generate.engines, "run", teacher):
            generate.make_lesson(self.ws, "p012-01", ecfg or cfg(), BY, threading.Event())
        return teacher

    def test_crops_problem_and_names_it_in_prompt(self):
        first = self.make().calls[0]
        out = self.ws.root / "study" / "work" / "p012-01.jpg"
        self.assertIn("study/work/p012-01.jpg", first[1])
        self.assertEqual(first[2], [])
        with Image.open(out) as im:
            self.assertEqual(im.format, "JPEG")

    def test_attached_mode_sends_the_crop_only_to_steps_that_read_the_book(self):
        crop = [self.ws.root / "study" / "work" / "p012-01.jpg"]
        self.assertEqual({s: x for s, _, x in self.make(cfg("codex")).calls}, {"write": crop, "facts": [], "outline": crop, "stage": [], "scene": []})

    def test_only_figures_use_the_lighter_effort_and_only_when_none_is_chosen(self):
        for chosen, text, figures in (("", None, "medium"), ("high", "high", "high")):
            teacher, used = Teacher(), {}

            def run(ecfg, prompt, *a):
                got = teacher(ecfg, prompt, *a)
                used[teacher.calls[-1][0]] = ecfg["claude"].get("reasoning_effort") or None
                return got
            with mock.patch.object(generate.engines, "run", run):
                generate.make_lesson(self.ws, "p012-01", cfg(claude={"model": "sonnet", "reasoning_effort": chosen}), BY, threading.Event())
            self.assertEqual((used["write"], used["facts"], used["outline"]), (text,) * 3)
            self.assertEqual((used["stage"], used["scene"]), (figures,) * 2)

    def test_saves_the_lesson(self):
        self.make()
        lesson = files.load_lesson(self.ws, "p012-01")
        self.assertEqual((lesson["schema"], lesson["id"], lesson["by"], lesson["concept"]), (2, "p012-01", BY, ""))
        crop = pictures.problem_image(self.ws, self.problem)[1]
        box = lesson["spots"][0]["box"]
        self.assertTrue(crop[0] <= box[0] < box[2] <= crop[2])

    def test_ai_answer_only_when_the_book_has_none(self):
        with mock.patch.object(generate.files, "set_ai_answer") as put:
            self.make()
            put.assert_not_called()  # 책에 답이 있었다
            self.problem = {**self.problem, "answer": {"no": 0, "text": "", "box": None, "from": ""}, "choices": ["가", "나", "다"]}
            self.make()
        self.assertEqual(put.call_args.args[1:], ("p012-01", {"no": 2, "text": "나", "box": None, "from": "ai"}))

    def test_film_only_when_turned_on(self):
        self.make()
        self.assertNotIn("film", [s["id"] for s in files.load_lesson(self.ws, "p012-01")["scenes"]])
        with mock.patch.object(generate.files, "load_state", return_value={"settings": {"visuals": {"manim": True}}}), mock.patch.object(generate.visuals, "_usable", return_value=True):
            self.make()
        self.assertIn("film", [s["id"] for s in files.load_lesson(self.ws, "p012-01")["scenes"]])

    def test_missing_problem(self):
        with self.assertRaises(ValueError):
            generate.make_lesson(self.ws, "p099-01", cfg(), BY, threading.Event())

    def test_unusable_answer_raises_and_saves_nothing(self):
        with self.assertRaises(ValueError):
            self.make(write={"scenes": []})
        self.assertIsNone(files.load_lesson(self.ws, "p012-01"))

    def test_broken_json_is_asked_again(self):
        answers = ["{깨진", TEXT]
        self.assertEqual(self.make(write=lambda p: answers.pop(0)).stages()[:2], ["write", "write"])
        self.assertTrue(files.load_lesson(self.ws, "p012-01"))


class ChatContextTest(Base):
    def setUp(self):
        super().setUp()
        concept = fixture("concept.json")
        self.patch_files(problem=lambda ws, pid: fixture("page-012.json")["problems"][0] if pid == "p012-01" else None,
                         load_lesson=lambda ws, pid: fixture("lesson.json"), concepts=lambda ws: {concept["id"]: concept})

    def context(self, scene="", problem="p012-01"):
        return generate.chat_context(self.ws, {"problem": problem, "scene": scene})

    def test_lesson_scene_and_problem_go_into_the_prompt(self):
        study, prompt = self.context("put")
        self.assertEqual(study, {"problem": "p012-01", "scene": "put"})
        self.assertIn(next(s for s in fixture("lesson.json")["scenes"] if s["id"] == "put")["body"][0], prompt)
        self.assertIn(fixture("page-012.json")["problems"][0]["text"][:4], prompt)

    def test_concept_scene_is_found(self):
        scenes = fixture("concept.json")["scenes"]
        prompt = self.context("concept/start")[1]
        self.assertIn(next(s for s in scenes if s["id"] == "start")["body"][0][:20], prompt)
        self.assertNotIn(scenes[0]["body"][0][:20], prompt)

    def test_no_or_unknown_scene_means_whole_problem(self):
        for scene in ("", "nowhere"):
            self.assertIn("문제 전체를 보고", self.context(scene)[1])

    def test_bad_input_adds_nothing(self):
        for bad in (None, "p012-01", {}, {"problem": "p999-01"}, {"problem": "p012-01", "scene": "x" * 81}, {"problem": 3}):
            self.assertEqual(generate.chat_context(self.ws, bad), (None, ""), bad)


    def test_edits_use_the_same_figure_rules_as_lesson_making(self):
        prompt = self.context("put")[1]
        self.assertIn(prompts.FIGURES, prompt)  # 처음 만들 때와 같은 그림 규칙（class 로만 꾸미기）
        self.assertIn(prompts.MARKUP, prompt)
        self.assertIn("직접 달라고 할 때만", prompt)  # 동영상·다이어그램은 직접 달라고 할 때만
        self.assertIn("동영상 요청이 아닙니다", prompt)

    def test_the_seen_scene_carries_its_figure_source(self):
        scene = next(s for s in fixture("lesson.json")["scenes"] if s["id"] == "put")
        prompt = self.context("put")[1]
        self.assertIn("보던 장면의 그림 원본", prompt)
        if scene.get("fig"):
            self.assertIn(scene["fig"]["kind"], prompt.split("보던 장면의 그림 원본", 1)[1][:200])

    def test_how_to_see_the_picture_is_named(self):
        args = {"problem": "p012-01", "scene": "put"}
        self.assertIn("view", generate.chat_context(self.ws, args, tools=True, shot="tool")[1].split("# 배우는 사람")[0])
        self.assertIn("첨부한 사진", generate.chat_context(self.ws, args, shot="attached")[1])
        self.assertNotIn("첨부한 사진", generate.chat_context(self.ws, args)[1])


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
