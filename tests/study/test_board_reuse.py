"""Starting an experiment from something that exists: search, fork, and what the learner allowed other problems to copy."""
import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from easyread.app import config
from easyread.library.store import Workspace
from easyread.server import server
from easyread.study import manage, mcp_server
from easyread.study.board import artifact, prompt, results, reuse, runtime, share, store, workspace
from easyread.study.board.room import RoomError
from tests.study import sample
from tests.study.fake_room import FakeRoom
from tests.study.test_board_workspace import BY, FILES, PID, Base, LabRoom, jpeg

OTHER, THIRD = "p012-03", "p013-01"
TOOL = {"id": "a" * 64, "name": "Coil energy", "language": "python", "checks": 2, "inputs": [{"key": "L", "type": "number"}]}


def experiment(title="Coil field", description="Raise the current and watch the arrows.", mark="OTHER-SOURCE", **more):
    return {"version": 1, "title": title, "description": description, "files": {"main.js": f"document.title = '{mark}';"},
            "libraries": [], "image": jpeg("other"), **more}


def save(ws, pid, *experiments, origin="make"):
    """A saved lesson of another problem, with private words in everything that is not an experiment."""
    kept = results.Results({})
    ids = [kept.publish(x)["cell"].split()[1] for x in experiments]
    store.save(ws, pid, "title PRIVATE\n\n=== a PRIVATE\n" + "".join(f"result {i}\n" for i in ids), "PRIVATE",
               [{"id": "a", "title": "PRIVATE", "resultIds": ids}], BY, origin, results=kept.items, request="PRIVATE", log=[{"say": "PRIVATE"}])
    return ids


class ToolRoom(LabRoom):
    """Also answers the questions about program tools."""

    def __init__(self):
        super().__init__()
        self.asked, self.desktop = [], {"mode": "workspace", "approval": "auto", "python": True, "javascript": True, "tools": [TOOL]}

    def run(self, work, cancel=None, limit=90):
        if work["kind"] != "program":
            return super().run(work, cancel, limit)
        self.asked.append(work)
        if isinstance(self.desktop, BaseException):
            raise self.desktop
        return {"ok": True, "text": self.desktop if isinstance(self.desktop, str) else json.dumps(self.desktop)}


class ReuseBase(Base):
    def setUp(self):
        super().setUp()
        self.room = ToolRoom()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.templates = Path(tmp.name)
        at = mock.patch.object(reuse, "TEMPLATES", self.templates)
        at.start()
        self.addCleanup(at.stop)

    def template(self, name="rotating-field", **more):
        item = {"title": "회전 자기장", "description": "주파수를 바꾸며 도는 빠르기를 보세요.", "files": FILES, "libraries": ["three"],
                "actions": [{"type": "click", "id": "swap"}], **more}
        (self.templates / f"{name}.json").write_text(json.dumps(item, ensure_ascii=False), encoding="utf-8")

    def search(self, s, **args):
        return json.loads(self.ok(s, "search", **args)["text"])

    def refs(self, s, **args):
        return [x["ref"] for x in self.search(s, **args)["items"]]


