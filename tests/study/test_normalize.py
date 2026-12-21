import json
import unittest
from pathlib import Path

from easyread.study import normalize

FIX = Path(__file__).resolve().parent / "fixtures"


def load(name):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


CROP = [0.05, 0.10, 0.50, 0.30]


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


if __name__ == "__main__":
    unittest.main()
