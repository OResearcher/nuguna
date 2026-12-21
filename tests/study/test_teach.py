import base64
import json
import tempfile
import threading
import unittest
from pathlib import Path

from easyread.engines import engines
from easyread.library.store import Workspace
from easyread.study import files, visuals
from easyread.study.teach import check, draw, look, parts, rules, run, write
from tests.study import sample
from tests.study.fake_teacher import OUTLINE, STAGE, SVG, TEXT, Teacher

PID, CROP, BY = "p012-01", [0.1, 0.1, 0.5, 0.3], {"model": "가짜", "engine": "fake"}
PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 20).decode()


class TextTest(unittest.TestCase):
    def made(self, problem=None, **over):
        text = write.scenes({**TEXT, **over})
        return write.lesson(problem or {"answer": {"no": 2, "text": "4", "from": "book"}, "choices": ["3", "4"]}, text, write.outline(OUTLINE, len(text["scenes"])), CROP)

    def test_scenes_drop_broken_ones_and_need_at_least_one(self):
        out = write.scenes({"scenes": [{"title": "a", "body": "한 문단"}, {"title": "", "body": ["x"]}, "글", {"title": "b", "body": []}]})
        self.assertEqual([(s["title"], s["body"], s["as"]) for s in out["scenes"]], [("a", ["한 문단"], "none")])
        self.assertTrue(out["same"])
        for bad in ([], {}, {"scenes": [{"title": "a"}]}):
            with self.assertRaises(ValueError):
                write.scenes(bad)

    def test_flow_only_when_turned_on(self):
        raw = {"scenes": [{"title": "a", "body": ["b"], "as": "flow", "picture": "p"}]}
        self.assertEqual((write.scenes(raw)["scenes"][0]["as"], write.scenes(raw, True)["scenes"][0]["as"]), ("picture", "flow"))
        self.assertNotIn('"flow"', write.scenes_prompt({}, "", "한국어"))
        self.assertIn('"flow"', write.scenes_prompt({}, "", "한국어", True))

    def test_outline_makes_unique_ids_and_steps_in_order(self):
        out = write.outline({**OUTLINE, "steps": [*OUTLINE["steps"], {"n": 1, "name": "되돌아감"}, {"n": 99, "name": "없는 장면"}]}, 4)
        self.assertEqual(out["ids"], ["open", "open2", "s3", "s4"])  # 겹치는 이름, 화면이 쓰는 이름, 영어가 아닌 이름
        self.assertEqual([s["n"] for s in out["steps"]], [2, 3])
        with self.assertRaises(ValueError):
            write.outline({"steps": []}, 4)

    def test_lesson_shape(self):
        d = self.made()
        self.assertEqual([s["at"] for s in d["scenes"]], ["intro", 1, 2, "end"])
        self.assertEqual([s["fig"] for s in d["scenes"]], [{"kind": "wait"}] * 3 + [None])
        self.assertEqual([s["idea"] for s in d["scenes"]], ["물통", "차기", "나누기", "정리"])
        self.assertEqual([s["scene"] for s in d["steps"]], ["open2", "s3"])
        self.assertEqual(d["why"], {"q": "왜 처음에 빨리 차나?", "scene": "open2"})
        self.assertEqual((d["concept"], d["colors"]["a"]), ("", "물"))
        self.assertEqual([t["key"] for t in d["terms"]], ["a", ""])  # 한 색은 한 낱말에만

    def test_spots_are_page_coordinates_of_known_terms(self):
        d = self.made()
        self.assertEqual(len(d["spots"]), 1)  # c 색을 쓰는 낱말은 없다
        self.assertEqual((d["spots"][0]["scene"], d["spots"][0]["key"]), ("open2", "a"))
        x0, y0, x1, y1 = d["spots"][0]["box"]
        self.assertTrue(0.1 <= x0 < x1 <= 0.5 and 0.1 <= y0 < y1 <= 0.3)
        self.assertEqual([s["spots"] for s in d["scenes"]], [["stem"], ["a"], [], ["answer"]])

    def test_goal_from_book_or_from_the_model(self):
        self.assertEqual((self.made()["goal"]["no"], self.made()["goal"]["text"]), (2, "4"))
        alone = self.made({"answer": {"from": ""}, "choices": ["3", "4"]}, mine={"no": 1, "text": "3"})
        self.assertEqual((alone["goal"]["no"], alone["goal"]["text"]), (1, "3"))
        self.assertFalse(self.made(same=False, note="책과 달라요")["check"]["same"])


