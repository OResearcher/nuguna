"""해설의 저장소와 관리: 이전 판, 지우기, 되살리기, 옛 방식 치우기."""
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from easyread.library.store import Workspace
from easyread.study import files, manage
from easyread.study.board import store
from tests.study import sample

BY = {"model": "M", "engine": "claude", "effort": ""}
STEPS = [{"id": "a", "title": "가", "line": 1, "end": 2}]


class Jobs:
    def __init__(self, making=()):
        self.rows = [{"id": f"j{i}", "kind": "lesson", "key": k, "state": "running"} for i, k in enumerate(making)]
        self.stopped = []

    def list(self, _):
        return self.rows

    def cancel(self, _, job_id="", keys=()):
        self.stopped += keys


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))

    def app(self, making=()):
        return SimpleNamespace(study=Jobs(making), lib=SimpleNamespace(all=lambda: [self.ws]))

    def save(self, pid="p012-02", source="하나", origin="make", **more):
        return store.save(self.ws, pid, source, "제목", STEPS, BY, origin, **more)


class StoreTest(Base):
    def test_every_save_keeps_the_last_version(self):
        self.save(source="하나", seconds=3)
        b = self.save(source="둘", origin="chat")
        self.assertEqual((b["version"], b["steps"]), (2, [{"id": "a", "title": "가"}]))
        self.assertEqual([(r["version"], r["from"]) for r in store.history(self.ws, "p012-02")], [(1, "make")])
        back = store.back(self.ws, "p012-02")
        self.assertEqual((back["version"], back["source"], back["from"], back["seconds"]), (3, "하나", "back", 3))
        self.assertEqual(store.back(self.ws, "p012-02", 2)["source"], "둘")  # 되돌린 것도 다시 되돌린다
        self.assertIsNone(store.back(self.ws, "p012-02", 99))
        self.assertIsNone(store.back(self.ws, "p012-03"))

    def test_old_versions_are_limited(self):
        for i in range(store.KEEP + 5):
            self.save(source=str(i))
        rows = store.history(self.ws, "p012-02")
        self.assertEqual((len(rows), rows[0]["version"]), (store.KEEP, store.KEEP + 4))

    def test_bad_names_never_leave_the_folder(self):
        self.assertIsNone(store.load(self.ws, "../../paper"))
        self.assertIsNone(store.load_draft(self.ws, "../x"))
        with self.assertRaises(ValueError):
            self.save("../x")

    def test_draft(self):
        store.save_draft(self.ws, "p012-02", "초안", "제목", STEPS)
        self.assertEqual(store.load_draft(self.ws, "p012-02")["source"], "초안")
        store.drop_draft(self.ws, "p012-02")
        self.assertIsNone(store.load_draft(self.ws, "p012-02"))


class ManageTest(Base):
    def test_inventory(self):
        self.save(source="둘")
        got = manage.inventory(self.ws, self.app(["p012-03"]).study.rows)
        self.assertEqual([(r["problem"], r["page"], r["no"], r["steps"], r["making"]) for r in got["lessons"]], [("p012-01", 12, "1", 3, ""), ("p012-02", 12, "2", 1, "")])
        self.assertEqual((got["making"], got["trash"], got["old"]["any"]), (["p012-03"], [], False))
        self.assertGreater(got["lessons"][0]["bytes"], 100)

    def test_drop_and_restore_keep_everything_else(self):
        state = (files.folder(self.ws) / "state.json").read_bytes()
        self.save()
        got = manage.drop(self.app(), self.ws, ["p012-01", "p012-02", "p012-03"])
        self.assertEqual((got["dropped"], got["skipped"]), (["p012-01", "p012-02"], []))
        self.assertEqual(store.ids(self.ws), set())
        self.assertFalse(files.problem(self.ws, "p012-01").get("lesson"))
        self.assertEqual((files.folder(self.ws) / "state.json").read_bytes(), state)
        self.assertEqual(len(files.problems(self.ws)), 3)
        self.save("p012-02", "새것")
        back = manage.restore(self.ws, got["batch"])
        self.assertEqual((back["restored"], back["kept"]), (["p012-01"], ["p012-02"]))  # 새로 만든 것은 덮지 않는다
        self.assertEqual(store.load(self.ws, "p012-02")["source"], "새것")
        self.assertEqual(manage.inventory(self.ws, [])["trash"][0]["problems"], ["p012-02"])

    def test_lessons_being_made_are_skipped_unless_told_to_stop(self):
        app = self.app(["p012-01", "p012-03"])
        self.assertEqual(manage.drop(app, self.ws, ["p012-01"]), {"dropped": [], "skipped": ["p012-01"], "batch": ""})
        got = manage.drop(app, self.ws, "all", stop=True)
        self.assertEqual((got["dropped"], app.study.stopped), (["p012-01"], ["p012-01", "p012-03"]))

    def test_drop_all_leaves_other_folders(self):
        self.save()
        self.assertEqual(manage.drop(self.app(), self.ws, "all")["dropped"], ["p012-01", "p012-02"])
        self.assertTrue((files.folder(self.ws) / "pages").is_dir())

    def test_bad_input(self):
        for bad in (["../x"], ["p012-01/.."]):
            with self.assertRaises(ValueError):
                manage.drop(self.app(), self.ws, bad)
        for bad in ("", "..", "20260101T000000000"):
            with self.assertRaises(ValueError):
                manage.restore(self.ws, bad)
        with self.assertRaises(ValueError):
            manage.clean(self.ws, "everything")

    def test_old_trash_is_swept(self):
        old = files.folder(self.ws) / "trash" / "20200101T000000000" / "p012-02"
        old.mkdir(parents=True)
        manage.drop(self.app(), self.ws, ["p012-01"])
        self.assertFalse(old.parent.exists())
        self.assertEqual(len(manage.inventory(self.ws, [])["trash"]), 1)

    def test_clean_old_and_trash(self):
        root = files.folder(self.ws)
        (root / "lessons").mkdir()
        (root / "lessons" / "p012-01.json").write_text("{}" * 50, encoding="utf-8")
        (root / "media").mkdir()
        (root / "concepts.json").write_text(json.dumps({"x": 1}), encoding="utf-8")
        old = manage.inventory(self.ws, [])["old"]
        self.assertEqual((old["count"], old["any"]), (1, True))
        self.assertEqual(manage.everywhere(self.app())["books"][0]["lessons"], 1)
        self.assertGreater(manage.clean(self.ws, "old")["freed"], 100)
        self.assertFalse(manage.inventory(self.ws, [])["old"]["any"])
        self.assertEqual(store.ids(self.ws), {"p012-01"})  # 새 해설은 그대로
        manage.drop(self.app(), self.ws, "all")
        self.assertGreater(manage.clean(self.ws, "trash")["freed"], 100)
        self.assertEqual(manage.everywhere(self.app())["books"], [])


if __name__ == "__main__":
    unittest.main()
