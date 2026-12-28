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
  "easyread/web/js/study/board-dependencies.js",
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

test("projectile experiment keeps its bounds and lands at the predicted range", () => {
  const source = read("easyread/study/board/cards/mechanics.md").split("```board")[1].split("```")[0].trim();
  const step = parseSource(source).steps[0];
  assert.deepEqual(Array.from(step.uses), ["a", "v", "g", "p"]);
  assert.deepEqual(Array.from(ctx.StudyBoardAudit.audit(step)), []);
  const height = ctx.StudyPlot.liveValue("h(d p)", step.env.doc);
  const distance = ctx.StudyPlot.liveValue("u d p", step.env.doc);
  for (const a of [15, 30, 45, 60, 75]) for (const v of [10, 20, 24]) for (const g of [8, 10, 12]) {
    const params = { a, v, g };
    const angle = a * Math.PI / 180;
    const range = v * v * Math.sin(2 * angle) / g;
    const peak = (v * Math.sin(angle)) ** 2 / (2 * g);
    for (const p of [0, 0.5, 1]) {
      assert.ok(Math.abs(distance({ ...params, p }) - p * range) < 1e-8);
      assert.ok(Math.abs(height({ ...params, p }) - (p === 0.5 ? peak : 0)) < 1e-8);
    }
  }
});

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

test("polygon vertices, label anchors, circle extent and arc extent report the first clipped axis", () => {
  const issues = audit(`plot
  polygon (0, 0) (3, 0) (0, 1)
  label "edge" at (1, 4)
  circle (0, 1) radius 0.5
  arc (1, 1) radius 2 from 0 to pi / 2
  polygon (9, 9) (9, 9) (9, 9) { hidden }
  y = 1 / x
  view x [0, 2] y [0, 2]
`);
  assert.deepEqual(Array.from(issues, (i) => i.line), [5, 6, 7, 8]);
  assert.ok(issues.every((i) => i.once === true && i.message.includes("leaves the plot")));
  assert.match(issues[0].message, /^Polygon vertex leaves the plot at \{\}: x = 3 is outside the view range \[0, 2\]/);
  assert.match(issues[1].message, /^Label anchor leaves the plot at \{\}: y = 4 is outside the view range \[0, 2\]/);
  assert.match(issues[2].message, /^Circle leaves the plot at \{\}: x = -0\.5 is outside the view range \[0, 2\]/);
  assert.match(issues[3].message, /^Arc leaves the plot at \{\}: x = 3 is outside the view range \[0, 2\]/);
});

test("3D supported primitives check all three axes and degenerate finite geometry", () => {
  const issues = audit(`plot3d
  polygon (0, 0, 0) (0, 0, 0) (0, 0, 0)
  label "top" at (0, 0, 4)
  circle (0, 0, 1) radius 2
  circle (0, 0, 3) radius 0.5
  segment (1, 1, 1) to (1, 1, 1)
  vector (0, 0, 0) to (0, 0, 0)
  point (9, 9, 9) { hidden }
  view x [-1, 1] y [-1, 1] z [0, 2]
`);
  assert.deepEqual(Array.from(issues, (i) => i.line), [5, 6, 7, 8, 9, 10]);
  assert.ok(issues.every((i) => i.once === true));
  assert.match(issues[0].message, /^Polygon is degenerate: all vertices coincide/);
  assert.match(issues[1].message, /^Label anchor leaves the plot at \{\}: z = 4 is outside the view range \[0, 2\]/);
  assert.match(issues[2].message, /^Circle leaves the plot at \{\}: x = -2 is outside the view range \[-1, 1\]/);
  assert.match(issues[3].message, /^Circle leaves the plot at \{\}: z = 3 is outside the view range \[0, 2\]/);
  assert.match(issues[4].message, /^Segment is degenerate: its endpoints coincide.*zero length/);
  assert.match(issues[5].message, /^Vector is degenerate: its endpoints coincide.*zero length/);
});

test("a valid zero slider endpoint does not mask later clipping or warn for a healthy sweep", () => {
  const doc = parse(`p = 0 in [0, 2] step 1
plot
  vector (0, 0) to (p, 0)
  segment (0, 0) to (0, p)
  view x [0, 1] y [0, 2]
`);
  const [step] = doc.steps;
  const issues = ctx.StudyBoardAudit.audit(step);
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /x = 2 is outside/);
  assert.equal(ctx.StudyBoardAudit.auditAt(step, { p: 0 }).length, 2);
});

