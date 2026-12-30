"""1.29 내장 제작 예제 두 개(맞물린 톱니바퀴·전기 물질 분류 게임)와 도움 카드 검사.

정답표와 검산식은 예제 코드에서 읽지 않고 이 파일에 따로 적는다.
3D 렌더링 자체(WebGL/Three.js)는 화면 없이 확인하지 못하므로, 화면이 없을 때의 대체 경로와
계산·표시·조작 흐름만 확인한다.
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
import unittest
from decimal import Decimal, ROUND_HALF_UP
from fractions import Fraction
from pathlib import Path
from unittest import mock

from easyread.study.board import artifact, prompt, runtime

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / "easyread" / "web" / "study-templates"
CARDS = ROOT / "easyread" / "study" / "board" / "cards"
GEAR = TEMPLATES / "gear-model.json"
GAME = TEMPLATES / "sorting-game.json"
LAB_MODEL = CARDS / "lab-model.md"
LAB_GAME = CARDS / "lab-game.md"
NODE = shutil.which("node")

# 예제의 model.js 를 보지 않고 따로 적은 정답표.
ANSWERS = {
    "구리": "conductor",
    "흑연": "conductor",
    "알루미늄": "conductor",
    "소금물": "conductor",
    "고무": "insulator",
    "유리": "insulator",
    "플라스틱": "insulator",
    "규소": "semiconductor",
    "게르마늄": "semiconductor",
}
BIN = {"conductor": "catConductor", "insulator": "catInsulator", "semiconductor": "catSemiconductor"}
BIN_NAME = {"conductor": "도체", "insulator": "절연체", "semiconductor": "반도체"}
# 예제와 따로 적은 톱니바퀴 값.
GEAR_MODULE = 2
GEAR_STEP = 15
GEAR_MEDIA = (12, 16, 18, 20, 24, 30)

HARNESS = r"""
const vm = require("vm");
const { files, runs } = JSON.parse(require("fs").readFileSync(0, "utf8"));
const names = Object.keys(files).filter(name => name.endsWith(".js") && name !== "main.js").sort().concat("main.js");
const out = runs.map(actions => {
  let focused = null;
  const nodes = {};
  for (const match of files["index.html"].matchAll(/<([a-zA-Z][\w-]*)\b[^>]*\sid="([^"]+)"[^>]*>/g)) {
    const [, tag, id] = match;
    const tagText = match[0], heard = {}, attributes = {};
    nodes[id] = {
      id, tagName: tag.toUpperCase(), heard, attributes, value: "", max: 0, textContent: "",
      hidden: /\shidden(?:\s|=|>)/.test(tagText),
      disabled: /\sdisabled(?:\s|=|>)/.test(tagText),
      addEventListener: (type, fn) => (heard[type] ||= []).push(fn),
      setAttribute: (k, v) => { attributes[k] = String(v); },
      removeAttribute: k => { delete attributes[k]; },
      getAttribute: k => attributes[k],
      focus: () => { focused = id; },
    };
  }
  const fire = (node, type) => (node.heard[type] || []).forEach(fn => fn({ target: node, currentTarget: node, preventDefault() {} }));
  const warnings = [], errors = [];
  const frames = new Set();
  let serial = 0;
  const context = vm.createContext({
    console: { warn: (...a) => warnings.push(a.join(" ")), error: (...a) => errors.push(a.join(" ")), log() {} },
    document: { getElementById: id => nodes[id] || null },
    window: { addEventListener() {}, devicePixelRatio: 1 },
    performance: { now: () => 0 },
    requestAnimationFrame() { frames.add(++serial); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
  });
  names.forEach(name => vm.runInContext(files[name], context, { filename: name, timeout: 2000 }));
  for (const action of actions) {
    const node = nodes[action.id];
    if (!node) throw new Error("There is no element with the id " + action.id);
    if (node.disabled) throw new Error("The element " + action.id + " is disabled");
    if (action.type === "input") {
      node.value = action.value;
      fire(node, "input");
      fire(node, "change");
    } else if (action.type === "click") {
      fire(node, "click");
    } else {
      throw new Error("Unknown action " + action.type);
    }
  }
  return {
    nodes: Object.fromEntries(Object.values(nodes).map(node => [node.id, {
      text: node.textContent, hidden: node.hidden, disabled: node.disabled,
      value: node.value, max: node.max, attrs: node.attributes,
    }])),
    focused, warnings, errors, pendingFrames: frames.size,
  };
});
console.log(JSON.stringify(out));
"""

MODEL_HARNESS = r"""
const vm = require("vm");
const { source, calls } = JSON.parse(require("fs").readFileSync(0, "utf8"));
const context = vm.createContext({});
vm.runInContext(source, context, { filename: "model.js" });
const out = calls.map(call => vm.runInContext(call, context));
console.log(JSON.stringify(out));
"""


def run_template(item: dict, runs: list[list[dict]]) -> list[dict]:
    if not NODE:
        raise unittest.SkipTest("node 가 없다")
    done = subprocess.run(
        [NODE, "-e", HARNESS],
        input=json.dumps({"files": item["files"], "runs": runs}, ensure_ascii=False),
        capture_output=True, text=True, encoding="utf-8", timeout=60,
    )
    if done.returncode != 0:
        raise AssertionError(done.stderr)
    return json.loads(done.stdout)


def run_model(item: dict, calls: list[str]) -> list:
    if not NODE:
        raise unittest.SkipTest("node 가 없다")
    done = subprocess.run(
        [NODE, "-e", MODEL_HARNESS],
        input=json.dumps({"source": item["files"]["model.js"], "calls": calls}),
        capture_output=True, text=True, encoding="utf-8", timeout=60,
    )
    if done.returncode != 0:
        raise AssertionError(done.stderr)
    return json.loads(done.stdout)


def fixed(value: Fraction, digits: int) -> str:
    quant = Decimal(1).scaleb(-digits)
    number = (Decimal(value.numerator) / Decimal(value.denominator)).quantize(quant, rounding=ROUND_HALF_UP)
    return f"{number:.{digits}f}"


def signed(value: Fraction, digits: int) -> str:
    text = fixed(abs(value), digits)
    if set(text) <= {"0", "."}:
        return text
    return ("−" if value < 0 else "") + text


def card_calls(text: str) -> list[dict]:
    return [json.loads(body) for body in re.findall(r"^```json\n(.*?)^```$", text, re.M | re.S)]


class TemplateContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.gear = json.loads(GEAR.read_text(encoding="utf-8"))
        cls.game = json.loads(GAME.read_text(encoding="utf-8"))

    def check_template(self, item, libraries):
        self.assertEqual(set(item), {"title", "description", "files", "libraries", "actions"})
        self.assertTrue(1 <= len(item["title"]) <= artifact.MAX_TITLE)
        self.assertTrue(1 <= len(item["description"]) <= artifact.MAX_DESCRIPTION)
        self.assertEqual(artifact.files(item["files"], runnable=True), item["files"])
        self.assertEqual(artifact.libraries(item["libraries"]), libraries)
        self.assertEqual(artifact.actions(item["actions"]), item["actions"])
        total = sum(len(text.encode("utf-8")) for text in item["files"].values())
        self.assertLessEqual(total, artifact.MAX_FILE_BYTES)
        for name, text in item["files"].items():
            self.assertNotRegex(text, r"https?://|\bfetch\(|^\s*(?:import|export)\b|<script|<link|\son\w+=|@import|\beval\(")
            self.assertNotRegex(text, r"Math\.random|Date\.now|new Date")
            self.assertNotRegex(text, r"<audio|<video|new Audio|\.mp3|\.wav")
        html = item["files"]["index.html"]
        self.assertRegex(html, r'<main[^>]*\blang="ko"')
        ids = re.findall(r'\sid="([^"]+)"', html)
        self.assertEqual(len(ids), len(set(ids)))
        for name in re.findall(r'\sat\("([^"]+)"\)', item["files"]["main.js"]):
            self.assertIn(name, ids)
        for name in re.findall(r'\sfor="([^"]+)"', html):
            self.assertIn(name, ids)
        for name in re.findall(r'\baria-describedby="([^"]+)"', html):
            for ref in name.split():
                self.assertIn(ref, ids)
        for action in item["actions"]:
            self.assertIn(action["id"], ids)
            tag_match = re.search(rf'<([a-zA-Z][\w-]*)\b[^>]*\sid="{re.escape(action["id"])}"[^>]*>', html)
            tag = tag_match.group(1).lower()
            if action["type"] == "input":
                self.assertEqual(tag, "select")
                block = re.search(rf'<select id="{re.escape(action["id"])}"[^>]*>(.*?)</select>', html, re.S).group(1)
                self.assertIn(action["value"], re.findall(r'<option value="([^"]+)"', block))
            else:
                self.assertEqual(tag, "button")

    def test_gear_template_follows_the_shared_contract(self):
        self.check_template(self.gear, ["three"])
        html = self.gear["files"]["index.html"]
        self.assertRegex(html, r'<canvas id="scene"[^>]*tabindex="0"[^>]*role="img"[^>]*aria-describedby="[^"]+"')
        for name in ("viewbar", "turnLeft", "turnRight", "zoomOut", "zoomIn", "viewReset", "noview",
                     "viewHelp", "viewStatus", "ratio", "direction", "summary", "teethA", "teethB",
                     "teethAValue", "teethBValue", "play", "step", "resetTurns",
                     "centerDistance", "angleA", "angleB", "meshCheck"):
            self.assertIn(f'id="{name}"', html)
        self.assertRegex(html, r'(?s)<select id="teethA"[^>]*>.*?<option value="24" selected>')
        self.assertRegex(html, r'(?s)<select id="teethB"[^>]*>.*?<option value="16" selected>')
        for option in GEAR_MEDIA:
            self.assertGreaterEqual(html.count(f'<option value="{option}"'), 2)
        for name in ("turnLeft", "turnRight", "zoomOut", "zoomIn", "viewReset"):
            tag = re.search(rf'<button id="{name}"[^>]*>', html).group(0)
            self.assertIn("aria-label=", tag)
            self.assertIn('type="button"', tag)
        self.assertNotIn("OrbitControls", self.gear["files"]["scene.js"])
        self.assertNotIn("import ", self.gear["files"]["scene.js"])

    def test_sorting_game_template_follows_the_shared_contract(self):
        self.check_template(self.game, [])
        html = self.game["files"]["index.html"]
        for name in ("score", "scoreMax", "progress", "progressText", "firstTry", "total", "reset",
                     "playArea", "itemCard", "itemBadge", "itemName", "prompt",
                     "catConductor", "catInsulator", "catSemiconductor",
                     "feedbackBox", "feedbackMark", "feedbackTitle", "feedbackText",
                     "next", "summary", "summaryTitle", "finalScore", "summaryScoreMax",
                     "summaryText", "summaryMissed", "again"):
            self.assertIn(f'id="{name}"', html)
        self.assertIn('role="status"', html)
        self.assertIn('aria-live="polite"', html)
        self.assertRegex(html, r'<section id="summary"[^>]*\bhidden\b')
        self.assertRegex(html, r'<button id="next"[^>]*\bhidden\b')
        for label in ("도체", "절연체", "반도체"):
            self.assertIn(label, html)
        for name in ("catConductor", "catInsulator", "catSemiconductor"):
            tag = re.search(rf'<button id="{name}"[^>]*>', html).group(0)
            self.assertIn('type="button"', tag)
        for name in ANSWERS:
            self.assertIn(name, self.game["files"]["model.js"])

    def test_cards_are_visible_only_when_experiments_are_on(self):
        model = LAB_MODEL.read_text(encoding="utf-8")
        game = LAB_GAME.read_text(encoding="utf-8")
        self.assertTrue(model.startswith("# "))
        self.assertTrue(game.startswith("# "))
        self.assertIn("gear-model", model)
        self.assertIn("sorting-game", game)
        self.assertIn("검산", model)
        self.assertIn("다시", game)
        with mock.patch.dict(os.environ, {runtime.ENV: "1"}):
            cards = prompt.cards()
            self.assertIn("lab-model", cards)
            self.assertIn("lab-game", cards)
            listing = prompt.card_list()
            for name, text in (("lab-model", model), ("lab-game", game)):
                first = text.splitlines()[0].lstrip("# ")
                self.assertIn(f"- {name}: {first}", listing)
        with mock.patch.dict(os.environ, {runtime.ENV: "0"}):
            cards = prompt.cards()
            self.assertNotIn("lab-model", cards)
            self.assertNotIn("lab-game", cards)
            merged = prompt.make("ko") + prompt.chat_rules(True, True) + prompt.card_list()
            self.assertNotIn("lab-model:", merged)
            self.assertNotIn("lab-game:", merged)

    def test_card_json_examples_follow_the_shared_contract(self):
        for path in (LAB_MODEL, LAB_GAME):
            text = path.read_text(encoding="utf-8")
            calls = card_calls(text)
            self.assertTrue(calls, path.name)
            for call in calls:
                with self.subTest(card=path.name, action=call.get("action")):
                    action = call.get("action")
                    keys = set(call) - {"action"}
                    if action == "preview":
                        self.assertLessEqual(keys, {"libraries", "actions"})
                        self.assertEqual(artifact.libraries(call.get("libraries", [])), call.get("libraries", []))
                        self.assertEqual(artifact.actions(call.get("actions", [])), call.get("actions", []))
                    elif action == "publish":
                        self.assertEqual(keys, {"title", "description"})
                        self.assertTrue(1 <= len(call["title"]) <= artifact.MAX_TITLE)
                        self.assertTrue(1 <= len(call["description"]) <= artifact.MAX_DESCRIPTION)
                    else:
                        self.fail(f"unexpected card call: {action}")


class GearModelBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.item = json.loads(GEAR.read_text(encoding="utf-8"))

    def test_model_math_and_outline_without_three(self):
        calls = [
            "GearModel.MODULE",
            "GearModel.STEP_DEGREES",
            "GearModel.TOOTH_COUNTS",
            "GearModel.DEFAULT",
            "GearModel.centerDistance(24, 16)",
            "GearModel.centerDistance(20, 30)",
            "GearModel.speedRatio(24, 16)",
            "GearModel.angleBDeg(15, 24, 16)",
            "GearModel.angleBDeg(-30, 20, 30)",
            "GearModel.baseOffsetB(16)",
            "GearModel.baseOffsetB(30)",
        ]
        for teeth in GEAR_MEDIA:
            calls.append(
                "(() => { const p = GearModel.outline(%d); const rs = p.map(([x, y]) => Math.hypot(x, y));"
                " const nearAxis = p.filter(([x, y]) => Math.abs(Math.atan2(y, x)) < 1e-9 &&"
                " Math.abs(Math.hypot(x, y) - GearModel.tipRadius(%d)) < 1e-6).length;"
                " return { n: p.length, min: Math.min(...rs), max: Math.max(...rs),"
                " root: GearModel.rootRadius(%d), tip: GearModel.tipRadius(%d), nearAxis }; })()"
                % (teeth, teeth, teeth, teeth)
            )
        out = run_model(self.item, calls)
        self.assertEqual(out[0], GEAR_MODULE)
        self.assertEqual(out[1], GEAR_STEP)
        self.assertEqual(out[2], list(GEAR_MEDIA))
        self.assertEqual(out[3], {"teethA": 24, "teethB": 16})
        self.assertEqual(out[4], 40)
        self.assertEqual(out[5], 50)
        self.assertAlmostEqual(out[6], 1.5)
        self.assertAlmostEqual(out[7], -22.5)
        self.assertAlmostEqual(out[8], 20)
        self.assertAlmostEqual(out[9], math.pi - math.pi / 16)
        self.assertAlmostEqual(out[10], math.pi - math.pi / 30)
        for teeth, shape in zip(GEAR_MEDIA, out[11:], strict=True):
            with self.subTest(teeth=teeth):
                self.assertGreaterEqual(shape["n"], 4 * teeth)
                self.assertLessEqual(shape["n"], 30 * teeth)
                self.assertAlmostEqual(shape["min"], shape["root"], places=6)
                self.assertAlmostEqual(shape["max"], shape["tip"], places=6)
                self.assertEqual(shape["nearAxis"], 1)

    def test_mesh_phase_puts_a_tooth_in_a_gap_at_the_pitch_point(self):
        # A의 이가 피치점(+x)에 닿을 때마다 B의 이홈이 피치점(-x)에 닿는지 확인한다.
        for teeth_a, teeth_b in ((24, 16), (20, 30), (12, 30), (16, 24), (30, 12)):
            offset_b = math.pi - math.pi / teeth_b
            gap_step = 2 * math.pi / teeth_b
            for k in range(2 * teeth_b):
                angle_a = -2 * math.pi * k / teeth_a
                angle_b = -angle_a * teeth_a / teeth_b
                # B의 이홈 중심 세계 각도 = offset_b + angle_b + (2m+1)π/N_B
                turns = (math.pi - offset_b - angle_b) / gap_step
                self.assertAlmostEqual(turns % 1, 0.5, places=9,
                                       msg=f"N_A={teeth_a}, N_B={teeth_b}, k={k}")

    def test_displayed_values_match_independent_arithmetic(self):
        pairs = ((24, 16), (16, 24), (20, 30), (30, 20), (12, 30), (18, 20), (12, 12), (30, 12))
        cases = [(a, b, steps) for a, b in pairs for steps in (0, 1, 2, 4)]
        runs = []
        for a, b, steps in cases:
            runs.append([
                {"type": "input", "id": "teethA", "value": str(a)},
                {"type": "input", "id": "teethB", "value": str(b)},
            ] + [{"type": "click", "id": "step"}] * steps)
        results = run_template(self.item, runs)
        for (a, b, steps), result in zip(cases, results, strict=True):
            with self.subTest(teethA=a, teethB=b, steps=steps):
                self.assertEqual(result["errors"], [])
                nodes = result["nodes"]
                ratio = Fraction(a, b)
                angle_a = Fraction(steps * GEAR_STEP)
                angle_b = -angle_a * Fraction(a, b)
                mesh = a * abs(angle_a)
                self.assertEqual(mesh, b * abs(angle_b))
                self.assertEqual(nodes["ratio"]["text"], fixed(ratio, 2))
                self.assertEqual(nodes["direction"]["text"], "반대 방향")
                self.assertEqual(
                    nodes["summary"]["text"],
                    f"A가 한 바퀴 돌면 B는 {fixed(ratio, 2)}바퀴, 반대 방향으로 돌아요.",
                )
                self.assertEqual(nodes["centerDistance"]["text"], fixed(Fraction(GEAR_MODULE * (a + b), 2), 1) + " mm")
                self.assertEqual(nodes["angleA"]["text"], signed(angle_a, 1) + "°")
                self.assertEqual(nodes["angleB"]["text"], signed(angle_b, 1) + "°")
                self.assertEqual(nodes["meshCheck"]["text"], f"{fixed(Fraction(mesh), 1)} = {fixed(Fraction(mesh), 1)}")
                self.assertEqual(nodes["teethAValue"]["text"], f"{a}개")
                self.assertEqual(nodes["teethBValue"]["text"], f"{b}개")
                # 3D 없는 환경에서는 대체 문구가 보이고 시점 도구는 숨는다.
                self.assertTrue(nodes["scene"]["hidden"])
                self.assertFalse(nodes["noview"]["hidden"])
                self.assertTrue(nodes["viewbar"]["hidden"])
                self.assertTrue(any("3D view unavailable" in w for w in result["warnings"]))
                self.assertEqual(result["errors"], [])

    def test_rapid_pause_and_resume_keeps_one_animation_loop(self):
        press = {"type": "click", "id": "play"}
        paused, resumed = run_template(self.item, [[press] * 2, [press] * 3])
        self.assertEqual((paused["pendingFrames"], resumed["pendingFrames"]), (0, 1))

    def test_actions_steps_views_and_reset(self):
        results = run_template(self.item, [
            self.item["actions"],
            [{"type": "input", "id": "teethA", "value": "24"},
             {"type": "input", "id": "teethB", "value": "16"},
             {"type": "click", "id": "step"}, {"type": "click", "id": "step"},
             {"type": "click", "id": "resetTurns"}],
            [{"type": "input", "id": "teethA", "value": "30"}],
            [{"type": "click", "id": "play"}],
            [{"type": "click", "id": "zoomIn"}, {"type": "click", "id": "turnLeft"}],
            [{"type": "click", "id": "viewReset"}],
        ])
        checked = results[0]["nodes"]
        self.assertEqual(checked["ratio"]["text"], "0.67")
        self.assertEqual(checked["centerDistance"]["text"], "50.0 mm")
        self.assertEqual(checked["angleA"]["text"], "30.0°")
        self.assertEqual(checked["angleB"]["text"], "−20.0°")
        self.assertEqual(checked["meshCheck"]["text"], "600.0 = 600.0")
        self.assertIn("확대 1.12배", checked["viewStatus"]["text"])
        self.assertIn("좌우 14°", checked["viewStatus"]["text"])

        reset = results[1]["nodes"]
        self.assertEqual((reset["angleA"]["text"], reset["angleB"]["text"]), ("0.0°", "0.0°"))
        self.assertEqual(reset["meshCheck"]["text"], "0.0 = 0.0")

        changed = results[2]["nodes"]
        self.assertEqual(changed["ratio"]["text"], "1.88")
        self.assertEqual(changed["centerDistance"]["text"], "46.0 mm")
        self.assertEqual(changed["angleA"]["text"], "0.0°")

        playing = results[3]["nodes"]["play"]
        self.assertEqual(playing["text"], "멈추기")
        self.assertEqual(playing["attrs"]["aria-pressed"], "true")

        viewed = results[4]["nodes"]
        self.assertEqual(viewed["viewStatus"]["text"], "시점 좌우 14° · 위아래 14° · 확대 1.12배")
        back = results[5]["nodes"]
        self.assertEqual(back["viewStatus"]["text"], "시점 좌우 21° · 위아래 14° · 확대 1.00배")


class SortingGameBehavior(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.item = json.loads(GAME.read_text(encoding="utf-8"))
        cls._order = None

    @classmethod
    def run_actions(cls, actions):
        return run_template(cls.item, [actions])[0]

    @classmethod
    def order(cls):
        if cls._order is None:
            actions = []
            seen = []
            for _ in range(len(ANSWERS)):
                snap = cls.run_actions(actions)
                name = snap["nodes"]["itemName"]["text"]
                seen.append(name)
                actions += [
                    {"type": "click", "id": BIN[ANSWERS[name]]},
                    {"type": "click", "id": "next"},
                ]
            cls._order = seen
        return cls._order

    def test_initial_state_is_readable_and_deterministic(self):
        first, second = run_template(self.item, [[], []])
        self.assertEqual(first, second)
        self.assertEqual(first["errors"], [])
        self.assertEqual(first["warnings"], [])
        nodes = first["nodes"]
        self.assertEqual(nodes["score"]["text"], "0")
        self.assertEqual(nodes["firstTry"]["text"], "0")
        self.assertEqual(nodes["total"]["text"], "9")
        self.assertEqual(nodes["scoreMax"]["text"], "/ 90")
        self.assertEqual(nodes["progress"]["value"], 0)
        self.assertEqual(nodes["progress"]["max"], 9)
        self.assertEqual(nodes["progressText"]["text"], "0 / 9")
        self.assertIn(nodes["itemName"]["text"], ANSWERS)
        self.assertTrue(nodes["summary"]["hidden"])
        self.assertTrue(nodes["next"]["hidden"])
        self.assertFalse(nodes["playArea"]["hidden"])
        self.assertEqual(nodes["feedbackBox"]["attrs"].get("data-state"), "")
        self.assertEqual(nodes["feedbackTitle"]["text"], "생각해 볼까요?")
        self.assertIn("골라", nodes["feedbackText"]["text"])
        for category in BIN.values():
            self.assertFalse(nodes[category]["disabled"])
            self.assertEqual(nodes[category]["attrs"].get("data-state"), "")

    def test_wrong_answer_lets_the_learner_retry_and_scores_five(self):
        name = self.order()[0]
        answer = ANSWERS[name]
        wrong = next(category for category in BIN if category != answer)
        wrong_only = self.run_actions([{"type": "click", "id": BIN[wrong]}])
        nodes = wrong_only["nodes"]
        self.assertEqual(nodes["score"]["text"], "0")
        self.assertEqual(nodes["firstTry"]["text"], "0")
        self.assertEqual(nodes["progress"]["value"], 0)
        self.assertEqual(nodes["progressText"]["text"], "0 / 9")
        self.assertTrue(nodes["next"]["hidden"])
        self.assertEqual(nodes["itemName"]["text"], name)
        self.assertEqual(nodes["feedbackBox"]["attrs"].get("data-state"), "wrong")
        self.assertEqual(nodes["feedbackTitle"]["text"], "다시 생각해 봐요")
        self.assertIn(f'"{BIN_NAME[wrong]}" 갈래가 아니에요', nodes["feedbackText"]["text"])
        self.assertIn("다시 골라 보세요", nodes["feedbackText"]["text"])
        self.assertEqual(nodes["itemCard"]["attrs"].get("data-state"), "wrong")
        self.assertEqual(nodes["itemBadge"]["text"], "!")
        self.assertEqual(nodes[BIN[wrong]]["attrs"].get("data-state"), "wrong")
        for category in BIN.values():
            self.assertFalse(nodes[category]["disabled"])

        retried = self.run_actions([
            {"type": "click", "id": BIN[wrong]},
            {"type": "click", "id": BIN[answer]},
        ])
        nodes = retried["nodes"]
        self.assertEqual(nodes["score"]["text"], "5")
        self.assertEqual(nodes["firstTry"]["text"], "0")
        self.assertEqual(nodes["progress"]["value"], 1)
        self.assertEqual(nodes["progressText"]["text"], "1 / 9")
        self.assertFalse(nodes["next"]["hidden"])
        self.assertEqual(nodes["next"]["text"], "다음 문제")
        self.assertEqual(nodes["feedbackBox"]["attrs"].get("data-state"), "correct")
        self.assertEqual(nodes["feedbackTitle"]["text"], "맞았어요!")
        self.assertIn("5점", nodes["feedbackText"]["text"])
        self.assertIn("다시 고쳐", nodes["feedbackText"]["text"])
        self.assertEqual(nodes["itemBadge"]["text"], "✓")
        self.assertEqual(nodes[BIN[answer]]["attrs"].get("data-state"), "correct")
        for category in BIN.values():
            self.assertTrue(nodes[category]["disabled"])
        self.assertEqual(nodes["next"]["disabled"], False)
        self.assertEqual(retried["focused"], "next")

    def test_first_try_answer_scores_ten_and_next_resets_the_question(self):
        order = self.order()
        first_name, second_name = order[0], order[1]
        self.assertNotEqual(first_name, second_name)
        answered = self.run_actions([{"type": "click", "id": BIN[ANSWERS[first_name]]}])
        nodes = answered["nodes"]
        self.assertEqual(nodes["score"]["text"], "10")
        self.assertEqual(nodes["firstTry"]["text"], "1")
        self.assertEqual(nodes["progress"]["value"], 1)
        self.assertIn("10점", nodes["feedbackText"]["text"])
        self.assertIn("한 번에", nodes["feedbackText"]["text"])
        self.assertEqual(nodes["next"]["text"], "다음 문제")

        advanced = self.run_actions([
            {"type": "click", "id": BIN[ANSWERS[first_name]]},
            {"type": "click", "id": "next"},
        ])
        nodes = advanced["nodes"]
        self.assertEqual(nodes["itemName"]["text"], second_name)
        self.assertEqual(nodes["score"]["text"], "10")
        self.assertEqual(nodes["progress"]["value"], 1)
        self.assertEqual(nodes["progressText"]["text"], "1 / 9")
        self.assertTrue(nodes["next"]["hidden"])
        self.assertEqual(nodes["feedbackTitle"]["text"], "생각해 볼까요?")
        for category in BIN.values():
            self.assertFalse(nodes[category]["disabled"])
            self.assertEqual(nodes[category]["attrs"].get("data-state"), "")
        self.assertEqual(advanced["focused"], "catConductor")

    def test_full_round_summary_reset_and_play_again(self):
        order = self.order()
        self.assertEqual(len(order), len(ANSWERS))
        self.assertEqual(set(order), set(ANSWERS))
        actions = []
        for name in order:
            actions += [
                {"type": "click", "id": BIN[ANSWERS[name]]},
                {"type": "click", "id": "next"},
            ]
        summary, again = run_template(self.item, [actions, actions + [{"type": "click", "id": "again"}]])
        nodes = summary["nodes"]
        self.assertTrue(nodes["playArea"]["hidden"])
        self.assertFalse(nodes["summary"]["hidden"])
        self.assertEqual(nodes["score"]["text"], "90")
        self.assertEqual(nodes["firstTry"]["text"], "9")
        self.assertEqual(nodes["progress"]["value"], 9)
        self.assertEqual(nodes["progressText"]["text"], "9 / 9")
        self.assertEqual(nodes["finalScore"]["text"], "90")
        self.assertEqual(nodes["summaryScoreMax"]["text"], "/ 90점")
        self.assertEqual(nodes["summaryTitle"]["text"], "모든 물질을 한 번에 맞혔어요!")
        self.assertIn("9문제", nodes["summaryText"]["text"])
        self.assertEqual(nodes["summaryMissed"]["text"], "틀린 물질 없이 모두 한 번에 맞혔어요.")
        self.assertEqual(summary["focused"], "again")

        reset = again["nodes"]
        self.assertFalse(reset["playArea"]["hidden"])
        self.assertTrue(reset["summary"]["hidden"])
        self.assertEqual(reset["score"]["text"], "0")
        self.assertEqual(reset["firstTry"]["text"], "0")
        self.assertEqual(reset["progress"]["value"], 0)
        self.assertEqual(reset["progressText"]["text"], "0 / 9")
        self.assertEqual(reset["itemName"]["text"], order[0])
        self.assertTrue(reset["next"]["hidden"])
        self.assertEqual(reset["feedbackTitle"]["text"], "생각해 볼까요?")
        for category in BIN.values():
            self.assertFalse(reset[category]["disabled"])
        self.assertEqual(again["focused"], "catConductor")

    def test_one_retry_round_scores_85_and_lists_the_missed_material(self):
        order = self.order()
        actions = []
        for index, name in enumerate(order):
            answer = ANSWERS[name]
            if index == 0:
                wrong = next(category for category in BIN if category != answer)
                actions.append({"type": "click", "id": BIN[wrong]})
            actions += [
                {"type": "click", "id": BIN[answer]},
                {"type": "click", "id": "next"},
            ]
        result = self.run_actions(actions)
        nodes = result["nodes"]
        self.assertFalse(nodes["summary"]["hidden"])
        self.assertEqual(nodes["score"]["text"], "85")
        self.assertEqual(nodes["firstTry"]["text"], "8")
        self.assertEqual(nodes["progress"]["value"], 9)
        self.assertEqual(nodes["summaryTitle"]["text"], "대부분의 물질을 잘 구분했어요.")
        self.assertIn(f"{order[0]}({BIN_NAME[ANSWERS[order[0]]]})", nodes["summaryMissed"]["text"])
        self.assertIn("8개", nodes["summaryText"]["text"])
        self.assertIn("1개", nodes["summaryText"]["text"])

    def test_reset_button_restores_the_start_at_any_time(self):
        order = self.order()
        result = self.run_actions([
            {"type": "click", "id": BIN[ANSWERS[order[0]]]},
            {"type": "click", "id": "next"},
            {"type": "click", "id": "reset"},
        ])
        nodes = result["nodes"]
        self.assertEqual(nodes["itemName"]["text"], order[0])
        self.assertEqual(nodes["score"]["text"], "0")
        self.assertEqual(nodes["firstTry"]["text"], "0")
        self.assertEqual(nodes["progress"]["value"], 0)
        self.assertEqual(nodes["progressText"]["text"], "0 / 9")
        self.assertTrue(nodes["next"]["hidden"])
        self.assertTrue(nodes["summary"]["hidden"])
        self.assertFalse(nodes["playArea"]["hidden"])
        self.assertEqual(nodes["feedbackTitle"]["text"], "생각해 볼까요?")
        for category in BIN.values():
            self.assertFalse(nodes[category]["disabled"])
            self.assertEqual(nodes[category]["attrs"].get("data-state"), "")
        self.assertEqual(result["focused"], "catConductor")


if __name__ == "__main__":
    unittest.main()
