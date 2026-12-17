import json
import unittest
from pathlib import Path

from easyread.library import store
from easyread.study import normalize

FIX = Path(__file__).resolve().parent / "fixtures"


def load(name):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


PROBLEM = {"id": "p012-01", "page": 12, "no": "1", "boxes": [[0.07, 0.11, 0.48, 0.31]], "text": "문제", "choices": ["$4 \\times 10^{3}$", "$4 \\times 10^{-3}$"],
           "answer": {"no": 2, "text": "$4 \\times 10^{-3}$", "box": None, "from": "book"}, "kind": "calc", "topic": "시정수", "source": "", "figure": False}
CROP = [0.05, 0.10, 0.50, 0.30]


def concept(**over):
    c = {"id": "c-1", "name": "시정수", "one": "", "terms": [{"key": "b", "sym": "L", "name": "코일", "note": ""}, {"key": "a", "sym": "R", "name": "저항", "note": ""}],
         "short": {"id": "short"}, "scenes": [{"id": "end"}]}
    c.update(over)
    return c


class BoxTest(unittest.TestCase):
    def test_page_coordinates(self):
        self.assertEqual(normalize.box([60, 95, 480, 215]), [0.06, 0.095, 0.48, 0.215])

    def test_clamped_flipped_and_empty(self):
        self.assertEqual(normalize.box([-50, 1200, 480, 900]), [0.0, 0.9, 0.48, 1.0])
        self.assertEqual(normalize.box([500, 600, 100, 200]), [0.1, 0.2, 0.5, 0.6])
        self.assertIsNone(normalize.box([100, 100, 100, 300]))
        self.assertIsNone(normalize.box([0, 0, 1]))
        self.assertIsNone(normalize.box(["a", 0, 1, 1]))
        self.assertIsNone(normalize.box(None))

    def test_crop_coordinates(self):
        # 자른 그림의 (500, 500)은 쪽 좌표의 자른 상자 한가운데
        self.assertEqual(normalize.box([0, 0, 500, 500], CROP), [0.05, 0.1, 0.275, 0.2])
        self.assertEqual(normalize.box([0, 0, 1000, 1000], CROP), CROP)

    def test_snap(self):
        chars = [["가", 0.10 + i * 0.01, 0.20, 0.11 + i * 0.01, 0.22] for i in range(6)]
        self.assertEqual(normalize.snap([0.09, 0.19, 0.20, 0.23], chars), [0.094, 0.194, 0.166, 0.226])
        self.assertEqual(normalize.snap([0.09, 0.19, 0.20, 0.23], chars[:4]), [0.09, 0.19, 0.20, 0.23])  # 글자 4개 → 그대로
        self.assertEqual(normalize.snap([0.09, 0.19, 0.20, 0.23], None), [0.09, 0.19, 0.20, 0.23])
        far = [["가", 0.7 + i * 0.01, 0.7, 0.71 + i * 0.01, 0.72] for i in range(8)]
        self.assertEqual(normalize.snap([0.09, 0.19, 0.20, 0.23], far), [0.09, 0.19, 0.20, 0.23])
        spaces = [[" ", 0.10 + i * 0.01, 0.20, 0.11 + i * 0.01, 0.22] for i in range(8)]
        self.assertEqual(normalize.snap([0.09, 0.19, 0.20, 0.23], spaces), [0.09, 0.19, 0.20, 0.23])


class ScanTest(unittest.TestCase):
    def setUp(self):
        self.out = normalize.scan(load("model-scan.json"), 12)

    def test_ids_in_reading_order_and_dropped_pieces(self):
        self.assertEqual([p["id"] for p in self.out], ["p012-01", "p012-02", "p012-03"])  # 상자 없음·글 없음은 버림
        self.assertTrue(all(p["page"] == 12 for p in self.out))

    def test_fields(self):
        p = self.out[0]
        self.assertEqual(p["boxes"], [[0.06, 0.095, 0.48, 0.215]])
        self.assertEqual(p["answer"], {"no": 2, "text": "$4 \\times 10^{-3}$", "box": [0.07, 0.92, 0.16, 0.945], "from": "book"})
        self.assertEqual(p["source"], "예제 1회")
        self.assertEqual(self.out[1]["no"], "2")  # 숫자도 문자열로

    def test_choice_heads_removed(self):
        self.assertEqual(self.out[0]["choices"][1], "$4 \\times 10^{-3}$")
        self.assertEqual(self.out[1]["choices"], ["5", "50", "200", "500"])
        self.assertEqual(normalize.choice_text("0.25×10^3"), "0.25×10^3")  # 소수점은 머리가 아니다
        self.assertEqual(normalize.choice_text("(3) 가나"), "가나")

    def test_kind_answer_figure_defaults(self):
        self.assertEqual(self.out[1]["kind"], "think")
        self.assertIs(self.out[1]["figure"], False)  # "yes"는 bool이 아님
        self.assertEqual(self.out[2]["answer"], {"no": 0, "text": "", "box": None, "from": ""})
        self.assertEqual(self.out[2]["kind"], "memory")
        self.assertEqual(self.out[2]["topic"], "전압 구분")

    def test_long_topic_cut_and_snap_on_problem_boxes(self):
        raw = {"problems": [{"boxes": [[60, 95, 480, 215]], "text": "t", "topic": "가" * 200}]}
        chars = [["가", 0.10 + i * 0.01, 0.12, 0.11 + i * 0.01, 0.14] for i in range(6)]
        p = normalize.scan(raw, 3, chars)[0]
        self.assertEqual(len(p["topic"]), 80)
        self.assertEqual(p["id"], "p003-01")
        self.assertEqual(p["boxes"], [[0.094, 0.114, 0.166, 0.146]])

    def test_not_a_dict(self):
        self.assertEqual(normalize.scan(None, 1), [])
        self.assertEqual(normalize.scan({"problems": "x"}, 1), [])


