"""대화 여럿 지우기, 되돌리기, 30일 뒤에 치우기."""
import tempfile
import unittest
from pathlib import Path

from easyread.chat import chat_store as store
from easyread.library.store import Workspace, write_json_atomic
from easyread.server import paper_api

PICTURE = "chat-media/" + "a" * 32 + ".png"


class ChatTrashTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(Path(tmp.name))
        write_json_atomic(self.ws.paper_path, {"meta": {}, "blocks": []})
        for i in range(4):
            study = {"study": {"problem": f"p012-0{i}"}} if i < 2 else {}
            store.append(self.ws, f"t{i}", {"content": f"질문 {i}", **study}, "답", "m", "Model")

    def ids(self):
        return {t["id"] for t in store.threads(self.ws)}

    def test_many_go_at_once_and_come_back_together(self):
        before = store.get(self.ws, "t1")
        got = store.delete(self.ws, ["t0", "t1", "none"])
        self.assertEqual((set(got["deleted"]), got["busy"], self.ids()), ({"t0", "t1"}, [], {"t2", "t3"}))
        self.assertEqual({(t["id"], t["mode"], t["count"]) for t in store.trashed(self.ws)}, {("t0", "study", 2), ("t1", "study", 2)})
        store.delete(self.ws, ["t2"])
        self.assertEqual(set(store.restore(self.ws, got["batch"])["restored"]), {"t0", "t1"})
        self.assertEqual(store.get(self.ws, "t1"), before)
        self.assertEqual([t["id"] for t in store.trashed(self.ws)], ["t2"])
        store.restore(self.ws, tids=["t2"])
        self.assertEqual((self.ids(), store.trashed(self.ws)), ({"t0", "t1", "t2", "t3"}, []))
        with self.assertRaises(ValueError):
            store.restore(self.ws, got["batch"])

    def test_a_conversation_being_answered_stays(self):
        with store.answering(self.ws, "t0"):
            got = store.delete(self.ws, ["t0", "t1"])
        self.assertEqual((got["deleted"], got["busy"]), (["t1"], ["t0"]))
        self.assertEqual(store.delete(self.ws, ["t0"])["deleted"], ["t0"])

    def test_old_ones_are_swept_with_their_pictures_unless_still_used(self):
        (self.ws.root / "chat-media").mkdir()
        (self.ws.root / PICTURE).write_bytes(b"png")
        store.append(self.ws, "t0", {"content": "그림", "images": [PICTURE]}, "답", "m", "Model")
        store.append(self.ws, "t3", {"content": "같은 그림", "images": [PICTURE]}, "답", "m", "Model")

        def age(name):
            self.ws.update(store.TRASH, lambda trash: [t.update(deleted="2020-01-01T00:00:00+09:00") for t in trash["threads"] if t["id"] == name])
        store.delete(self.ws, ["t0"])
        age("t0")
        self.assertEqual((store.trashed(self.ws), self.ws.load(store.TRASH)["threads"]), ([], []))
        store.delete(self.ws, ["t1"])
        self.assertEqual([t["id"] for t in self.ws.load(store.TRASH)["threads"]], ["t1"])
        self.assertTrue((self.ws.root / PICTURE).exists())
        store.delete(self.ws, ["t3"])
        store.purge(self.ws)
        self.assertEqual((store.trashed(self.ws), (self.ws.root / PICTURE).exists()), ([], False))

    def test_the_endpoint_takes_one_or_many(self):
        def call(sub, **body):
            return paper_api.post(None, self.ws, ["", "api", "p", "x", "chat", sub], body)
        one = call("delete", thread="t0")
        self.assertEqual((one["deleted"], len(one["threads"]), [t["id"] for t in one["trash"]]), (["t0"], 3, ["t0"]))
        many = call("delete", threads=["t1", "t2"])
        self.assertEqual(len(call("restore", batch=many["batch"])["threads"]), 3)
        self.assertEqual(call("purge")["trash"], [])
        self.assertEqual(store.delete(self.ws, [])["batch"], "")
        for bad in ("t0", [1], None):
            with self.assertRaises(ValueError):
                store.delete(self.ws, bad)

    def test_mode_comes_from_the_question(self):
        self.assertEqual({t["id"]: t["mode"] for t in store.threads(self.ws)}, {"t0": "study", "t1": "study", "t2": "paper", "t3": "paper"})
        store.append(self.ws, "t9", {"content": "?", "mode": "study"}, "답", "m", "Model")
        self.assertEqual(store.get(self.ws, "t9")["mode"], "study")


if __name__ == "__main__":
    unittest.main()
