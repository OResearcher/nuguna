"""AI 가 쓰는 도구（board/session.py）: 쓰고 보고 고치고 맺는 규칙."""
import tempfile
import unittest
from pathlib import Path

from easyread.library.store import Workspace
from easyread.study.board import prompt, session, store
from tests.study import sample
from tests.study.fake_room import PICTURE, SOURCE, FakeRoom

BY = {"model": "Claude Sonnet", "engine": "claude", "effort": ""}


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws, self.room = Workspace(sample.make(Path(tmp.name))), FakeRoom()

    def open(self, pid="p012-02", mode="make", **more):
        s = session.Session(self.room, self.ws, pid, mode, BY, **more)
        s.__enter__()
        self.addCleanup(s.__exit__)
        return s

    def ok(self, s, name, **args):
        res = s.call(name, args)
        self.assertFalse(res["error"], res["text"])
        return res

    def bad(self, s, name, **args):
        res = s.call(name, args)
        self.assertTrue(res["error"], res["text"])
        return res["text"]


class MakeTest(Base):
    def test_finish_needs_a_clean_board_and_a_look_at_every_step(self):
        told = []
        s = self.open(tell=lambda *a: told.append(a))
        self.assertIn("empty", self.bad(s, "finish"))
        self.assertIn("empty", self.bad(s, "look"))
        self.assertIn("12: bad line", self.ok(s, "edit", source=SOURCE + "  BAD")["text"])
        self.assertIn("fix these first", self.bad(s, "finish"))
        self.ok(s, "edit", source=SOURCE)
        self.assertIn("leak, fast", self.bad(s, "finish"))
        self.assertIn("since the last change: fast", self.ok(s, "look", step="leak")["text"])
        self.assertEqual(self.ok(s, "look", step="fast", values={"a": 3})["images"], [PICTURE])
        self.assertEqual(self.room.works[-1]["shots"][0]["values"], {"a": 3.0})
        self.ok(s, "edit", edits=[{"old": "빨리 새요", "new": "더 빨리 새요"}])
        self.assertIn(": fast", self.bad(s, "finish"))  # 고친 단계만 다시 본다
        self.ok(s, "look", step="fast")
        self.ok(s, "finish", answer={"no": 2, "text": "50"})
        self.assertTrue(s.finished)
        self.assertEqual(s.answer, {"no": 2, "text": "50"})
        self.assertEqual(told[-1], ("look", 2, 2))
        self.assertIsNone(store.load(self.ws, "p012-02"))  # 저장은 부른 쪽（agent.make）이 한다

    def test_changing_the_shared_head_means_looking_at_everything_again(self):
        s = self.open()
        self.ok(s, "edit", source=SOURCE)
        self.ok(s, "look", shots=[{"step": "leak"}, {"step": "fast"}])
        self.ok(s, "edit", edits=[{"old": "a = 1 in", "new": "a = 3 in"}])
        self.assertIn("leak, fast", self.bad(s, "finish"))

    def test_the_draft_grows_while_it_is_written(self):
        s = self.open()
        self.ok(s, "edit", source=SOURCE)
        self.assertEqual([x["id"] for x in store.load_draft(self.ws, "p012-02")["steps"]], ["leak", "fast"])
        self.ok(s, "edit", edits=[{"old": "", "new": "=== end 끝"}])
        self.assertEqual(len(store.load_draft(self.ws, "p012-02")["steps"]), 3)
        self.ok(s, "edit", edits=[{"old": "=== end 끝", "new": "=== end BAD"}])  # 깨진 원고는 화면에 내지 않는다
        self.assertEqual(store.load_draft(self.ws, "p012-02")["steps"][2]["title"], "끝")

    def test_every_letter_needs_a_meaning_before_finish(self):
        s = self.open()
        self.assertIn("what Q means", self.ok(s, "edit", source=SOURCE + "eq Q\n")["text"])
        self.assertIn("what Q means", self.bad(s, "finish"))
        self.ok(s, "look", step="leak")
        head = "a = 1 in [1, 4]\n"
        self.ok(s, "edit", edits=[{"old": head + "\n===", "new": head + "symbols\n  Q | 물의 양 | L\n\n==="}])
        self.assertIn(": fast", self.bad(s, "finish"))  # 뜻이 새로 보이는 단계만 다시 본다
        self.ok(s, "look", step="fast")
        self.ok(s, "edit", edits=[{"old": "물의 양", "new": "남은 물의 양"}])
        self.assertIn(": fast", self.bad(s, "finish"))
        self.ok(s, "look", step="fast")
        self.ok(s, "finish")

    def test_a_key_equation_must_be_read_in_pieces(self):
        s = self.open()
        self.ok(s, "edit", source=SOURCE + "eq P\n")
        self.assertIn("read it in pieces", self.bad(s, "finish"))

    def test_what_the_app_cannot_judge_is_asked_once(self):
        s = self.open()
        self.assertNotIn("single letters", self.ok(s, "edit", source=SOURCE + "eq O\n")["text"])
        self.ok(s, "look", shots=[{"step": "leak"}, {"step": "fast"}])
        self.assertIn("only single letters", self.bad(s, "finish"))
        self.assertFalse(s.finished)
        self.ok(s, "finish")
        self.assertTrue(s.finished)

    def test_crowded_text_is_told_but_never_blocks(self):
        s = self.open()
        told = self.ok(s, "edit", source=SOURCE + "text\n  TIGHT\n")["text"]
        self.assertIn("Written without problems", told)
        self.assertIn("the text overlaps", told)
        self.assertIn("the text overlaps", self.ok(s, "look", shots=[{"step": "leak"}, {"step": "fast"}])["text"])
        self.assertIn("on purpose", self.bad(s, "finish"))
        self.assertFalse(s.finished)
        self.ok(s, "finish")
        self.assertTrue(s.finished)

    def test_edits_are_exact_and_all_or_nothing(self):
        s = self.open()
        self.ok(s, "edit", source=SOURCE)
        self.assertIn("2 times", self.bad(s, "edit", edits=[{"old": "물이 줄어요", "new": "x"}]))
        self.assertIn("0 times", self.bad(s, "edit", edits=[{"old": "빨리", "new": "천천히"}, {"old": "없는 말", "new": "x"}]))
        self.assertEqual(s.source, SOURCE)
        self.assertIn("nothing changed", self.bad(s, "edit", source=SOURCE))
        self.bad(s, "edit")

    def test_look_refuses_unknown_steps_sliders_and_too_many(self):
        s = self.open()
        self.ok(s, "edit", source=SOURCE)
        self.assertIn("leak, fast", self.bad(s, "look", step="nope"))
        self.assertIn("no slider b", self.bad(s, "look", step="fast", values={"b": 1}))
        self.assertIn("at most 4", self.bad(s, "look", shots=[{}] * 5))

    def test_problem_shows_the_book_and_the_old_board(self):
        res = self.ok(self.open("p012-01"), "problem")
        self.assertIn("old board", res["text"])
        self.assertIn("your board is empty", res["text"])
        self.assertIn("empty", self.ok(self.open(), "problem")["text"])

    def test_help_cards(self):
        s = self.open()
        self.assertEqual(self.ok(s, "help", card="board")["text"], prompt.cards()["board"])
        for name in ("laplace", "circuits", "fields"):
            self.assertIn(f"- {name}: ", self.ok(s, "help")["text"])
        self.assertIn("No such card", self.ok(s, "help", card="nope")["text"])

    def test_unknown_tool(self):
        self.assertIn("unknown tool", self.bad(self.open(), "run"))


