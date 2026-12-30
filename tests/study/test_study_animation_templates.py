"""1.28 내장 애니메이션 예제와 스킬 카드: 공유 계약 v1, 도우미 재사용, 대비, 정적 안전 규칙."""
import json
import re
import unittest
from pathlib import Path

from easyread.study.board import artifact

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / "easyread" / "web" / "study-templates"
CARD = ROOT / "easyread" / "study" / "board" / "cards" / "lab-animation.md"
IDS = ("projectile-motion", "fourier-series")
SHARED = ("canvas-kit.js", "time-controls.js")


def read_json(identifier: str) -> dict:
    return json.loads((TEMPLATES / (identifier + ".json")).read_text(encoding="utf-8"))


def css_vars(css: str, block: str) -> dict:
    found = re.search(block, css, re.S)
    if not found:
        raise AssertionError("missing CSS block: " + block)
    return dict(re.findall(r"--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;", found.group(1)))


def luminance(hex_color: str) -> float:
    value = hex_color.lstrip("#")
    channels = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def contrast(first: str, second: str) -> float:
    a, b = luminance(first), luminance(second)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


class AnimationTemplateContract(unittest.TestCase):
    def test_json_identifiers_fields_and_helpers(self):
        for identifier in IDS:
            with self.subTest(identifier=identifier):
                self.assertRegex(identifier, r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
                item = read_json(identifier)
                self.assertEqual(set(item), {"title", "description", "files", "libraries", "actions"})
                self.assertTrue(1 <= len(item["title"]) <= artifact.MAX_TITLE)
                self.assertTrue(1 <= len(item["description"]) <= artifact.MAX_DESCRIPTION)
                self.assertEqual(artifact.files(item["files"], runnable=True), dict(sorted(item["files"].items())))
                self.assertEqual(artifact.libraries(item["libraries"]), item["libraries"])
                self.assertEqual(artifact.actions(item["actions"]), item["actions"])
                self.assertEqual(item["libraries"], [])
                self.assertLessEqual(len(item["files"]), 12)
                for helper in SHARED:
                    self.assertIn(helper, item["files"])
                    self.assertIn("main.js", item["files"])
                self.assertEqual(len(item["files"]), 6)
                self.assertEqual(len(item["actions"]), 6 if identifier == "projectile-motion" else 5)

    def test_html_static_ids_and_actions_point_to_real_controls(self):
        for identifier in IDS:
            with self.subTest(identifier=identifier):
                item = read_json(identifier)
                files = item["files"]
                html = files["index.html"]
                ids = re.findall(r'\sid="([^"]+)"', html)
                self.assertEqual(len(ids), len(set(ids)))
                for target in re.findall(r'\sfor="([^"]+)"', html):
                    self.assertIn(target, ids)
                for target in re.findall(r'\bat\("([^"]+)"\)', files["main.js"]):
                    self.assertIn(target, ids)
                for action in item["actions"]:
                    self.assertIn(action["id"], ids)
                    tag = re.search(r'<(\w+)[^>]*\sid="' + re.escape(action["id"]) + r'"', html)
                    self.assertIsNotNone(tag)
                    if action["type"] == "click":
                        self.assertEqual(tag.group(1), "button")
                    else:
                        self.assertIn(tag.group(1), {"input", "select"})
                    if action["type"] == "input":
                        self.assert_valid_action_value(html, action["id"], action["value"])
                for required in ("play", "playText", "back", "forward", "reset", "time", "timeValue", "speed", "status", "scene", "noview"):
                    self.assertIn(required, ids)
                button = re.search(r'<button[^>]*\sid="play"([^>]*)>', html)
                self.assertIsNotNone(button)
                self.assertIn('type="button"', button.group(1))
                self.assertIn('aria-pressed="false"', button.group(1))
                canvas = re.search(r'<canvas id="scene"([^>]*)>', html)
                self.assertIsNotNone(canvas)
                canvas_attrs = dict(re.findall(r'\s([a-z-]+)="([^"]*)"', canvas.group(1)))
                self.assertEqual(canvas_attrs.get("role"), "img")
                self.assertTrue(canvas_attrs.get("aria-label"))
                self.assertEqual(canvas_attrs.get("aria-describedby"), "description")

    def assert_valid_action_value(self, html: str, target_id: str, value: str):
        tag = re.search(r'<(\w+)[^>]*\sid="' + re.escape(target_id) + r'"([^>]*)>', html)
        self.assertIsNotNone(tag, target_id)
        attrs = dict(re.findall(r'\s([a-z-]+)="([^"]*)"', tag.group(2)))
        if tag.group(1) == "select":
            options = re.search(r'<select[^>]*\sid="' + re.escape(target_id) + r'"[^>]*>(.*?)</select>', html, re.S)
            values = re.findall(r'<option[^>]*\svalue="([^"]+)"', options.group(1))
            self.assertIn(value, values)
            return
        if tag.group(1) == "input" and attrs.get("type") == "range":
            low, high, step = float(attrs["min"]), float(attrs["max"]), float(attrs["step"])
            number = float(value)
            self.assertGreaterEqual(number, low)
            self.assertLessEqual(number, high)
            steps = (number - low) / step
            self.assertAlmostEqual(steps, round(steps), places=6)

    def test_files_stay_offline_classic_and_without_audio(self):
        forbidden = [
            (r"https?://|\bfetch\(", "network"),
            (r"^\s*(?:import|export)\b", "module"),
            (r"<script|<link\b|\son\w+=|@import|\beval\(", "unsafe markup"),
            (r"Math\.random|Date\.now|new Date\b", "non-deterministic first state"),
            (r"<audio\b|\bnew Audio\b|AudioContext", "audio"),
        ]
        for identifier in IDS:
            with self.subTest(identifier=identifier):
                files = read_json(identifier)["files"]
                for name, text in files.items():
                    for pattern, label in forbidden:
                        self.assertIsNone(re.search(pattern, text, re.M), f"{identifier}/{name}: {label}")
                self.assertIn("prefers-color-scheme: dark", files["style.css"])
                self.assertIn("prefers-reduced-motion: reduce", files["style.css"])
                self.assertIn("prefers-reduced-motion: reduce", files["time-controls.js"])
                self.assertIn("aria-valuetext", files["time-controls.js"])
                self.assertIn("aria-pressed", files["time-controls.js"])
                self.assertIn("requestAnimationFrame", files["time-controls.js"])
                self.assertIn("Math.min(config.maxDelta", files["time-controls.js"])
                self.assertIn("CanvasKit", files["canvas-kit.js"])

    def test_shared_helpers_are_identical_and_reusable(self):
        first, second = read_json(IDS[0])["files"], read_json(IDS[1])["files"]
        for helper in SHARED:
            self.assertEqual(first[helper], second[helper], helper)
            self.assertNotRegex(first[helper], r"^\s*(?:import|export)\b", helper)
        for helper in ("canvas-kit.js", "model.js", "time-controls.js"):
            self.assertRegex(first[helper], r"^(?://[^\n]*\n)*const [A-Z][A-Za-z]+ = \(\(\) => \{", helper)

    def test_css_text_and_control_contrast_in_both_schemes(self):
        css = read_json(IDS[0])["files"]["style.css"]
        self.assertEqual(css, read_json(IDS[1])["files"]["style.css"])
        light = css_vars(css, r":root\s*\{(.*?)\}")
        dark_media = re.search(r"@media\s*\(prefers-color-scheme:\s*dark\)\s*\{(.*?)\n\}", css, re.S)
        self.assertIsNotNone(dark_media)
        dark = dict(light, **css_vars(dark_media.group(1), r":root\s*\{(.*?)\}"))
        for name, palette in (("light", light), ("dark", dark)):
            with self.subTest(scheme=name):
                for fg, bg, threshold in (
                    ("ink", "paper", 7.0), ("ink", "panel", 7.0),
                    ("muted", "paper", 4.5), ("muted", "panel", 4.5),
                    ("accent", "paper", 4.5), ("accent", "panel", 4.5),
                    ("on-accent", "accent-bg", 4.5),
                    ("blue", "panel", 4.5), ("teal", "panel", 4.5),
                    ("focus", "paper", 3.0), ("focus", "panel", 3.0),
                    ("control-line", "panel", 3.0),
                ):
                    ratio = contrast(palette[fg], palette[bg])
                    self.assertGreaterEqual(ratio, threshold, f"{name} {fg}/{bg} = {ratio:.2f}")
        self.assertGreaterEqual(contrast(light["muted"], light["panel"]), 3.0)
        self.assertGreaterEqual(contrast(dark["muted"], dark["panel"]), 3.0)

    def test_skill_card_documents_reuse_controls_and_checks(self):
        text = CARD.read_text(encoding="utf-8")
        self.assertTrue(text.startswith("# "))
        for needle in (
            "projectile-motion", "fourier-series", "canvas-kit.js", "time-controls.js",
            "CanvasKit", "TimeControls.createClock", "TimeControls.bind",
            "prefers-reduced-motion: reduce", "prefers-color-scheme: dark",
            "aria-pressed", "aria-valuetext", "aria-describedby", "actions", "reset",
            "program", "scrub", "소리나 음악", "Math.random", "Date.now", "publish",
            "template:projectile-motion", "template:fourier-series", "fork",
        ):
            self.assertIn(needle, text, needle)
        self.assertNotRegex(text, r"https?://|```json")
        self.assertNotRegex(text, r"^```(?:html|css|js)\s+\S+", re.M)


if __name__ == "__main__":
    unittest.main()
