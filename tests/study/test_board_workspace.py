"""The `workspace` tool: working files, preview contract, publish gating, and experiments kept with a board."""
import base64
import json
import os
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from easyread.engines import chat_tools
from easyread.library.store import Workspace
from easyread.study import mcp_server
from easyread.study.board import artifact, results, runtime, session, store, workspace
from easyread.study.board.room import Room, RoomError
from tests.study import sample
from tests.study.fake_room import FakeRoom

BY = {"model": "Claude Sonnet", "engine": "claude", "effort": ""}
PID = "p012-02"


def jpeg(mark: str) -> str:
    return base64.b64encode(b"\xff\xd8\xff\xe0" + mark.encode()).decode("ascii")


FILES = {"main.js": "document.body.append('SOURCE-MARK');", "style.css": "body { color: teal; }"}


class LabRoom(FakeRoom):
    """Draws boards like FakeRoom, reports `result` cells, and answers experiments with `answer`."""

    def __init__(self):
        super().__init__()
        self.sent, self.answer = [], {"ok": True, "image": jpeg("default"), "text": "60 Hz"}

    def run(self, work, cancel=None, limit=90):
        if work["kind"] == "artifact":
            self.sent.append((work, cancel, limit))
            if isinstance(self.answer, BaseException):
                raise self.answer
            return self.answer
        res = super().run(work, cancel, limit)
        lines = work["source"].split("\n")
        for step in res.get("steps") or []:
            ids = [x.split()[1] for x in lines[step["line"]:step["end"]] if x.startswith("result ")]
            step.update({"resultIds": ids} if ids else {})
        return res


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        on = mock.patch.dict(os.environ, {runtime.ENV: "1"})
        on.start()
        self.addCleanup(on.stop)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.room = LabRoom()

    def open(self, mode="make", pid=PID, **more):
        s = session.Session(self.room, self.ws, pid, mode, BY, **more)
        s.__enter__()
        self.addCleanup(s.__exit__)
        return s

    def ok(self, s, action, **args):
        res = s.call("workspace", {"action": action, **args})
        self.assertFalse(res["error"], res["text"])
        return res

    def bad(self, s, action, sent=0, **args):
        before = len(self.room.sent)
        res = s.call("workspace", {"action": action, **args})
        self.assertTrue(res["error"], res["text"])
        self.assertEqual(res["images"], [])
        self.assertEqual(len(self.room.sent), before + sent)
        return res["text"]

    def publish(self, s, title="Rotating field", description="Swap two phases and watch the direction."):
        return json.loads(self.ok(s, "publish", title=title, description=description)["text"])


class GateTest(Base):
    def test_offered_before_program_and_only_with_it(self):
        self.assertEqual(mcp_server.tools(), (*mcp_server.TOOLS, "workspace", "program"))
        s = self.open()
        kit = mcp_server.kit("http://127.0.0.1:1", "tok", self.ws.id, s)
        self.assertEqual(chat_tools.mcp_names(kit), (*mcp_server.TOOLS, "workspace", "program"))
        definition = next(d for d in kit["defs"] if d["name"] == "workspace")
        self.assertEqual(definition["inputSchema"]["properties"]["action"]["enum"],
                         ["list", "read", "write", "remove", "reset", "load", "packages", "preview", "publish", "skills", "skill", "search", "fork"])
        for value in ("", "0", "true"):
            with mock.patch.dict(os.environ, {runtime.ENV: value}):
                self.assertEqual(mcp_server.tools(), mcp_server.TOOLS)
                self.assertIn("unknown tool", self.bad(s, "list"))
        off = mcp_server.Server({runtime.ENV: "0"}, lambda *a: self.fail("must not be sent"))
        self.assertTrue(off.call("workspace", {"action": "list"})["isError"])