class PermissionTest(ReuseBase):
    def test_other_problems_stay_closed_until_the_learner_shares(self):
        key, = save(self.ws, OTHER, experiment())
        s = self.open()
        self.assertEqual(self.refs(s), [])
        for ref in (f"shared:{key}", f"saved:{key}", f"template:{key}"):
            self.assertIn("no longer shared", self.bad(s, "fork", ref=ref))
        self.assertIn("no such experiment", self.bad(s, "load", resultId=key))

        self.assertEqual(share.change(self.ws, OTHER, key, True), [key])
        text = self.ok(s, "search")["text"]
        self.assertEqual([x["ref"] for x in json.loads(text)["items"]], [f"shared:{key}"])
        for word in ("PRIVATE", "OTHER-SOURCE", OTHER, jpeg("other")):
            self.assertNotIn(word, text)

        share.change(self.ws, OTHER, key, False)  # Between search and fork.
        self.assertIn("no longer shared", self.bad(s, "fork", ref=f"shared:{key}"))
        self.assertEqual(s.workspace.files, {})

    def test_only_the_shared_one_of_a_lesson_is_offered(self):
        first, second = save(self.ws, OTHER, experiment(), experiment("Second", mark="B"))
        share.change(self.ws, OTHER, second, True)
        self.assertEqual(self.refs(self.open()), [f"shared:{second}"])
        self.assertEqual(share.shared(self.ws, OTHER), [second])
        self.assertIn("no longer shared", self.bad(self.open(), "fork", ref=f"shared:{first}"))

    def test_a_changed_experiment_needs_its_own_permission(self):
        key, = save(self.ws, OTHER, experiment())
        share.change(self.ws, OTHER, key, True)
        changed, = save(self.ws, OTHER, experiment(mark="CHANGED"), origin="chat")
        self.assertNotEqual(changed, key)
        self.assertEqual((share.shared(self.ws, OTHER), self.refs(self.open())), ([], []))
        store.back(self.ws, OTHER)
        self.assertEqual(self.refs(self.open()), [f"shared:{key}"])

    def test_deleting_the_lesson_ends_the_permission(self):
        key, = save(self.ws, OTHER, experiment())
        share.change(self.ws, OTHER, key, True)
        manage.drop(SimpleNamespace(study=SimpleNamespace(list=lambda _: [])), self.ws, [OTHER])
        self.assertEqual(self.refs(self.open()), [])
        save(self.ws, OTHER, experiment())
        self.assertEqual((share.shared(self.ws, OTHER), self.refs(self.open())), ([], []))

    def test_other_books_never_see_it(self):
        key, = save(self.ws, OTHER, experiment())
        share.change(self.ws, OTHER, key, True)
        with tempfile.TemporaryDirectory() as tmp:
            book, self.ws = self.ws, Workspace(sample.make(Path(tmp)))
            s = self.open()
            self.assertEqual(self.refs(s), [])
            self.assertIn("no longer shared", self.bad(s, "fork", ref=f"shared:{key}"))
            self.ws = book

    def test_forged_and_damaged_files_are_left_out(self):
        key, = save(self.ws, OTHER, experiment())
        good, = save(self.ws, THIRD, experiment("Good", mark="GOOD"))
        share.change(self.ws, OTHER, key, True)
        share.change(self.ws, THIRD, good, True)
        path = store.folder(self.ws, OTHER) / "board.json"
        board = json.loads(path.read_text(encoding="utf-8"))
        board["results"][key]["files"]["main.js"] = "FORGED"
        for text in (json.dumps(board), "{", "[]"):
            path.write_text(text, encoding="utf-8")
            self.assertEqual(self.refs(self.open()), [f"shared:{good}"])
        for text in ("{", "[]", '{"results": "x"}', '{"results": [1, "../x"]}',
                     json.dumps({"schema": 2, "results": [good]}),
                     json.dumps({"schema": 1, "results": [good, None]})):
            (store.folder(self.ws, THIRD) / share.FILE).write_text(text, encoding="utf-8")
            self.assertEqual((share.shared(self.ws, THIRD), self.refs(self.open())), ([], []))

    def test_bad_changes_write_nothing(self):
        key, = save(self.ws, OTHER, experiment())
        for pid, result, on in ((OTHER, "f" * 64, True), (OTHER, key, 1), (OTHER, key, None), (OTHER, None, True), (OTHER, "../x", True),
                                (PID, key, True), ("../x", key, True), ("", key, True)):
            with self.subTest(pid=pid, result=result, on=on), self.assertRaises(ValueError):
                share.change(self.ws, pid, result, on)
        self.assertEqual(share.change(self.ws, OTHER, "f" * 64, False), [])
        self.assertEqual(list(store.root(self.ws).glob("*/" + share.FILE)), [])

    def test_only_a_bounded_number_of_lessons_is_read(self):
        for pid in (OTHER, THIRD):
            key, = save(self.ws, pid, experiment(mark=pid))
            share.change(self.ws, pid, key, True)
        with mock.patch.object(share, "MAX_LESSONS", 1):
            found = self.search(self.open())
        self.assertEqual((len(found["items"]), found["more"]), (1, True))


