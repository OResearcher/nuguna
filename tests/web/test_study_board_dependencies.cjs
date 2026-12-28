/* 그래프 칸마다 어떤 슬라이더에 기대는지（board-doc.js 의 paramsFor）를 진짜 Plot 파서와 함께 확인한다 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance });
ctx.window = ctx.self = ctx.globalThis = ctx;
for (const file of [
  "easyread/web/vendor/study-plot.js",
  "easyread/web/js/study/board-symbols.js",
  "easyread/web/js/study/board-pieces.js",
  "easyread/web/js/study/board-dependencies.js",
  "easyread/web/js/study/board-doc.js",
]) vm.runInContext(read(file), ctx);
const Doc = ctx.StudyBoardDoc;
const parse = (source) => Doc.parse(source);
const firstStep = (source) => {
  const doc = parse(source);
  assert.deepEqual(Array.from(doc.errors, (e) => [e.line, e.message]), []);
  return doc.steps[0];
};
const plotCell = (step) => {
  const cell = Doc.cellsOf(step).find((c) => c.kind === "plot" || c.kind === "plot3d");
  assert.ok(cell, "plot cell");
  return cell;
};
const deps = (step, cell = plotCell(step)) => Array.from(Doc.paramsFor(step, cell));
const uses = (step) => Array.from(step.uses);
const sliders = (names) => names.map((name, i) => `${name} = ${i + 1} in [0, 9]`).join("\n") + "\n";

test("paramsFor lists direct plot sliders and ignores unused ones", () => {
  const step = firstStep("title 목표\n" + sliders(["a", "b", "c"]) +
    "=== one 하나\nplot\n  y = a x\n  view x [0, 1] y [0, 1]\n");
  assert.deepEqual(deps(step), ["a"]);
  assert.deepEqual(uses(step), ["a"]);
});

test("3D plots track derived coordinates without depending on the other plot", () => {
  const step = firstStep("title 점의 위치\n" + sliders(["a", "b"]) +
    "k = 2a\n=== one 하나\nplot3d\n  point (1, 2, k)\nplot\n  y = b x\n");
  const cells = Doc.cellsOf(step);
  assert.deepEqual(deps(step, cells[0]), ["a"]);
  assert.deepEqual(deps(step, cells[1]), ["b"]);
});

test("paramsFor follows derived values and global functions transitively", () => {
  const step = firstStep("title 목표\n" + sliders(["a", "b", "c", "d", "unused"]) +
    "k = a + c\nf(t) = k t + b\ng(t) = f(t) + d\n" +
    "=== one 하나\nplot\n  y = g(x)\n");
  assert.deepEqual(deps(step), ["a", "b", "c", "d"]);
  assert.deepEqual(uses(step), ["a", "b", "c", "d"]);
});

test("paramsFor sees implicit multiplication the way the plot parser splits it", () => {
  const split = firstStep("title 목표\n" + sliders(["a", "b", "c"]) +
    "=== one 하나\nplot\n  y = ab x + sin 2a x\n");
  assert.deepEqual(deps(split), ["a", "b"]);

  const joined = firstStep("title 목표\n" + sliders(["a", "b", "ab"]) +
    "=== one 하나\nplot\n  y = ab x\n");
  assert.deepEqual(deps(joined), ["ab"]);

  const derived = firstStep("title 목표\n" + sliders(["a", "b"]) +
    "=== one 하나\nplot\n  ab = 2a + b\n  y = ab x\n");
  assert.deepEqual(deps(derived), ["a", "b"]);
});

test("paramsFor includes plot-local expressions, definitions and live labels", () => {
  const step = firstStep("title 목표\n" + sliders(["a", "b", "c", "d", "q"]) +
    "=== one 하나\nplot\n" +
    "  k = a + b\n" +
    "  unused = q\n" +
    "  f(x) = k x\n" +
    "  y = f(x) + c\n" +
    "  point (0, 0) { label: \"{{ab}}\" }\n" +
    "  label \"{{d}}\" at (1, 1)\n" +
    "  view x [0, 1] \"time {{a}}\" y [0, 1]\n");
  assert.deepEqual(deps(step), ["a", "b", "c", "d"]);
});

test("paramsFor stays conservative around shadowing and bind variables", () => {
  const step = firstStep("title 목표\n" + sliders(["a", "k"]) +
    "f(a) = a^2\ng(t) = sum(k, k, 1, t)\n" +
    "=== one 하나\nplot\n  y = f(x) + g(a)\n");
  assert.deepEqual(deps(step), ["a", "k"]);

  const outer = firstStep("title 목표\n" + sliders(["a", "k"]) +
    "f(a) = a^2\n" +
    "=== one 하나\nplot\n  y = f(x) + a x + sum(k, k, 1, 3)\n");
  assert.deepEqual(deps(outer), ["a", "k"]);
});

test("paramsFor includes sliders on draggable points and their dependencies", () => {
  const step = firstStep("title 목표\n" + sliders(["p", "a", "b", "unused"]) +
    "f(t) = a t + b\n" +
    "=== one 하나\nplot\n" +
    "  point (p, f(p)) { label: \"{{p}}\" }\n" +
    "  segment (0, 0) to (p, 4)\n" +
    "  view x [0, 5] y [0, 6]\n");
  assert.deepEqual(deps(step), ["p", "a", "b"]);
});

test("step.uses keeps scanning other cell kinds as before", () => {
  const step = firstStep("title 목표\n" + sliders(["a", "b", "c", "d", "q"]) +
    "=== one 하나\n" +
    "text\n  {{a}} and {{b}}\n" +
    "svg 100 100\n  <text x=\"0\" y=\"10\">{{c}}</text>\n" +
    "goal 맞춰 보세요\n  done abs(d - 8) < 0.1\n  right d = 8\n  wrong d = 4 | 시작 값\n" +
    "code 100\n  <p>{{q}}</p>\n" +
    "plot\n  y = a x\n");
  assert.deepEqual(uses(step), ["a", "b", "c", "d", "q"]);
  const cells = Doc.cellsOf(step);
  const byKind = (kind) => Array.from(Doc.paramsFor(step, cells.find((c) => c.kind === kind)));
  assert.deepEqual(byKind("text"), ["a", "b"]);
  assert.deepEqual(byKind("svg"), ["c"]);
  assert.deepEqual(byKind("goal"), ["d"]);
  assert.deepEqual(byKind("code"), ["q"]);
  assert.deepEqual(Array.from(Doc.paramsFor(step, cells.find((c) => c.kind === "plot"))), ["a"]);
});

test("paramsFor works for a nested row plot and falls back conservatively on parse errors", () => {
  const step = firstStep("title 목표\n" + sliders(["a", "b"]) +
    "=== one 하나\nrow\n  plot\n    y = a x\n  plot\n    y = b x\n");
  const row = step.parts[0][0];
  assert.equal(row.kind, "row");
  assert.deepEqual(Array.from(Doc.paramsFor(step, row)), ["a", "b"]);
  assert.deepEqual(Array.from(Doc.paramsFor(step, row.cells[0])), ["a"]);
  assert.deepEqual(Array.from(Doc.paramsFor(step, row.cells[1])), ["b"]);

  const brokenDoc = parse("title 목표\n" + sliders(["a", "b"]) +
    "=== one 하나\nplot\n  y = a x { label: \"{{nope}}\" }\n  view x [0, 1] y [0, 1]\n");
  assert.ok(brokenDoc.errors.length);
  assert.deepEqual(deps(brokenDoc.steps[0]), ["a", "b"]);
});