class FigureTest(unittest.TestCase):
    def test_kinds(self):
        self.assertIsNone(normalize.figure({"kind": "video"}))
        self.assertIsNone(normalize.figure(None))
        self.assertEqual(normalize.figure({"kind": "road"}), {"kind": "road"})
        self.assertEqual(normalize.figure({"kind": "road", "full": True}), {"kind": "road", "full": True})

    def test_svg(self):
        ok = normalize.figure({"kind": "svg", "svg": '<svg viewBox="0 0 940 388"><path d="M0 0"/></svg>', "alt": "그림"})
        self.assertEqual(ok["kind"], "svg")
        self.assertIn("<path", ok["svg"])
        self.assertIsNone(normalize.figure({"kind": "svg", "svg": "<svg><<<", "alt": ""}))
        self.assertIsNone(normalize.figure({"kind": "svg", "svg": 5}))

    def test_graph(self):
        g = normalize.figure({"kind": "graph", "alt": "a", "x": {"label": "t", "max": 6, "ticks": [0, "x", 3]}, "y": {"label": "i", "max": 1.2, "ticks": []},
                              "items": [{"type": "curve", "points": [[0, 0], [1, 2], ["a", 3], [1]], "role": "q", "step": 2},
                                        {"type": "curve", "points": [[0, 0]]}, {"type": "wat"},
                                        {"type": "line", "from": [0, 0], "to": [1, 1], "role": "a", "dash": True},
                                        {"type": "point", "at": [1, 1], "role": "t", "label": "τ"},
                                        {"type": "note", "at": [1, 1], "text": ""}, {"type": "note", "at": [2, 2], "text": "여기"}]})
        self.assertEqual(g["x"]["ticks"], [0, 3])
        self.assertEqual([i["type"] for i in g["items"]], ["curve", "line", "point", "note"])
        self.assertEqual(g["items"][0]["points"], [[0.0, 0.0], [1.0, 2.0]])
        self.assertEqual((g["items"][0]["role"], g["items"][0]["step"]), ("", 2))
        self.assertIs(g["items"][1]["dash"], True)
        self.assertIsNone(normalize.figure({"kind": "graph", "x": {"max": 0}, "y": {"max": 1}, "items": [{"type": "point", "at": [0, 0]}]}))
        self.assertIsNone(normalize.figure({"kind": "graph", "x": {"max": "5"}, "y": {"max": 1}, "items": [{"type": "point", "at": [0, 0]}]}))

    def test_graph_limits(self):
        pts = [[i, i] for i in range(500)]
        g = normalize.figure({"kind": "graph", "x": {"max": 1}, "y": {"max": 1},
                              "items": [{"type": "curve", "points": pts}] + [{"type": "point", "at": [0, 0]}] * 200})
        self.assertEqual(len(g["items"]), 80)
        self.assertEqual(len(g["items"][0]["points"]), 200)

    def test_table(self):
        t = normalize.figure({"kind": "table", "head": ["a", "b", "c", "d", "e", "f"], "rows": [[1, 2, 3, 4, 5, 6]] * 20 + ["bad"], "right": 3})
        self.assertEqual(len(t["rows"]), 12)
        self.assertEqual(t["rows"][0], ["1", "2", "3", "4", "5"])
        self.assertEqual(len(t["head"]), 5)
        self.assertEqual(t["right"], 3)
        self.assertEqual(normalize.figure({"kind": "table", "head": None, "rows": [["x"]], "right": 5})["right"], -1)
        self.assertEqual(normalize.figure({"kind": "table", "rows": [["x"]], "right": "a"})["right"], -1)
        self.assertIsNone(normalize.figure({"kind": "table", "rows": []}))

    def test_lines(self):
        f = normalize.figure({"kind": "lines", "lines": [{"tex": f"x{i}", "note": "n"} for i in range(12)] + [{"tex": ""}, "bad"]})
        self.assertEqual(len(f["lines"]), 8)
        self.assertIsNone(normalize.figure({"kind": "lines", "lines": [{"tex": ""}]}))


