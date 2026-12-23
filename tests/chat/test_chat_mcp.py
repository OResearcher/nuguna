"""문제집 MCP 서버를 Claude Code·Codex 채팅 인자에 붙인다. python -m unittest tests.chat.test_chat_mcp"""
import json
import threading
import unittest
from pathlib import Path
from unittest import mock

from easyread.chat import chat
from easyread.engines import engines
from easyread.study import mcp_server
from tests.chat.test_chat_lean import FakeProc, result_lines

SPEC = {"name": "nuguna", "command": "py", "args": ["-m", "easyread.study.mcp_server"], "env": {"NUGUNA_TURN": "t1", "NUGUNA_VIEW": '{"a":"é"}'}}
TOOLS = ["mcp__nuguna__" + t for t in mcp_server.TOOLS]


class ClaudeMcpTest(unittest.TestCase):
    def run_claude(self, mcp):
        calls, seen = [], []

        def popen(args, cwd):
            calls.append(list(args))
            if "--mcp-config" in args:
                path = Path(args[args.index("--mcp-config") + 1])
                seen.append((path, json.loads(path.read_text(encoding="utf-8"))))
            return FakeProc(result_lines("답"))

        with mock.patch.object(engines, "claude_path", lambda c: "claude"), mock.patch.object(engines, "_popen", popen):
            "".join(chat._stream_claude({}, "q", Path("."), threading.Event(), None, None, mcp))
        return calls[0], seen

    def test_with_mcp(self):
        a, seen = self.run_claude(SPEC)
        allowed = a[a.index("--allowedTools") + 1].split(",")
        for t in TOOLS:
            self.assertIn(t, allowed)
        self.assertIn("--strict-mcp-config", a)
        path, cfg = seen[0]
        self.assertEqual(cfg, {"mcpServers": {"nuguna": {"command": "py", "args": SPEC["args"], "env": SPEC["env"]}}})
        self.assertFalse(path.exists())  # 끝나면 지운다
        self.assertEqual(a[a.index("--tools") + 1], "Read,Glob,Grep,WebSearch,WebFetch")

    def test_without_mcp_unchanged(self):
        a, _ = self.run_claude(None)
        self.assertNotIn("--mcp-config", a)
        self.assertEqual(a[a.index("--allowedTools") + 1], "Read,Glob,Grep,WebSearch,WebFetch")


class CodexMcpTest(unittest.TestCase):
    def codex_args(self, mcp, lean=True):
        c = {"lean": lean, "_chat": True, **({"_mcp": mcp} if mcp else {})}
        captured = []
        with mock.patch.object(engines, "_popen", lambda args, cwd: captured.append(list(args)) or object()), \
                mock.patch.object(engines, "_communicate", lambda *a, **k: ""), \
                mock.patch.object(engines.codex_lean, "args", lambda: ["-c", "mcp_servers.other.enabled=false"]):
            engines._codex_once("codex", c, "p", Path("."), [], None, engines.codex_lean.args() if lean else [])
        return captured[0]

    def test_mcp_after_disable_entries(self):
        a = self.codex_args(SPEC)
        joined = [a[i + 1] for i, x in enumerate(a) if x == "-c"]
        off = joined.index("mcp_servers.other.enabled=false")
        mine = [i for i, v in enumerate(joined) if v.startswith("mcp_servers.nuguna.")]
        self.assertEqual(len(mine), 4)
        self.assertTrue(all(i > off for i in mine))
        self.assertIn('mcp_servers.nuguna.command="py"', joined)
        self.assertIn('mcp_servers.nuguna.args=["-m", "easyread.study.mcp_server"]', joined)
        self.assertIn('mcp_servers.nuguna.env={"NUGUNA_TURN" = "t1", "NUGUNA_VIEW" = "{\\"a\\":\\"é\\"}"}', joined)

    def test_without_mcp_no_nuguna_args(self):
        self.assertFalse(any("nuguna" in x for x in self.codex_args(None)))

    def test_stream_passes_spec_to_options(self):
        seen = []
        cfg = {"engine": "codex", "codex": {"model": "m"}}
        with mock.patch.object(chat.engines, "run", lambda o, *a, **k: seen.append(o) or "답"), mock.patch.object(chat.netcheck, "problem", lambda c: ""):
            "".join(chat.stream(cfg, "q", Path("."), threading.Event(), mcp=SPEC))
            "".join(chat.stream(cfg, "q", Path("."), threading.Event()))
        self.assertEqual(seen[0]["codex"]["_mcp"], SPEC)
        self.assertNotIn("_mcp", seen[1]["codex"])
        self.assertNotIn("_mcp", cfg["codex"])


if __name__ == "__main__":
    unittest.main()
