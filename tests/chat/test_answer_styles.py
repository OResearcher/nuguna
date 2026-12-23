"""回答方式从 HTTP 请求、提示词、流式输出一直保留到对话和页边笔记。"""
import contextlib
import copy
import json
import tempfile
import threading
import types
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from easyread.chat import answer_styles, chat, chat_store
from easyread.server import settings_api
from easyread.server.server import Handler
from easyread.library.store import Workspace, write_json_atomic

ANSWER = "## 结果\n误差为 2%。器件计算 $y=Wx$。\n\n## 局限\n测试采用室温和固定权重。"


class AnswerStyleTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.ws = Workspace(Path(self.tmp.name))
        write_json_atomic(self.ws.paper_path, {"meta": {"title_en": "Test paper"}, "blocks": [
            {"id": "a", "type": "para", "page": 1, "role": "abstract", "en": "An abstract.", "zh": "摘要"},
            {"id": "b", "type": "para", "page": 2, "en": "A source fact with $x$.", "zh": "当前段落"},
            {"id": "list", "type": "list", "page": 3, "items": [{"en": "A test condition.", "zh": "测试条件"}]},
            {"id": "table", "type": "table", "page": 4, "caption_en": "Test results", "head": [["Error"]], "rows": [["2%"]]},
            {"id": "eq", "type": "math", "page": 5, "tex": "y=2x"},
            {"id": "c", "type": "para", "page": 6, "en": "A final limitation.", "zh": "局限"},
        ]})

    def ask(self, text="这篇论文说了什么", anchor="b", quote="引用", engine="openai", **more):
        return chat.prompt(self.ws, [*more.pop("before", []), {"role": "user", "content": text}], anchor, quote, engine, **more)

    def test_explicit_selection_does_not_attach_the_whole_paper(self):
        for style in answer_styles.PROMPTS["paper"]:
            selected = self.ask(answer_style=style, context_scope="selection")
            self.assertIn("A source fact", selected)
            self.assertIn("引用", selected)
            self.assertNotIn("A final limitation.", selected)
            self.assertIn("A final limitation.", self.ask(anchor=None, quote="", answer_style=style))

    def test_each_style_keeps_source_and_history(self):
        before = [{"role": "assistant", "content": "Previous answer in English."}]
        for engine in ("openai", "claude", "codex", "opencode", "zcode"):
            for style, text in answer_styles.PROMPTS["paper"].items():
                with self.subTest(engine=engine, style=style):
                    got = self.ask(engine=engine, answer_style=style, before=before)
                    self.assertIn(text.splitlines()[2], got)
                    for fact in ("Previous answer in English.", "A source fact with $x$.", "引用", "A test condition.", "Test results", "2%", "$$y=2x$$", "A final limitation."):
                        self.assertIn(fact, got)
                    self.assertIn("범위를 좁히지 않습니다", got)
                    self.assertEqual("paper.json" in got, engine != "openai")
                    self.assertIn("$TeX$", got)

    def test_instructions_are_korean_and_the_answer_language_follows_the_paper(self):
        self.ws.update("paper", lambda p: p.update(blocks=[], meta={"target": "en"}))
        for style in answer_styles.PROMPTS["paper"]:
            got = self.ask(anchor=None, quote="", text="why?", engine="claude", answer_style=style)
            self.assertIn("English로", got)
            self.assertNotRegex(got, "[\u4e00-\u9fff]")
        for target, name in (("ko", "한국어로"), ("ja", "日本語로"), ("zh", "简体中文로")):
            for mode, styles in answer_styles.PROMPTS.items():
                for style in styles:
                    text = answer_styles.text(style, {"target": target}, mode)
                    self.assertNotIn("{lang}", text)
                    self.assertTrue(mode == "study" or name in text)
            self.assertIn(name, answer_styles.text("custom-x", {"target": target}, custom_prompt="표로"))

    def test_old_names_and_styles_of_the_other_mode(self):
        parse = answer_styles.parse
        self.assertEqual([parse(x) for x in (None, "ste100", "xray", "hint", "custom-1")], ["standard", "brief", "deep", "hint", "custom-1"])
        self.assertEqual([parse("xray", "study"), parse("deep", "study"), parse("hint", "paper"), parse("ste100", "study")], ["standard", "standard", "standard", "brief"])

    def test_settings_keep_a_default_for_each_mode(self):
        row = {"id": "custom-1", "name": "표", "prompt": "표로"}
        old = answer_styles.settings({"templates": [row, {"id": "bad"}], "default": "xray"})
        self.assertEqual(old, {"templates": [{**row, "where": "both"}], "defaults": {"paper": "deep", "study": "standard"}})
        only = {**row, "where": "paper"}
        got = answer_styles.settings({"templates": [only], "defaults": {"paper": "custom-1", "study": "custom-1"}})
        self.assertEqual(got["defaults"], {"paper": "custom-1", "study": "standard"})
        self.assertEqual(answer_styles.settings(None), {"templates": [], "defaults": {"paper": "standard", "study": "standard"}})

    def test_templates_and_defaults_are_saved_per_mode(self):
        saved = {"answer_prompts": {"templates": [{"id": "custom-old", "name": "옛것", "prompt": "p"}], "default": "ste100"}}
        with patch.object(settings_api.config, "load", side_effect=lambda: copy.deepcopy(saved)), patch.object(settings_api.config, "save", side_effect=saved.update):
            call = settings_api.save_answer_template
            self.assertEqual(call({"action": "default", "mode": "study", "id": "hint"})["defaults"], {"paper": "brief", "study": "hint"})
            call({"id": "custom-new", "name": "표", "prompt": "표로", "where": "study"})
            self.assertEqual(call({"action": "default", "mode": "study", "id": "custom-new"})["defaults"]["study"], "custom-new")
            self.assertEqual(call({"action": "default", "mode": "paper", "id": "custom-new"})["defaults"]["paper"], "standard")
            old = {"id": "custom-old", "name": "옛것", "prompt": "p"}  # 쓸 곳이 없던 때 화면에 띄워 둔 것도 고칠 수 있다
            self.assertEqual(call({"action": "update", **old, "name": "새 이름", "previous": old})["templates"][0], {**old, "name": "새 이름", "where": "both"})
            self.assertEqual(call({"action": "delete", "id": "custom-new"})["defaults"]["study"], "standard")
            for bad in ({"action": "default", "mode": "x", "id": "hint"}, {"id": "custom-z", "name": "z", "prompt": "z", "where": "x"}, {"action": "update", **old, "previous": old}):
                with self.assertRaises(ValueError):
                    call(bad)

    def test_annotations_come_only_when_the_question_asks_for_them(self):
        write_json_atomic(self.ws.root / "reader.json", {"notes": {
            "r": {"anchor": "b", "quote": "red selection", "body": "red private note", "color": "pink"},
            "b": {"anchor": "c", "quote": "blue selection", "body": "blue private note", "color": "blue"},
        }})
        plain = self.ask("总结论文")
        self.assertNotIn("private note", plain)
        self.assertIn("빨간색 1, 파란색 1", plain)
        for text in ("我标红的那些有什么联系", "빨간색으로 표시한 것들은 무슨 관계야?", "How are the red ones related?"):
            with self.subTest(text=text):
                red = self.ask(text)
                self.assertIn("red private note", red)
                self.assertNotIn("blue private note", red)
        self.assertIn("blue private note", self.ask("내가 밑줄 친 것을 이어 줘"))
        self.assertEqual(chat.wants_marks("왜 이 값이 커져?"), (False, None))

    def test_strength_and_conditions_are_protected_even_when_short(self):
        got = self.ask(answer_style="brief")
        for rule in ("단위", "조건", '"일부"를 "모두"로 적지 않습니다'):
            self.assertIn(rule, got)
        self.assertIn("논문에 보고되지 않았다", self.ask(answer_style="deep"))

    def test_long_paper_excerpt_is_bounded_and_keeps_late_results(self):
        blocks = [{"id": f"p{i}", "type": "para", "page": i + 1,
                   "en": f"Start{i}. " + "middle " * 2000 + f" Final{i}."} for i in range(50)]
        self.ws.update("paper", lambda p: p.update(blocks=blocks))
        excerpt = chat._paper_context(self.ws)
        self.assertIn("본문 발췌", excerpt)
        self.assertIn("읽은 것으로 치지 않습니다", excerpt)
        self.assertIn("Start0.", excerpt)
        self.assertIn("Final49.", excerpt)
        self.assertLessEqual(len(excerpt.split("\n\n", 1)[1]), chat.PAPER_BUDGET)

    def test_legacy_messages_do_not_inherit_later_ste_badges(self):
        write_json_atomic(self.ws.root / "chat.json", {"messages": [
            {"role": "user", "content": "旧问题"}, {"role": "assistant", "content": "旧回答"},
        ]})
        chat_store.append(self.ws, "t-first", {"content": "新问题", "answer_style": "ste100"}, ANSWER, "m", "Model")
        saved = chat_store.get(self.ws, "t-first")
        self.assertEqual(saved["answer_style"], "brief")
        self.assertEqual([m["answer_style"] for m in saved["messages"]], ["standard", "standard", "brief", "brief"])

    def test_partially_imported_paper_identifies_missing_pages(self):
        self.ws.update("paper", lambda p: p.update(meta={"page_count": 12}, translation={"done_pages": [1, 2]}))
        text = chat._paper_context(self.ws)
        self.assertIn("12쪽 가운데 2쪽만 정리됨", text)

    def test_note_question_reply_keeps_chinese_answer_and_formula(self):
        write_json_atomic(self.ws.root / "reader.json", {"notes": {"n1": {"id": "n1", "anchor": "b", "kind": "question", "body": "explain"}}})
        chat_store.append(self.ws, "t-note", {"content": "explain", "note": "n1", "answer_style": "ste100"}, ANSWER, "m", "Model")
        entry = self.ws.load("discussion")["entries"][0]
        self.assertEqual(entry["reply_to"], "n1")
        self.assertEqual(entry["body"], ANSWER)

    def start_server(self):
        ws = self.ws

        class TestHandler(Handler):
            app = types.SimpleNamespace(token="test-token", lib=types.SimpleNamespace(ws=lambda pid: ws),
                                        location=types.SimpleNamespace(status="idle", request=lambda *a: contextlib.nullcontext()))

            def log_message(self, *args):
                pass

        srv = ThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        self.url = f"http://127.0.0.1:{srv.server_port}/api/p/test/chat"

    def post(self, body):
        req = urllib.request.Request(self.url, json.dumps(body).encode(),
                                     {"Content-Type": "application/json", "X-Token": "test-token"})
        with urllib.request.urlopen(req, timeout=5) as res:
            self.assertEqual(res.headers.get_content_type(), "application/x-ndjson")
            return [json.loads(line) for line in res.read().decode().splitlines()]

    def test_stream_and_followup_remember_mode_and_pin_complete_answer(self):
        self.start_server()
        engine = {"engine": "openai"}
        model = {"id": "m", "name": "Model", "engine": "openai", "model": "test"}
        with patch("easyread.server.server.config.load", return_value={}), \
                patch("easyread.server.server.chat_models.engine_cfg", return_value=(engine, model)), \
                patch("easyread.server.server.chat.stream", side_effect=lambda *a: iter([ANSWER[:35], ANSWER[35:]])) as stream:
            events = self.post({"text": "总结论文", "anchor": "b", "answer_style": "ste100"})
            tid = events[0]["thread"]
            self.assertEqual(events[0]["answer_style"], "brief")
            self.assertEqual("".join(e.get("t", "") for e in events), ANSWER)
            saved = chat_store.get(self.ws, tid)
            self.assertEqual(saved["answer_style"], "brief")
            self.assertEqual(saved["messages"][-1]["content"], ANSWER)
            chat_store.pin(self.ws, tid, events[-1]["id"])
            self.assertEqual(self.ws.load("discussion")["entries"][0]["body"], ANSWER)
            inherited = self.post({"thread": tid, "text": "再解释一下"})
            self.assertEqual(inherited[0]["answer_style"], "brief")
            self.assertIn("네 문장을 넘기지 않습니다", stream.call_args.args[1])
            standard = self.post({"thread": tid, "text": "普通解释", "answer_style": "standard"})
            self.assertEqual(standard[0]["answer_style"], "standard")
            self.assertNotIn("네 문장을 넘기지 않습니다", stream.call_args.args[1])
            saved = chat_store.get(self.ws, tid)
            self.assertEqual(saved["answer_style"], "standard")
            self.assertEqual(saved["messages"][1]["answer_style"], "brief")

    def test_every_declared_mode_round_trips_through_the_server(self):
        self.start_server()
        engine = {"engine": "openai"}
        model = {"id": "m", "name": "Model", "engine": "openai", "model": "test"}
        for style in answer_styles.PROMPTS["paper"]:
            with self.subTest(style=style), patch("easyread.server.server.config.load", return_value={}), \
                    patch("easyread.server.server.chat_models.engine_cfg", return_value=(engine, model)), \
                    patch("easyread.server.server.chat.stream", side_effect=lambda *a: iter([ANSWER])) as stream:
                events = self.post({"text": "总结论文", "anchor": "b", "answer_style": style})
                self.assertEqual(events[0]["answer_style"], style)
                self.assertEqual(chat_store.get(self.ws, events[0]["thread"])["answer_style"], style)
                self.assertIn("지금까지 들여온 본문 전체", stream.call_args.args[1])

    def test_invalid_mode_is_http_400_before_any_model_call(self):
        self.start_server()
        for value in ("unknown", "", ["brief"], {"style": "brief"}):
            with self.subTest(value=value), patch("easyread.server.server.config.load") as cfg, \
                    patch("easyread.server.server.chat.stream") as stream:
                with self.assertRaises(urllib.error.HTTPError) as result:
                    self.post({"text": "test", "answer_style": value})
                self.assertEqual(result.exception.code, 400)
                self.assertIn("回答方式", json.loads(result.exception.read())["error"])
                cfg.assert_not_called()
                stream.assert_not_called()
        self.assertEqual(chat_store.threads(self.ws), [])
