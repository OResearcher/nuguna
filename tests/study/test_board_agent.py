"""해설 하나를 처음부터 만드는 길（board/agent.py）과 채팅 한 번（live.py）. 엔진 대신 도구를 직접 부르는 대역을 쓴다."""
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from easyread.engines import catalog
from easyread.engines.engines import Cancelled, EngineError
from easyread.library.store import Workspace
from easyread.study import files, live
from easyread.study.board import agent, session, store
from tests.study import sample
from tests.study.fake_room import SOURCE, FakeRoom

BY = {"model": "Claude Sonnet", "engine": "claude", "effort": ""}
CLAUDE = {"engine": "claude", "claude": {}}


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.app = SimpleNamespace(board_room=FakeRoom(), base="http://127.0.0.1:1", token="tok")

    def make(self, play, pid="p012-02", cancel=None, ecfg=CLAUDE, **more):
        """play(call) 이 AI 의 일을 한다. call(name, **args) 은 MCP 가 부르는 것과 같은 문이다."""
        def fake(ecfg, text, cwd, stop, meter, spec, limit):
            self.prompt, env = text, spec["env"]
            self.assertEqual((env["NUGUNA_TOKEN"], env["NUGUNA_PAPER"]), ("tok", self.ws.id))
            play(lambda name, **args: session.call(self.ws, {"session": env["NUGUNA_SESSION"], "name": name, "args": args}))
            yield "끝"
        with mock.patch("easyread.chat.chat.agent", fake):
            return agent.make(self.app, self.ws, pid, ecfg, BY, cancel or threading.Event(), **more)


