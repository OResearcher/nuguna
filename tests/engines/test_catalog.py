"""모델 목록과 API 형식: 작은 HTTP 서버를 띄워 실제로 부른다."""
import json
import os
import shutil
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from easyread.app import api_keys, config
from easyread.chat import chat_models, chat_options
from easyread.engines import catalog, detect, engines, local_llm, openai_api, usage, wires
from easyread.engines.presets import PRESETS

SEEN, ANSWERS = [], {}


def sse(*events):
    return "".join("data: " + json.dumps(e) + "\n\n" for e in events).encode()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, body):
        SEEN.append((self.path, {k.lower(): v for k, v in self.headers.items()}, body))
        got = ANSWERS.get(self.path.split("?")[0])
        got = got(body) if callable(got) else got
        code, data = (404, b"{}") if got is None else got if isinstance(got, tuple) else (200, got)
        data = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/event-stream" if data.startswith(b"data:") else "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(None)

    def do_POST(self):
        self.reply(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))


class ServerTest(unittest.TestCase):
    def setUp(self):
        SEEN.clear()
        ANSWERS.clear()
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url = f"http://127.0.0.1:{server.server_port}"
        self.dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, True)
        patch = mock.patch.object(catalog, "_path", return_value=self.dir / "model-lists.json")
        patch.start()
        self.addCleanup(patch.stop)

    def source(self, **kw):
        return {"engine": "openai", "preset": "", "base_url": self.url, "api": "chat", "api_key": "k", **kw}


class WireTest(ServerTest):
    def image(self):
        p = self.dir / "a.png"
        p.write_bytes(b"png")
        return p

    def test_anthropic(self):
        ANSWERS["/messages"] = sse({"type": "message_start", "message": {"usage": {"input_tokens": 5, "cache_read_input_tokens": 20}}},
                                   {"type": "content_block_delta", "delta": {"type": "thinking_delta", "thinking": "hm"}},
                                   {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "안"}},
                                   {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "녕"}},
                                   {"type": "message_delta", "delta": {"stop_reason": "end_turn"}, "usage": {"output_tokens": 7}}, {"type": "message_stop"})
        meter = usage.Meter("x")
        o = self.source(api="anthropic", model="m", vision=True, reasoning_effort="low")
        self.assertEqual(openai_api.complete(o, "hi", [self.image()], None, meter), "안녕")
        path, headers, body = SEEN[0]
        self.assertEqual((headers["x-api-key"], headers["anthropic-version"]), ("k", "2023-06-01"))
        self.assertNotIn("authorization", headers)
        self.assertEqual([c["type"] for c in body["messages"][0]["content"]], ["image", "text"])
        self.assertEqual(body["output_config"], {"effort": "low"})
        self.assertEqual((meter.data["input"], meter.data["cached"], meter.data["output"]), (25, 20, 7))
        self.assertEqual("".join(openai_api.stream(o, "hi", threading.Event())), "안녕")

    def test_anthropic_retries_with_a_shorter_answer_limit(self):
        done = sse({"type": "content_block_delta", "delta": {"type": "text_delta", "text": "ok"}}, {"type": "message_stop"})
        ANSWERS["/messages"] = lambda b: done if b["max_tokens"] <= 8192 else (400, {"error": {"message": "max_tokens: too large"}})
        self.assertEqual(openai_api.complete(self.source(api="anthropic", model="m"), "hi", []), "ok")
        self.assertEqual([b["max_tokens"] for _, _, b in SEEN], [wires.MAX_TOKENS, wires.SMALL_MAX_TOKENS])

    def test_google(self):
        ANSWERS["/models/g-1:streamGenerateContent"] = sse(
            {"candidates": [{"content": {"parts": [{"text": "생각", "thought": True}, {"text": "답"}]}}]},
            {"candidates": [{"content": {"parts": [{"text": "변"}]}, "finishReason": "STOP"}],
             "usageMetadata": {"promptTokenCount": 9, "candidatesTokenCount": 2, "thoughtsTokenCount": 3}})
        meter = usage.Meter("x")
        o = self.source(api="google", model="g-1", vision=True, reasoning_effort="high")
        self.assertEqual(openai_api.complete(o, "hi", [self.image()], None, meter), "답변")
        path, headers, body = SEEN[0]
        self.assertEqual(headers["x-goog-api-key"], "k")
        self.assertEqual(body["generationConfig"], {"thinkingConfig": {"thinkingLevel": "high"}})
        self.assertIn("inlineData", body["contents"][0]["parts"][0])
        self.assertEqual((meter.data["input"], meter.data["output"]), (9, 5))

    def test_cut_answers_are_errors_not_answers(self):
        ANSWERS["/models/g:streamGenerateContent"] = sse({"candidates": [{"content": {"parts": [{"text": "x"}]}, "finishReason": "MAX_TOKENS"}]})
        with self.assertRaises(engines.OutputLimitReached):
            openai_api.complete(self.source(api="google", model="g"), "hi", [])
        ANSWERS["/messages"] = sse({"type": "message_delta", "delta": {"stop_reason": "max_tokens"}})
        with self.assertRaises(engines.OutputLimitReached):
            openai_api.complete(self.source(api="anthropic", model="g"), "hi", [])

    def test_azure_differs_only_in_the_key_header(self):
        ANSWERS["/chat/completions"] = sse({"choices": [{"delta": {"content": "ok"}, "finish_reason": "stop"}]})
        self.assertEqual(openai_api.complete(self.source(api="azure", model="deploy"), "hi", []), "ok")
        self.assertEqual(SEEN[0][1]["api-key"], "k")
        self.assertNotIn("authorization", SEEN[0][1])

    def test_guess(self):
        for url, kind in (("https://api.anthropic.com/v1", "anthropic"), ("https://r.openai.azure.com/openai/v1", "azure"),
                          ("https://generativelanguage.googleapis.com/v1beta", "google"),
                          ("https://generativelanguage.googleapis.com/v1beta/openai", "chat"), ("https://my.server/v1", "chat")):
            self.assertEqual(wires.guess(url), kind)


