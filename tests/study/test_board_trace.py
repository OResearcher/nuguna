import unittest

from easyread.study.board.trace import FOUND, ROWS, Trace


class TraceTest(unittest.TestCase):
    def test_words_go_with_the_next_thing_done(self):
        t = Trace()
        t.said("겹친 글자를 ")
        t.said("옮길게요.\n")
        row = t.open("edit")
        t.note(row, steps=["a"], whole=False, n=0)
        self.assertNotIn("took", t.rows()[0])  # 하는 중
        t.close(row)
        t.said("다 했어요")
        first, last = t.rows()
        self.assertEqual((first["do"], first["say"], first["steps"]), ("edit", "겹친 글자를 옮길게요.", ["a"]))
        self.assertEqual({"whole", "n"} & set(first), set())  # 없는 것은 적지 않는다
        self.assertGreaterEqual(first["took"], 0)
        self.assertEqual((last["do"], last["say"]), ("said", "다 했어요"))

    def test_found_keeps_the_count_when_it_is_long(self):
        t = Trace()
        row = t.open("look")
        t.found(row, "crowded", [{"line": n, "message": "x" * 999} for n in range(FOUND + 4)])
        t.found(row, "crowded", [])
        self.assertEqual((len(row["found"]), row["count"]), (FOUND, FOUND + 4))
        self.assertTrue(all(len(f["text"]) < 300 for f in row["found"]))

    def test_never_grows_without_end(self):
        t = Trace()
        for _ in range(ROWS + 20):
            t.close(t.open("calc"))
        self.assertEqual(len(t.rows()), ROWS)

    def test_rows_are_a_copy(self):
        t = Trace()
        t.found(t.open("look"), "error", ["a"])
        t.rows()[0]["found"].clear()
        self.assertEqual(len(t.rows()[0]["found"]), 1)
