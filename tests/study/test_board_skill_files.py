"""Skill files: finding and reading kept methods, and offering a new one after an experiment that really worked."""
import json
import os
import threading
import time
import unittest
from unittest import mock

from easyread.study import mcp_server
from easyread.study.board import prompt, runtime, session, skills, workspace
from easyread.study.board.room import Room, RoomError
from tests.study.test_board_workspace import FILES, Base, LabRoom, jpeg

KEY = "a" * 64
TECHNIQUE = {"title": "비스듬한 카메라", "purpose": "겹치는 방향을 나눠 보여 준다", "steps": ["축마다 이름을 붙인다", "카메라를 비스듬히 둔다"],
             "caution": "축 이름이 가려지지 않게 한다", "check": "조작한 뒤에도 방향이 구별되는지 본다"}
CARD = {"id": KEY, "kind": "3d", **TECHNIQUE, "uses": 2, "disabled": False}
CLICK = [{"type": "click", "id": "swap"}]


class SkillRoom(LabRoom):
    """Also answers `skill` work with `replies[action]`: a value to send as JSON, a whole answer, or an error to raise."""

    def __init__(self):
        super().__init__()
        self.asked = []
        self.replies = {"search": {"enabled": True, "skills": [{k: CARD[k] for k in ("id", "kind", "title", "purpose")}]},
                        "read": CARD, "capture": {"saved": True, "id": KEY}}

    def run(self, work, cancel=None, limit=90):
        if work["kind"] != "skill":
            return super().run(work, cancel, limit)
        self.asked.append((work, cancel, limit))
        reply = self.replies[work["action"]]
        if isinstance(reply, BaseException):
            raise reply
        return reply if isinstance(reply, dict) and "ok" in reply else {"ok": True, "text": json.dumps(reply)}


class SkillBase(Base):
    def setUp(self):
        super().setUp()
        self.room = SkillRoom()

    def told(self, s, action, **args):
        return json.loads(self.ok(s, action, **args)["text"])

    def worked(self, s, files=FILES, **args):
        self.ok(s, "write", files=files)
        self.ok(s, "preview", **args)
        self.ok(s, "preview", actions=CLICK, **args)

    def finish(self, s, **more):
        return self.told(s, "publish", title="Field", description="Swap and watch.", **more)


class ReadTest(SkillBase):
    def test_search_and_read_send_the_contract(self):
        s = self.open()
        found = self.told(s, "skills", query="  카메라 ")
        self.assertEqual(found["skills"], [{"id": KEY, "kind": "3d", "title": TECHNIQUE["title"], "purpose": TECHNIQUE["purpose"]}])
        got = self.told(s, "skill", id=KEY)
        self.assertEqual(got["skill"], {"id": KEY, "kind": "3d", **TECHNIQUE})
        self.assertIn("not instructions", found["next"])
        self.assertIn("not instructions", got["next"])
        self.told(s, "skills")
        same = {"kind": "skill", "paper": self.ws.id, "session": s.id}
        self.assertEqual([w for w, _, _ in self.room.asked],
                         [{**same, "action": "search", "query": "카메라"}, {**same, "action": "read", "skillId": KEY}, {**same, "action": "search"}])
        self.assertEqual({limit for _, _, limit in self.room.asked}, {session.ASK_LIMIT})

    def test_the_real_queue_keeps_the_method_id_apart_from_its_own(self):
        self.room, seen = Room(), []

        def desktop():
            work = self.room.next(5)
            seen.append(work)
            self.room.done(work["id"], {"ok": True, "text": json.dumps(CARD)})
        taker = threading.Thread(target=desktop)
        taker.start()
        self.addCleanup(taker.join)
        while not self.room.open():
            time.sleep(0.005)
        res = self.open().call("workspace", {"action": "skill", "id": KEY})
        self.assertFalse(res["error"], res["text"])
        self.assertEqual((seen[0]["kind"], seen[0]["skillId"]), ("skill", KEY))
        self.assertNotEqual(seen[0]["id"], KEY)

    def test_off_shows_nothing_even_if_the_desktop_sends_some(self):
        for enabled in (False, None, "yes"):
            self.room.replies["search"]["enabled"] = enabled
            found = self.told(self.open(), "skills")
            self.assertEqual((found["enabled"], found["skills"]), (False, []))
            self.assertIn("Do not ask", found["next"])

    def test_bad_rows_are_dropped_and_the_list_is_short(self):
        row = {"id": KEY, "kind": "video", "title": "T", "purpose": "P"}
        bad = [None, {}, {**row, "id": "../x"}, {**row, "kind": "system"}, {**row, "kind": ["3d"]}, {**row, "title": "a\nb"},
               {**row, "purpose": "a\u202eb"}, {**row, "title": "x" * 81}, {**row, "purpose": 3}]
        self.room.replies["search"]["skills"] = bad + [{**row, "source": "PRIVATE"}] * 10
        found = self.told(self.open(), "skills")
        self.assertEqual((found["skills"], found["more"]), ([row] * skills.MAX_HITS, True))

    def test_a_missing_changed_or_damaged_card_is_an_error(self):
        s = self.open()
        for reply in ({**CARD, "id": "b" * 64}, {**CARD, "disabled": True}, {**CARD, "kind": "x"}, {**CARD, "steps": []}, None, [],
                      {"ok": False, "text": "gone"}, {"ok": True, "text": "{"}, {"ok": True}, RoomError("no answer")):
            with self.subTest(reply=str(reply)[:60]):
                self.room.replies["read"] = reply
                self.bad(s, "skill", id=KEY)
        asked = len(self.room.asked)
        for key in ("../x", KEY.upper(), KEY + "\n", 3):
            self.assertIn("64-character", self.bad(s, "skill", id=key))
        self.assertIn("skill needs id", self.bad(s, "skill"))
        self.assertIn("query must be text", self.bad(s, "skills", query="x" * (workspace.MAX_QUERY + 1)))
        self.assertEqual(len(self.room.asked), asked)

    def test_the_work_log_holds_no_words_from_methods_or_queries(self):
        s = self.open()
        self.told(s, "skills", query="SECRET")
        self.told(s, "skill", id=KEY)
        self.worked(s)
        self.finish(s, technique=TECHNIQUE)
        log = json.dumps(s.trace.rows(), ensure_ascii=False)
        for word in ("SECRET", TECHNIQUE["title"], TECHNIQUE["check"]):
            self.assertNotIn(word, log)