class ChatTest(Base):
    def test_a_clean_edit_is_saved_and_told_to_the_page(self):
        saved = []
        s = self.open("p012-01", "chat", saved=lambda board, changed, show: saved.append((board["version"], changed, show)))
        self.assertIn("version 2", self.ok(s, "edit", edits=[{"old": "=== feel 코일이 있으면", "new": "=== feel 느리게, 코일이 있으면"}])["text"])
        self.assertEqual(saved, [(2, ["feel"], "feel")])
        board = store.load(self.ws, "p012-01")
        self.assertEqual((board["version"], board["from"]), (2, "chat"))
        self.ok(s, "edit", edits=[{"old": "느리게", "new": "아주 느리게"}], show="tau")
        self.assertEqual(saved[1], (3, ["feel"], "tau"))

    def test_a_broken_edit_leaves_the_board_alone(self):
        s = self.open("p012-01", "chat")
        before = store.load(self.ws, "p012-01")
        text = self.bad(s, "edit", edits=[{"old": "=== feel 코일이", "new": "=== feel BAD 코일이"}])
        self.assertIn("not saved", text)
        self.assertIn("bad line", text)
        self.assertEqual(store.load(self.ws, "p012-01"), before)
        self.assertEqual(s.source, before["source"])

    def test_an_older_board_without_meanings_can_still_be_edited(self):
        s = self.open("p012-01", "chat")
        text = self.ok(s, "edit", edits=[{"old": "=== feel 코일이 있으면", "new": "=== more 하나 더\neq Q\n\n=== feel 코일이 있으면"}])["text"]
        self.assertIn("Saved as version 2", text)
        self.assertIn("what Q means", text)
        self.assertNotIn("read it in pieces", self.ok(s, "edit", edits=[{"old": "eq Q", "new": "eq P"}])["text"])  # 고칠 때마다 조르지 않는다

    def test_there_is_nothing_to_finish(self):
        self.assertIn("unknown tool", self.bad(self.open("p012-01", "chat"), "finish"))

    def test_look_starts_where_the_learner_is(self):
        s = self.open("p012-01", "chat", view={"step": "tau"})
        self.ok(s, "look")
        self.assertEqual(self.room.works[-1]["shots"][0]["step"], "tau")


class DoorTest(Base):
    def test_only_an_open_session_of_this_book_answers(self):
        s = self.open()
        self.assertFalse(session.call(self.ws, {"session": s.id, "name": "problem"})["error"])
        self.assertTrue(session.call(self.ws, {"session": "nope", "name": "problem"})["error"])
        self.assertIsNone(session.get(s.id, "other"))
        s.__exit__()
        self.assertTrue(session.call(self.ws, {"session": s.id, "name": "problem"})["error"])

    def test_no_room_is_told_to_the_ai(self):
        self.room.opened = False
        s = self.open()
        self.assertIn("no room", self.bad(s, "edit", source=SOURCE))
        self.assertEqual(s.source, "")


if __name__ == "__main__":
    unittest.main()