class FilesTest(Base):
    def test_files_are_listed_read_removed_and_reset(self):
        s = self.open()
        self.assertEqual(json.loads(self.ok(s, "list")["text"]), {"files": [], "bytes": 0})
        self.ok(s, "write", files=FILES)
        listed = json.loads(self.ok(s, "write", files={"index.html": "<p>각도</p>"})["text"])
        self.assertEqual([x["name"] for x in listed["files"]], ["index.html", "main.js", "style.css"])
        self.assertEqual(listed["files"][0]["bytes"], len("<p>각도</p>".encode()))
        self.assertEqual(self.ok(s, "read", path="main.js")["text"], FILES["main.js"])
        self.ok(s, "remove", path="style.css")
        self.assertIn("no file called style.css", self.bad(s, "read", path="style.css"))
        self.assertIn("no file called Main.js", self.bad(s, "remove", path="Main.js"))
        self.assertEqual(json.loads(self.ok(s, "reset")["text"])["files"], [])
        self.assertEqual(self.open().workspace.files, {})
        three, = json.loads(self.ok(s, "packages")["text"])["packages"]
        self.assertEqual((three["name"], three["version"], three["global"]), ("three", "0.188.0", "THREE"))
        self.assertEqual(self.room.sent, [])

    def test_a_write_is_all_or_nothing(self):
        s = self.open()
        self.ok(s, "write", files=FILES)
        for name in ("../a.js", "a/b.js", "C:a.js", "a.js\n", "1.js", "a.mjs", "a.JS", ".js", "가.js", "a" * 49 + ".js", "a.b.js", ""):
            with self.subTest(name=name):
                self.assertIn("file name", self.bad(s, "write", files={"main.js": "changed", name: "x"}))
        for files, word in (({"main.js": "changed", "b.js": 3}, "b.js must be text"), ({"main.js": "a\0"}, "NUL"),
                            ({"main.js": "\ud800"}, "not valid text"), ({}, "give files"), ([], "give files"), ("x", "give files"),
                            ({"main.js": "changed", "b.js": "x" * artifact.MAX_FILE_BYTES}, "too large"),
                            ({"main.js": "changed", **{f"f{i}.js": "" for i in range(11)}}, "too many files")):
            with self.subTest(word=word):
                self.assertIn(word, self.bad(s, "write", files=files))
        self.assertEqual(s.workspace.files, FILES)

    def test_limits_count_bytes_of_everything_together(self):
        s = self.open()
        self.ok(s, "write", files={"a" * 48 + ".js": "가" * 20_000, "main.js": "x" * (artifact.MAX_FILE_BYTES - 60_000)})
        self.assertIn("too large: 65537", self.bad(s, "write", files={"b.css": "x"}))
        self.ok(s, "reset")
        self.ok(s, "write", files={f"f{i}.css": "" for i in range(artifact.MAX_FILES)})
        self.assertIn("too many", self.bad(s, "write", files={"main.js": ""}))
        self.ok(s, "write", files={"f0.css": "a{}"})

    def test_each_action_takes_only_its_own_fields(self):
        s = self.open()
        for args in ({"action": "run"}, {"action": None}, {"action": ["list"]}, {}):
            self.assertIn("action must be one of", s.call("workspace", args)["text"])
        self.assertIn("unexpected field for list: path", self.bad(s, "list", path="main.js"))
        self.assertIn("unexpected field for publish: libraries", self.bad(s, "publish", title="A", description="B", libraries=[]))
        self.assertIn("read needs path", self.bad(s, "read"))
        self.assertIn("publish needs title and description", self.bad(s, "publish", title=None))