class ListTest(ServerTest):
    def rows(self, items, **kw):
        ANSWERS["/models"] = {"data": items}
        return {m["id"]: m for m in catalog.listing(self.source(**kw), config.DEFAULTS, True)["models"]}

    def test_reads_what_each_service_says(self):
        got = self.rows([
            {"id": "zen", "modalities": {"input": ["text", "image/png"]}, "capabilities": {"tools": {"supported": True}, "reasoning": {"effort": ["high", "low"]}}},
            {"id": "a/router", "architecture": {"input_modalities": ["text"]}, "supported_parameters": ["tools"], "reasoning": {"supported_efforts": ["max", "low"]}},
            {"id": "claude-x", "capabilities": {"image_input": {"supported": True}, "effort": {"low": {"supported": True}, "max": {"supported": False}}}},
            {"id": "nobody-knows-7"}, {"id": "text-embedding-3"}, {"id": "gpt-image-2"}])
        self.assertEqual((got["zen"]["vision"], got["zen"]["tools"], got["zen"]["levels"]), (True, True, ["low", "high"]))
        self.assertEqual((got["a/router"]["vision"], got["a/router"]["levels"], got["a/router"]["group"]), (False, ["low", "max"], "a"))
        self.assertEqual((got["claude-x"]["vision"], got["claude-x"]["levels"]), (True, ["low"]))
        self.assertIsNone(got["nobody-knows-7"]["vision"])  # 모르면 모른다고 한다
        self.assertNotIn("levels", got["nobody-knows-7"])
        self.assertEqual(set(got) & {"text-embedding-3", "gpt-image-2"}, set())

    def test_opencode_models_bring_their_own_format_and_address(self):
        got = self.rows([{"id": "a", "type": "chat", "recommended_api": "messages", "api": {"chat-completions": {"base_url": "c"}, "messages": {"base_url": "m"}}},
                         {"id": "b", "type": "chat", "recommended_api": "interactions", "api": {"generate-content": {"base_url": "g"}}},
                         {"id": "d", "type": "decision", "api": {"systemone": {"base_url": "s"}}}])
        self.assertEqual({k: (v["api"], v["base_url"]) for k, v in got.items()}, {"a": ("anthropic", "m"), "b": ("google", "g")})

    def test_keeps_the_last_list_when_the_service_is_down(self):
        self.rows([{"id": "one"}])
        ANSWERS["/models"] = (401, {"error": "bad key"})
        got = catalog.listing(self.source(), config.DEFAULTS, True)
        self.assertEqual([m["id"] for m in got["models"]], ["one"])
        self.assertIn("401", got["error"])
        self.assertNotIn("\"k\"", (self.dir / "model-lists.json").read_text(encoding="utf-8"))

    def test_an_agent_list_that_lost_models_is_read_again(self):
        def rows(*ids):
            return {"models": [{"id": i, "name": i, "group": "", "levels": []} for i in ids], "default": ids[0]}
        for answers, want in (([rows("a", "b")], 2), ([rows("a"), rows("a", "b")], 2), ([rows("a"), rows("a")], 1), ([rows("a")], 1)):
            with mock.patch.object(catalog.acp, "catalog", side_effect=answers):  # 준비한 답보다 많이 부르면 실패한다
                self.assertEqual(len(catalog.listing({"engine": "opencode"}, config.DEFAULTS, True)["models"]), want)

    def test_check_learns_whether_a_model_sees(self):
        self.rows([{"id": "nobody-knows-7"}])
        source, cfg = self.source(), {**config.DEFAULTS, "engine": "openai", "openai": {**config.DEFAULTS["openai"], **self.source(), "model": "nobody-knows-7"}}
        for answer, sees in (("NONE", False), ("2345", True)):
            ANSWERS["/chat/completions"] = sse({"choices": [{"delta": {"content": answer}, "finish_reason": "stop"}]})
            with mock.patch.object(catalog.random, "choices", return_value=list("2345")), mock.patch.object(engines.netcheck, "problem", return_value=None):
                got = catalog.check(cfg, source, "nobody-knows-7")
            self.assertEqual((got["ok"], got["vision"]), (True, sees))
            self.assertEqual(catalog.find(source, "nobody-knows-7")["vision"], sees)
            catalog._store("seen", {})

    def test_shipped_data_is_used_carefully(self):
        self.assertTrue(catalog.known("deepseek", "deepseek-flash")["vision"])
        self.assertFalse(catalog.known("deepseek", "deepseek-v4-pro")["vision"])
        self.assertNotIn("levels", catalog.known("", "DeepSeek/deepseek-v4-pro:free"))  # 파는 곳마다 달라서 짐작하지 않는다
        self.assertEqual(catalog.known("", "no-such-model"), {})
        with mock.patch.object(catalog, "_by_name", return_value={"x": [{"vision": 1}, {}]}):
            self.assertNotIn("vision", catalog.known("", "x"))

    def test_chat_offers_only_the_levels_of_the_model(self):
        self.rows([{"id": "m", "reasoning": {"supported_efforts": ["low"]}}])
        cfg = {**config.DEFAULTS, "engine": "openai", "openai": {**self.source(), "model": "m"}}
        self.assertEqual(chat_options.apply(cfg, {"reasoning_effort": "low"}), {"reasoning_effort": "low"})
        with self.assertRaises(ValueError):
            chat_options.apply(cfg, {"reasoning_effort": "max"})


