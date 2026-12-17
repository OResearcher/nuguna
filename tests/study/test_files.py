import json
import tempfile
import unittest
from pathlib import Path

from easyread.library.store import Workspace
from easyread.study import files
from tests.study import sample

T1, T2, T3 = "2026-12-20T10:00:00.000+09:00", "2026-12-20T11:00:00.000+09:00", "2026-12-20T12:00:00.000+09:00"


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.ws = Workspace(sample.make(Path(self.tmp.name)))

    def tearDown(self):
        self.tmp.cleanup()

    def state(self):
        return files.empty_state()


class OpsTest(Base):
    def test_empty_state_has_contract_keys(self):
        self.assertEqual(set(files.empty_state()), {"schema", "rev", "settings", "settings_at", "at", "marks", "seen", "whys", "fixes"})

    def test_settings_per_key_time_and_stale(self):
        s = self.state()
        self.assertEqual(files.apply_ops(s, [{"op": "settings", "set": {"model": "a", "order": "book"}, "at": T2}]), ["settings:model", "settings:order"])
        self.assertEqual(s["rev"], 1)
        # 오래된 값은 무시, 새 키는 따로 적용
        applied = files.apply_ops(s, [{"op": "settings", "set": {"model": "old", "follow": True}, "at": T1}])
        self.assertEqual(applied, ["settings:follow"])
        self.assertEqual(s["settings"], {"model": "a", "order": "book", "follow": True})
        self.assertEqual(s["settings_at"], {"model": T2, "order": T2, "follow": T1})
        # 같은 것을 다시 보내면 아무것도 바뀌지 않고 rev도 그대로
        rev = s["rev"]
        self.assertEqual(files.apply_ops(s, [{"op": "settings", "set": {"model": "a"}, "at": T2}]), [])
        self.assertEqual(s["rev"], rev)

    def test_role_settings_keys_are_accepted(self):
        keys = {"scan_model": "a", "scan_effort": "low", "lesson_model": "", "lesson_effort": "high"}
        self.assertEqual(len(files.apply_ops(files.empty_state(), [{"op": "settings", "set": keys, "at": T1}])), 4)

    def test_settings_fold_and_effort(self):
        s = self.state()
        files.apply_ops(s, [{"op": "settings", "set": {"fold": {"c-1": True}, "effort": "low"}, "at": T1}])
        self.assertEqual(s["settings"]["fold"], {"c-1": True})
        self.assertEqual(s["settings"]["effort"], "low")

    def test_at_op(self):
        s = self.state()
        self.assertEqual(files.apply_ops(s, [{"op": "at", "mode": "learn", "problem": "p012-01", "scene": "read", "page": 12, "at": T2}]), ["at"])
        self.assertEqual(s["at"], {"mode": "learn", "problem": "p012-01", "scene": "read", "page": 12, "at": T2})
        self.assertEqual(files.apply_ops(s, [{"op": "at", "mode": "find", "at": T1}]), [])
        self.assertEqual(s["at"]["mode"], "learn")

    def test_mark_sorted_and_replace_same_at(self):
        s = self.state()
        files.apply_ops(s, [{"op": "mark", "problem": "p012-01", "mark": "x", "at": T2},
                            {"op": "mark", "problem": "p012-01", "mark": "tri", "at": T1}])
        self.assertEqual([m["at"] for m in s["marks"]["p012-01"]], [T1, T2])
        # 같은 at이면 바꿔치기, 같은 값이면 무시
        self.assertEqual(files.apply_ops(s, [{"op": "mark", "problem": "p012-01", "mark": "o", "at": T2}]), ["mark:p012-01"])
        self.assertEqual(s["marks"]["p012-01"][1]["mark"], "o")
        self.assertEqual(files.apply_ops(s, [{"op": "mark", "problem": "p012-01", "mark": "o", "at": T2}]), [])
        self.assertEqual(len(s["marks"]["p012-01"]), 2)

    def test_mark_del(self):
        s = self.state()
        files.apply_ops(s, [{"op": "mark", "problem": "p012-01", "mark": "x", "at": T1}])
        self.assertEqual(files.apply_ops(s, [{"op": "mark_del", "problem": "p012-01", "at": T2}]), [])
        self.assertEqual(files.apply_ops(s, [{"op": "mark_del", "problem": "p012-01", "at": T1}]), ["mark_del:p012-01"])
        self.assertEqual(s["marks"], {})

    def test_seen_keeps_max(self):
        s = self.state()
        files.apply_ops(s, [{"op": "seen", "problem": "p012-01", "n": 3, "at": T1}])
        self.assertEqual(files.apply_ops(s, [{"op": "seen", "problem": "p012-01", "n": 2, "at": T2}]), [])
        files.apply_ops(s, [{"op": "seen", "problem": "p012-01", "n": 5, "at": T1}])
        self.assertEqual(s["seen"], {"p012-01": 5})

    def test_why_and_why_del(self):
        s = self.state()
        why = {"op": "why", "id": "w1", "problem": "p012-01", "scene": "read", "title": "제목", "text": "왜요?", "at": T2}
        self.assertEqual(files.apply_ops(s, [why]), ["why:w1"])
        self.assertEqual(files.apply_ops(s, [{**why, "text": "옛날", "at": T1}]), [])
        self.assertEqual(s["whys"]["w1"]["text"], "왜요?")
        self.assertEqual(files.apply_ops(s, [{"op": "why_del", "id": "w1", "at": T3}]), ["why_del:w1"])
        self.assertTrue(s["whys"]["w1"]["deleted"])
        self.assertEqual(files.apply_ops(s, [{"op": "why_del", "id": "w1", "at": T3}]), [])
        self.assertEqual(files.apply_ops(s, [{"op": "why_del", "id": "w1", "at": T1}]), [])

    def test_fix_merge_and_stale(self):
        s = self.state()
        files.apply_ops(s, [{"op": "fix", "problem": "p012-01", "set": {"no": "9", "kind": "think", "boxes": [[0.1, 0.2, 0.5, 0.4]]}, "at": T2}])
        files.apply_ops(s, [{"op": "fix", "problem": "p012-01", "set": {"hidden": True}, "at": T3}])
        fix = s["fixes"]["p012-01"]
        self.assertEqual((fix["no"], fix["kind"], fix["hidden"], fix["at"]), ("9", "think", True, T3))
        self.assertEqual(files.apply_ops(s, [{"op": "fix", "problem": "p012-01", "set": {"no": "1"}, "at": T1}]), [])
        self.assertEqual(s["fixes"]["p012-01"]["no"], "9")

    def test_invalid_values_raise(self):
        bad = [
            {"op": "nope", "at": T1},
            {"op": "mark", "problem": "p012-01", "mark": "z", "at": T1},
            {"op": "mark", "mark": "o", "at": T1},
            {"op": "seen", "problem": "p012-01", "n": -1, "at": T1},
            {"op": "seen", "problem": "p012-01", "n": 1.5, "at": T1},
            {"op": "seen", "problem": "p012-01", "n": True, "at": T1},
            {"op": "settings", "set": {"secret": 1}, "at": T1},
            {"op": "settings", "set": {"order": "x"}, "at": T1},
            {"op": "settings", "set": {"follow": "yes"}, "at": T1},
            {"op": "settings", "set": {"fold": {"c": "no"}}, "at": T1},
            {"op": "why", "id": "w", "problem": "p012-01", "text": "x" * 4001, "at": T1},
            {"op": "why", "id": "w" * 81, "problem": "p012-01", "text": "x", "at": T1},
            {"op": "why", "id": "w", "problem": "p012-01", "title": "t" * 201, "text": "x", "at": T1},
            {"op": "at", "scene": "s" * 81, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"zzz": 1}, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"kind": "other"}, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"boxes": [[0, 0, 2, 1]]}, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"boxes": [[0, 0, 1, 1]] * 4}, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"choices": "a"}, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"answer": {"no": "2", "text": ""}}, "at": T1},
            {"op": "fix", "problem": "p012-01", "set": {"hidden": 1}, "at": T1},
            "not a dict",
        ]
        for op in bad:
            s = self.state()
            with self.assertRaises(ValueError, msg=str(op)):
                files.apply_ops(s, [op])
            self.assertEqual(s["rev"], 0, op)
        with self.assertRaises(ValueError):
            files.apply_ops(self.state(), "x")

    def test_post_state_saves_and_is_idempotent(self):
        ops = [{"op": "mark", "problem": "p012-02", "mark": "o", "at": T2}]
        first = files.post_state(self.ws, ops, "c1")
        again = files.post_state(self.ws, ops, "c1")
        self.assertEqual(first["rev"], 5)  # 예제 state가 rev 4
        self.assertEqual(again["rev"], 5)
        self.assertEqual(files.load_state(self.ws)["marks"]["p012-02"], [{"mark": "o", "at": T2}])

    def test_post_state_invalid_does_not_save(self):
        with self.assertRaises(ValueError):
            files.post_state(self.ws, [{"op": "seen", "problem": "p012-03", "n": 1, "at": T2}, {"op": "bad"}], "")
        self.assertNotIn("p012-03", files.load_state(self.ws)["seen"])