class LessonTest(unittest.TestCase):
    def run_lesson(self, known=None, raw=None, problem=PROBLEM):
        return normalize.lesson(raw or load("model-lesson.json"), problem, CROP, known or {})

    def test_goal_from_book_with_choice_text(self):
        lesson, _ = self.run_lesson()
        self.assertEqual(lesson["goal"], {"no": 2, "text": "$4 \\times 10^{-3}$"})  # 번호는 화면이 붙인다
        self.assertEqual(lesson["check"], {"same": True, "mine": "$0.2 \\div 50 = 0.004$초", "note": ""})

    def test_goal_from_model_when_no_book_answer(self):
        problem = {**PROBLEM, "answer": {"no": 0, "text": "", "box": None, "from": ""}}
        lesson, _ = self.run_lesson(problem=problem)
        self.assertEqual(lesson["goal"]["no"], 2)
        self.assertFalse(lesson["goal"]["text"].startswith("②"))
        raw = {**load("model-lesson.json"), "mine": {"no": 0, "text": "42"}}
        self.assertEqual(self.run_lesson(raw=raw, problem=problem)[0]["goal"], {"no": 0, "text": "42"})

    def test_same_not_bool_is_true(self):
        raw = {**load("model-lesson.json"), "same": "no"}
        self.assertIs(self.run_lesson(raw=raw)[0]["check"]["same"], True)
        raw["same"] = False
        self.assertIs(self.run_lesson(raw=raw)[0]["check"]["same"], False)

    def test_terms_keys_unique_and_valid(self):
        lesson, _ = self.run_lesson()
        self.assertEqual([(t["sym"], t["key"]) for t in lesson["terms"]][:1], [("L", "a")])
        keys = [t["key"] for t in lesson["terms"] if t["key"]]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertTrue(all(k in ("a", "b", "c", "t") for k in keys))

    def test_steps_capped_and_scene_refs_checked(self):
        lesson, _ = self.run_lesson()
        self.assertEqual(len(lesson["steps"]), 4)
        self.assertEqual([s["scene"] for s in lesson["steps"]], ["read", "concept", "", ""])

    def test_scene_ids_at_and_spots(self):
        lesson, _ = self.run_lesson()
        ids = [s["id"] for s in lesson["scenes"]]
        self.assertEqual(ids, ["open", "road", "read", "concept", "put", "put2", "picks", "whole"])
        by = {s["id"]: s for s in lesson["scenes"]}
        self.assertEqual(by["open"]["spots"], ["stem", "a"])  # nope는 걸러짐
        self.assertEqual(by["put"]["spots"], ["a", "answer"])
        self.assertEqual(by["concept"], {"id": "concept", "at": 2, "use": "concept"})
        self.assertEqual(by["read"]["body"], ["a", "b"])  # 2개까지
        self.assertIsNone(by["put2"]["fig"])  # 모르는 kind
        self.assertEqual(by["road"]["fig"], {"kind": "road"})
        self.assertEqual(by["whole"]["fig"], {"kind": "road", "full": True})
        self.assertEqual(by["open"]["fig"]["svg"].count("script"), 0)
        self.assertNotIn("onclick", by["open"]["fig"]["svg"])
        self.assertEqual(by["picks"]["fig"]["right"], -1)

    def test_bad_at_dropped(self):
        raw = load("model-lesson.json")
        raw["scenes"] += [{"id": "bad1", "at": 9, "title": "x", "body": []}, {"id": "bad2", "at": "later", "title": "x"}, {"id": "bad3", "at": True, "title": "x"}]
        ids = [s["id"] for s in self.run_lesson(raw=raw)[0]["scenes"]]
        self.assertFalse({"bad1", "bad2", "bad3"} & set(ids))

    def test_spots_converted_with_crop_and_filtered(self):
        lesson, _ = self.run_lesson()
        a = lesson["spots"][0]
        self.assertEqual((a["key"], a["scene"]), ("a", "read"))
        self.assertEqual(a["box"], [round(0.05 + 0.15 * 0.45, 4), round(0.10 + 0.1 * 0.2, 4), round(0.05 + 0.37 * 0.45, 4), round(0.10 + 0.12 * 0.2, 4)])
        # 모르는 key(q), 넓이 0(stem)은 걸러지고, 모르는 장면(nowhere)은 그 key를 가진 장면으로 고쳐짐. 뒤집힌 상자(b)는 바로잡힘
        self.assertEqual([(s["key"], s["scene"]) for s in lesson["spots"]], [("a", "read"), ("b", "whole")])
        self.assertEqual(lesson["spots"][1]["box"][0] < lesson["spots"][1]["box"][2], True)

    def test_unknown_spot_scene_falls_back(self):
        raw = load("model-lesson.json")
        raw["spots"] = [{"key": "a", "box": [100, 100, 200, 200], "scene": "nowhere"}]
        self.assertEqual(self.run_lesson(raw=raw)[0]["spots"][0]["scene"], "open")  # key를 가진 첫 장면

    def test_new_concept(self):
        lesson, new = self.run_lesson()
        cid = "c-" + store.text_hash("시정수")
        self.assertEqual(lesson["concept"], cid)
        self.assertEqual(new["id"], cid)
        self.assertEqual(new["from"], "p012-01")
        self.assertEqual(len(new["scenes"]), 5)
        self.assertEqual(new["short"]["id"], "short")
        self.assertTrue(all("at" not in s for s in new["scenes"]))
        self.assertEqual([s["fig"]["kind"] if s["fig"] else None for s in new["scenes"]], ["svg", "graph", None, None, "lines"])  # 개념의 road는 없앰
        self.assertEqual(new["scenes"][0]["fig"]["svg"].count("script"), 0)
        g = new["scenes"][1]["fig"]
        self.assertEqual([i["type"] for i in g["items"]], ["curve", "line", "point", "note"])
        self.assertEqual(g["items"][3]["role"], "")

    def test_existing_concept_id_reused(self):
        cid = "c-" + store.text_hash("시정수")
        lesson, new = self.run_lesson(known={cid: concept(id=cid)})
        self.assertIsNone(new)
        self.assertEqual(lesson["concept"], cid)

    def test_use_concept_follows_its_colors(self):
        raw = load("model-lesson.json")
        raw["concept"] = {"use": "c-1"}
        lesson, new = self.run_lesson(known={"c-1": concept()}, raw=raw)
        self.assertIsNone(new)
        self.assertEqual(lesson["concept"], "c-1")
        by = {t["sym"]: t["key"] for t in lesson["terms"]}
        self.assertEqual((by["L"], by["R"]), ("b", "a"))  # 모델이 L=a, R=a라 했어도 개념을 따른다
        self.assertEqual(by["\\tau"], "t")
        self.assertEqual(by["E"], "")
        self.assertIn("concept", [s["id"] for s in lesson["scenes"]])

    def test_unknown_concept_dropped_with_its_scene(self):
        raw = load("model-lesson.json")
        raw["concept"] = {"use": "c-none"}
        lesson, new = self.run_lesson(raw=raw)
        self.assertEqual((lesson["concept"], new), ("", None))
        self.assertNotIn("concept", [s["id"] for s in lesson["scenes"]])
        self.assertEqual(lesson["steps"][1]["scene"], "")
        raw["concept"] = None
        self.assertEqual(self.run_lesson(raw=raw)[0]["concept"], "")

    def test_concept_with_too_few_scenes_dropped(self):
        raw = load("model-lesson.json")
        raw["concept"]["new"]["scenes"] = raw["concept"]["new"]["scenes"][:2]
        lesson, new = self.run_lesson(raw=raw)
        self.assertEqual((lesson["concept"], new), ("", None))

    def test_spot_may_point_into_concept_scene(self):
        raw = load("model-lesson.json")
        raw["spots"] = [{"key": "a", "box": [100, 100, 200, 200], "scene": "concept/start"}]
        self.assertEqual(self.run_lesson(raw=raw)[0]["spots"][0]["scene"], "concept/start")

    def test_not_usable(self):
        with self.assertRaises(ValueError):
            normalize.lesson([], PROBLEM, CROP, {})
        with self.assertRaises(ValueError):
            normalize.lesson({"steps": [], "scenes": [{"id": "a", "at": "intro", "title": "x"}]}, PROBLEM, CROP, {})
        with self.assertRaises(ValueError):
            normalize.lesson({"steps": [{"name": "x"}], "scenes": []}, PROBLEM, CROP, {})

    def test_known_concepts_as_list(self):
        raw = load("model-lesson.json")
        raw["concept"] = {"use": "c-1"}
        self.assertEqual(self.run_lesson(known=[concept()], raw=raw)[0]["concept"], "c-1")


if __name__ == "__main__":
    unittest.main()
