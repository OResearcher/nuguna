import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

from easyread.library import store
from easyread.library.store import Workspace
from easyread.study import files, generate, normalize, pictures, reread
from easyread.study.board import store as boards
from tests.study import sample

BY = {"model": "M", "engine": "claude", "effort": ""}
T1, T9 = "2026-12-20T10:00:00.000+09:00", "2099-01-01T00:00:00.000+09:00"


def prob(no, text, box, choices=("가", "나", "다", "라"), answer=0, **more):
    return {"page": 12, "no": no, "boxes": [box], "text": text, "choices": list(choices),
            "answer": {"no": answer, "text": choices[answer - 1] if answer else "", "box": None, "from": "book" if answer else ""},
            "kind": "calc", "topic": "t", "source": "", "figure": False, **more}


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.page = files.load_page(self.ws, 12)["problems"]

    def ids(self):
        return [p["id"] for p in files.problems(self.ws)]

    def again(self, problems):
        """12쪽을 다시 찾은 결과가 확인을 기다린다."""
        self.assertEqual(reread.found(self.ws, 12, problems, BY), "held")
        return self.only()

    def only(self):
        (doc,) = reread.waiting(self.ws)
        return doc

    def take(self, doc, *rows):
        return reread.take(self.ws, doc["key"], doc["at"], list(rows))

    def fix(self, pid, at=T1, **set_):
        files.post_state(self.ws, [{"op": "fix", "problem": pid, "set": set_, "at": at}])

    def raw(self):
        return [{k: v for k, v in p.items() if k != "id"} for p in self.page]


class PlainTest(unittest.TestCase):
    def test_spacing_and_tex_dressing_do_not_count(self):
        for a, b in (("저항 $50\\,\\Omega$ 과", "저항 $50\\ \\Omega$과"), ("$\\dfrac{1}{2}$", "$\\frac{1}{2}$"),
                     ("$200\\,\\text{mH}$", "$200\\,\\mathrm{mH}$"), ("$x^{2}$", "$x^2$"), ("10 \u2126", "10 \u03a9"),
                     ("저항이 $10\\,\\Omega$인", "저항이 10 Ω인"), ("$5\\,\\mu\\text{F}$", "5 µF"), ("$4 \\times 10^{-3}$", "4×10⁻³"),
                     ("$30^{\\circ}$", "30°"), ("$30^\\circ$", "30˚"), ("$R_1$", "R₁"), ("$99\\,\\%$", "99 %")):
            self.assertEqual(reread.plain(a), reread.plain(b))

    def test_digits_and_exponents_count(self):
        for a, b in (("$4 \\times 10^{-3}$", "$4 \\times 10^{3}$"), ("$x^{12}$", "$x^12$"), ("x²", "x2"), ("50 Ω", "60 Ω"), ("10⁻³", "10³"), ("10³", "103"), ("$\\mu$F", "mF")):
            self.assertNotEqual(reread.plain(a), reread.plain(b))


class PairTest(Base):
    def pairs(self, old, new):
        return reread.pair([(p, p) for p in old], new)

    def test_a_problem_found_before_the_others_does_not_shift_them(self):
        a, b, c = self.raw()
        self.assertEqual(self.pairs([b, c], [a, b, c]), {1: 0, 2: 1})
        self.assertEqual(self.pairs([a, b, c], [a, c]), {0: 0, 1: 2})

    def test_wrong_text_or_wrong_number_is_the_same_problem_in_the_same_place(self):
        a, b, _ = self.raw()
        self.assertEqual(self.pairs([{**a, "text": "전혀 다르게 읽은 글"}, b], [a, b]), {0: 0, 1: 1})
        self.assertEqual(self.pairs([{**a, "no": "7"}, b], [a, b]), {0: 0, 1: 1})

    def test_neighbours_that_only_look_alike_stay_apart(self):
        old = prob("5", "다음 함수 $F(s)=1/(s+1)$의 역 라플라스 변환은?", [.07, .1, .48, .2])
        new = prob("7", "다음 함수 $F(s)=1/(s+3)$의 역 라플라스 변환은?", [.07, .5, .48, .6])
        self.assertGreater(reread.alike(old["text"], new["text"]), .9)
        self.assertEqual(self.pairs([old], [new]), {})

    def test_one_box_over_two_problems_keeps_the_first(self):
        a, b, _ = self.raw()
        both = {**a, "text": a["text"] + b["text"], "boxes": [[.07, .095, .48, .425]]}
        self.assertEqual(self.pairs([both], [a, b]), {0: 0})