class ProblemsTest(Base):
    def test_order_and_lesson_flag(self):
        ps = files.problems(self.ws)
        self.assertEqual([p["id"] for p in ps], ["p012-01", "p012-02", "p012-03"])
        self.assertEqual([p["lesson"] for p in ps], [True, False, False])

    def test_fix_applies_and_hidden_removed(self):
        files.post_state(self.ws, [{"op": "fix", "problem": "p012-02", "set": {"no": "7", "hidden": True}, "at": T1},
                                   {"op": "fix", "problem": "p012-03", "set": {"topic": "새 주제", "kind": "think"}, "at": T1}], "")
        ps = files.problems(self.ws)
        self.assertEqual([p["id"] for p in ps], ["p012-01", "p012-03"])
        self.assertEqual((ps[1]["topic"], ps[1]["kind"]), ("새 주제", "think"))
        self.assertEqual(files.problem(self.ws, "p012-02")["no"], "7")  # 숨긴 것도 찾는다
        self.assertIn("새 주제", files.topics(self.ws))

    def test_answer_fix_becomes_user(self):
        files.post_state(self.ws, [{"op": "fix", "problem": "p012-01", "set": {"answer": {"no": 3, "text": "내 답"}}, "at": T1}], "")
        a = files.problem(self.ws, "p012-01")["answer"]
        self.assertEqual((a["no"], a["text"], a["from"], a["box"]), (3, "내 답", "user", None))
        self.assertEqual(files.problems(self.ws)[0]["answer"]["from"], "user")

    def test_problem_missing_or_malformed(self):
        self.assertIsNone(files.problem(self.ws, "p012-99"))
        self.assertIsNone(files.problem(self.ws, "../x"))
        self.assertIsNone(files.load_lesson(self.ws, "../../paper"))

    def test_save_page_overwrites_and_scanned(self):
        by = {"model": "M", "engine": "claude", "effort": ""}
        prob = {"id": "p013-01", "page": 13, "no": "4", "boxes": [[0.1, 0.1, 0.5, 0.2]], "text": "t", "choices": [],
                "answer": {"no": 0, "text": "", "box": None, "from": ""}, "kind": "calc", "topic": "x", "source": "", "figure": False}
        page = files.save_page(self.ws, 13, [prob], by)
        self.assertEqual((page["schema"], page["page"], page["by"]), (1, 13, by))
        self.assertEqual(files.load_page(self.ws, 13)["problems"][0]["id"], "p013-01")
        files.save_page(self.ws, 13, [], by)
        self.assertEqual(files.load_page(self.ws, 13)["problems"], [])
        self.assertEqual([p["id"] for p in files.problems(self.ws)], ["p012-01", "p012-02", "p012-03"])

    def test_set_ai_answer(self):
        files.set_ai_answer(self.ws, "p012-02", {"no": 2, "text": "50"})
        a = files.problem(self.ws, "p012-02")["answer"]
        self.assertEqual((a["no"], a["text"], a["from"]), (2, "50", "ai"))
        with self.assertRaises(ValueError):
            files.set_ai_answer(self.ws, "p012-77", {"no": 1, "text": "x"})