class CheckTest(unittest.TestCase):
    def test_sums(self):
        for good in (r"0.2 \div 50 = 0.004", r"\frac{0.2}{50} = 0.004", r"1 - 0.37 = 0.63", r"L = 2 \times 9 = 18", r"2\,\text{mH} = 0.002\,\text{H}",
                     r"\ca{3} \times \cb{4} = 12", r"\sqrt{3} \approx 1.73", r"10^{-3} \times 200 = 0.2", r"\frac{L}{R} = 4"):
            self.assertEqual(check.sums(good), [], good)
        for bad in (r"2 \times 9 = 19", r"\frac{200}{50} = 5", r"10^{3} = 100"):
            self.assertEqual(len(check.sums(bad)), 1, bad)

    def test_naked_formula(self):
        for bad in ("전류는 I = 3 이에요", "10^3 이에요", "시정수 L/R² 이고", r"\tau 는"):
            self.assertTrue(check.naked(bad), bad)
        for good in ("전류는 $I = 3$ 이에요", "50 Ω과 200 mH", "하루에 3번", "A와 B를 견줘요"):
            self.assertEqual(check.naked(good), "", good)

    def test_word_used_before_its_meaning(self):
        items = write.scenes({"scenes": [{"title": "a", "body": ["시정수를 구해요"]}, {"title": "b", "body": ["시정수는 빠르기예요"]}]})["scenes"]
        found = check.by_code(items, [{"name": "시정수", "n": 2}])
        self.assertEqual([f["n"] for f in found], [1])
        self.assertEqual(check.by_code(items, [{"name": "시정수", "n": 1}]), [])

    def test_facts_need_a_quote_from_the_text(self):
        items = write.scenes(TEXT)["scenes"]
        raw = {"errors": [{"n": 1, "quote": "처음에 가장 빨라요", "wrong": "x", "fix": "y"}, {"n": 1, "quote": "글에 없는 말", "wrong": "x", "fix": "y"}, "글"]}
        self.assertEqual([f["n"] for f in check.facts(raw, items)], [2])  # 번호가 틀려도 있는 장면을 찾는다

    def test_repair_touches_only_what_was_found(self):
        items = write.scenes(TEXT)["scenes"]
        raw = {"change": [{"n": 2, "title": "새 제목", "body": ["새 글"]}, {"n": 1, "title": "딴 장면", "body": ["x"]}, {"n": 2, "title": "", "body": ["x"]}]}
        out = check.repaired(items, raw, [{"n": 2, "what": "x"}])
        self.assertEqual([s["title"] for s in out], ["물통이 있어요", "새 제목", "나눠 봐요", "답은 2번"])
        self.assertEqual(out[1]["picture"], "차오르는 곡선")


class PartsTest(unittest.TestCase):
    def test_field_follows_the_right_hand_rule(self):
        self.assertEqual([parts.field_right(w, s) for w in "AB" for s in ("left", "right")], [True, False, False, True])

    def test_expand(self):
        kit = {p["id"]: p for p in (parts.clean(p) for p in STAGE["parts"])}
        placed = {"물통": {"part": "tank", "set": "", "at": [300, 160]}}
        out, unknown = parts.expand('<svg>{{물통}}{{tank@10,20}}{{arrow@0,0>100,0 a}}{{coil@5,5 turns=2}}{{없는 것}}</svg>', placed, kit)
        self.assertEqual(unknown, ["없는 것"])
        self.assertNotIn("{{", out)
        self.assertEqual(out.count("<rect"), 2)
        self.assertIn('class="pa"', out)

    def test_part_must_be_safe_and_visible(self):
        good = STAGE["parts"][0]
        self.assertTrue(parts.clean(good))
        for bad in ({**good, "svg": "<g><script>1</script></g>"}, {**good, "id": "한글"}, {**good, "svg": ""}, None):
            got = parts.clean(bad)
            self.assertTrue(got is None or "script" not in got["svg"], bad)


