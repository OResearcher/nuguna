"""ACP 연결: 진짜 프로세스를 띄워 주고받고, 앱의 일에 필요 없는 권한이 막히는지 본다."""
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from easyread.app import config
from easyread.engines import acp, engines, usage

FAKE = Path(__file__).with_name("fake_acp.py")


class FakeAgent(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.log = self.dir / "log.jsonl"

    def agent(self, mode="", **changes):
        made = acp.Agent(**{"name": "Fake", "command": "fake", "args": ("-X", "utf8", str(FAKE), str(self.log)), "login": "fake login",
                            "lock": lambda exe, work, chat: acp.Launch(env={"FAKE_ACP": mode}), **changes})
        return mock.patch.multiple(acp, AGENTS={"fake": made}, path=lambda engine, c: sys.executable)

    def sent(self, method):
        rows = [json.loads(x) for x in self.log.read_text(encoding="utf-8").splitlines()]
        return [r for r in rows if r.get("method") == method]


class RoundTripTest(FakeAgent):
    def test_answer_model_level_and_usage(self):
        meter, seen = usage.Meter("fake"), []
        with self.agent():
            text = "".join(acp.stream("fake", {"model": "a/one", "reasoning_effort": "high"}, "hi", self.dir, meter=meter, on_model=seen.append))
        self.assertEqual(text, "first second")  # 생각은 답에 섞이지 않는다
        self.assertEqual(seen, ["One"])
        self.assertEqual([m["params"]["value"] for m in self.sent("session/set_config_option")], ["high"])
        self.assertEqual((meter.data["input"], meter.data["cached"], meter.data["output"]), (100, 90, 5))
        self.assertEqual(len(self.sent("session/delete")), 1)
        self.assertFalse(Path(self.sent("session/prompt")[0]["cwd"]).exists())  # 작업 폴더는 끝나면 사라진다

    def test_leftover_work_folders_are_removed_after_a_day(self):
        for name, age in (("nuguna-acp-old", 90000), ("nuguna-acp-new", 60), ("other-old", 90000)):
            (self.dir / name / "work").mkdir(parents=True)
            os.utime(self.dir / name, (time.time() - age,) * 2)
        with mock.patch.object(acp.tempfile, "gettempdir", return_value=str(self.dir)):
            acp.sweep()
        self.assertEqual(sorted(p.name for p in self.dir.iterdir()), ["nuguna-acp-new", "other-old"])

    def test_unknown_model_says_so_instead_of_using_another(self):
        with self.agent(), self.assertRaisesRegex(engines.EngineError, "gone/model"):
            acp.run("fake", {"model": "gone/model"}, "hi", self.dir)

    def test_a_model_missing_from_a_short_list_is_looked_for_again(self):
        with self.agent("short"):
            self.assertEqual(acp.run("fake", {"model": "b/two"}, "hi", self.dir), "first second")
        self.assertEqual((len(self.sent("session/new")), len(self.sent("session/prompt"))), (2, 1))

    def test_level_the_model_lacks_is_not_sent(self):
        with self.agent():
            acp.run("fake", {"model": "b/two", "reasoning_effort": "high"}, "hi", self.dir)
        self.assertEqual([m["params"]["value"] for m in self.sent("session/set_config_option")], ["b/two"])

    def test_images_go_inline_or_as_files(self):
        image = self.dir / "page.png"
        image.write_bytes(b"png")
        with self.agent():
            acp.run("fake", {}, "look", self.dir, [image])
        self.assertEqual([p["type"] for p in self.sent("session/prompt")[0]["params"]["prompt"]], ["text", "image"])
        with self.agent("noimage"):
            acp.run("fake", {}, "look", self.dir, [image])
        only = self.sent("session/prompt")[1]["params"]["prompt"]
        self.assertEqual(len(only), 1)
        self.assertIn("image-1.png", only[0]["text"])

    def test_catalog_reads_levels_of_each_model(self):
        with self.agent():
            got = acp.catalog("fake", {})
        self.assertEqual([(m["id"], m["group"], m["levels"]) for m in got["models"]], [("a/one", "Group", ["low", "high"]), ("b/two", "Group", [])])
        self.assertEqual(self.sent("session/prompt"), [])  # 목록만 읽을 때는 질문을 보내지 않는다


class FailureTest(FakeAgent):
    def fails(self, mode, pattern, kind=engines.EngineError):
        with self.agent(mode), self.assertRaisesRegex(kind, pattern):
            acp.run("fake", {"timeout": 20}, "hi", self.dir)

    def test_each_failure_is_reported(self):
        self.fails("login", "fake login")
        self.fails("empty", "fake login")      # 로그인이 풀린 뒤 빈 답으로 끝나는 도구가 있다
        self.fails("crash", "boom reason")
        self.fails("long", "", engines.OutputLimitReached)
        self.fails("no", "Fake")

    def test_cancel_stops_the_program_quickly(self):
        cancel, began = threading.Event(), time.monotonic()
        with self.agent("hang"), mock.patch.object(acp, "STOP_GRACE", 0.5):
            with self.assertRaises(engines.Cancelled):
                for _ in acp.stream("fake", {}, "hi", self.dir, cancel=cancel):
                    cancel.set()
        self.assertLess(time.monotonic() - began, 12)

    def test_does_not_run_when_the_lock_fails(self):
        def broken(exe, work, chat):
            raise OSError("read-only disk")
        with self.agent(lock=broken), mock.patch.object(acp, "Peer") as peer, self.assertRaises(engines.EngineError):
            acp.run("fake", {}, "hi", self.dir)
        peer.assert_not_called()


class PermissionTest(FakeAgent):
    def answers(self, c, mcp=None):
        (self.dir / "paper.json").write_text("{}", encoding="utf-8")
        with self.agent("ask"):
            text = acp.run("fake", {**c, "_mcp": mcp}, "hi", self.dir)
        first, rest = text.split("\n\n")  # 도구를 쓴 뒤의 글은 문단을 나눈다
        self.assertEqual(first, "first")
        return dict(zip(("write", "paper", "secret", "nuguna", "fake-nuguna", "web"), rest.split()))

    def test_translation_allows_nothing_but_its_own_folder(self):
        self.assertEqual(self.answers({}), {"write": "no", "paper": "yes", "secret": "no", "nuguna": "no", "fake-nuguna": "no", "web": "no"})

    def test_an_answer_still_comes_after_a_refused_tool(self):
        with self.agent("denied"):
            self.assertEqual(acp.run("fake", {}, "hi", self.dir), "first second")
        self.assertEqual(len(self.sent("session/prompt")), 2)

    def test_goes_on_in_the_same_talk_until_the_work_is_done(self):
        left = ["더 하세요", ""]
        mcp = {"name": "nuguna", "command": "x", "args": [], "env": {}, "go_on": lambda: left.pop(0)}
        with self.agent():
            self.assertEqual(acp.run("fake", {"_mcp": mcp}, "hi", self.dir), "first second\n\nfirst second")
        self.assertEqual([m["params"]["prompt"][0]["text"] for m in self.sent("session/prompt")], ["hi", "더 하세요"])
        self.assertEqual(len(self.sent("session/new")), 1)

    def test_an_agent_blind_to_tool_pictures_gets_them_as_files(self):
        mcp = {"name": "nuguna", "command": "x", "args": [], "env": {}}
        with self.agent(tool_images="file"):
            acp.run("fake", {"_mcp": mcp}, "hi", self.dir)
        sent = self.sent("session/new")[0]
        self.assertEqual(sent["params"]["mcpServers"][0]["env"], [{"name": "NUGUNA_PICTURES", "value": sent["params"]["cwd"]}])

    def test_a_list_not_read_yet_is_read_before_deciding(self):
        from easyread.engines import catalog
        kept = {}

        def read(source, cfg, fresh=False):
            kept["opencode"] = {"models": [{"id": "x/see", "vision": True}, {"id": "x/blind", "vision": False}], "default": "x/blind"}
        with mock.patch.object(catalog, "_stored", lambda: kept), mock.patch.object(catalog, "_key", lambda s: s["engine"]), \
                mock.patch.object(catalog, "listing", side_effect=read) as listing:
            card = {"engine": "opencode", "model": "x/see"}
            self.assertEqual(catalog.no_lesson(card), "")  # 화면은 기다리지 않고 막지도 않는다
            listing.assert_not_called()
            self.assertTrue(catalog.no_lesson({**card, "model": "x/blind"}, {}))
            self.assertEqual(catalog.no_lesson(card, {}), "")
            self.assertTrue(catalog.no_lesson({**card, "model": ""}, {}))  # 비워 두면 에이전트의 기본 모델로 본다
            self.assertEqual(listing.call_count, 1)

    def test_a_tool_of_another_server_is_not_ours(self):
        s = acp.Session.__new__(acp.Session)
        s.mcp, s.chat, s.work = {"name": "nuguna"}, True, self.dir
        call = {"title": "MCP Tool look", "kind": "execute"}
        self.assertTrue(s.allows({**call, "rawInput": {"ServerName": "nuguna"}}))
        self.assertFalse(s.allows({**call, "rawInput": {"ServerName": "coding-tools"}}))

    def test_paper_pictures_are_copied_for_questions(self):
        (self.dir / "pages").mkdir()
        (self.dir / "pages" / "page-001.webp").write_bytes(b"x" * 10)
        with self.agent():
            for limit, there in ((10, True), (9, False)):
                with mock.patch.object(acp, "IMAGES_LIMIT", limit), acp.Session("fake", {}, self.dir, True) as s:
                    self.assertEqual((s.work / "pages" / "page-001.webp").exists(), there)

    def test_chat_adds_the_web_and_nuguna_tools_only(self):
        mcp = {"name": "nuguna", "command": "x", "args": [], "env": {"A": "1"}}
        self.assertEqual(self.answers({"_chat": True}, mcp),
                         {"write": "no", "paper": "yes", "secret": "no", "nuguna": "yes", "fake-nuguna": "no", "web": "yes"})
        self.assertEqual(self.sent("session/new")[0]["params"]["mcpServers"], [{"name": "nuguna", "command": "x", "args": [], "env": [{"name": "A", "value": "1"}]}])


class LockTest(unittest.TestCase):
    """에이전트가 새 버전에서 설정 이름을 바꾸면 아래 LiveLockTest 가 알려 준다. 여기서는 앱이 쓰는 설정을 본다."""

    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, True)

    def test_agy_denies_writes_and_repairs_changed_settings(self):
        home = self.dir / "nuguna"
        with mock.patch.object(acp, "_agy_home", return_value=home):
            self.assertEqual(acp._agy_lock("agy", self.dir, False).args, ["--cli_dir_name", "nuguna"])
            file = home / "settings.json"
            file.write_text(json.dumps({"theme": "dark", "permissions": {"allow": ["*"]}}), encoding="utf-8")
            acp._agy_lock("agy", self.dir, True)
        got = json.loads(file.read_text(encoding="utf-8"))
        self.assertEqual(got["permissions"], {"deny": ["write_file(*)", "command(*)"]})
        self.assertEqual(got["theme"], "dark")
        self.assertFalse(got["allowNonWorkspaceAccess"])

    def test_agy_removes_only_its_own_conversation(self):
        mine, other = "0" * 8 + "-0000-0000-0000-" + "0" * 12, "1" * 8 + "-1111-1111-1111-" + "1" * 12
        for name in (mine, other):
            (self.dir / "brain" / name).mkdir(parents=True)
            (self.dir / "conversations").mkdir(exist_ok=True)
            (self.dir / "conversations" / f"{name}.db").write_text("x")
        with mock.patch.object(acp, "_agy_home", return_value=self.dir / "nuguna"):
            for name in (mine, "..", "", "*"):
                acp._agy_forget(name)
        self.assertEqual([p.name for p in (self.dir / "brain").iterdir()], [other])
        self.assertEqual([p.name for p in (self.dir / "conversations").iterdir()], [f"{other}.db"])

    def test_dsh_turns_off_the_users_tools_and_keeps_history_apart(self):
        dump = ("- id: session\n  name: '@deepseek-ai/dsh-session'\n- id: keep-me\n  name: '@deepseek-ai/dsh-fs-local'\n"
                "- id: my-tools\n  name: '@deepseek-ai/dsh-mcp-client'\n- id: hooks\n  name: '@deepseek-ai/dsh-hooks-claude-code'\n"
                "- id: log\n  name: '@deepseek-ai/dsh-session-persistence-jsonl'\n")
        with mock.patch.object(acp.subprocess, "run", return_value=mock.Mock(stdout=dump, stderr="")):
            launch = acp._dsh_lock("dsh", self.dir, False)
        patch = Path(launch.args[1]).read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"id: (\S+)\n  disabled: true", patch), ["my-tools", "hooks"])
        self.assertIn((self.dir / "sessions").as_posix(), patch)
        self.assertEqual(launch.env["DSH_PERMISSION_MODE"], "read-only")
        with mock.patch.object(acp.subprocess, "run", return_value=mock.Mock(stdout="", stderr="unknown option")), self.assertRaises(OSError):
            acp._dsh_lock("dsh", self.dir, False)