class ForkTest(ReuseBase):
    def test_a_template_is_copied_without_running_and_needs_its_own_preview(self):
        self.template()
        s = self.open()
        with mock.patch.object(share, "others", side_effect=AssertionError("unexpected book scan")):
            got = json.loads(self.ok(s, "fork", ref="template:rotating-field")["text"])
        self.assertEqual([x["name"] for x in got["files"]], sorted(FILES))
        self.assertEqual((got["libraries"], got["actions"]), (["three"], [{"type": "click", "id": "swap"}]))
        self.assertNotIn("SOURCE-MARK", json.dumps(got))
        self.assertEqual((s.workspace.files, self.room.sent), (FILES, []))
        self.assertIn("preview the current files first", self.bad(s, "publish", title="a", description="b"))
        self.ok(s, "write", files={"main.js": "changed"})
        self.assertEqual(reuse.templates()["rotating-field"]["files"], FILES)
        self.ok(s, "preview", libraries=["three"])
        self.publish(s)

    def test_a_fork_ends_an_earlier_preview(self):
        self.template()
        s = self.open()
        self.ok(s, "write", files=FILES)
        self.ok(s, "preview")
        self.ok(s, "fork", ref="template:rotating-field")  # The very same files.
        self.assertIn("preview the current files first", self.bad(s, "publish", title="a", description="b"))

    def test_a_shared_copy_becomes_this_problems_own_and_the_original_stays(self):
        key, = save(self.ws, OTHER, experiment())
        share.change(self.ws, OTHER, key, True)
        folder = store.folder(self.ws, OTHER)
        before = {p.name: p.read_bytes() for p in folder.iterdir() if p.is_file()}
        s = self.open()
        got = json.loads(self.ok(s, "fork", ref=f"shared:{key}")["text"])
        self.assertEqual((got["title"], "actions" in got), ("Coil field", False))
        self.ok(s, "write", files={"extra.js": "1;"})
        self.ok(s, "preview")
        cell = self.publish(s, "My own")["cell"]
        self.assertNotIn(key, cell)
        self.assertFalse(s.call("edit", {"source": f"title t\n\n=== a b\n{cell}\n"})["error"])
        self.assertEqual({p.name: p.read_bytes() for p in folder.iterdir() if p.is_file()}, before)
        share.change(self.ws, OTHER, key, False)  # What was copied stays.
        self.assertIn("OTHER-SOURCE", s.workspace.files["main.js"])

    def test_this_problems_saved_experiment_can_be_forked_too(self):
        key, = save(self.ws, PID, experiment())
        share.change(self.ws, PID, key, True)
        s = self.open()
        self.assertEqual(self.refs(s), [f"saved:{key}"])  # Listed once, as its own.
        self.ok(s, "fork", ref=f"saved:{key}")
        self.assertIn("main.js", s.workspace.files)

    def test_a_ref_is_never_a_path(self):
        self.template()
        (self.templates.parent / "outside.json").write_text((self.templates / "rotating-field.json").read_text(encoding="utf-8"), encoding="utf-8")
        self.addCleanup((self.templates.parent / "outside.json").unlink)
        s = self.open()
        self.ok(s, "write", files=FILES)
        for ref in ("template:../outside", "template:rotating-field.json", "template:Rotating-field", "template:", "rotating-field",
                    str(self.templates / "rotating-field.json"), "card:lab", "program:" + "a" * 64, "", 3, ["template:rotating-field"]):
            with self.subTest(ref=ref):
                self.bad(s, "fork", ref=ref)
        self.assertIn("fork needs ref", self.bad(s, "fork"))
        self.assertIn("unexpected field for fork: path", self.bad(s, "fork", ref="template:rotating-field", path="x"))
        self.assertEqual(s.workspace.files, FILES)

    def test_after_a_refusal_nothing_more_is_offered(self):
        self.template()
        s = self.open()
        self.ok(s, "fork", ref="template:rotating-field")
        self.room.answer = {"ok": False, "blocked": True, "image": "", "text": "Permission declined"}
        self.bad(s, "preview", sent=1)
        self.assertEqual(self.bad(s, "fork", ref="template:rotating-field"), workspace.DENIED)
        found = self.search(s, query="회전 자기장")
        self.assertEqual(found["experiments"], "off")
        self.assertFalse({"template", "saved", "shared"} & {x["kind"] for x in found["items"]})