class FoundTest(Base):
    def test_first_time_goes_straight_in(self):
        self.assertEqual(reread.found(self.ws, 13, normalize.scan({"problems": [{"no": "4", "text": "t", "boxes": [[1, 1, 99, 99]]}]}, 13), BY), "saved")
        self.assertEqual((self.ids()[-1], reread.waiting(self.ws)), ("p013-01", []))

    def test_nothing_changes_until_it_is_confirmed(self):
        before = files.load_page(self.ws, 12)
        doc = self.again(self.raw()[:2])
        self.assertEqual(files.load_page(self.ws, 12), before)
        self.assertEqual([(r["row"], r["state"], r["id"]) for r in doc["rows"]],
                         [("n0", "same", "p012-01"), ("n1", "same", "p012-02"), ("p012-03", "gone", "p012-03")])
        reread.leave(self.ws, doc["key"])
        self.assertEqual((reread.waiting(self.ws), files.load_page(self.ws, 12)), ([], before))

    def test_a_missed_problem_gets_a_new_id_and_its_place_in_the_book(self):
        a, b, c = self.raw()
        files.save_page(self.ws, 12, [{**a, "id": "p012-01"}, {**c, "id": "p012-02"}], BY)  # 2번을 놓쳤던 쪽
        self.assertEqual(self.take(self.again([a, b, c]), "n1"), ["p012-03"])
        got = files.problems(self.ws)
        self.assertEqual([(p["id"], p["no"], p["seq"]) for p in got], [("p012-01", "1", 1), ("p012-03", "2", 2), ("p012-02", "3", 3)])
        self.assertTrue(got[0]["lesson"])  # 1번의 해설은 1번에 남는다

    def test_ids_left_behind_by_lessons_and_marks_are_not_given_again(self):
        a, b, c = self.raw()
        files.save_page(self.ws, 12, [{**a, "id": "p012-01"}], BY)
        boards.save(self.ws, "p012-05", "x", "t", [], BY, "make")
        files.post_state(self.ws, [{"op": "mark", "problem": "p012-07", "mark": "x", "at": T1}])
        self.assertEqual(self.take(self.again([a, b, c]), "n1", "n2"), ["p012-08", "p012-09"])

    def test_only_picked_rows_go_in(self):
        a, b, c = self.raw()
        doc = self.again([{**a, "text": "바뀐 글"}, {**b, "text": "이것도 바뀐 글"}, c])
        self.assertEqual([(r["state"], r["fields"]) for r in doc["rows"]], [("changed", ["text"]), ("changed", ["text"]), ("same", [])])
        self.assertEqual(self.take(doc, "n1"), ["p012-02"])
        got = files.problems(self.ws)
        self.assertEqual([got[0]["text"], got[1]["text"]], [a["text"], "이것도 바뀐 글"])
        self.assertEqual(reread.waiting(self.ws), [])

    def test_gone_problems_stay_unless_picked_and_can_come_back(self):
        a, b, _ = self.raw()
        self.take(self.again([a, b]))
        self.assertEqual(self.ids(), ["p012-01", "p012-02", "p012-03"])
        self.assertEqual(self.take(self.again([a, b]), "p012-03"), ["p012-03"])
        self.assertEqual(self.ids(), ["p012-01", "p012-02"])
        self.assertEqual([p["id"] for p in files.overview(self.ws, [])["hidden"]], ["p012-03"])
        self.fix("p012-03", T9, hidden=False)
        self.assertEqual(self.ids(), ["p012-01", "p012-02", "p012-03"])

    def test_what_the_reader_wrote_is_left_alone(self):
        a, b, c = self.raw()
        self.fix("p012-01", text="내가 고친 글")
        self.fix("p012-02", answer={"no": 1, "text": "$5$"})
        doc = self.again([a, b, c])
        self.assertEqual([r["state"] for r in doc["rows"]], ["same"] * 3)
        self.take(doc)
        self.assertEqual(files.problem(self.ws, "p012-01")["text"], "내가 고친 글")

    def test_an_answer_that_is_no_longer_on_the_page_is_kept(self):
        a, b, c = self.raw()
        blank = {"no": 0, "text": "", "box": None, "from": ""}
        self.take(self.again([{**a, "text": "바뀐 글", "answer": blank}, b, c]), "n0")
        self.assertEqual(files.problem(self.ws, "p012-01")["answer"]["no"], 2)

    def test_a_result_that_was_replaced_is_not_applied(self):
        doc = self.again(self.raw())
        with self.assertRaises(ValueError):
            reread.take(self.ws, doc["key"], T1, ["n0"])
        for bad in ("../state", "page-12.json", "", None):
            with self.assertRaises(ValueError):
                reread.leave(self.ws, bad)

    def test_a_lesson_made_before_the_change_is_marked(self):
        a, b, c = self.raw()
        self.assertNotIn("stale", files.problems(self.ws)[0])
        self.take(self.again([{**a, "choices": ["1", "2", "3", "4"]}, b, c]), "n0")
        got = files.problems(self.ws)[0]
        self.assertTrue(got["stale"])
        self.assertEqual(got["answer"]["text"], "2")  # 답 번호의 글도 새 보기로
        board = boards.load(self.ws, "p012-01")
        boards.save(self.ws, "p012-01", board["source"], "t", [], BY, "make")
        self.assertNotIn("stale", files.problems(self.ws)[0])

    def test_moving_only_the_box_does_not_make_the_lesson_old(self):
        doc = self.again([{**self.raw()[0], "boxes": [[.07, .095, .48, .13]]}, *self.raw()[1:]])
        self.assertEqual(doc["rows"][0]["state"], "same")  # 조금 다르게 잡은 상자는 달라진 것이 아니다