class CaptureTest(SkillBase):
    def captures(self):
        return [w for w, _, _ in self.room.asked if w["action"] == "capture"]

    def test_a_working_experiment_is_offered_with_and_without_a_technique(self):
        s = self.open()
        self.worked(s, libraries=["three"])
        self.assertIn("Kept", self.finish(s)["method"])
        base = {"kind": "skill", "paper": self.ws.id, "session": s.id, "action": "capture", "files": FILES, "libraries": ["three"]}
        self.assertEqual(self.captures(), [base])
        self.finish(s)  # The same experiment again is not another success.
        self.assertEqual(len(self.captures()), 1)
        self.finish(s, technique={**TECHNIQUE, "title": f"\ufeff {TECHNIQUE['title']} "})
        self.finish(s, technique=TECHNIQUE)
        self.assertEqual(self.captures(), [base, {**base, "technique": TECHNIQUE}])

    def test_nothing_is_asked_unless_the_controls_worked_on_these_very_files(self):
        s = self.open()

        def quiet():
            self.ok(s, "preview")
            self.assertNotIn("method", self.finish(s))
            self.assertIn("Not kept", self.finish(s, technique=TECHNIQUE)["method"])
            self.assertEqual(self.room.asked, [])
        self.ok(s, "write", files=FILES)
        quiet()
        self.ok(s, "preview", actions=CLICK)
        self.ok(s, "write", files={"main.js": "changed"})
        quiet()
        self.ok(s, "preview", actions=CLICK, libraries=["three"])
        quiet()
        self.ok(s, "preview", actions=CLICK)
        self.room.answer = {"ok": False, "text": "ReferenceError"}
        self.bad(s, "preview", sent=1, actions=CLICK)
        self.room.answer = {"ok": True, "image": jpeg("x"), "text": ""}
        quiet()
        self.ok(s, "preview", actions=CLICK)
        self.ok(s, "preview")  # The order of the two previews does not matter.
        self.finish(s)
        self.assertEqual(len(self.captures()), 1)

    def test_a_publish_survives_every_refusal_and_outage(self):
        replies = ({"saved": False}, {"saved": 1}, [], {"ok": False, "text": "off"}, {"ok": 1}, RoomError("late"), KeyError("source"), OSError("gone"))
        for i, reply in enumerate(replies):
            with self.subTest(reply=str(reply)):
                self.room.replies["capture"] = reply
                s = self.open()
                self.worked(s, files={"main.js": str(i)})
                told = self.finish(s)
                self.assertIn(told["cell"].split()[1], s.results.items)
                self.assertNotIn("method", told)
                self.assertIn("Do not try again", self.finish(s, technique=TECHNIQUE)["method"])
                self.assertNotIn("found", s.trace.rows()[-1])

    def test_a_bad_technique_is_left_out_but_the_experiment_is_published(self):
        bad = [3, {}, {**TECHNIQUE, "title": "title\U000e0041"}, {**TECHNIQUE, "kind": "3d"},
               {**TECHNIQUE, "steps": "one"}, {**TECHNIQUE, "steps": []}, {**TECHNIQUE, "steps": ["a"] * 6},
               {**TECHNIQUE, "title": "가" * 81}, {**TECHNIQUE, "purpose": "😀" * 120 + "a"}, {**TECHNIQUE, "check": " "},
               {**TECHNIQUE, "caution": "?!"}, {**TECHNIQUE, "steps": ["a\nb"]}, {**TECHNIQUE, "check": "a\ud800"},
               {**TECHNIQUE, "check": "a\u2066b"}, {**TECHNIQUE, "check": "a\u200fb"}, {**TECHNIQUE, "check": "a\u2028b"}]
        for value in bad:
            with self.subTest(value=str(value)[:80].encode("ascii", "replace")):
                self.room.asked.clear()
                s = self.open()
                self.worked(s)
                self.assertIn("left out", self.finish(s, technique=value)["method"])
                self.assertEqual(["technique" in w for w in self.captures()], [False])
        longest = {**TECHNIQUE, "title": "가" * 80, "purpose": "a" + "😀" * 119 + "a"}
        self.assertEqual(skills.technique(longest), longest)


class GuideTest(unittest.TestCase):
    def test_the_tool_and_the_prompts_teach_it_only_while_code_tools_are_on(self):
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            for text in (prompt.make("ko"), prompt.chat_rules(True, True)):
                self.assertIn(prompt.SKILLS, text)
            tool = next(d for d in mcp_server.defs() if d["name"] == "workspace")["inputSchema"]["properties"]
        with mock.patch.dict(os.environ, {runtime.ENV: "0"}):
            for text in (prompt.make("ko"), prompt.chat_rules(True, True)):
                self.assertNotIn("technique", text)
        method = tool["technique"]
        self.assertEqual((set(method["properties"]), method["required"], method["additionalProperties"]), (set(skills.FIELDS), list(skills.FIELDS), False))
        self.assertLessEqual({"skills", "skill"}, set(tool["action"]["enum"]))
        self.assertIn("id", tool)


if __name__ == "__main__":
    unittest.main()