class SearchTest(ReuseBase):
    def test_words_find_every_kind_and_nothing_runs(self):
        self.template()
        self.template("pendulum", title="진자", description="길이를 바꾸며 주기를 보세요.", libraries=[])
        s = self.open()
        found = self.search(s, query="회전자기장 자기장을 field")
        self.assertEqual(found["items"][0]["ref"], "template:rotating-field")
        self.assertNotIn("template:pendulum", [x["ref"] for x in found["items"]])
        self.assertEqual(found["items"][-1], {"ref": "program:" + TOOL["id"], "kind": "program", "title": "Coil energy", "language": "python",
                                              "checks": 2, "inputs": TOOL["inputs"]})
        self.assertIn("card:lab-3d", self.refs(s, query="lab 3d"))
        self.assertEqual({x["action"] for x in self.room.asked}, {"suggest"})
        self.assertEqual(self.room.sent, [])

    def test_skill_is_bounded_data_and_only_returned_while_enabled(self):
        skill = {"purpose": "Energy", "method": "Inductance in H", "caution": "Use amperes"}
        tool = dict(TOOL, skill=skill, source="PRIVATE")
        self.room.desktop.update(tools=[tool], learning=True)
        session = self.open()
        result = self.search(session, query="energy")
        self.assertEqual(result["items"][-1]["skill"], skill)
        self.assertNotIn("PRIVATE", str(result))
        for enabled, data in [(False, skill), (True, dict(skill, method="a" * 161)), (True, None)]:
            self.room.desktop.update(learning=enabled, tools=[dict(tool, skill=data)])
            self.assertNotIn("program:" + TOOL["id"], self.refs(session, query="energy"))
        self.assertNotIn("Inductance", str(session.trace.rows()))

    def test_without_words_only_what_can_be_copied_is_listed(self):
        self.template()
        s = self.open()
        self.assertEqual(self.refs(s), ["template:rotating-field"])
        self.assertEqual([(x["action"], x["limit"]) for x in self.room.asked], [("list", 1)])

    def test_the_answer_is_short(self):
        for i in range(12):
            self.template(f"field-{i}", description="가" * artifact.MAX_DESCRIPTION)
        self.room.desktop["tools"] = [{**TOOL, "id": str(i), "inputs": ["x" * 2000]} for i in range(5)]
        res = self.ok(self.open(), "search", query="field")["text"]
        found = json.loads(res)
        self.assertEqual((len(found["items"]), found["more"]), (reuse.MAX_HITS, True))
        self.assertEqual(sum(x["kind"] == "program" for x in found["items"]), reuse.MAX_PROGRAMS)
        self.assertLess(len(res), 5000)

    def test_settings_that_forbid_experiments_hide_them(self):
        self.template()
        for change in ({"mode": "off", "tools": []}, {"javascript": False}):
            self.room.desktop = {**ToolRoom().desktop, **change}
            found = self.search(self.open(), query="lab 회전 field")
            self.assertEqual(found["experiments"], "off")
            self.assertFalse([x for x in found["items"] if x["kind"] in reuse.EXPERIMENTS or x["ref"].startswith("card:lab")])
            self.assertIn("board tools", found["next"])

    def test_a_silent_or_odd_desktop_does_not_stop_the_search(self):
        self.template()
        for answer in (RoomError("no answer"), "not json", "[]", "null"):
            self.room.desktop = answer
            found = self.search(self.open(), query="field")
            self.assertEqual((found["experiments"], found["items"][0]["ref"]), ("unknown", "template:rotating-field"))

    def test_broken_templates_are_skipped(self):
        self.template()
        self.template("Upper")
        self.template("under_score")
        self.template("no-main", files={"style.css": ""})
        self.template("bad-library", libraries=["react"])
        self.template("two-lines", title="a\nb")
        self.template("extra-field", image="x")
        (self.templates / "broken.json").write_text("{", encoding="utf-8")
        (self.templates / "folder.json").mkdir()
        self.template("too-big", description="x" * reuse.MAX_TEMPLATE_BYTES)
        with self.assertLogs("easyread", "WARNING"):
            self.assertEqual(list(reuse.templates()), ["rotating-field"])

    def test_bad_queries_and_a_quiet_log(self):
        self.template()
        s = self.open()
        for query in ("x" * (workspace.MAX_QUERY + 1), 3, ["a"]):
            self.assertIn("query must be text", self.bad(s, "search", query=query))
        self.assertEqual(self.room.asked, [])
        self.search(s, query="SECRET-WORD 회전")
        self.ok(s, "fork", ref="template:rotating-field")
        rows = s.trace.rows()
        self.assertNotIn("SECRET-WORD", json.dumps(rows, ensure_ascii=False))
        self.assertEqual([(r["action"], r.get("ref")) for r in rows[-2:]], [("search", None), ("fork", "template:rotating-field")])
        self.assertGreater(rows[-2]["n"], 0)

    def test_the_screen_hears_about_valid_work_only(self):
        self.template()
        stages = []
        s = self.open(tell=lambda stage, done, total: stages.append(stage))
        self.search(s, query="field")
        self.ok(s, "fork", ref="template:rotating-field")
        self.ok(s, "write", files={"a.js": ""})
        self.ok(s, "preview", libraries=["three"])
        self.publish(s)
        self.ok(s, "list")
        for args in ({"action": "fork"}, {"action": "search", "path": "x"}, {"action": "nothing"}):
            self.assertTrue(s.call("workspace", args)["error"])
        self.assertEqual(stages, ["workspace-" + x for x in ("search", "fork", "write", "preview", "publish")])

    def test_the_tool_describes_both_actions(self):
        tool = next(d for d in mcp_server.defs({runtime.ENV: "1"}) if d["name"] == "workspace")
        properties = tool["inputSchema"]["properties"]
        self.assertEqual((properties["action"]["enum"][-2:], properties["query"]["maxLength"]), (["search", "fork"], workspace.MAX_QUERY))
        self.assertIn("ref", properties)
        for d in mcp_server.defs({runtime.ENV: "1"}):
            self.assertNotIn("share", json.dumps(d["inputSchema"].get("properties", {}).get("action", {}).get("enum", [])))