class LessonTest(Base):
    def test_save_lesson_keeps_existing_concept(self):
        old = next(iter(files.concepts(self.ws).values()))
        lesson = {"schema": 1, "id": "p012-02", "concept": old["id"], "scenes": []}
        files.save_lesson(self.ws, lesson, {**old, "name": "덮어쓰기 시도"})
        self.assertEqual(files.load_lesson(self.ws, "p012-02")["id"], "p012-02")
        self.assertEqual(files.concepts(self.ws)[old["id"]]["name"], old["name"])
        files.save_lesson(self.ws, {"schema": 1, "id": "p012-03", "concept": "c-new", "scenes": []}, {"id": "c-new", "name": "새 개념", "one": "한 줄"})
        self.assertEqual(files.concepts(self.ws)["c-new"]["name"], "새 개념")
        self.assertTrue(files.problem(self.ws, "p012-03")["lesson"])

    def test_save_answer_and_overview(self):
        files.save_answer(self.ws, "w2", "답이에요", {"model": "M", "engine": "claude", "effort": ""})
        self.assertEqual(files.answers(self.ws)["w2"]["text"], "답이에요")
        self.assertIn("w1", files.answers(self.ws))
        ov = files.overview(self.ws, [{"id": "j1"}])
        self.assertEqual(set(ov), {"id", "title", "pages", "problems", "scanned", "concepts", "state", "answers", "jobs", "target"})
        self.assertEqual((ov["id"], ov["title"], ov["target"], len(ov["pages"])), ("demo0study01", "예제 문제집", "ko", 13))
        self.assertEqual(ov["scanned"]["12"]["count"], 3)
        self.assertEqual(set(ov["concepts"][0]), {"id", "name", "one"})
        self.assertEqual(ov["jobs"], [{"id": "j1"}])

    def test_title_prefers_override(self):
        (self.ws.root / "item.json").write_text(json.dumps({"meta_override": {"title": "내 제목"}}), encoding="utf-8")
        self.assertEqual(files.overview(self.ws, [])["title"], "내 제목")


if __name__ == "__main__":
    unittest.main()