class PreviewTest(Base):
    def test_the_desktop_gets_the_contract_and_the_ai_gets_the_screenshot(self):
        cancel = threading.Event()
        s = self.open(cancel=cancel)
        self.ok(s, "write", files=FILES)
        steps = [{"type": "click", "id": "swap"}, {"type": "input", "id": "frequency", "value": "30"}]
        res = self.ok(s, "preview", libraries=["three"], actions=steps)
        work, got_cancel, limit = self.room.sent[-1]
        self.assertEqual(work, {"kind": "artifact", "paper": self.ws.id, "session": s.id, "files": FILES, "libraries": ["three"], "actions": steps})
        self.assertIs(got_cancel, cancel)
        self.assertEqual(limit, runtime.LIMIT)
        self.assertEqual(res["images"], [jpeg("default")])
        self.assertIn("60 Hz", res["text"])
        self.ok(s, "preview")
        self.assertEqual((self.room.sent[-1][0]["libraries"], self.room.sent[-1][0]["actions"]), ([], []))
        content = mcp_server.Server({runtime.ENV: "1"}, s.call).call("workspace", {"action": "preview"})["content"]
        self.assertEqual(content[1], {"type": "image", "data": jpeg("default"), "mimeType": "image/jpeg"})

    def test_bad_requests_never_reach_the_desktop(self):
        s = self.open()
        self.assertIn("main.js is missing", self.bad(s, "preview"))
        self.ok(s, "write", files=FILES)
        for libraries in (["three", "three"], ["d3"], "three", [3], [["three"]], {}):
            with self.subTest(libraries=libraries):
                self.assertIn("libraries must", self.bad(s, "preview", libraries=libraries))
        click = {"type": "click", "id": "a"}
        for actions in ([click] * 7, "click", [None], [{"type": "drag", "id": "a"}], [{"type": ["click"], "id": "a"}], [{"type": "click"}],
                        [{**click, "value": "1"}], [{"type": "input", "id": "a"}], [{"type": "input", "id": "a", "value": 30}],
                        [{"type": "input", "id": "a", "value": "x" * 129}], [{"type": "input", "id": "a", "value": "\ud800"}],
                        [{"type": "click", "id": "#a"}], [{"type": "click", "id": "a\n"}], [{"type": "click", "id": "a" * 49}]):
            with self.subTest(actions=str(actions)[:60]):
                self.assertIn("action", self.bad(s, "preview", actions=actions))

    def test_malformed_answers_are_errors_and_long_text_is_cut(self):
        s = self.open()
        self.ok(s, "write", files=FILES)
        good = {"ok": True, "image": jpeg("x"), "text": ""}
        big = base64.b64encode(b"\xff\xd8\xff" + b"x" * artifact.MAX_IMAGE).decode()
        for answer in (None, [], {}, {**good, "ok": 1}, {**good, "text": None}, {"ok": True, "text": ""}, {**good, "image": ""},
                       {**good, "image": "data:image/jpeg;base64," + jpeg("x")}, {**good, "image": base64.b64encode(b"\x89PNG....").decode()},
                       {**good, "image": jpeg("x") + "\n"}, {**good, "image": [jpeg("x")]}, {**good, "image": big}):
            with self.subTest(answer=str(answer)[:60]):
                self.room.answer = answer
                self.bad(s, "preview", sent=1)
                self.assertIn("preview the current files first", self.bad(s, "publish", title="A", description="B"))
        self.room.answer = {**good, "text": "y" * 5000}
        self.assertEqual(self.ok(s, "preview")["text"].count("y" * artifact.MAX_TEXT), 1)
        self.assertNotIn("y" * (artifact.MAX_TEXT + 1), self.ok(s, "preview")["text"])

    def test_a_refusal_ends_previews_but_not_the_lesson(self):
        s = self.open()
        self.ok(s, "write", files=FILES)
        self.room.answer = {"ok": False, "text": "Permission denied", "blocked": True}
        self.assertIn("Permission denied", self.bad(s, "preview", sent=1))
        self.room.answer = {"ok": True, "image": jpeg("x"), "text": ""}
        self.assertIn("not allowed in this session", self.bad(s, "preview"))
        self.bad(s, "publish", title="A", description="B")
        self.ok(s, "read", path="main.js")
        self.assertFalse(s.call("edit", {"source": "title A\n=== a A\ntext\n  ok"})["error"])

    def test_the_work_log_never_holds_sources_pictures_or_console_text(self):
        s = self.open()
        self.ok(s, "write", files=FILES)
        self.room.answer = {"ok": True, "image": jpeg("x"), "text": "CONSOLE-MARK"}
        self.ok(s, "preview")
        self.publish(s)
        for answer in ({"ok": False, "text": "CONSOLE-MARK line 1"}, RoomError("CONSOLE-MARK")):
            self.room.answer = answer
            self.assertIn("CONSOLE-MARK", self.bad(s, "preview", sent=1))
        rows = s.trace.rows()
        self.assertEqual([r["action"] for r in rows], ["write", "preview", "publish", "preview", "preview"])
        self.assertEqual(rows[-1]["found"], [{"kind": "error", "text": workspace.FAILED}])
        for secret in ("CONSOLE-MARK", "SOURCE-MARK", jpeg("x")):
            self.assertNotIn(secret, json.dumps(rows))


