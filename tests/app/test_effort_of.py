"""고르지 않았을 때의 추론 강도: 화면과 제작 기록이 Claude Code 가 진짜로 쓰는 값과 같아야 한다."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from easyread.app import cli_models
from easyread.chat import chat_models

SEEN = {"opus": "claude-opus-5-6", "sonnet": "claude-sonnet-5-6", "_default": "claude-opus-5-6"}


class ClaudeEffortTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        env = {k: v for k, v in os.environ.items() if k != "CLAUDE_CODE_EFFORT_LEVEL"}
        for p in (mock.patch.object(Path, "home", lambda: Path(self.tmp.name)), mock.patch.dict(os.environ, env, clear=True),
                  mock.patch.object(chat_models, "actual_of", lambda a: SEEN.get(a, ""))):
            p.start()
            self.addCleanup(p.stop)

    def settings(self, **data):
        folder = Path(self.tmp.name) / ".claude"
        folder.mkdir(exist_ok=True)
        (folder / "settings.json").write_text(json.dumps(data), encoding="utf-8")

    def test_model_defaults(self):
        got = {m: cli_models.claude_effort(m) for m in ("sonnet", "claude-haiku-5-5", "claude-fable-5-2", "claude-opus-4-7", "claude-opus-4-8", "claude-sonnet-5-20261010", "", "mine")}
        self.assertEqual(got, {"sonnet": "medium", "claude-haiku-5-5": "medium", "claude-fable-5-2": "medium", "claude-opus-4-7": "xhigh",
                               "claude-opus-4-8": "high", "claude-sonnet-5-20261010": "high", "": "medium", "mine": ""})

    def test_saved_for_one_model_does_not_reach_the_next_version(self):
        """Sonnet 5.5 에 저장한 "매우 높음"과 공통 설정은 Sonnet 5.6 에 쓰이지 않는다. 예전에는 화면만 "매우 높음"이었다."""
        self.settings(effortLevel="xhigh", modelSettings={"claude-sonnet-5-5": {"effortLevel": "xhigh"}, "claude-opus-5-6": {"effortLevel": "high"}})
        self.assertEqual(cli_models.claude_effort("sonnet"), "medium")
        self.assertEqual(cli_models.claude_effort("claude-sonnet-5-5"), "xhigh")
        self.assertEqual(cli_models.claude_effort("opus"), "high")
        self.assertEqual(cli_models.claude_effort("claude-opus-4-8"), "xhigh")  # 옛 모델은 공통 설정을 따른다
        listed = {m["id"]: m["default_reasoning"] for m in cli_models.claude()["models"]}
        self.assertEqual((listed["sonnet"], listed["opus"]), ("medium", "high"))

    def test_environment_wins(self):
        self.settings(modelSettings={"claude-opus-5-6": {"effortLevel": "high"}})
        with mock.patch.dict(os.environ, {"CLAUDE_CODE_EFFORT_LEVEL": "low"}):
            self.assertEqual(cli_models.claude_effort("opus"), "low")

    def test_broken_settings(self):
        self.settings(modelSettings=["x"])
        self.assertEqual(cli_models.claude_effort("sonnet"), "medium")
