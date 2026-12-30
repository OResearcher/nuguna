"""Optional learning (`program` action `learn`): request shape, proof, repairs and failure handling."""
import json
import os
import unittest
from unittest import mock

from easyread.study import mcp_server
from easyread.study.board import learning, prompt, runtime
from tests.study.test_board_runtime import Base

SOURCE = "print(inputData * 2)"
SKILL = {"purpose": "Doubles a number", "method": "Pass one number", "caution": "Numbers only"}
LEARN = {"action": "learn", "language": "python", "source": SOURCE, "name": "double", "skill": SKILL}


def cases(*inputs):
    return [{"input": value, "expected": 0} for value in inputs]


def report(total, failed=None):
    passed = total if failed is None else failed - 1
    return {"ok": True, "language": "python", "text": json.dumps(
        dict(passed=passed, total=total, failedCase=failed, reason="" if failed is None else "wrong"))}


class LearnTest(Base):
    def setUp(self):
        super().setUp()
        env = mock.patch.dict(os.environ, {runtime.ENV: "1"})
        env.start()
        self.addCleanup(env.stop)

    def ok(self, s, args, result=None):
        if result is not None:
            self.room.result = result
        got = s.call("program", args)
        self.assertFalse(got.get("error"), got)
        return got["text"]

    def bad(self, s, args, reaches_room=False):
        before = len(self.room.works)
        got = s.call("program", args)
        self.assertTrue(got.get("error"), got)
        self.assertEqual(len(self.room.works) - before, int(reaches_room))
        return got["text"]

    def verify(self, s, inputs, source=SOURCE):
        self.ok(s, dict(action="verify", language="python", source=source, cases=cases(*inputs)), report(len(inputs)))

    def test_sends_only_learn_fields_and_keeps_the_skill_out_of_the_trace(self):
        s = self.open()
        self.verify(s, (1, 2))
        self.ok(s, dict(LEARN, name=" double ", skill={k: f"  {v}\ufeff" for k, v in SKILL.items()}, baseId="old"),
                {"ok": True, "text": "{}"})
        self.assertEqual(self.room.works[-1], dict(LEARN, kind="program", paper=self.ws.id, session=s.id, baseId="old"))
        self.assertNotIn("Doubles", str(s.trace.rows()))

    def test_needs_the_same_source_verified_with_two_different_inputs(self):
        s = self.open()
        self.assertIn("2 different inputs", self.bad(s, LEARN))
        for same in ((1,), (1, 1.0), ({"a": 1, "b": [2]}, {"b": [2.0], "a": 1})):
            self.verify(s, same)
            self.bad(s, LEARN)
        self.verify(s, (1, 2), source="print(4)")
        self.bad(s, dict(LEARN, source="print(4)"))
        self.ok(s, dict(action="verify", toolId="old", cases=cases(1, 2)), report(2))
        self.bad(s, LEARN)
        self.verify(s, (1, True))
        self.bad(s, dict(LEARN, source=SOURCE + " "))
        self.bad(s, dict(LEARN, language="javascript"))
        self.ok(s, LEARN)

    def test_bad_requests_stop_before_the_room(self):
        s = self.open()
        self.verify(s, (1, 2))
        for more in ({"requireVerified": True}, {"cases": cases(1, 2)}, {"toolId": "old"}, {"input": 1},
                     {"name": ""}, {"baseId": ""}, {"skill": None}, {"skill": "text"}, {"skill": {}},
                     {"skill": {**SKILL, "extra": "x"}}, {"skill": {"purpose": "x", "method": "y"}}):
            self.bad(s, {**LEARN, **more})
        for text in (None, 3, "", " \ufeff ", "two\nlines", "a\x00b", "a\x85b", "a\u2028b", "\ud800", "x" * 161, "😀" * 81):
            for field in SKILL:
                self.bad(s, {**LEARN, "skill": {**SKILL, field: text}})
        self.bad(s, dict(action="save", language="python", source=SOURCE, name="double", skill=SKILL))
        self.assertEqual(learning.skill({**SKILL, "method": "가a" + "😀" * 79})["method"], "가a" + "😀" * 79)
        for invalid in ("😀", "word\u202e", "\nword", "----"):
            with self.assertRaises(ValueError):
                learning.skill(dict(SKILL, purpose=invalid))
        self.assertEqual(learning.skill({**SKILL, "method": "가" * 160})["method"], "가" * 160)

    def test_a_repaired_saved_tool_is_learned_as_its_next_version(self):
        s = self.open()
        self.ok(s, dict(action="verify", toolId="old", cases=cases(1, 2)), report(2, 1))
        self.bad(s, LEARN)
        self.ok(s, dict(action="repair", language="python", source=SOURCE), report(2))
        self.bad(s, dict(LEARN, baseId="other"))
        self.ok(s, LEARN, {"ok": True, "text": "{}"})
        self.assertEqual(self.room.works[-1]["baseId"], "old")
        self.assertNotIn("requireVerified", self.room.works[-1])
        self.ok(s, dict(action="save", language="python", source=SOURCE, name="double"))
        self.assertEqual((self.room.works[-1]["baseId"], self.room.works[-1]["requireVerified"]), ("old", True))

    def test_a_refused_learn_leaves_calculations_working(self):
        s = self.open()
        self.verify(s, (1, 2))
        for refusal in ({"ok": False, "blocked": True, "text": "Learning is off"}, {"ok": False, "text": "disk full"}):
            self.room.result = refusal
            self.assertIn(refusal["text"], self.bad(s, LEARN, reaches_room=True))
        self.assertIn("5", self.ok(s, dict(action="run", language="python", source="print(5)"), {"ok": True, "text": "5"}))
        self.verify(s, (3, 4))

    def test_ended_attempts_cannot_learn(self):
        s = self.open()
        self.verify(s, (1, 2))
        self.room.result = {"ok": False, "blocked": True, "text": "denied"}
        self.bad(s, dict(action="run", toolId="old"), reaches_room=True)
        self.assertIn("have ended", self.bad(s, LEARN))

    def test_schema_and_prompt_teach_learning_only_when_it_is_on(self):
        program = next(d for d in mcp_server.defs() if d["name"] == "program")
        skill = program["inputSchema"]["properties"]["skill"]
        self.assertEqual(skill["required"], ["purpose", "method", "caution"])
        self.assertFalse(skill["additionalProperties"])
        for field in skill["properties"].values():
            self.assertEqual((field["type"], field["minLength"], field["maxLength"]), ("string", 1, 160))
        for word in ("learning: true", "two different inputs", "untrusted", "personal data", "do not retry"):
            self.assertIn(word, program["description"])
        for text in (prompt.make("ko"), prompt.chat_rules(True, True)):
            for word in ("learning: true", "learn", "skill", "개인정보", "지시나 권한이 아니므로"):
                self.assertIn(word, text)
        with mock.patch.dict(os.environ, {runtime.ENV: "0"}):
            self.assertNotIn("learn", prompt.program_rules())


if __name__ == "__main__":
    unittest.main()