class PublishTest(Base):
    def test_only_the_files_seen_in_their_default_state_can_be_published(self):
        s = self.open()

        def refused():
            self.assertIn("preview the current files first", self.bad(s, "publish", title="A", description="B"))

        def shown(mark, **args):
            self.room.answer = {"ok": True, "image": jpeg(mark), "text": ""}
            return self.ok(s, "preview", **args)["text"]
        click = [{"type": "click", "id": "swap"}]
        self.ok(s, "write", files=FILES)
        refused()
        self.assertIn("Preview the default state", shown("clicked", actions=click))
        refused()
        self.assertIn("Ready to publish", shown("default"))
        self.assertIn("Ready to publish", shown("clicked", actions=click))
        self.ok(s, "write", files={"main.js": FILES["main.js"]})  # the same text is not a change
        key = self.publish(s)["cell"].split()[1]
        self.assertEqual(s.results.items[key]["image"], jpeg("default"))
        for change in ({"action": "write", "files": {"main.js": "2"}}, {"action": "remove", "path": "style.css"}):
            shown("default")
            s.call("workspace", change)
            refused()
        shown("default")
        shown("three", libraries=["three"], actions=click)
        refused()
        for answer in ({"ok": False, "text": "ReferenceError"}, RoomError("the preview did not answer in time")):
            shown("default")
            self.room.answer = answer
            self.bad(s, "preview", sent=1, actions=click)
            refused()
        shown("default")
        self.bad(s, "preview", actions="bad")  # nothing ran, so nothing was disproved
        self.publish(s)
        self.ok(s, "reset")
        refused()

    def test_the_result_is_fixed_and_the_ai_gets_a_summary(self):
        s = self.open()
        self.ok(s, "write", files=FILES)
        self.ok(s, "preview", libraries=["three"])
        told = self.publish(s, title="  Field ")
        key = told["cell"].removeprefix("result ")
        self.assertEqual({k: told[k] for k in ("kind", "title", "files", "libraries")},
                         {"kind": "artifact", "title": "Field", "files": ["main.js", "style.css"], "libraries": ["three"]})
        self.assertNotIn("SOURCE-MARK", json.dumps(told))
        item = s.results.items[key]
        self.assertEqual(list(item), ["id", "kind", "version", "title", "description", "files", "libraries", "image"])
        self.assertEqual(self.publish(s, title="Field")["cell"], told["cell"])
        self.ok(s, "write", files={"main.js": "changed"})
        self.assertEqual(item["files"], FILES)
        self.ok(s, "preview")
        for title, description in (("", "B"), ("a\nb", "B"), ("x" * 81, "B"), (3, "B"), ("A", " "), ("A", "x" * 241)):
            self.bad(s, "publish", title=title, description=description)

    def test_cancelling_a_waiting_preview_frees_the_queue_and_needs_a_new_preview(self):
        self.room, cancel, seen = Room(), threading.Event(), []

        def desktop():
            work = self.room.next(5)
            seen.append(work)
            cancel.set()
        taker = threading.Thread(target=desktop)
        taker.start()
        self.addCleanup(taker.join)
        while not self.room.open():
            time.sleep(0.005)
        s = self.open(cancel=cancel)
        s.call("workspace", {"action": "write", "files": FILES})
        res = s.call("workspace", {"action": "preview"})
        self.assertTrue(res["error"], res["text"])
        self.assertEqual((seen[0]["kind"], seen[0]["files"]), ("artifact", FILES))
        self.assertFalse(self.room.pending(seen[0]["id"]))
        self.assertFalse(self.room.done(seen[0]["id"], {"ok": True, "image": jpeg("late"), "text": ""}))
        self.assertTrue(s.call("workspace", {"action": "publish", "title": "A", "description": "B"})["error"])
        self.assertEqual(s.workspace.files, FILES)