class HandTest(Base):
    REGION = [{"page": 13, "box": [.07, .095, .48, .2]}]

    def test_add_by_hand_then_find_the_page_for_the_first_time(self):
        pid = reread.add(self.ws, {"regions": self.REGION, "set": {"no": "4", "text": "손으로 쓴 글", "choices": ["1", "2"], "answer": {"no": 2, "text": "2"}}})
        got = files.problem(self.ws, pid)
        self.assertEqual((pid, got["answer"]["from"], got["boxes"]), ("p013-01", "user", [[.07, .095, .48, .2]]))
        self.assertFalse(files.scanned(self.ws, 13))
        self.assertNotIn("13", files.overview(self.ws, [])["scanned"])
        found = [{**prob("4", "책에서 읽은 글", [.07, .1, .48, .2]), "id": "p013-01", "page": 13}, {**prob("5", "다른 문제", [.07, .4, .48, .5]), "id": "p013-02", "page": 13}]
        self.assertEqual(reread.found(self.ws, 13, found, BY), "saved")
        self.assertEqual([(p["id"], p["text"]) for p in files.problems(self.ws)[3:]], [("p013-01", "손으로 쓴 글"), ("p013-02", "다른 문제")])

    def test_bad_regions(self):
        box = [.1, .1, .5, .2]
        for bad in (None, [], [{"page": 12, "box": box}] * 4, [{"page": 0, "box": box}], [{"page": 14, "box": box}], [{"page": True, "box": box}],
                    [{"page": 12, "box": [0, 0, 2, 1]}], [{"page": 12, "box": [.1, .1, .1, .1]}], ["x"]):
            with self.assertRaises(ValueError, msg=str(bad)):
                reread.regions(self.ws, bad)
        with self.assertRaises(ValueError):  # 이 문제의 쪽을 벗어나 잡았다
            reread.regions(self.ws, [{"page": 13, "box": box}], "p012-01")
        with self.assertRaises(ValueError):
            reread.add(self.ws, {"regions": self.REGION, "set": {"text": "  "}})

    def test_regions_on_two_pages(self):
        a, b = [.52, .8, .95, .9], [.07, .1, .48, .2]
        self.assertEqual(reread.regions(self.ws, [{"page": 13, "box": b}, {"page": 12, "box": a}]), {"page": 12, "boxes": [a], "more": [{"page": 13, "boxes": [b]}]})