class LocalTest(ServerTest):
    def test_ollama(self):
        ANSWERS["/api/tags"] = {"models": [{"name": "see:4b"}, {"name": "old"}, {"name": "embed"}]}
        ANSWERS["/api/show"] = lambda b: {"see:4b": {"capabilities": ["completion", "vision", "tools"], "thinking": {"values": [False, "low", "high"]},
                                                     "model_info": {"g.context_length": 9000}}, "embed": {"capabilities": ["embedding"]}}.get(b["model"], {})
        got = local_llm.models("ollama", self.url + "/v1")
        self.assertEqual(got[0], {"id": "see:4b", "vision": True, "tools": True, "context": 9000, "levels": ["none", "low", "high"]})
        self.assertEqual(got[1:], [{"id": "old"}])
        ANSWERS["/api/ps"] = {"models": [{"name": "see:4b", "context_length": 4096}]}
        self.assertEqual(local_llm.loaded_context(self.url + "/v1", "see:4b"), 4096)

    def test_lmstudio(self):
        ANSWERS["/api/v1/models"] = {"models": [{"type": "llm", "key": "q", "display_name": "Q", "max_context_length": 8,
                                                 "capabilities": {"vision": False, "trained_for_tool_use": True, "reasoning": {"allowed_options": ["off", "on", "low"]}}},
                                                {"type": "embedding", "key": "e"}]}
        self.assertEqual(local_llm.models("lmstudio", self.url + "/v1"), [{"id": "q", "name": "Q", "vision": False, "tools": True, "context": 8, "levels": ["none", "low"]}])

    def test_other_programs_on_the_same_port_are_not_models(self):
        ANSWERS["/props"], ANSWERS["/v1/models"] = {"hello": 1}, {"data": [{"id": "x", "owned_by": "me"}]}
        with mock.patch.dict(local_llm.SERVERS, {k: (k, self.url) for k in local_llm.SERVERS}):
            self.assertEqual([s["running"] for s in local_llm.scan()], [False] * 4)
            ANSWERS["/props"] = {"default_generation_settings": {"n_ctx": 5}, "modalities": {"vision": True}}
            ANSWERS["/v1/models"] = {"data": [{"id": "C:\\m\\q.gguf", "owned_by": "vllm"}]}
            self.assertEqual({s["id"]: s["running"] for s in local_llm.scan()}, {"ollama": False, "lmstudio": False, "llamacpp": True, "vllm": True})
            self.assertEqual(local_llm.models("llamacpp")[0]["name"], "q.gguf")