class DrawTest(unittest.TestCase):
    def test_stage_keeps_only_known_parts_and_names(self):
        raw = {**STAGE, "objects": [*STAGE["objects"], {"name": "유령", "part": "ghost", "at": [0, 0]}],
               "scenes": [{"n": 1, "show": ["물통", "유령"], "change": {"물통": {"at": [10, 20]}}}, {"n": 50, "show": ["물통"]}]}
        out = draw.stage(raw, {}, 4)
        self.assertEqual(out["scenes"], {"1": {"물통": {"part": "tank", "set": "", "at": [10, 20]}}})
        self.assertEqual(draw.stage("글", {}, 4), {"parts": [], "scenes": {}})

    def test_figure_reports_problems(self):
        out = draw.stage(STAGE, {}, 4)
        kit = {p["id"]: p for p in out["parts"]}
        fig, bad = draw.figure(SVG, out["scenes"]["1"], kit)
        self.assertEqual((fig["kind"], bad), ("svg", []))
        self.assertIn("없는 부품", draw.figure({**SVG, "svg": '<svg viewBox="0 0 9 9">{{x}}<path class="ln" d="M0 0L1 1"/></svg>'}, {}, {})[1][0])
        for broken in ("글", {"kind": "svg", "svg": "<svg><g></svg>"}, {"kind": "road"}):
            fig, bad = draw.figure(broken, {}, {})
            self.assertIsNone(fig)
            self.assertTrue(bad)

    def test_figure_rules_ask_for_latex_and_theme_colors(self):
        text = write.scenes(TEXT)
        prompt = draw.scene_prompt(text, 1, {}, {}, "한국어")
        for part in (rules.SVG, rules.MARKUP, "물통 하나와 화살표", "물"):
            self.assertIn(part, prompt)


