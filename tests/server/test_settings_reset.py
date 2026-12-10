"""设置页“恢复默认”：只还原该还原的，模型、Key、文献库位置、界面语言和自建分类都留着。"""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from easyread.app import config, prefs
from easyread.server import settings_api


class SettingsResetTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = Path(temp.name)
        for p in (patch.object(config, "HOME", home), patch.object(config, "CONFIG_PATH", home / "config.json"),
                  patch.object(prefs, "path", return_value=home / "prefs.json"),
                  patch("easyread.app.i18n.lang", return_value="en")):  # 跟着界面语言时译成英文，和存的韩文分得开
            p.start()
            self.addCleanup(p.stop)
        config.save({
            "library_dir": str(home / "elsewhere"), "target": "ko", "engine": "openai",
            "openai": {"preset": "deepseek", "base_url": "https://api.deepseek.com", "api_key": "sk-secret-1234", "model": "deepseek-chat"},
            "chat": {"models": [{"id": "m1", "kind": "claude", "model": "opus"}], "default": "m1"},
            "batch_pages": 4, "concurrency": 3, "paper_concurrency": 2, "page_cap": 0,
            "translate_figure_text": False, "translation_instructions": "Keep terms in English.",
            "translation_prompt": "custom prompt", "auto_translate": False, "check_updates": False,
            "figure_images": {"enabled": True, "provider": "api", "base_url": "https://img.example", "api_key": "img-key-9999", "model": "edit-1"},
        })
        prefs.save({
            "reader": {"fs": 26, "theme": "dark", "mode": "bi"},
            "keys": {"next": "n"},
            "ui": {"features": {"chat": False}, "keys_on": False, "lang": "ko"},
            "library": {"cats": ["Vision", "Vision/Faces"], "hidden": ["unread"], "pinned": ["c:Vision"], "collapsed": ["Vision"], "expanded": []},
            "import": {"translate": False},
        })

    def saved(self):
        return json.loads(config.CONFIG_PATH.read_text(encoding="utf-8"))

    def test_translation_scope_restores_only_translation_settings(self):
        out = settings_api.reset_settings({"scope": "translation"})
        cfg = config.load()
        for key in config.RESET_TRANSLATION:
            self.assertEqual(cfg[key], config.DEFAULTS[key], key)
        self.assertFalse(cfg["figure_images"]["enabled"])
        self.assertEqual((cfg["figure_images"]["api_key"], cfg["figure_images"]["model"]), ("img-key-9999", "edit-1"))
        # 不在这一组的都不动
        self.assertEqual((cfg["auto_translate"], cfg["check_updates"]), (False, False))
        self.assertEqual((cfg["engine"], cfg["target"], cfg["openai"]["api_key"]), ("openai", "ko", "sk-secret-1234"))
        self.assertTrue(cfg["library_dir"].endswith("elsewhere"))
        self.assertEqual(cfg["chat"]["default"], "m1")
        self.assertNotIn("prefs", out)
        self.assertEqual(prefs.load()["reader"]["fs"], 26)
        # 回给页面的是打码后的配置
        self.assertNotIn("sk-secret", json.dumps(out["config"]))

    def test_all_scope_also_clears_interface_preferences(self):
        out = settings_api.reset_settings({"scope": "all"})
        cfg = config.load()
        for key in config.RESET_ALL:
            self.assertEqual(cfg["target_choice" if key == "target" else key], config.DEFAULTS[key], key)
        # 译文语言改回跟着界面语言
        self.assertEqual((cfg["target_choice"], cfg["target"]), ("auto", "en"))
        self.assertEqual((cfg["engine"], cfg["openai"]["model"]), ("openai", "deepseek-chat"))
        self.assertTrue(cfg["library_dir"].endswith("elsewhere"))
        expected = {"ui": {"lang": "ko"}, "library": {"cats": ["Vision", "Vision/Faces"]}}
        self.assertEqual(prefs.load(), expected)
        self.assertEqual(out["prefs"], expected)
        # 键从 config.json 里拿掉，以后默认值变了也跟着变
        for key in config.RESET_ALL:
            self.assertNotIn(key, self.saved(), key)

    def test_reset_twice_and_with_empty_prefs(self):
        prefs.path().unlink()
        settings_api.reset_settings({"scope": "all"})
        settings_api.reset_settings({"scope": "all"})
        self.assertEqual(prefs.load(), {})

    def test_unknown_scope_changes_nothing(self):
        before = self.saved()
        for body in ({}, {"scope": "everything"}):
            with self.assertRaises(ValueError):
                settings_api.reset_settings(body)
        self.assertEqual(self.saved(), before)

    def test_route_is_registered(self):
        self.assertIs(settings_api.POST["/api/settings/reset"], settings_api.reset_settings)


if __name__ == "__main__":
    unittest.main()