class PresetTest(unittest.TestCase):
    def test_notes_are_translated(self):
        for lang in ("ko", "en"):
            words = json.loads((Path(catalog.__file__).parents[1] / "web" / "i18n" / f"{lang}.json").read_text(encoding="utf-8"))
            self.assertEqual([p["id"] for p in PRESETS if p.get("note") and p["note"] not in words], [])

    def test_private_addresses_need_no_key(self):
        for url, needs in (("http://192.168.0.7:8000/v1", False), ("http://localhost:1/v1", False), ("http://nas.local/v1", False), ("https://api.example.com/v1", True)):
            self.assertEqual(detect.needs_key({"base_url": url}), needs)


class ConnectionTest(unittest.TestCase):
    def test_two_keys_for_one_address(self):
        o = {"keys": {"conn:a": "key-a", "conn:b": "$NUGUNA_TEST_KEY", "url:https://x/v1": "old"}}
        self.assertEqual(api_keys.resolve(o, "", "https://x/v1", "a"), "key-a")
        self.assertEqual(api_keys.resolve(o, "", "https://x/v1/"), "old")
        with mock.patch.dict(os.environ, {"NUGUNA_TEST_KEY": "from-env"}):
            self.assertEqual(api_keys.expand(api_keys.resolve(o, "", "https://x/v1", "b")), "from-env")
        self.assertEqual(api_keys.expand("$NUGUNA_TEST_KEY_MISSING"), "")
        self.assertEqual(api_keys.expand("sk-a$b"), "sk-a$b")

    def test_only_the_name_of_an_environment_variable_is_shown(self):
        cfg = {**config.DEFAULTS, "openai": {**config.DEFAULTS["openai"], "preset": "deepseek", "api_key": "$DS", "keys": {"deepseek": "$DS", "openai": "sk-secret"}}}
        shown = config.public(cfg)["openai"]
        self.assertEqual((shown["api_key"], shown["env_keys"]), ("$DS", {"deepseek": "$DS"}))
        self.assertNotIn("sk-secret", json.dumps(shown))

    def test_cards_keep_their_connection(self):
        card = chat_models.sanitize([{"id": "m", "engine": "openai", "base_url": "https://x/v1", "connection": "c1", "api": "google", "model": "g"}])[0]
        self.assertEqual((card["connection"], card["api"]), ("c1", "google"))
        cfg = {**config.DEFAULTS, "openai": {**config.DEFAULTS["openai"], "keys": {"conn:c1": "one"}}, "chat": {"models": [card], "default": "m"}}
        o = chat_models.engine_cfg(cfg, "m")[0]["openai"]
        self.assertEqual((o["api_key"], o["api"], o["connection"]), ("one", "google", "c1"))


if __name__ == "__main__":
    unittest.main()