class MakeTest(Base):
    @staticmethod
    def good(call):
        call("edit", source=SOURCE)
        call("look", shots=[{"step": "leak"}, {"step": "fast"}])
        call("finish", answer={"no": 4, "text": "500"})

    def test_a_finished_board_is_saved(self):
        told = []
        board = self.make(self.good, tell=lambda *a: told.append(a), request="더 쉽게")
        self.assertEqual((board["version"], board["from"], board["title"], len(board["steps"])), (1, "make", "물통이 새요", 2))
        self.assertEqual(store.load(self.ws, "p012-02")["source"], SOURCE)
        self.assertIsNone(store.load_draft(self.ws, "p012-02"))
        self.assertIn("더 쉽게", self.prompt)
        self.assertIn("look", [t[0] for t in told])
        self.assertEqual(files.problem(self.ws, "p012-02")["answer"]["from"], "book")  # 책의 답은 바꾸지 않는다

    def test_what_the_ai_did_is_kept_with_the_board(self):
        def play(call):
            call("problem")
            call("edit", source=SOURCE + "BAD")
            call("edit", source=SOURCE)
            call("finish")  # 아직 보지 않았다
            self.good(lambda name, **args: name == "edit" or call(name, **args))
        board = self.make(play, "p012-01", request="더 쉽게")
        log = board["log"]
        self.assertEqual([r["do"] for r in log], ["problem", "edit", "edit", "finish", "look", "finish", "said"])
        self.assertEqual((log[1]["found"][0]["kind"], log[1]["whole"], log[1]["steps"], log[2]["steps"]), ("problem", True, ["leak", "fast"], ["fast"]))
        self.assertEqual((log[3]["back"], log[3]["found"][0]["kind"], "back" in log[5]), (True, "unseen", False))
        self.assertTrue(all("took" in r for r in log[:-1]))
        now, old = store.records(self.ws, "p012-01")
        self.assertEqual((now["version"], now["model"], now["request"], now["log"]), (2, "Claude Sonnet", "더 쉽게", log))
        self.assertEqual((old["version"], old["log"]), (1, None))  # 기록을 남기기 전의 해설
        store.back(self.ws, "p012-01", 1)
        self.assertEqual(store.back(self.ws, "p012-01", 2)["log"], log)  # 되돌리면 그 판의 기록도 따라온다

    def test_a_tool_that_fails_leaves_its_reason(self):
        def play(call):
            call("look", step="none")
            self.good(call)
        row = self.make(play)["log"][0]
        self.assertEqual((row["do"], row["found"][0]["kind"]), ("look", "error"))

    def test_making_again_keeps_the_old_version(self):
        self.make(self.good, "p012-01")
        self.assertIn("옛 원고", self.prompt)
        self.assertEqual([r["version"] for r in store.history(self.ws, "p012-01")], [1])

    def test_answer_is_kept_when_the_book_has_none(self):
        page = files.load_page(self.ws, 12)
        page["problems"][1]["answer"] = {"no": 0, "text": "", "box": None, "from": ""}
        files.save_page(self.ws, 12, page["problems"], page["by"])
        self.make(self.good)
        self.assertEqual({k: files.problem(self.ws, "p012-02")["answer"][k] for k in ("no", "text", "from")}, {"no": 4, "text": "500", "from": "ai"})

    def test_unfinished_but_seen_work_counts(self):
        def play(call):
            call("edit", source=SOURCE)
            call("look", shots=[{"step": "leak"}, {"step": "fast"}])
        self.assertEqual(self.make(play)["title"], "물통이 새요")

    def test_giving_up_saves_nothing_and_keeps_the_old_one(self):
        before = store.load(self.ws, "p012-01")
        for play in (lambda call: None, lambda call: call("edit", source=SOURCE), lambda call: call("edit", source=SOURCE + "BAD")):
            with self.assertRaises(EngineError):
                self.make(play, "p012-01")
            self.assertIsNone(store.load_draft(self.ws, "p012-01"))
        self.assertEqual(store.load(self.ws, "p012-01"), before)

    def test_cancel_drops_the_draft(self):
        cancel = threading.Event()

        def play(call):
            call("edit", source=SOURCE)
            cancel.set()
            raise Cancelled()
        with self.assertRaises(Cancelled):
            self.make(play, cancel=cancel)
        self.assertIsNone(store.load(self.ws, "p012-02"))
        self.assertIsNone(store.load_draft(self.ws, "p012-02"))

    def test_any_engine_whose_model_sees_pictures_can_make_one(self):
        def blocked(engine, **row):
            with mock.patch.object(catalog, "find", return_value=row), mock.patch.object(catalog, "listing"):
                try:
                    agent.ready(self.app.board_room, {"engine": engine, engine: {"model": "m"}})
                except ValueError as e:
                    return str(e)
            return ""
        for engine in ("opencode", "agy", "dsh", "openai"):
            self.assertEqual(blocked(engine, vision=True, tools=True), "", engine)
            self.assertEqual(blocked(engine, vision=True), "", engine)
            why = [blocked(engine, vision=False, tools=True), blocked(engine, vision=True, tools=False), blocked(engine)]
            self.assertTrue(all(why), engine)
            self.assertEqual(len(set(why)), 3, engine)  # 까닭이 저마다 다르다
        self.assertEqual(blocked("claude"), "")
        self.assertTrue(blocked("grok", vision=True, tools=True))  # 도구를 이을 길이 없다

    def test_an_engine_that_stops_early_is_told_what_is_left(self):
        said = []

        def fake(ecfg, text, cwd, stop, meter, kit, limit):
            say = lambda: said.append(kit["go_on"]())  # noqa: E731
            say()
            kit["call"]("edit", {"source": SOURCE})
            say()
            kit["call"]("look", {"shots": [{"step": "leak"}, {"step": "fast"}]})
            say()
            kit["call"]("finish", {})
            say()
            yield ""
        with mock.patch("easyread.chat.chat.agent", fake):
            agent.make(self.app, self.ws, "p012-02", CLAUDE, BY, threading.Event())
        for text, word in zip(said, ("`edit`", "leak", "`finish`")):
            self.assertIn(word, text)
        self.assertEqual(said[3], "")

    def test_nudging_ends(self):
        said = []

        def fake(ecfg, text, cwd, stop, meter, kit, limit):
            while more := kit["go_on"]():
                said.append(more)
            yield ""
        with mock.patch("easyread.chat.chat.agent", fake), self.assertRaises(EngineError):
            agent.make(self.app, self.ws, "p012-02", CLAUDE, BY, threading.Event())
        self.assertEqual(len(said), agent.NUDGES)

    def test_needs_the_window_and_an_engine_with_tools(self):
        with self.assertRaises(ValueError):
            self.make(self.good, ecfg={"engine": "openai"})
        self.app.board_room.opened = False
        with self.assertRaises(ValueError):
            self.make(self.good)


class TurnTest(Base):
    def test_an_edit_is_saved_and_sent_down_the_chat_stream(self):
        sent = []
        with live.Turn(self.app, self.ws, {"problem": "p012-01", "step": "tau"}, BY, threading.Event()) as turn:
            turn.attach(sent.append)
            res = session.call(self.ws, {"session": turn.id, "name": "edit", "args": {"edits": [{"old": "=== tau 시정수는", "new": "=== tau 이 시정수는"}]}})
            self.assertFalse(res["error"], res["text"])
        edit = {"problem": "p012-01", "version": 2, "steps": ["tau"], "show": "tau"}
        self.assertEqual((sent, turn.edits), ([{"study_edit": edit}], [edit]))
        self.assertIsNone(session.get(turn.id, self.ws.id))

    def test_a_broken_stream_does_not_lose_the_edit(self):
        def broken(_):
            raise OSError("closed")
        turn = live.Turn(self.app, self.ws, {"problem": "p012-01"}, BY, threading.Event())
        turn.attach(broken)
        turn.send({"a": 1})
        with self.assertRaises(OSError):
            turn.send({"a": 1}, strict=True)


if __name__ == "__main__":
    unittest.main()
