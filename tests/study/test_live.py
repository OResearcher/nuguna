"""채팅 한 번 속의 바로 고치기（study/live.py）."""
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace

from easyread.library.store import Workspace
from easyread.study import edits, files, live
from tests.study import sample

PID = "p012-01"


def block(title, pid=PID, scene="read"):
    return '```nuguna-edit\n{"problem":"%s","ops":[{"op":"edit","scene":"%s","title":"%s"}]}\n```' % (pid, scene, title)


class Jobs:
    def render_pending(self, ws, pid):
        return []


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Workspace(sample.make(Path(tmp.name)))
        self.app = SimpleNamespace(study=Jobs())
        self.sent = []
        self.turn = live.start(self.app, self.ws, "t1", {"problem": PID, "scene": "read"})
        self.addCleanup(self.turn.close)
        self.turn.attach(self.sent.append)

    def title(self, sid="read"):
        return next(s for s in files.load_lesson(self.ws, PID)["scenes"] if s["id"] == sid)["title"]

    def feed_by_piece(self, text, size=7):
        for i in range(size, len(text) + size, size):
            self.turn.feed(text[:i])


class LiveTest(Base):
    def test_id_is_ten_hex_and_registered_until_close(self):
        self.assertRegex(self.turn.id, r"^[0-9a-f]{10}$")
        self.assertIs(live._turns[self.turn.id], self.turn)
        self.turn.close()
        self.assertNotIn(self.turn.id, live._turns)

    def test_block_split_across_pieces_applies_once(self):
        self.feed_by_piece("먼저 말합니다.\n\n" + block("새 제목") + "\n\n바꿨어요.")
        self.assertEqual(self.title(), "새 제목")
        self.assertEqual(len(self.sent), 1)
        ev = self.sent[0]["study_edit"]
        self.assertEqual((ev["problem"], ev["source"], ev["scenes"], ev["removed"], ev["show"]),
                         (PID, f"turn:{self.turn.id}:b0", ["read"], [], "read"))
        self.assertTrue(ev["version"])

    def test_open_block_waits_for_its_closing_fence(self):
        self.turn.feed(block("새 제목")[:-4])
        self.assertEqual(self.sent, [])
        self.assertNotEqual(self.title(), "새 제목")

    def test_two_blocks_get_b0_and_b1_in_order(self):
        self.feed_by_piece(block("하나") + "\n\n" + block("둘", scene="put"))
        self.assertEqual([e["study_edit"]["source"] for e in self.sent], [f"turn:{self.turn.id}:b0", f"turn:{self.turn.id}:b1"])
        self.assertEqual((self.title(), self.title("put")), ("하나", "둘"))

    def test_fenced_block_inside_another_code_block_is_text(self):
        self.feed_by_piece("````md\n" + block("안 됨") + "\n````\n")
        self.assertEqual(self.sent, [])
        self.assertNotEqual(self.title(), "안 됨")

    def test_bad_json_sends_error_once_and_counts_the_block(self):
        self.feed_by_piece("```nuguna-edit\n{nope\n```\n" + block("좋음"))
        kinds = [next(iter(e)) for e in self.sent]
        self.assertEqual(kinds, ["study_edit_error", "study_edit"])
        self.assertEqual(self.sent[0]["study_edit_error"]["source"], f"turn:{self.turn.id}:b0")
        self.assertEqual(self.sent[1]["study_edit"]["source"], f"turn:{self.turn.id}:b1")

    def test_failed_edit_reports_the_message(self):
        self.turn.feed(block("x", scene="nothing"))
        err = self.sent[0]["study_edit_error"]
        self.assertIn("nothing", err["message"])
        self.assertEqual(len(self.sent), 1)

    def test_missing_problem_falls_back_to_the_turn_problem(self):
        self.turn.feed(block("고침", pid=""))
        self.assertEqual(self.title(), "고침")
        self.assertEqual(self.sent[0]["study_edit"]["problem"], PID)

    def test_edit_history_keeps_the_turn_source(self):
        self.turn.feed(block("고침"))
        self.assertEqual(edits.history(self.ws, PID)[-1]["source"], f"turn:{self.turn.id}:b0")

    def test_send_swallows_a_broken_stream_unless_strict(self):
        def broken(obj):
            raise BrokenPipeError()
        self.turn.attach(broken)
        self.turn.send({"x": 1})
        with self.assertRaises(BrokenPipeError):
            self.turn.send({"x": 1}, strict=True)