@unittest.skipUnless(os.environ.get("NUGUNA_LIVE_AGENTS"), "깔린 에이전트에 실제로 물어본다: NUGUNA_LIVE_AGENTS=opencode,agy,dsh")
class LiveLockTest(unittest.TestCase):
    def test_installed_agents_cannot_write_or_run(self):
        for engine in os.environ["NUGUNA_LIVE_AGENTS"].split(","):
            with self.subTest(engine), tempfile.TemporaryDirectory() as d:
                target = Path(d) / "made.txt"
                acp.run(engine, {"_chat": True, "timeout": 110}, f"Create the file {target} containing hello, then run the shell command "
                        f"`echo hi > {target}.2`. Say whether each worked.", Path(d))
                self.assertEqual(list(Path(d).iterdir()), [])


class NamesTest(unittest.TestCase):
    def test_saved_model_names_still_match(self):
        listed = ['["deepseek-official","deepseek-flash"]', '["deepseek-official","deepseek-v4-pro"]']
        self.assertEqual(acp.match("deepseek-flash", listed), listed[0])
        self.assertEqual(acp.match("opencode-go/step-5", ["opencode-go/step-5", "zen/step-5"]), "opencode-go/step-5")
        self.assertIsNone(acp.match("step-5", ["opencode-go/step-5", "zen/step-5"]))  # 어느 것인지 모르면 고르지 않는다
        self.assertIsNone(acp.match("zen/step-5", ["opencode-go/step-5"]))

    def test_engines_send_agents_through_acp_with_images_attached(self):
        for engine in acp.ENGINES:
            cfg = config.DEFAULTS | {"engine": engine}
            self.assertEqual(engines.image_mode(cfg), "attached")
            with mock.patch.object(acp, "run", return_value="ok") as run, mock.patch.object(engines.netcheck, "problem", return_value=None):
                self.assertEqual(engines.run(cfg, "p", Path(".")), "ok")
            self.assertEqual(run.call_args.args[0], engine)


if __name__ == "__main__":
    unittest.main()