class SavedTest(Base):
    def lesson(self, s, files, title):
        """Write, preview, publish and place one experiment. Gives its result id."""
        self.ok(s, "write", files=files)
        self.ok(s, "preview")
        cell = self.publish(s, title=title)["cell"]
        res = s.call("edit", {"source": f"title Motor\n=== field Field\ntext\n  Look.\n{cell}\n"})
        self.assertFalse(res["error"], res["text"])
        return cell.split()[1]

    def test_a_saved_experiment_is_loaded_changed_and_undone(self):
        first = self.lesson(self.open("chat"), FILES, "Field")
        board = store.load(self.ws, PID)
        self.assertEqual(list(board["results"]), [first])
        told, = results.step_data(board, board["steps"][0])
        self.assertEqual((told["title"], told["files"]), ("Field", ["main.js", "style.css"]))
        self.assertFalse({"image", "version"} & set(told))
        s = self.open("chat")
        loaded = json.loads(self.ok(s, "load", resultId=first)["text"])
        self.assertEqual((loaded["title"], loaded["libraries"]), ("Field", []))
        self.assertEqual(s.workspace.files, FILES)
        self.bad(s, "publish", title="A", description="B")
        second = self.lesson(s, {"main.js": "swapped"}, "Swapped")
        now = store.load(self.ws, PID)["results"]
        self.assertEqual((list(now), now[second]["files"]), ([second], {**FILES, "main.js": "swapped"}))
        back = results.playback(store.back(self.ws, PID))
        self.assertEqual(back["results"][first]["files"], FILES)
        self.ok(self.open("make"), "load", resultId=first)

    def test_load_takes_only_valid_experiments_saved_with_this_problem(self):
        s = self.open("chat")
        key = self.lesson(s, FILES, "Field")
        other = self.open("chat", pid="p012-01")
        self.assertIn("Saved: none", self.bad(other, "load", resultId=key))
        self.ok(s, "write", files={"main.js": "unsaved"})
        self.ok(s, "preview")
        unsaved = self.publish(s)["cell"].split()[1]
        self.assertIn(key + " (Field)", self.bad(s, "load", resultId=unsaved))
        self.assertEqual(s.workspace.files["main.js"], "unsaved")
        for value in ("../board", key.upper(), key + "\n", 3):
            self.assertIn("64 characters", self.bad(s, "load", resultId=value))
        path = store.folder(self.ws, PID) / "board.json"
        board = json.loads(path.read_text("utf-8"))
        board["results"][key]["files"]["main.js"] += " tampered"
        path.write_text(json.dumps(board), "utf-8")
        self.assertIn("Saved: none", self.bad(self.open("chat"), "load", resultId=key))
        self.assertEqual(results.playback(board)["results"], {})


class ResultsTest(unittest.TestCase):
    DATA = {"version": 1, "title": "Field", "description": "Watch it turn.", "files": FILES, "libraries": [], "image": jpeg("x")}

    def test_only_the_exact_shape_is_stored_and_order_does_not_change_the_id(self):
        pool = results.Results({})
        for patch in ({"version": 2}, {"version": True}, {"version": "1"}, {"extra": 1}, {"files": {"a.js": ""}}, {"files": []},
                      {"libraries": ["d3"]}, {"libraries": None}, {"image": "not a picture"}, {"description": "a\nb"}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                pool.publish({**self.DATA, **patch})
        self.assertFalse(pool.items)
        cell = pool.publish(self.DATA)["cell"]
        self.assertEqual(pool.publish({**self.DATA, "files": dict(reversed(FILES.items()))})["cell"], cell)
        with self.assertRaises(ValueError):
            pool.add("artifact", json.dumps(self.DATA))
        saved = json.loads(json.dumps(pool.items, sort_keys=True))
        self.assertEqual(results.Results({"results": saved}).items, pool.items)

    def test_a_damaged_experiment_does_not_take_the_others_with_it(self):
        pool = results.Results({})
        pool.add("table", json.dumps({"title": "T", "columns": ["a"], "rows": [[1]]}))
        table = next(iter(pool.items))
        key = pool.publish(self.DATA)["cell"].split()[1]
        for patch in ({"image": 3}, {"files": {"main.js": None}}, {"libraries": {}}, {"kind": "picture"}, {"kind": []}):
            with self.subTest(patch=patch):
                self.assertEqual(list(results.Results({"results": {**pool.items, key: {**pool.items[key], **patch}}}).items), [table])

    def test_one_result_and_the_session_stay_within_their_budgets(self):
        image = base64.b64encode(b"\xff\xd8\xff" + b"x" * (artifact.MAX_IMAGE // 4 * 3 - 3)).decode()
        self.assertEqual(len(image), artifact.MAX_IMAGE)
        pool = results.Results({})
        with self.assertRaisesRegex(ValueError, "Shorten the files"):  # control characters grow six times in JSON
            pool.publish({**self.DATA, "image": image, "files": {"main.js": "\x01" * artifact.MAX_FILE_BYTES}})
        kept = 0
        with self.assertRaisesRegex(ValueError, "budget"):
            for kept in range(results.MAX_ITEMS):
                pool.publish({**self.DATA, "title": str(kept), "image": image, "files": {"main.js": "x" * artifact.MAX_FILE_BYTES}})
        self.assertEqual(len(pool.items), kept)
        self.assertLessEqual(pool.size, results.MAX_SESSION_BYTES)
        pool.publish({**self.DATA, "title": "0", "image": image, "files": {"main.js": "x" * artifact.MAX_FILE_BYTES}})


if __name__ == "__main__":
    unittest.main()
