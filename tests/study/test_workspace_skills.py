"""실험 도움 카드: 켰을 때만, 이름만 먼저, 부를 때 하나씩. 예제는 공유 계약 v1（docs/study-workspace-design.md）을 지킨다."""
import contextlib
import io
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from easyread.library.store import Workspace
from easyread.study.board import prompt, runtime, session
from tests.study import sample
from tests.study.fake_room import FakeRoom

LABS = {"lab", "lab-3d", "lab-canvas", "lab-check", "lab-controls", "lab-fix"}
FIXTURE = Path(__file__).parents[1] / "fixtures" / "study" / "rotating-field.json"
BY = {"model": "Claude Sonnet", "engine": "claude", "effort": ""}
NODE = shutil.which("node")

# 화면 없이 예제를 돌린다. THREE 가 없으므로 3D 를 못 여는 컴퓨터의 길도 함께 지난다.
HARNESS = r"""
const vm = require("vm");
const { files, runs } = JSON.parse(require("fs").readFileSync(0, "utf8"));
const names = Object.keys(files).filter(name => name.endsWith(".js") && name !== "main.js").sort().concat("main.js");
const out = runs.map(actions => {
  const nodes = {};
  for (const [, id] of files["index.html"].matchAll(/\sid="([^"]+)"/g)) {
    const heard = {}, attributes = {};
    nodes[id] = { id, heard, attributes, value: "", textContent: "", hidden: false,
      addEventListener: (type, fn) => (heard[type] ||= []).push(fn), setAttribute: (k, v) => { attributes[k] = v; } };
  }
  const fire = (node, type) => (node.heard[type] || []).forEach(fn => fn({ target: node, currentTarget: node }));
  const context = vm.createContext({ console: { warn() {} }, document: { getElementById: id => nodes[id] || null },
    window: { addEventListener() {} }, performance: { now: () => 0 }, requestAnimationFrame() {} });
  names.forEach(name => vm.runInContext(files[name], context, { filename: name, timeout: 2000 }));
  for (const { type, id, value } of actions) {
    if (type === "input") { nodes[id].value = value; fire(nodes[id], "input"); fire(nodes[id], "change"); }
    else fire(nodes[id], "click");
  }
  return Object.fromEntries(Object.values(nodes).map(node => [node.id, node.textContent]));
});
console.log(JSON.stringify(out));
"""


def on():
    return mock.patch.dict(os.environ, {runtime.ENV: "1"})


def off():
    return mock.patch.dict(os.environ, {runtime.ENV: "0"})


def lab_cards() -> dict[str, str]:
    with on():
        return {name: text for name, text in prompt.cards().items() if name in LABS}


def calls(text: str) -> list[dict]:
    return [json.loads(body) for body in re.findall(r"^```json\n(.*?)^```$", text, re.M | re.S)]


def files_in(text: str) -> dict[str, str]:
    return dict(re.findall(r"^```\w+ (\S+)\n(.*?)^```$", text, re.M | re.S))


class Contract(unittest.TestCase):
    def check_files(self, files):
        self.assertIn("main.js", files)
        self.assertLessEqual(len(files), 12)
        self.assertLessEqual(sum(len(text.encode("utf-8")) for text in files.values()), 65536)
        for name, text in files.items():
            self.assertRegex(name, r"\A[A-Za-z][A-Za-z0-9_-]{0,47}[.](html|css|js)\Z")
            self.assertNotIn("\0", text)
            self.assertNotRegex(text, r"https?://|\bfetch\(|^\s*(?:import|export)\b|<script|<link|\son\w+=|@import|\beval\(")
            self.assertNotRegex(text, r"Math\.random|Date\.now|new Date")  # 볼 때마다 같은 화면
        html = files.get("index.html", "")
        ids = re.findall(r'\sid="([^"]+)"', html)
        self.assertEqual(len(ids), len(set(ids)))
        for name in re.findall(r'\bat\("([^"]+)"\)', files["main.js"]):
            self.assertIn(name, ids)
        for name in re.findall(r'\sfor="([^"]+)"', html):
            self.assertIn(name, ids)

    def check_preview(self, libraries, actions):
        self.assertIn(libraries, ([], ["three"]))
        self.assertLessEqual(len(actions), 6)
        for action in actions:
            self.assertRegex(action["id"], r"\A[A-Za-z][A-Za-z0-9_-]{0,47}\Z")
            if action["type"] == "input":
                self.assertEqual(set(action), {"type", "id", "value"})
                self.assertIsInstance(action["value"], str)
                self.assertLessEqual(len(action["value"]), 128)
            else:
                self.assertEqual((action["type"], set(action)), ("click", {"type", "id"}))

    def check_words(self, title, description):
        self.assertTrue(1 <= len(title) <= 80)
        self.assertTrue(1 <= len(description) <= 240)


class DiscoveryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.session = session.Session(FakeRoom(), Workspace(sample.make(Path(tmp.name))), "p012-02", "make", BY)

    def test_off_hides_experiments_everywhere(self):
        with off():
            self.assertFalse(LABS & set(prompt.cards()))
            self.assertIn("board", prompt.cards())
            for text in (prompt.make("ko"), prompt.chat_rules(True, True), prompt.card_list(), self.session.call("help", {})["text"]):
                self.assertNotIn("workspace", text)
                self.assertNotRegex(text, r"\blab\b")
            for name in LABS:
                self.assertTrue(self.session.call("help", {"card": name})["text"].startswith("No such card."))

    def test_on_lists_names_first_and_reads_one_card_at_a_time(self):
        with on():
            listed = self.session.call("help", {})["text"]
            made, chat = prompt.make("ko"), prompt.chat_rules(True, True)
            for name, text in lab_cards().items():
                first, body = text.split("\n", 1)
                self.assertIn(f"- {name}: {first.lstrip('# ')}", listed)
                self.assertIn(f"- {name}: ", made)
                self.assertIn(f'"{name}"', chat)
                for line in (x for x in body.splitlines() if len(x) > 40):
                    self.assertNotIn(line, made + chat + listed)
                self.assertEqual(self.session.call("help", {"card": name})["text"], text)
            self.assertLess(len(prompt.WORKSPACE), 900)  # 프롬프트에는 고르는 법만
            for text in (prompt.chat_rules(False, True), prompt.chat_rules(True, False)):
                self.assertNotIn("workspace", text)

    def test_the_switch_is_read_every_time(self):
        for switch, expected in ((on, LABS), (off, set()), (on, LABS)):
            with switch():
                self.assertEqual(LABS & set(prompt.cards()), expected)

    def test_every_experiment_card_is_known_here(self):
        self.assertEqual({p.stem for p in prompt.CARDS.glob("lab*.md")}, LABS)


class CardExampleTest(Contract):
    def test_calls_match_the_shared_contract(self):
        seen = set()
        for name, text in lab_cards().items():
            for call in calls(text):
                with self.subTest(card=name, call=call["action"]):
                    seen.add(call["action"])
                    keys = set(call) - {"action"}
                    if call["action"] == "write":
                        self.assertEqual(keys, {"files"})
                        self.check_files(call["files"])
                    elif call["action"] == "preview":
                        self.assertLessEqual(keys, {"libraries", "actions"})
                        self.check_preview(call.get("libraries", []), call.get("actions", []))
                    elif call["action"] == "publish":
                        self.assertEqual(keys, {"title", "description"})
                        self.check_words(call["title"], call["description"])
                    elif call["action"] == "load":
                        self.assertEqual(keys, {"resultId"})
                    else:
                        self.assertEqual((call["action"], call["language"]), ("run", "python"))
        self.assertEqual(seen, {"write", "preview", "publish", "load", "run"})

    def test_ready_made_files_are_complete(self):
        cards = lab_cards()
        for name in ("lab-canvas", "lab-3d"):
            with self.subTest(card=name):
                self.check_files(files_in(cards[name]))

    def test_the_python_check_prints_what_the_card_says(self):
        text = lab_cards()["lab-check"]
        source = next(call["source"] for call in calls(text) if call["action"] == "run")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            exec(source, {})  # noqa: S102 저장소에 든 예제
        self.assertEqual(json.loads(out.getvalue()), [[4, 60, 1800], [6, 50, 1000]])
        self.assertIn(out.getvalue().strip(), text)