class ReadTest(Base):
    def read(self, body, *answers):
        ((key, ask),) = reread.asks(self.ws, body).items()
        self.calls = []

        def run(ecfg, prompt, cwd, images=None, cancel=None, meter=None):
            self.calls.append((prompt, images))
            return json.dumps(answers[0], ensure_ascii=False)
        with mock.patch.object(generate.engines, "run", run):
            generate.read_problem(self.ws, key, ask, {"engine": "codex", "codex": {}, "openai": {}}, BY, threading.Event())
        return self.only()

    def test_one_problem_with_a_hint(self):
        doc = self.read({"problems": ["p012-01"], "hint": "지수가  틀렸어요"}, {"problems": [{"no": "1", "text": "다시 읽은 글", "choices": ["① a", "② b"], "answer": {"no": 0}}, {"no": "2", "text": "딸려 온 글"}]})
        prompt, images = self.calls[0]
        self.assertIn("지수가 틀렸어요", prompt)
        with Image.open(images[0]) as im:
            self.assertGreater(im.width, 700)  # 크게 잘랐다
        self.assertEqual((doc["key"], doc["kind"], doc["hint"], len(doc["rows"])), ("p012-01", "problem", "지수가 틀렸어요", 1))
        self.assertEqual((doc["rows"][0]["state"], doc["rows"][0]["fields"]), ("changed", ["text", "choices"]))
        self.assertEqual(self.take(doc, "n0"), ["p012-01"])
        got = files.problem(self.ws, "p012-01")
        self.assertEqual((got["text"], got["choices"], got["answer"]["no"]), ("다시 읽은 글", ["a", "b"], 2))

    def test_reading_one_problem_again_replaces_what_the_reader_wrote_there(self):
        self.fix("p012-01", text="내가 잘못 고친 글", topic="내 묶음", ok=True)
        doc = self.read({"problems": ["p012-01"]}, {"text": "다시 읽은 글"})
        self.assertEqual(doc["rows"][0]["now"]["text"], "내가 잘못 고친 글")
        self.take(doc, "n0")
        got = files.problem(self.ws, "p012-01")
        self.assertEqual((got["text"], got["topic"], got.get("ok")), ("다시 읽은 글", "내 묶음", None))

    def test_new_region_with_two_problems_gets_two_places(self):
        doc = self.read({"regions": [{"page": 13, "box": [.1, .1, .5, .5]}]}, {"problems": [
            {"no": "1", "text": "위", "boxes": [[0, 0, 1000, 400]]}, {"no": "2", "text": "아래", "boxes": [[0, 500, 1000, 1000]]}]})
        self.assertEqual((doc["kind"], doc["page"], [r["state"] for r in doc["rows"]]), ("add", 13, ["new", "new"]))
        top, low = (r["next"]["boxes"][0] for r in doc["rows"])
        self.assertAlmostEqual(top[3], .1 + .4 * .4, delta=.01)
        self.assertAlmostEqual(low[1], .1 + .5 * .4, delta=.01)
        self.assertEqual(self.take(doc, "n0", "n1"), ["p013-01", "p013-02"])

    def test_problem_over_two_pages_keeps_both_places(self):
        a, b = [.07, .8, .48, .9], [.07, .1, .48, .2]
        doc = self.read({"regions": [{"page": 12, "box": a}, {"page": 13, "box": b}]}, {"problems": [{"no": "9", "text": "이어지는 문제"}]})
        self.take(doc, "n0")
        got = files.problem(self.ws, "p012-04")
        self.assertEqual((got["boxes"], got["more"]), ([a], [{"page": 13, "boxes": [b]}]))
        path, _ = pictures.problem_image(self.ws, got)
        with Image.open(path) as im:
            self.assertGreater(im.height, im.width * .5)  # 두 조각이 이어 붙었다

    def test_nothing_read_is_an_error_and_holds_nothing(self):
        with self.assertRaises(ValueError):
            self.read({"problems": ["p012-01"]}, {"problems": []})
        self.assertEqual(reread.waiting(self.ws), [])

    def test_unknown_problem(self):
        for body in ({"problems": ["p012-77"]}, {"problems": ["../x"]}, {"regions": [], "problem": "p012-01"}, {"regions": HandTest.REGION, "problem": "p013-01"}):
            with self.assertRaises(ValueError):
                reread.asks(self.ws, body)
        self.assertEqual(reread.asks(self.ws, {}), {})


class LayoutTest(Base):
    def test_a_box_in_the_stacked_picture_goes_back_to_the_book(self):
        places = [(12, [.07, .1, .48, .2]), (13, [.52, .3, .95, .5])]
        layout = pictures.cut(self.ws, places, self.ws.root / "study" / "work" / "x.jpg", 2.0, 0)
        self.assertEqual([p["page"] for p in layout["parts"]], [12, 13])
        W, H = layout["size"]
        x0, y0, x1, y1 = layout["parts"][1]["at"]
        ((page, box),) = pictures.back(layout, [x0 / W, y0 / H, x1 / W, y1 / H])
        self.assertEqual(page, 13)
        for got, want in zip(box, places[1][1]):
            self.assertAlmostEqual(got, want, delta=.003)
        self.assertEqual([n for n, _ in pictures.back(layout, [0, 0, 1, 1])], [12, 13])

    def test_text_inside_the_places(self):
        folder = self.ws.root / "extract"
        folder.mkdir(exist_ok=True)
        rows = [["가", .1, .12, .12, .14], ["나", .13, .12, .15, .14], ["다", .1, .16, .12, .18], ["라", .1, .6, .12, .62]]
        (folder / "page-012.chars.json").write_text(json.dumps(rows), encoding="utf-8")
        self.assertEqual(pictures.text_in(self.ws, [(12, [.07, .1, .48, .2])]), "가나\n다")


class StoredTest(Base):
    def test_old_page_files_need_no_change(self):
        path = files.folder(self.ws) / "pages" / "page-012.json"
        self.assertEqual([p["seq"] for p in files.problems(self.ws)], [1, 2, 3])
        self.assertEqual(store.read_json(path)["problems"], self.page)


if __name__ == "__main__":
    unittest.main()
