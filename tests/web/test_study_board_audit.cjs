/* 보드 그래프 범위 점검（board-audit.js）: 2D·3D 점과 선 끝, 명시한 보기 범위, 한 번만 알리기 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance });
ctx.window = ctx.self = ctx.globalThis = ctx;
for (const f of [
  "easyread/web/vendor/study-plot.js",
  "easyread/web/js/study/board-symbols.js",
  "easyread/web/js/study/board-pieces.js",
  "easyread/web/js/study/board-doc.js",
  "easyread/web/js/study/board-audit.js",
]) vm.runInContext(read(f), ctx);

const HEAD = "title 점검\n\n=== check 그래프 범위\n";
const parseSource = (source) => {
  const doc = ctx.StudyBoardDoc.parse(source);
  assert.deepEqual(Array.from(doc.errors, (e) => e.line + ": " + e.message), []);
  return doc;
};
const parse = (body) => parseSource(HEAD + body);
const audit = (body) => parse(body).steps.flatMap(ctx.StudyBoardAudit.audit);

test("2D point, points, segment and vector coordinates outside explicit view ranges warn", () => {
  const issues = audit(`plot
  point (3, 1) { color: orange }
  points (1, 1) (1, 4) { color: blue }
  segment (1, 0) to (1, 4) { color: gray }
  vector (0, 0) to (3, 1) { color: purple }
  point (1, 1)
  view x [0, 2] "x" y [0, 3] "y"
`);
  assert.deepEqual(Array.from(issues, (i) => i.line), [5, 6, 7, 8]);
  assert.ok(issues.every((i) => i.once === true && i.message.includes("leaves the plot")));
  assert.match(issues[0].message, /^Point leaves/);
  assert.match(issues[2].message, /^Segment endpoint leaves/);
  assert.match(issues[3].message, /^Vector endpoint leaves/);
});

test("3D point, points and segment endpoints use x, y and z view ranges", () => {
  const issues = audit(`p = 1 in [0, 2] step 1

plot3d
  point (p, 0, 0)
  points (0, 0, 0) (0, 0, 3)
  segment (0, 0, 0) to (2, 0, 1)
  vector (0, 0, 0) to (0, 2, 0)
  point (1, 1, 2)
  view x [0, 1] y [0, 1] z [0, 2]
`);
  const ordered = Array.from(issues).sort((a, b) => a.line - b.line);
  assert.deepEqual(Array.from(ordered, (i) => i.line), [7, 8, 9, 10]);
  assert.ok(issues.every((i) => i.once === true && i.message.includes("leaves the plot")));
  assert.match(ordered[0].message, /^Point leaves/);
  assert.match(ordered[2].message, /^Segment endpoint leaves/);
});

test("only explicit view axes clip shapes, and boundary points stay valid", () => {
  const noView = audit(`plot
  point (99, -99)
  points (0, 0) (100, 100)
  segment (0, 0) to (50, 50)
  vector (0, 0) to (100, 100)
`);
  assert.deepEqual(Array.from(noView), []);
  const partial = audit(`plot
  point (1, 999)
  segment (1, 0) to (1, -100)
  view x [0, 2]
`);
  assert.deepEqual(Array.from(partial), []);
  const edges = audit(`p = 1 in [0, 2] step 1
plot
  point (p, 2)
  segment (0, 0) to (2, 2)
  view x [0, 2] y [0, 2]
`);
  assert.deepEqual(Array.from(edges), []);
  const hidden = audit(`plot
  point (99, 99) { hidden }
  view x [0, 1] y [0, 1]
`);
  assert.deepEqual(Array.from(hidden), []);
});

test("non-finite coordinates warn even without an explicit view", () => {
  const issues = audit(`plot
  point (1 / 0, 0)
  segment (0, 0) to (sqrt(-1), 1)
  points (0, 0) (0, 0)
`);
  assert.deepEqual(Array.from(issues, (i) => i.line), [5, 6]);
  assert.ok(issues.every((i) => i.once === true && i.message.includes("leaves the plot")));
});

test("clipping warnings are deduplicated and marked once across slider samples", () => {
  const issues = audit(`p = 0 in [-1, 2] step 1

plot
  point (p, 0)
  points (-1, -1) (3, 3)
  segment (p, 0) to (p, 2)
  view x [0, 1] y [0, 1]
`);
  assert.equal(issues.length, 3);
  assert.equal(new Set(issues.map((i) => i.line)).size, 3);
  assert.ok(issues.every((i) => i.once === true));
});

test("RC card keeps the full tau range on the time slider, curve domain and view", () => {
  const block = Array.from(read("easyread/study/board/cards/circuits.md").matchAll(/```board\r?\n([\s\S]*?)```/g))[0][1];
  const doc = parseSource(block);
  assert.deepEqual(Array.from(doc.steps.flatMap(ctx.StudyBoardAudit.audit)), []);
  const step = doc.steps[0], params = new Map(step.env.params.map((p) => [p.name, p]));
  const tauMax = params.get("R").max * params.get("C").max;
  assert.equal(tauMax, 15);
  assert.ok(params.get("t").max >= tauMax);
  const cell = ctx.StudyBoardDoc.cellsOf(step).find((c) => c.kind === "plot");
  const plot = ctx.StudyBoardDoc.plotOf(cell);
  const curve = plot.statements.find((s) => s.type === "explicit" && s.axis === "y");
  const evaluate = (expr) => ctx.StudyPlot.toJs(expr, [], ctx.StudyPlot.scopeOf(plot)).evaluate();
  assert.ok(evaluate(curve.domains.x.max) >= tauMax);
  const view = plot.statements.find((s) => s.type === "view");
  assert.ok(evaluate(view.ranges.x.max) >= tauMax);
});