class RunBase(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.problem = files.problem(self.ws, PID)
        self.told = []

    def make(self, teacher, cancel=None, **kw):
        return run.make(self.ws, PID, self.problem, teacher.ask, "", CROP, "한국어", BY, cancel or threading.Event(), lambda *a: self.told.append(a), **kw)

    def lesson(self):
        return files.load_lesson(self.ws, PID)

    def kinds(self):
        return [(s.get("fig") or {}).get("kind") for s in self.lesson()["scenes"]]


class MakeTest(RunBase):
    def test_text_first_then_figures(self):
        seen = []

        def figure(prompt):
            seen.append(self.kinds())
            return Teacher()._figure(prompt)
        t = Teacher(scene=figure, stage=lambda p: self.told.append("stage") or STAGE)
        self.make(t)
        self.assertEqual(self.told[:3], [("write", 0, 0), ("draw", 0, 3), "stage"])  # 무대를 그리기 전에 화면이 글을 불러올 수 있다
        self.assertEqual(seen[0], ["wait", "wait", "wait", None])  # 그림을 그리기 전에 글이 저장돼 있다
        self.assertEqual(self.kinds(), ["svg", "graph", "lines", None])
        self.assertEqual((t.stages()[0], sorted(t.stages()[1:3]), t.stages()[3]), ("write", ["facts", "outline"], "stage"))
        self.assertNotIn("repair", t.stages())
        self.assertEqual((self.told[0], self.told[-1]), (("write", 0, 0), ("draw", 3, 3)))
        d = self.lesson()
        self.assertEqual((d["schema"], d["id"], d["by"]), (2, PID, BY))
        self.assertEqual(d["look"], {"state": "wait", "round": 0, "scenes": ["open", "open2"]})  # 계산은 글이라 찍지 않는다
        self.assertIn("tank", parts.load(self.ws))

    def test_book_picture_goes_only_where_it_is_needed(self):
        t = Teacher()
        self.make(t)
        self.assertEqual({s: x for s, _, x in t.calls}, {"write": True, "facts": False, "outline": True, "stage": False, "scene": False})

    def test_found_errors_are_repaired_once(self):
        t = Teacher(facts={"errors": [{"n": 2, "quote": "물은 천천히 차요", "wrong": "x", "fix": "y"}]},
                    repair={"change": [{"n": 2, "title": "고친 제목", "body": ["고친 글"]}]})
        self.make(t)
        self.assertEqual(t.stages().count("repair"), 1)
        self.assertEqual(self.lesson()["scenes"][1]["title"], "고친 제목")

    def test_broken_figure_gets_one_fix_and_never_stops_the_lesson(self):
        t = Teacher(scene=lambda p: {"kind": "svg", "svg": "<svg>"} if "# 출력: 계산" in p else Teacher()._figure(p))
        self.make(t)
        self.assertEqual((t.stages().count("fix"), self.kinds()), (1, ["svg", "graph", "lines", None]))
        self.make(Teacher(scene=RuntimeError("그림 오류"), write={**TEXT, "world": "다른 세계"}))
        self.assertEqual(self.kinds(), [None] * 4)
        self.assertNotIn("look", self.lesson())

    def test_cancel_then_resume_does_not_ask_again(self):
        cancel = threading.Event()

        def stop(prompt):
            if "# 출력: 계산" in prompt:
                cancel.set()
                raise engines.Cancelled()
            return Teacher()._figure(prompt)
        with self.assertRaises(engines.Cancelled):
            self.make(Teacher(scene=stop), cancel)
        self.assertEqual(self.kinds(), ["svg", "graph", "wait", None])
        at = self.lesson()["at"]
        t = Teacher()
        self.make(t)
        self.assertEqual((t.stages(), self.kinds(), self.lesson()["at"]), (["scene"], ["svg", "graph", "lines", None], at))

    def test_making_again_starts_over_and_keeps_the_old_one(self):
        old = self.lesson()
        self.make(Teacher())
        first = self.lesson()["at"]
        t = Teacher()
        self.make(t)
        self.assertIn("write", t.stages())
        self.assertNotEqual(self.lesson()["at"], first)
        kept = sorted((files.folder(self.ws) / "old" / PID).glob("*.json"))
        self.assertEqual(len(kept), 2)
        self.assertIn(old["at"], [json.loads(p.read_text(encoding="utf-8"))["at"] for p in kept])

    def test_an_edit_made_while_drawing_is_kept(self):
        mine = {"kind": "lines", "lines": [{"tex": "1", "note": "내가 고침"}]}

        def figure(prompt):
            if "# 출력: 계산" in prompt:
                files.update_lesson(self.ws, PID, lambda d: (d["scenes"][2].update(fig=mine), d)[1])
            return Teacher()._figure(prompt)
        self.make(Teacher(scene=figure))
        self.assertEqual(self.lesson()["scenes"][2]["fig"], mine)

    def test_unusable_text_saves_nothing(self):
        before = self.lesson()
        with self.assertRaises(ValueError):
            self.make(Teacher(write={"scenes": []}))
        self.assertEqual(self.lesson(), before)


class LookTest(RunBase):
    def setUp(self):
        super().setUp()
        self.make(Teacher())

    def send(self, bad=(), scenes=("open", "open2")):
        shots = [{"scene": s, "image": PNG, "bad": list(bad) if s == "open" else []} for s in scenes]
        return run.receive(self.ws, PID, shots, self.lesson()["at"])

    def check(self, teacher, sees=True):
        see = (lambda pictures, prompt: teacher.answer(prompt([(n, "그림") for n, _ in pictures], "봅니다."))) if sees else None
        run.check_figures(self.ws, PID, see, teacher.ask, "한국어")

    def test_nothing_wrong_ends_the_check(self):
        self.assertTrue(self.send())
        t = Teacher()
        self.check(t)
        self.assertEqual(t.stages(), ["look"])
        self.assertNotIn("look", self.lesson())
        self.assertFalse((files.folder(self.ws) / "work" / f"lesson-{PID}").exists())
        self.assertFalse(self.send())  # 이미 본 것은 다시 받지 않는다

    def test_wrong_picture_is_fixed_then_seen_again(self):
        new = {**SVG, "alt": "고친 그림"}
        self.send()
        t = Teacher(look={"bad": [{"n": 1, "what": "화살표가 반대", "fix": "뒤집기"}]}, fix=new)
        self.check(t)
        self.assertIn("화살표가 반대", next(p for s, p, _ in t.calls if s == "fix"))
        self.assertEqual(self.lesson()["scenes"][0]["fig"]["alt"], "고친 그림")
        self.assertEqual(self.lesson()["look"], {"state": "wait", "round": 1, "scenes": ["open"]})
        self.send(scenes=("open",))
        self.check(Teacher())
        self.assertNotIn("look", self.lesson())

    def test_a_worse_fix_is_taken_back(self):
        before = self.lesson()["scenes"][0]["fig"]
        self.send(["겹침 1"])
        self.check(Teacher(fix={**SVG, "alt": "더 나쁜 그림"}))
        self.assertNotEqual(self.lesson()["scenes"][0]["fig"], before)
        self.send(["겹침 1", "겹침 2"], ("open",))
        self.check(Teacher())
        self.assertEqual(self.lesson()["scenes"][0]["fig"], before)

    def test_without_eyes_only_measured_problems_are_fixed(self):
        self.send(["글자가 겹침"])
        t = Teacher(fix={**SVG, "alt": "떼어 놓음"})
        self.check(t, sees=False)
        self.assertEqual(t.stages(), ["fix"])

    def test_an_edited_figure_is_not_overwritten(self):
        self.send(["글자가 겹침"])
        mine = {"kind": "svg", "alt": "내 그림", "svg": "<svg></svg>"}

        def fix(prompt):
            files.update_lesson(self.ws, PID, lambda d: (d["scenes"][0].update(fig=mine), d)[1])
            return {**SVG, "alt": "늦게 온 그림"}
        self.check(Teacher(fix=fix), sees=False)
        self.assertEqual(self.lesson()["scenes"][0]["fig"], mine)

    def test_a_failure_does_not_repeat(self):
        self.send()
        with self.assertRaises(RuntimeError):
            self.check(Teacher(look=RuntimeError("모델 오류")))
        self.assertNotIn("look", self.lesson())
        self.assertEqual(self.kinds(), ["svg", "graph", "lines", None])

    def test_shots_of_another_version_are_refused(self):
        self.assertFalse(run.receive(self.ws, PID, [], "2020-01-01"))
        self.assertEqual(look.shots([{"scene": "nope", "image": PNG}, {"scene": "a", "image": "http://x"}, 3], ["a"]), [{"scene": "a", "png": None, "bad": []}])


class FilmTest(RunBase):
    def test_film_goes_after_the_hard_scene_once(self):
        self.make(Teacher())
        d = self.lesson()
        self.assertTrue(visuals.can_film(d, None))
        self.assertTrue(visuals.lesson_film(self.ws, PID))
        scenes = self.lesson()["scenes"]
        self.assertEqual([s["id"] for s in scenes], ["open", "open2", "film", "s3", "s4"])
        self.assertEqual((scenes[2]["fig"]["kind"], scenes[2]["fig"]["brief"]["question"], scenes[2]["at"]), ("manim", "왜 처음에 빨리 차나?", 1))
        self.assertFalse(visuals.can_film(self.lesson(), None))
        self.assertFalse(visuals.lesson_film(self.ws, PID))

    def test_old_lessons_film_through_their_concept(self):
        self.assertFalse(visuals.can_film(self.lesson(), None))