test("degenerate finite shapes warn once while duplicate points stay valid", () => {
  const issues = audit(`plot
  segment (1, 1) to (1, 1)
  vector (2, 2) to (2, 2)
  circle (0, 0) radius 0
  arc (0, 0) radius 0 from 0 to pi
  polygon (0, 0) (0, 0) (0, 0)
  points (0, 0) (0, 0)
`);
  assert.deepEqual(Array.from(issues, (i) => i.line), [5, 6, 7, 8, 9]);
  assert.ok(issues.every((i) => i.once === true && i.message.includes("degenerate")));
  assert.match(issues[0].message, /^Segment is degenerate: its endpoints coincide.*zero length/);
  assert.match(issues[1].message, /^Vector is degenerate: its endpoints coincide.*zero length/);
  assert.match(issues[2].message, /^Circle is degenerate: radius = 0/);
  assert.match(issues[3].message, /^Arc is degenerate: radius = 0/);
  assert.match(issues[4].message, /^Polygon is degenerate: all vertices coincide.*zero area/);
});

test("clipping details name the first offending axis, value and range in English", () => {
  const issues = audit(`plot
  point (3, 4)
  segment (0, 0) to (1, 3)
  view x [0, 2] y [0, 2]
`);
  assert.equal(issues.length, 2);
  assert.equal(issues[0].message,
    'Point leaves the plot at {}: x = 3 is outside the view range [0, 2]. Check view ranges and units.');
  assert.equal(issues[1].message,
    'Segment endpoint leaves the plot at {}: y = 3 is outside the view range [0, 2]. Check view ranges and units.');
  const nonfinite = audit(`plot
  point (1 / 0, 0)
  view x [0, 1] y [0, 1]
`);
  assert.equal(nonfinite.length, 1);
  assert.match(nonfinite[0].message, /x = Infinity is not finite/);
});

test("infinite curves and duplicate points do not warn", () => {
  const clean = audit(`plot
  y = 1 / x
  y < x^2
  points (0, 0) (0, 0)
`);
  assert.deepEqual(Array.from(clean), []);
});

test("an unrevealed plot cannot generate a warning on a partial preview", () => {
  const [step] = parse(`text First
---
plot
  point (3, 0)
  view x [0, 1] y [-1, 1]
`).steps;
  assert.equal(ctx.StudyBoardAudit.auditAt(step, {}, 1).length, 0);
  assert.equal(ctx.StudyBoardAudit.auditAt(step, {}, 2).length, 1);
});

test("auditAt evaluates only the exact slider setting and omits goal warnings", () => {
  const doc = parse(`p = 0 in [0, 2] step 1
q = 2 in [0, 2] step 1
goal Make the point fit
  done p > 1 and q > 1
  right p = 2
  wrong p = 0 | wrong

plot
  point (p, 0)
  segment (0, 0.5) to (p + 1, 0.5)
  view x [0, 1] y [-1, 1]
`);
  const step = doc.steps[0];
  const all = ctx.StudyBoardAudit.audit(step);
  assert.ok(all.some((i) => i.message.includes("misses the goal")));
  assert.equal(all.filter((i) => i.line === 12 || i.line === 13).length, 2);
  assert.deepEqual(Array.from(ctx.StudyBoardAudit.auditAt(step, { p: 0, q: 2 })), []);
  assert.deepEqual(Array.from(ctx.StudyBoardAudit.auditAt(step, { p: 0, q: 0 })), []);
  const exact = Array.from(ctx.StudyBoardAudit.auditAt(step, { p: 2, q: 2 }));
  assert.deepEqual(Array.from(exact, (i) => i.line), [12, 13]);
  assert.ok(exact.every((i) => i.once === true && i.message.includes('{"p":2,"q":2}')));
  assert.match(exact[0].message, /^Point leaves the plot.*x = 2 is outside the view range \[0, 1\]/);
  assert.match(exact[1].message, /^Segment endpoint leaves the plot.*x = 3 is outside the view range \[0, 1\]/);
  assert.deepEqual(Array.from(ctx.StudyBoardAudit.auditAt(step, { p: 2 })), exact);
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