class RotatingFieldTest(Contract):
    def setUp(self):
        self.item = json.loads(FIXTURE.read_text(encoding="utf-8"))

    def test_fixture_matches_the_shared_contract(self):
        self.assertEqual(set(self.item), {"title", "description", "files", "libraries", "actions"})
        self.check_words(self.item["title"], self.item["description"])
        self.check_files(self.item["files"])
        self.check_preview(self.item["libraries"], self.item["actions"])
        self.assertEqual(self.item["libraries"], ["three"])
        html = self.item["files"]["index.html"]
        for action in self.item["actions"]:
            self.assertIn(f'id="{action["id"]}"', html)
        self.assertRegex(html, r'<option value="4" selected>')
        self.assertRegex(html, r'id="frequency"[^>]*value="60"')

    @unittest.skipUnless(NODE, "node 가 없다")
    def test_displayed_speed_agrees_with_an_independent_field_sum(self):
        def put(poles, frequency):
            return [{"type": "input", "id": "poles", "value": str(poles)}, {"type": "input", "id": "frequency", "value": str(frequency)}]

        swap, step = {"type": "click", "id": "swap"}, {"type": "click", "id": "step"}
        cases = [(p, f, turned) for p in (2, 4, 6, 8) for f in (10, 25, 60, 120) for turned in (False, True)]
        runs = [[], self.item["actions"], [step], [step, swap]] + [put(p, f) + [swap] * turned for p, f, turned in cases]
        done = subprocess.run([NODE, "-e", HARNESS], input=json.dumps({"files": self.item["files"], "runs": runs}),
                              capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(done.returncode, 0, done.stderr)
        first, checked, stepped, back, *rest = json.loads(done.stdout)
        self.assertEqual((first["rpm"], first["iA"], first["angle"]), ("1800 rpm", "1.00", "0.0°"))
        self.assertEqual((checked["rpm"], checked["measured"]), ("1000 rpm", "1000 rpm, 시계 방향"))
        self.assertEqual((stepped["angle"], back["angle"]), ("15.0°", "−15.0°"))  # 4극: 1/12 주기에 15도
        for (poles, frequency, turned), shown in zip(cases, rest, strict=True):
            with self.subTest(poles=poles, frequency=frequency, turned=turned):
                speed = field_speed(poles, frequency, turned)
                self.assertEqual(shown["rpm"], f"{abs(speed)} rpm")
                self.assertEqual(shown["measured"], f"{abs(speed)} rpm, {'시계 방향' if speed < 0 else '시계 반대 방향'}")


def field_speed(poles: int, frequency: float, turned: bool) -> int:
    """공식도 예제 코드도 쓰지 않는다: 세 코일의 자기장을 더해 가장 센 자리가 옮겨 간 만큼에서 잰 분당 회전수."""
    shift = [0, 2 * math.pi / 3, 4 * math.pi / 3]

    def peak(cycles):
        now = [math.cos(2 * math.pi * cycles - s) for s in shift]
        if turned:
            now[1], now[2] = now[2], now[1]
        # 0도 둘레의 한 극 너비를 전기 각 1도씩 훑는다. 1/12 주기 뒤의 봉우리는 정확히 30도에 온다
        return max(range(-90, 91), key=lambda d: sum(i * math.cos(math.radians(d) - s) for i, s in zip(now, shift)))

    turns = (peak(1 / 12) - peak(0)) / (poles / 2) / 360
    return round(turns * 12 * frequency * 60)


if __name__ == "__main__":
    unittest.main()