class PublishTest(Base):
    RESULT = {"version": "v1", "scenes": ["s3", "concept/s1"], "removed": ["s5"], "show": "s3"}

    def test_open_turn_gets_the_event(self):
        src = f"turn:{self.turn.id}:m0"
        live.publish(self.ws.id, src, PID, self.RESULT)
        self.assertEqual(self.sent, [{"study_edit": {"problem": PID, "version": "v1", "source": src,
                                                     "scenes": ["s3", "concept/s1"], "removed": ["s5"], "show": "s3"}}])

    def test_undo_event_has_undone_flag(self):
        src = f"turn:{self.turn.id}:m1"
        live.publish(self.ws.id, src, PID, {"version": "v0"}, undo=True)
        self.assertEqual(self.sent, [{"study_edit": {"problem": PID, "version": "v0", "source": src, "undone": True}}])

    def test_closed_unknown_or_other_workspace_does_nothing(self):
        src = f"turn:{self.turn.id}:m0"
        live.publish("other-ws", src, PID, self.RESULT)
        live.publish(self.ws.id, "turn:0000000000:m0", PID, self.RESULT)
        for odd in ("", "x", "turn:abc"):
            live.publish(self.ws.id, odd, PID, self.RESULT)
        self.turn.close()
        live.publish(self.ws.id, src, PID, self.RESULT)
        self.assertEqual(self.sent, [])


PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="


class ShotTest(Base):
    """쪽이 찍어 보낸 지금 장면의 사진: MCP view 는 고친 뒤 다시 그린 사진을 기다린다."""

    def test_decode_accepts_only_png_data_urls(self):
        self.assertTrue(live.decode_png(PNG).startswith(b"\x89PNG"))
        for bad in (None, "", "data:image/jpeg;base64,iVBORw0KGgo=", "data:image/png;base64,AAAA", "data:image/png;base64,***"):
            self.assertIsNone(live.decode_png(bad))

    def test_look_returns_the_latest_picture(self):
        self.assertEqual(live.look(self.ws.id, self.turn.id), {"none": "no-picture"})
        self.assertTrue(live.put_shot(self.ws.id, self.turn.id, PID, "read", "", PNG))
        got = live.look(self.ws.id, self.turn.id)
        self.assertEqual((got["scene"], got["source"]), ("read", ""))
        self.assertTrue(got["image"].startswith("iVBORw0KGgo"))

    def test_look_after_an_edit_waits_for_that_redraw(self):
        src = f"turn:{self.turn.id}:m0"
        live.put_shot(self.ws.id, self.turn.id, PID, "read", "", PNG)  # 질문할 때의 사진
        self.assertEqual(live.look(self.ws.id, self.turn.id, src, wait=0.05), {"none": "not-drawn"})
        threading.Timer(0.1, lambda: live.put_shot(self.ws.id, self.turn.id, PID, "read2", src, PNG)).start()
        got = live.look(self.ws.id, self.turn.id, src, wait=5)
        self.assertEqual((got["scene"], got["source"]), ("read2", src))

    def test_redraw_without_a_figure_answers_at_once(self):
        src = f"turn:{self.turn.id}:m0"
        self.assertTrue(live.put_shot(self.ws.id, self.turn.id, PID, "", src, None))
        self.assertEqual(live.look(self.ws.id, self.turn.id, src, wait=5), {"none": "no-picture", "problem": PID, "scene": "", "source": src})

    def test_closed_or_foreign_turn_takes_no_picture(self):
        self.assertFalse(live.put_shot("other-ws", self.turn.id, PID, "read", "", PNG))
        self.assertFalse(live.put_shot(self.ws.id, self.turn.id, PID, "read", "", "data:image/png;base64,AAAA"))
        self.turn.close()
        self.assertFalse(live.put_shot(self.ws.id, self.turn.id, PID, "read", "", PNG))
        self.assertEqual(live.look(self.ws.id, self.turn.id), {"none": "closed"})

