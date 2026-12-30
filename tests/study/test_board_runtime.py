"""Optional desktop study code tool (`program`): gate, work contract, limits, trace, cancellation."""
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from easyread.engines import chat_tools
from easyread.library.store import Workspace
from easyread.study import mcp_server
from easyread.study.board import prompt, runtime, session
from easyread.study.board.room import RoomError
from tests.study import sample

BY = {"model": "Claude Sonnet", "engine": "claude", "effort": ""}


class ProgramRoom:
    def __init__(self, result=None):
        self.works, self.calls = [], []
        self.result = {"ok": True, "text": "42\n"} if result is None else result
        self.opened = True

    def open(self) -> bool:
        return self.opened

    def run(self, work: dict, cancel=None, limit: float = 90) -> dict:
        if not self.opened:
            raise RoomError("no room")
        self.works.append(work)
        self.calls.append((work, cancel, limit))
        if isinstance(self.result, BaseException):
            raise self.result
        if callable(self.result):
            return self.result(work, cancel)
        return self.result


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.room = ProgramRoom()

    def open(self, **more):
        s = session.Session(self.room, self.ws, "p012-02", "make", BY, **more)
        s.__enter__()
        self.addCleanup(s.__exit__)
        return s


class GateTest(Base):
    def test_default_off_keeps_every_existing_surface_unchanged(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop(runtime.ENV, None)
            self.assertFalse(runtime.enabled())
            self.assertEqual(mcp_server.TOOLS, ("problem", "help", "edit", "look", "calc", "finish"))
            self.assertEqual(session.TOOLS, chat_tools.MCP_TOOLS)
            self.assertNotIn("program", mcp_server.TOOLS)
            self.assertNotIn("program", [d["name"] for d in mcp_server.DEFS])
            s = self.open()
            kit = mcp_server.kit("http://127.0.0.1:1", "tok", self.ws.id, s)
            self.assertEqual([d["name"] for d in kit["defs"]], list(chat_tools.MCP_TOOLS))
            spec = mcp_server.launch_spec("http://127.0.0.1:1", "tok", self.ws.id, s.id)
            self.assertNotIn(runtime.ENV, spec["env"])
            self.assertNotIn("program", prompt.make("ko"))
            self.assertNotIn("program", prompt.chat_rules(True, True))
            asked = []

            def request(name, args):
                asked.append((name, args))
                return {"text": "ok"}

            server = mcp_server.Server({}, request)
            self.assertEqual(len(server.handle({"id": 1, "method": "tools/list"})["result"]["tools"]), 6)
            self.assertTrue(server.call("program", {"action": "list"})["isError"])
            self.assertEqual(asked, [])
            self.assertIn("unknown tool", s.call("program", {"action": "list"})["text"])
            self.assertEqual(self.room.works, [])

    def test_only_exact_one_enables(self):
        for value in ("0", "true", "yes", " 1", "", "2"):
            with mock.patch.dict(os.environ, {runtime.ENV: value}):
                self.assertFalse(runtime.enabled(), value)
                self.assertNotIn("program", mcp_server.tools())

    def test_enabled_adds_the_tool_to_mcp_direct_api_and_session(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            self.assertTrue(runtime.enabled())
            self.assertEqual(mcp_server.tools()[-1], "program")
            defs = mcp_server.defs()
            program = next(d for d in defs if d["name"] == "program")
            self.assertEqual(set(program), {"name", "description", "inputSchema"})
            self.assertEqual(program["inputSchema"]["required"], ["action"])
            self.assertEqual(program["inputSchema"]["properties"]["action"]["enum"], list(runtime.ACTIONS))
            for word in ("list", "inputData", "print", "console.log", "executable code", "playback",
                         "verify", "cases", "expected", "failedCase", "requireVerified", "baseId"):
                self.assertIn(word, program["description"])
            s = self.open()
            kit = mcp_server.kit("http://127.0.0.1:1", "tok", self.ws.id, s)
            self.assertIn("program", [d["name"] for d in kit["defs"]])
            self.assertIn("program", chat_tools.mcp_names(kit))
            self.assertNotIn("program", chat_tools.mcp_names({**kit, "env": {runtime.ENV: "0"}}))
            spec = mcp_server.launch_spec("http://127.0.0.1:1", "tok", self.ws.id, s.id)
            self.assertEqual(spec["env"][runtime.ENV], "1")
            self.assertEqual(spec["env"]["NUGUNA_SESSION"], s.id)
            asked = []

            def request(name, args):
                asked.append((name, args))
                return {"text": "plain"}
            server = mcp_server.Server({}, request)
            tools = server.handle({"id": 1, "method": "tools/list"})["result"]["tools"]
            names = [*mcp_server.TOOLS, "workspace", "program"]
            self.assertEqual([d["name"] for d in tools], names)
            got = server.call("program", {"action": "list"})
            self.assertFalse(got.get("isError"))
            self.assertEqual(asked, [("program", {"action": "list"})])
            explicit = mcp_server.Server({runtime.ENV: "1"}, request)
            self.assertEqual([d["name"] for d in explicit.handle({"id": 2, "method": "tools/list"})["result"]["tools"]], names)
            off = mcp_server.Server({runtime.ENV: "0"}, request)
            self.assertEqual(len(off.handle({"id": 3, "method": "tools/list"})["result"]["tools"]), 6)
            self.assertTrue(off.call("program", {"action": "list"})["isError"])

    def test_prompt_explains_the_program_workflow_only_when_enabled(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            for text in (prompt.make("ko"), prompt.chat_rules(True, True)):
                for word in ("program", "list", "inputData", "print", "console.log", "executable code", "playback",
                             "verify", "cases", "expected", "passed", "failedCase", "reason", "requireVerified", "baseId"):
                    self.assertIn(word, text)
            self.assertNotIn("program", prompt.chat_rules(True, False))
            self.assertNotIn("program", prompt.chat_rules(False, True))


class ProgramToolTest(Base):
    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_structured_stdout_reaches_decoder_without_truncating_or_echoing_data(self):
        s = self.open()
        args = {"action": "run", "toolId": "tool-1", "output": "table"}
        payload = {"title": "Data", "columns": ["A"], "rows": [[str(i) * 40] for i in range(300)]}
        self.room.result = {"ok": True, "text": json.dumps(payload)}
        self.assertGreater(len(self.room.result["text"]), runtime.MAX_OUTPUT)
        summary = json.loads(self.call_ok(s, args))
        key = summary["cell"].split()[1]
        self.assertEqual(summary["rowCount"], 300)
        self.assertNotIn("rows", summary)
        self.assertEqual(s.results.items[key]["rows"], payload["rows"])
        self.assertNotIn(payload["rows"][100][0], str(s.trace.rows()))
        for action in ("save", "list"):
            self.assertIn("output", self.call_bad(s, {**args, "action": action}))
        for output in (None, "html", "code", [], {}):
            self.assertIn("output", self.call_bad(s, {**args, "output": output}))
        self.room.result = {"ok": False, "text": "declined"}
        self.assertIn("declined", self.call_bad(s, args, room_called=True))

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_a_plain_run_with_a_picture_returns_a_cell_even_when_it_is_long(self):
        s = self.open()
        picture = {"title": "Loop", "width": 300, "height": 200, "svg": '<line x1="1" y1="2" x2="3" y2="4"/>\n' * 900}
        self.room.result = {"ok": True, "text": json.dumps({"I": 2, "picture": picture})}
        self.assertGreater(len(self.room.result["text"]), runtime.MAX_OUTPUT)
        told = json.loads(self.call_ok(s, {"action": "run", "toolId": "tool-1"}))
        self.assertEqual((told["kind"], told["value"]), ("picture", {"I": 2}))
        self.assertEqual(s.results.items[told["cell"].split()[1]]["svg"], picture["svg"])
        broken = {"I": 2, "picture": {"problem": "Picture line 3: no"}}
        self.room.result = {"ok": True, "text": json.dumps(broken)}
        self.assertEqual(json.loads(self.call_ok(s, {"action": "run", "toolId": "tool-1"})), broken)
        self.room.result = {"ok": True, "text": "x" * (runtime.MAX_OUTPUT + 5)}
        self.assertTrue(self.call_ok(s, {"action": "run", "toolId": "tool-1"}).endswith("(output shortened)"))

    def call_ok(self, s, args):
        res = s.call("program", args)
        self.assertFalse(res["error"], res["text"])
        self.assertEqual(res["images"], [])
        return res["text"]

    def call_bad(self, s, args, room_called: bool = False):
        before = len(self.room.works)
        res = s.call("program", args)
        self.assertTrue(res["error"], res["text"])
        self.assertEqual(len(self.room.works), before + (1 if room_called else 0))
        return res["text"]

    def test_list_sends_only_list_fields_and_returns_plain_text(self):
        self.room.result = {"ok": True, "text": "permissions: ...\nsaved: ..."}
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            text = self.call_ok(s, {"action": "list"})
            self.assertEqual(text, "permissions: ...\nsaved: ...")
            self.assertEqual(self.room.works, [{"kind": "program", "paper": self.ws.id, "session": s.id, "action": "list"}])
            work, cancel, limit = self.room.calls[-1]
            self.assertIs(cancel, s.cancel)
            self.assertEqual(limit, 70)
            row = s.trace.rows()[-1]
            self.assertEqual((row["do"], row["action"]), ("program", "list"))
            self.assertIn("took", row)

    def test_list_accepts_search_and_pagination_fields(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            self.call_ok(s, {"action": "list", "query": "  area  ", "offset": 2, "limit": 5})
            self.assertEqual(self.room.works[-1], {
                "kind": "program", "paper": self.ws.id, "session": s.id,
                "action": "list", "query": "area", "offset": 2, "limit": 5,
            })
            self.call_ok(s, {"action": "list", "query": "  "})
            self.assertEqual(self.room.works[-1]["query"], "")
            self.assertEqual(set(self.room.works[-1]), {"kind", "paper", "session", "action", "query"})
            self.call_ok(s, {"action": "list", "query": "  " + "x" * runtime.MAX_QUERY + "  "})
            self.assertEqual(self.room.works[-1]["query"], "x" * runtime.MAX_QUERY)
            for patch in ({"offset": 0}, {"limit": 1}, {"limit": runtime.MAX_LIMIT}, {"offset": 10 ** 9}):
                self.call_ok(s, {"action": "list", **patch})
                work = self.room.works[-1]
                for key, value in patch.items():
                    self.assertEqual(work[key], value)
                self.assertNotIn("query", work)
                self.assertEqual(set(work), {"kind", "paper", "session", "action"} | set(patch))

    def test_list_rejects_invalid_search_and_pagination_fields(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            bad = [
                {"action": "list", "query": None},
                {"action": "list", "query": 1},
                {"action": "list", "query": True},
                {"action": "list", "query": ["area"]},
                {"action": "list", "query": "x" * (runtime.MAX_QUERY + 1)},
                {"action": "list", "query": " " + "x" * (runtime.MAX_QUERY + 1)},
                {"action": "list", "offset": None},
                {"action": "list", "offset": -1},
                {"action": "list", "offset": 0.5},
                {"action": "list", "offset": 1.0},
                {"action": "list", "offset": True},
                {"action": "list", "offset": "0"},
                {"action": "list", "limit": None},
                {"action": "list", "limit": 0},
                {"action": "list", "limit": runtime.MAX_LIMIT + 1},
                {"action": "list", "limit": 2.0},
                {"action": "list", "limit": True},
                {"action": "list", "limit": "20"},
            ]
            for args in bad:
                with self.subTest(args=str(args)[:80]):
                    self.assertTrue(self.call_bad(s, args))
            self.assertEqual(self.room.works, [])

    def test_other_program_actions_reject_list_only_fields(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            run_args = {"action": "run", "language": "python", "source": "print(1)"}
            save_args = {"action": "save", "language": "python", "source": "print(1)", "name": "x"}
            verify_args = {"action": "verify", "language": "python", "source": "print(1)",
                           "cases": [{"input": None, "expected": None}]}
            for field, value in (("query", "area"), ("offset", 0), ("limit", 1)):
                for base in (run_args, save_args, verify_args):
                    with self.subTest(action=base["action"], field=field):
                        text = self.call_bad(s, {**base, field: value})
                        self.assertIn("unexpected field", text)
                        self.assertIn(field, text)
            self.assertEqual(self.room.works, [])

    def test_program_schema_documents_list_search_and_pagination(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            program = next(d for d in mcp_server.defs() if d["name"] == "program")
            schema = program["inputSchema"]
            props = schema["properties"]
            self.assertEqual(schema["required"], ["action"])
            self.assertFalse(schema["additionalProperties"])
            self.assertEqual((props["query"]["type"], props["query"]["maxLength"]), ("string", runtime.MAX_QUERY))
            self.assertEqual((props["offset"]["type"], props["offset"]["minimum"]), ("integer", 0))
            self.assertEqual((props["limit"]["type"], props["limit"]["minimum"], props["limit"]["maximum"], props["limit"]["default"]),
                             ("integer", 1, runtime.MAX_LIMIT, runtime.DEFAULT_LIMIT))
            for word in ("query", "offset", "limit", "total", "nextOffset", "prefix", "language"):
                self.assertIn(word, program["description"])
            asked = []

            def request(name, args):
                asked.append((name, args))
                return {"text": "page"}

            server = mcp_server.Server({runtime.ENV: "1"}, request)
            args = {"action": "list", "query": " area ", "offset": 2, "limit": 5}
            got = server.call("program", args)
            self.assertFalse(got.get("isError"))
            self.assertEqual(asked, [("program", args)])

    def test_run_by_source_and_language(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            text = self.call_ok(s, {"action": "run", "language": "python", "source": "print(inputData)"})
            self.assertEqual(text, "42\n")
            self.assertEqual(self.room.works[-1], {"kind": "program", "paper": self.ws.id, "session": s.id,
                                                   "action": "run", "language": "python", "source": "print(inputData)"})
            row = s.trace.rows()[-1]
            self.assertEqual((row["do"], row["action"], row["language"]), ("program", "run", "python"))
            self.assertIs(self.room.calls[-1][1], s.cancel)
            self.assertEqual(self.room.calls[-1][2], 70)
            self.call_ok(s, {"action": "run", "language": "javascript", "source": "console.log(1)", "input": {"a": 2}})
            self.assertEqual(self.room.works[-1]["input"], {"a": 2})

    def test_run_by_tool_id_with_optional_input(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            self.call_ok(s, {"action": "run", "toolId": "tool-1"})
            self.assertEqual(self.room.works[-1], {"kind": "program", "paper": self.ws.id, "session": s.id,
                                                   "action": "run", "toolId": "tool-1"})
            self.assertNotIn("input", self.room.works[-1])
            self.call_ok(s, {"action": "run", "toolId": "tool-1", "input": [1, {"k": True}]})
            self.assertEqual(self.room.works[-1]["input"], [1, {"k": True}])
            self.call_ok(s, {"action": "run", "toolId": "tool-1", "input": None})
            self.assertNotIn("input", self.room.works[-1])
            row = s.trace.rows()[-2]
            self.assertEqual((row["do"], row["toolId"]), ("program", "tool-1"))

    def test_save_sends_only_save_fields(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            self.call_ok(s, {"action": "save", "language": "javascript", "source": "console.log(1)", "name": "  add two  "})
            work = self.room.works[-1]
            self.assertEqual(work, {"kind": "program", "paper": self.ws.id, "session": s.id, "action": "save",
                                    "language": "javascript", "source": "console.log(1)", "name": "add two"})
            self.assertEqual(tuple(work), ("kind", "paper", "session", "action", "language", "source", "name"))
            self.call_ok(s, {"action": "save", "language": "javascript", "source": "console.log(1)", "name": "add two",
                             "baseId": " tool-7 ", "requireVerified": True})
            work = self.room.works[-1]
            self.assertEqual(work["baseId"], "tool-7")
            self.assertIs(work["requireVerified"], True)
            self.assertEqual(tuple(work), ("kind", "paper", "session", "action", "language", "source", "name",
                                           "baseId", "requireVerified"))

    def test_save_validates_optional_base_id_and_require_verified(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            base = {"action": "save", "language": "python", "source": "print(1)", "name": "tool"}
            self.call_ok(s, {**base, "requireVerified": False})
            work = self.room.works[-1]
            self.assertIs(work["requireVerified"], False)
            self.assertNotIn("baseId", work)
            self.call_ok(s, {**base, "baseId": "tool-9"})
            work = self.room.works[-1]
            self.assertEqual(work["baseId"], "tool-9")
            self.assertNotIn("requireVerified", work)
            for bad in (
                {"baseId": None}, {"baseId": ""}, {"baseId": "  "}, {"baseId": "bad id"},
                {"baseId": 1}, {"baseId": True}, {"baseId": ["tool-1"]},
                {"baseId": "t" * (runtime.MAX_TOOL_ID + 1)},
                {"requireVerified": None}, {"requireVerified": 1}, {"requireVerified": 0},
                {"requireVerified": "true"}, {"requireVerified": []}, {"requireVerified": {}},
            ):
                with self.subTest(bad=bad):
                    self.assertTrue(self.call_bad(s, {**base, **bad}))
            self.assertEqual(self.room.works[-1]["action"], "save")

    def test_verify_by_source_or_tool_id_returns_report_without_adding_cells(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            report = {"passed": 2, "total": 2, "failedCase": None, "reason": ""}
            self.room.result = {"ok": True, "text": json.dumps(report, ensure_ascii=False)}
            cases = [
                {"input": None, "expected": None},
                {"input": {"values": [1, True, "한글"]}, "expected": {"sum": 2}},
            ]
            text = self.call_ok(s, {"action": "verify", "language": "python", "source": "print(1)", "cases": cases})
            self.assertEqual(json.loads(text), report)
            work = self.room.works[-1]
            self.assertEqual(work, {"kind": "program", "paper": self.ws.id, "session": s.id,
                                    "action": "verify", "language": "python", "source": "print(1)", "cases": cases})
            self.assertEqual(set(work), {"kind", "paper", "session", "action", "language", "source", "cases"})
            self.assertIs(self.room.calls[-1][1], s.cancel)
            self.assertEqual(self.room.calls[-1][2], 70)
            self.assertEqual(s.results.items, {})
            row = s.trace.rows()[-1]
            self.assertEqual((row["do"], row["action"], row["language"]), ("program", "verify", "python"))
            self.assertEqual(row["caseCount"], 2)
            self.assertNotIn("한글", str(row))
            report = {"passed": 0, "total": 1, "failedCase": 1, "reason": "value mismatch"}
            self.room.result = {"ok": True, "text": json.dumps(report), "language": "python"}
            text = self.call_ok(s, {"action": "verify", "toolId": " tool-1 ",
                                    "cases": [{"input": 1, "expected": 2}]})
            self.assertEqual(json.loads(text), dict(report, nextAction="repair", repairsLeft=2, language="python"))
            work = self.room.works[-1]
            self.assertEqual(work, {"kind": "program", "paper": self.ws.id, "session": s.id,
                                    "action": "verify", "toolId": "tool-1", "cases": [{"input": 1, "expected": 2}]})
            self.assertEqual(s.results.items, {})
            row = s.trace.rows()[-1]
            self.assertEqual((row["do"], row["action"], row["toolId"]), ("program", "verify", "tool-1"))
            self.assertEqual(row["failedCase"], 1)
            for invalid in ("42", "{}", "not json", json.dumps({**report, "passed": 1}),
                            json.dumps({**report, "failedCase": True}), json.dumps({**report, "total": 2})):
                with self.assertRaises(runtime.Error):
                    runtime.verification_report(invalid, 1)

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_suggest_bounds_and_private_task(self):
        s = self.open()
        self.room.result = {"ok": True, "text": '{"tools":[]}'}
        self.call_ok(s, {"action": "suggest", "task": "  민감한 계산  "})
        self.assertEqual(self.room.works[-1], dict(kind="program", paper=self.ws.id, session=s.id,
                                                   action="suggest", task="민감한 계산"))
        self.assertNotIn("민감한", str(s.trace.rows()))
        for data in ({}, {"task": ""}, {"task": 3}, {"task": "x" * 161}, {"task": "area", "source": "X"}):
            self.call_bad(s, {"action": "suggest", **data})

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_repair_reuses_examples_and_limits_execution_even_if_source_changes(self):
        s = self.open()
        cases = [{"input": "private", "expected": 1}]
        initial = dict(action="verify", language="python", source="print(9)", cases=cases)
        fix = dict(action="repair", language="python", source="print(2)")
        mismatch = dict(passed=0, total=1, failedCase=1, reason="value mismatch")
        self.room.result = {"ok": True, "text": json.dumps(mismatch)}
        self.call_bad(s, fix)
        self.assertEqual(json.loads(self.call_ok(s, initial))["repairsLeft"], 2)
        cases[0]["expected"] = 9
        for invalid in (initial, dict(fix, cases=cases), dict(fix, language="javascript"),
                        dict(fix, source=" print(9) "), dict(fix, action="run"), dict(fix, action="save", name="x")):
            self.call_bad(s, invalid)
        self.assertEqual(json.loads(self.call_ok(s, fix))["repairsLeft"], 1)
        self.assertEqual(self.room.works[-1]["cases"], [{"input": "private", "expected": 1}])
        self.assertEqual(self.room.works[-1]["action"], "verify")
        self.call_bad(s, fix)
        end = json.loads(self.call_ok(s, dict(fix, source="print(3)")))
        self.assertEqual((end["repairsLeft"], end["nextAction"]), (0, "use_board_tools"))
        self.assertEqual(s.trace.rows()[-1]["attempt"], 2)
        self.assertNotIn("private", str(s.trace.rows()))
        self.assertNotIn("print(", str(s.trace.rows()))
        for request in (dict(fix, source="print(1)"), initial, dict(fix, action="run")):
            self.call_bad(s, request)
        self.assertEqual(len(self.room.works), 3)
        self.assertFalse(s.results.items)

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_a_wrong_input_for_a_saved_tool_can_be_corrected_twice(self):
        s = self.open()
        check = dict(action="verify", toolId="a" * 64, cases=[{"input": {"L1": 20}, "expected": 1}])
        self.room.result = {"ok": False, "text": "The input does not fit this tool.", "crashed": True}
        for _ in range(2):
            self.assertIn("does not fit", self.call_bad(s, check, True))
        self.room.result = {"ok": True, "text": json.dumps(dict(passed=1, total=1, failedCase=None, reason=""))}
        self.call_ok(s, check)
        self.room.result = {"ok": False, "text": "crash", "crashed": True}
        self.call_bad(s, check, True)
        self.assertIn("have ended", self.call_bad(s, check))
        self.assertEqual(len(self.room.works), 4)

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_new_source_that_crashes_still_ends_the_attempts(self):
        s = self.open()
        self.room.result = {"ok": False, "text": "crash", "crashed": True}
        check = dict(action="verify", language="python", source="x", cases=[{"input": 1, "expected": 1}])
        self.call_bad(s, check, True)
        self.assertIn("have ended", self.call_bad(s, check))

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_repaired_saved_tool_keeps_parent_and_requires_proof(self):
        s = self.open()
        self.room.result = {"ok": True, "language": "python", "text": json.dumps(
            dict(passed=0, total=1, failedCase=1, reason="wrong type"))}
        self.call_ok(s, dict(action="verify", toolId="old", cases=[dict(input=None, expected=1)]))
        self.room.result = {"ok": True, "text": json.dumps(dict(passed=1, total=1, failedCase=None, reason=""))}
        fix = dict(action="repair", language="python", source="print(1)")
        self.call_ok(s, fix)
        self.call_bad(s, fix)
        self.room.result = {"ok": True, "language": "python", "text": json.dumps(
            dict(passed=0, total=1, failedCase=1, reason="wrong type"))}
        self.call_ok(s, dict(action="verify", toolId="another", cases=[dict(input=None, expected=2)]))
        self.room.result = {"ok": True, "text": json.dumps(dict(passed=1, total=1, failedCase=None, reason=""))}
        self.call_ok(s, dict(fix, source="print(2)"))
        save = dict(fix, action="save", name="fixed")
        self.call_bad(s, dict(save, baseId="other"))
        self.call_ok(s, save)
        self.assertEqual(self.room.works[-1]["baseId"], "old")
        self.assertIs(self.room.works[-1]["requireVerified"], True)
        self.call_ok(s, dict(save, source="print(2)"))
        self.assertEqual(self.room.works[-1]["baseId"], "another")

    @mock.patch.dict(os.environ, {runtime.ENV: "1"})
    def test_denial_and_errors_never_trigger_automatic_retries(self):
        args = dict(action="verify", language="python", source="print(1)", cases=[dict(input=None, expected=1)])
        for problem in ({"ok": False, "blocked": True, "text": "denied"}, RoomError("cancelled"),
                        {"ok": False, "text": "timed out"}, {"ok": True, "text": "{}"}):
            s = self.open()
            self.room.result = problem
            self.call_bad(s, args, room_called=True)
            self.call_bad(s, args)
            self.call_bad(s, dict(action="repair", language="python", source="print(2)"))
        self.room.result = {"ok": False, "blocked": True, "text": "declined"}
        s = self.open()
        self.call_bad(s, dict(action="run", toolId="old"), room_called=True)
        self.call_bad(s, args)
        self.room.result = {"ok": True, "text": "{}"}
        self.call_ok(s, {"action": "list"})
        self.call_ok(self.open(), dict(action="run", toolId="old"))

    def test_verify_rejects_bad_fields_and_cases(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            base = {"action": "verify", "language": "python", "source": "print(1)"}
            one = [{"input": 1, "expected": 1}]
            bad = [
                {"action": "verify"},
                {"action": "verify", "language": "python", "source": "print(1)"},
                {**base, "cases": None},
                {**base, "cases": {}},
                {**base, "cases": "[]"},
                {**base, "cases": []},
                {**base, "cases": [{"input": 1, "expected": 1}] * (runtime.MAX_CASES + 1)},
                {**base, "cases": [1]},
                {**base, "cases": [None]},
                {**base, "cases": [["input", "expected"]]},
                {**base, "cases": [{"input": 1}]},
                {**base, "cases": [{"expected": 1}]},
                {**base, "cases": [{"input": 1, "expected": 1, "extra": 2}]},
                {**base, "cases": [{"input": 1, "expected": 1, "output": 1}]},
                {**base, "cases": one, "output": "table"},
                {**base, "cases": one, "input": 1},
                {**base, "cases": one, "name": "x"},
                {**base, "cases": one, "requireVerified": True},
                {**base, "cases": one, "baseId": "tool-1"},
                {"action": "verify", "cases": one},
                {"action": "verify", "source": "print(1)", "cases": one},
                {"action": "verify", "language": "python", "cases": one},
                {"action": "verify", "language": "ruby", "source": "puts 1", "cases": one},
                {"action": "verify", "language": "python", "source": "   ", "cases": one},
                {"action": "verify", "language": "python", "source": 1, "cases": one},
                {"action": "verify", "language": "python", "source": "x" * (runtime.MAX_SOURCE + 1), "cases": one},
                {"action": "verify", "language": "python", "source": "print(1)", "toolId": "t1", "cases": one},
                {"action": "verify", "toolId": "", "cases": one},
                {"action": "verify", "toolId": "bad id", "cases": one},
                {"action": "verify", "toolId": "t" * (runtime.MAX_TOOL_ID + 1), "cases": one},
                {"action": "verify", "toolId": "t1", "language": "python", "cases": one},
                {"action": "verify", "toolId": "t1", "source": "print(1)", "cases": one},
                {"action": "verify", "toolId": "t1", "cases": one, "output": "table"},
                {"action": "verify", "toolId": "t1", "cases": one, "input": {}},
            ]
            for args in bad:
                with self.subTest(args=str(args)[:90]):
                    self.assertTrue(self.call_bad(s, args))
            self.assertEqual(self.room.works, [])

    def test_verify_enforces_case_value_depth_number_and_byte_limits(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()

            def success(work, _cancel):
                count = len(work["cases"])
                return {"ok": True, "text": json.dumps(dict(passed=count, total=count, failedCase=None, reason=""))}

            self.room.result = success
            base = {"action": "verify", "language": "python", "source": "print(1)"}

            def nested(depth):
                value = 0
                for _ in range(depth):
                    value = [value]
                return value

            for cases in (
                [{"input": None, "expected": None}],
                [{"input": "text", "expected": True}],
                [{"input": 2**53 - 1, "expected": -(2**53 - 1)}],
                [{"input": 0.5, "expected": [1, None, {"k": "v"}]}],
                [{"input": nested(16), "expected": {"a": nested(15)}}],
                [{"input": 1, "expected": None}] * runtime.MAX_CASES,
            ):
                with self.subTest(valid=str(cases)[:80]):
                    self.call_ok(s, {**base, "cases": cases})

            bad_cases = [
                [{"input": nested(17), "expected": None}],
                [{"input": None, "expected": nested(17)}],
                [{"input": {"a": {"b": nested(16)}}, "expected": None}],
                [{"input": 2**53, "expected": None}],
                [{"input": -(2**53), "expected": None}],
                [{"input": float(2**53), "expected": None}],
                [{"input": float("nan"), "expected": None}],
                [{"input": float("inf"), "expected": None}],
                [{"input": None, "expected": float("-inf")}],
                [{"input": 10**30, "expected": None}],
                [{"input": object(), "expected": None}],
                [{"input": {1: 2}, "expected": None}],
                [{"input": (1, 2), "expected": None}],
            ]
            cyclic = []
            cyclic.append(cyclic)
            bad_cases.append([{"input": cyclic, "expected": None}])
            for cases in bad_cases:
                with self.subTest(invalid=str(cases)[:90]):
                    self.assertTrue(self.call_bad(s, {**base, "cases": cases}))

            empty = [{"input": "", "expected": None}]
            overhead = len(json.dumps(empty, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
            room = runtime.MAX_CASES_BYTES - overhead
            self.call_ok(s, {**base, "cases": [{"input": "x" * room, "expected": None}]})
            self.assertTrue(self.call_bad(s, {**base, "cases": [{"input": "x" * (room + 1), "expected": None}]}))
            korean = "한" * (room // 3)
            self.assertLessEqual(overhead + len(korean.encode("utf-8")), runtime.MAX_CASES_BYTES)
            self.call_ok(s, {**base, "cases": [{"input": korean, "expected": None}]})
            korean_over = "한" * (room // 3 + 1)
            self.assertGreater(overhead + len(korean_over.encode("utf-8")), runtime.MAX_CASES_BYTES)
            self.assertTrue(self.call_bad(s, {**base, "cases": [{"input": korean_over, "expected": None}]}))

    def test_program_schema_documents_verify_and_save_guards(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            program = next(d for d in mcp_server.defs() if d["name"] == "program")
            props = program["inputSchema"]["properties"]
            self.assertEqual(props["action"]["enum"], ["list", "run", "save", "verify", "suggest", "repair", "learn"])
            self.assertEqual(props["task"]["maxLength"], runtime.MAX_TASK)
            cases = props["cases"]
            self.assertEqual((cases["type"], cases["minItems"], cases["maxItems"]),
                             ("array", 1, runtime.MAX_CASES))
            self.assertEqual(cases["items"]["required"], ["input", "expected"])
            self.assertFalse(cases["items"]["additionalProperties"])
            self.assertEqual(set(cases["items"]["properties"]), {"input", "expected"})
            self.assertEqual(props["baseId"]["type"], "string")
            self.assertEqual(props["requireVerified"]["type"], "boolean")
            for word in ("verify", "independent", "workspace", "inputData", "null", "16",
                         "9007199254740991", "24000", "ensure_ascii=False", "passed", "total",
                         "failedCase", "reason", "twice", "denied", "disabled", "escalation",
                         "requireVerified", "baseId", "cells", "run"):
                self.assertIn(word, program["description"])
            for text in (prompt.make("en"), prompt.chat_rules(True, True)):
                for word in ("verify", "cases", "{input, expected}", "failedCase", "reason",
                             "passed", "requireVerified", "baseId", "24000", "16", "run", "list"):
                    self.assertIn(word, text)

    def test_rejects_bad_requests_before_reaching_the_room(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            bad = [
                {},
                {"action": "nope"},
                {"action": 1},
                {"action": "list", "language": "python"},
                {"action": "list", "source": "print(1)"},
                {"action": "run"},
                {"action": "run", "source": "print(1)"},
                {"action": "run", "language": "python"},
                {"action": "run", "language": "ruby", "source": "puts 1"},
                {"action": "run", "language": "python", "source": "   "},
                {"action": "run", "language": "python", "source": 1},
                {"action": "run", "language": "python", "source": "x" * (runtime.MAX_SOURCE + 1)},
                {"action": "run", "language": "python", "source": "print(1)", "toolId": "t1"},
                {"action": "run", "toolId": ""},
                {"action": "run", "toolId": "bad id"},
                {"action": "run", "toolId": "t" * (runtime.MAX_TOOL_ID + 1)},
                {"action": "run", "toolId": "t1", "language": "python"},
                {"action": "run", "toolId": "t1", "source": "print(1)"},
                {"action": "run", "toolId": "t1", "name": "x"},
                {"action": "run", "toolId": "t1", "input": float("nan")},
                {"action": "run", "toolId": "t1", "input": object()},
                {"action": "run", "toolId": "t1", "input": "x" * (runtime.MAX_INPUT + 1)},
                {"action": "run", "language": "python", "source": "print(1)", "name": "x"},
                {"action": "save", "language": "python", "source": "print(1)"},
                {"action": "save", "language": "python", "source": "print(1)", "name": "  "},
                {"action": "save", "language": "python", "source": "print(1)", "name": "n" * (runtime.MAX_NAME + 1)},
                {"action": "save", "language": "python", "source": "print(1)", "name": "one\ntwo"},
                {"action": "save", "language": "ruby", "source": "puts 1", "name": "x"},
                {"action": "save", "language": "python", "source": "", "name": "x"},
                {"action": "save", "language": "python", "source": "print(1)", "name": "x", "toolId": "t1"},
                {"action": "save", "language": "python", "source": "print(1)", "name": "x", "input": {}},
                {"action": "save", "language": "python", "source": "print(1)", "name": "x", "baseId": "bad id"},
                {"action": "save", "language": "python", "source": "print(1)", "name": "x", "baseId": None},
                {"action": "save", "language": "python", "source": "print(1)", "name": "x", "requireVerified": 1},
                {"action": "save", "language": "python", "source": "print(1)", "name": "x", "requireVerified": None},
                {"action": "verify", "language": "python", "source": "print(1)",
                 "cases": [{"input": 1, "expected": 1}], "output": "table"},
                {"action": "verify", "language": "python", "source": "print(1)",
                 "cases": [{"input": 1, "expected": 1}], "input": None},
            ]
            for args in bad:
                with self.subTest(args=str(args)[:80]):
                    self.assertTrue(self.call_bad(s, args))
            self.assertTrue(self.call_bad(s, None))
            rows = s.trace.rows()
            self.assertTrue(any(r["do"] == "program" and any(f["kind"] == "error" for f in r.get("found") or []) for r in rows))

    def test_bad_direct_arguments_are_rejected(self):
        with self.assertRaises(runtime.Error):
            runtime.work(None, "p", "s")

    def test_failed_or_malformed_preview_results_are_tool_errors(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            for result, word in (
                ({"ok": False, "text": "permission denied"}, "permission denied"),
                ({"ok": False, "text": ""}, "failed"),
                (None, "bad program result"),
                ([], "bad program result"),
                ({}, "bad program result"),
                ({"ok": 1, "text": "x"}, "bad program result"),
                ({"ok": True}, "bad program result"),
                ({"ok": True, "text": 2}, "bad program result"),
                (RoomError("no answer"), "no answer"),
            ):
                self.room.result = result
                with self.subTest(result=result):
                    text = self.call_bad(s, {"action": "list"}, room_called=True)
                    self.assertIn(word, text)
            self.assertTrue(any(f["kind"] == "error" for r in s.trace.rows() for f in r.get("found") or []))

    def test_cancellation_is_passed_to_the_room_and_recorded(self):
        cancel = threading.Event()
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open(cancel=cancel)

            def run(work, stop):
                if stop.is_set():
                    raise RoomError("the preview did not answer in time; try once more")
                return {"ok": True, "text": "should not run"}
            self.room.result = run
            cancel.set()
            text = self.call_bad(s, {"action": "run", "language": "python", "source": "print(1)"}, room_called=True)
            self.assertIn("did not answer", text)
            work, got_cancel, limit = self.room.calls[-1]
            self.assertIs(got_cancel, cancel)
            self.assertEqual(limit, 70)
            row = s.trace.rows()[-1]
            self.assertEqual(row["do"], "program")
            self.assertTrue(any(f["kind"] == "error" for f in row.get("found") or []))
            self.assertIn("took", row)

    def test_long_output_is_shortened_for_the_model(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            s = self.open()
            self.room.result = {"ok": True, "text": "x" * (runtime.MAX_OUTPUT + 50)}
            text = self.call_ok(s, {"action": "list"})
            self.assertEqual(len(text), runtime.MAX_OUTPUT + len("\n… (output shortened)"))
            self.assertTrue(text.endswith("(output shortened)"))
            self.room.result["ok"] = False
            self.assertIn(text, self.call_bad(s, {"action": "list"}, room_called=True))

    def test_off_does_not_dispatch_even_if_called_directly(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop(runtime.ENV, None)
            s = self.open()
            res = s.call("program", {"action": "list"})
            self.assertTrue(res["error"])
            self.assertIn("unknown tool", res["text"])
            self.assertEqual(self.room.works, [])


if __name__ == "__main__":
    unittest.main()