class BuiltInTest(unittest.TestCase):
    def test_every_built_in_template_can_be_used(self):
        folder = config.WEB / "study-templates"
        self.assertEqual(reuse.TEMPLATES, folder)
        self.assertEqual(set(reuse.templates()), {p.stem for p in folder.glob("*")})

    def test_cards_are_found_by_name(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            for name in set(prompt.cards()) - {"board"}:
                with self.subTest(card=name):
                    hits = reuse._cards(reuse._words(name), labs=True)
                    self.assertIn("card:" + name, [row["ref"] for score, row in hits if score == max(x for x, _ in hits)])


class ShareApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.ws = Workspace(sample.make(Path(cls.tmp.name)))
        cls.env = mock.patch.dict(os.environ, {"EASYREAD_LIBRARY": cls.tmp.name})
        cls.env.start()
        cls.old = getattr(server.Handler, "app", None)
        server.Handler.app = cls.app = server.App(config.load())
        cls.app.board_room = FakeRoom()
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.httpd.server_address[1]}"
        cls.key, = save(cls.ws, OTHER, experiment())

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        server.Handler.app = cls.old
        cls.env.stop()
        cls.tmp.cleanup()

    def ask(self, path, body=None, **headers):
        req = urllib.request.Request(f"{self.base}/api/p/{self.ws.id}/study/{path}", headers=headers,
                                     data=None if body is None else json.dumps(body).encode())
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_only_the_reader_page_can_share(self):
        body = {"problem": OTHER, "result": self.key, "on": True}
        token = {"X-Token": self.app.token}
        for headers in ({}, {"Origin": self.base}, token, {**token, "Origin": "http://evil.example"}, {**token, "Origin": "null"}):
            self.assertEqual(self.ask("share", body, **headers)[0], 403, headers)
        self.assertEqual(self.ask(f"lesson/{OTHER}")[1]["shared"], [])

        page = {**token, "Origin": self.base}
        self.assertEqual(self.ask("share", body, **page), (200, {"problem": OTHER, "shared": [self.key]}))
        self.assertEqual(self.ask("share", body, **page)[1]["shared"], [self.key])
        self.assertEqual(self.ask(f"lesson/{OTHER}")[1]["shared"], [self.key])
        self.assertEqual(self.ask("share", {**body, "on": "yes"}, **page)[0], 400)
        self.assertEqual(self.ask("share", {**body, "result": "f" * 64}, **page)[0], 400)
        self.assertEqual(self.ask("share", {**body, "on": False}, **page), (200, {"problem": OTHER, "shared": []}))
        self.assertEqual(self.ask(f"lesson/{PID}")[1]["shared"], [])

    def test_the_tool_bridge_cannot_share(self):
        send = mcp_server._http(self.base, self.app.token, self.ws.id, "none")
        self.assertTrue(send("share", {"problem": OTHER, "result": self.key, "on": True})["error"])
        self.assertEqual(share.shared(self.ws, OTHER), [])


if __name__ == "__main__":
    unittest.main()
