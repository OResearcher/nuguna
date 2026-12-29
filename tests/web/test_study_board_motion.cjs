/* 운동（motion）과 입체가 보드 원고에서 읽히고, 필요한 그림만 다시 그리고, 틀린 규칙을 줄 번호로 알리는지. 적분의 정확도는 scripts/plot/test/motion.test.ts 가 본다 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance });
ctx.window = ctx.self = ctx.globalThis = ctx;
["vendor/study-plot.js", "js/study/board-symbols.js", "js/study/board-pieces.js", "js/study/board-dependencies.js", "js/study/board-doc.js", "js/study/board-audit.js"]
  .forEach((f) => vm.runInContext(read("easyread/web/" + f), ctx));
const Doc = ctx.StudyBoardDoc, Audit = ctx.StudyBoardAudit;
const parse = (source) => Doc.parse(source);
const good = (source) => { const doc = parse(source); assert.deepEqual(Array.from(doc.errors, (e) => [e.line, e.message]), []); return doc; };
const errors = (source) => Array.from(parse(source).errors, (e) => [e.line, e.message]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const BALL = `title 공
=== fall 떨어지는 공
t = 0 in [0, 4] step 0.01 { play }
g = 10 in [5, 20] step 1
w = 1 in [0, 2]

motion t
  # 처음에는 가만히 있다
  h = 5 { color: blue, label: "높이(m)" }
  h' = 0

  h'' = -g
  when h < 0 then h' = -0.8 h'
  keep h'^2 / 2 + g h
text 지금 {{h(t):1}} m, @{h|파란 공}
eq h = 5
plot
  y = h(x) for x in [0, 4]
plot
  point (t, h(t))
plot
  y = w x
`;

test("a motion block becomes functions of time with a colour and a meaning", () => {
  const doc = good(BALL), step = doc.steps[0];
  assert.deepEqual(Array.from(step.env.params, (p) => p.name), ["t", "g", "w"]);
  assert.equal(step.env.colors.h, "blue");
  assert.ok(step.symbols.some((s) => /높이/.test(s)), "이름표가 글자의 뜻이 된다");
  assert.deepEqual(plain(doc.unclear.filter((u) => /told the learner/.test(u.message))), []);
  assert.equal(ctx.StudyPlot.liveText("{{h(t):2}}", step.env.doc)({ t: 0.5 }), "3.75");
});

test("the clock redraws only what reads the clock", () => {
  const step = good(BALL).steps[0], cells = Doc.cellsOf(step), used = (i) => Array.from(Doc.paramsFor(step, cells[i]));
  assert.deepEqual(used(0), ["t", "g"], "글");
  assert.deepEqual(used(2), ["g"], "전체 곡선은 시계와 무관하다");
  assert.deepEqual(used(3), ["t", "g"], "움직이는 점");
  assert.deepEqual(used(4), ["w"]);
});

test("mistakes inside a motion point at their own board line, through comments and blank lines", () => {
  const swap = (from, to) => errors(BALL.replace(from, to));
  assert.deepEqual(swap("h'' = -g", "h'' = -gg2").map(([line]) => line)[0], 12);
  assert.match(swap("  h' = 0\n", "\n")[0][1], /Give h' at the start/);
  assert.equal(swap("then h' = -0.8 h'", "bounce")[0][0], 13);
  assert.deepEqual(errors("title 가\n=== a 나\nh = 3\nmotion t in [0, 1]\n  h = 1\n  h' = 2\ntext {{h(1)}}")[0], [5, '"h" is already defined on line 3']);
  assert.match(errors("title 가\n=== a 나\nplot\n  motion t in [0, 1]\n    q = 1\n    q' = 2\n  y = q(x)")[0][1], /belongs to the step, not to one plot/);
});

test("a motion above the first step serves every step", () => {
  const doc = good("title 가\nmotion t in [0, 2]\n  q = 1\n  # 규칙\n  q' = -q\nk = 2\n\n=== a 나\ntext {{q(1):3}}\n=== b 다\nm = 1 in [0, 3]\nplot\n  y = m q(x) for x in [0, 2]");
  assert.equal(ctx.StudyPlot.liveText("{{q(1):3}} {{k}}", doc.steps[1].env.doc)({}), "0.368 2");
  assert.deepEqual(Array.from(Doc.paramsFor(doc.steps[1], Doc.cellsOf(doc.steps[1])[0])), ["m"]);
  assert.match(errors("title 가\nmotion t in [0, 2]\n  q = 1\n  q' = zz9\n=== a 나\ntext 라")[0].join(" "), /^4 Unknown name "zz9"/);
});

test("motion stays free as a name", () => {
  const doc = good("title 가\n=== a 나\nmotion = 3 in [0, 5]\ntext {{motion}}");
  assert.deepEqual(Array.from(doc.steps[0].uses), ["motion"]);
});

test("the audit follows a motion at the ends of its sliders and blocks a false rule", () => {
  const audit = (source) => plain(Audit.audit(good(source).steps[0]));
  assert.deepEqual(audit(BALL), []);
  const [wrong] = audit(BALL.replace("keep h'^2 / 2 + g h", "keep h'^2 / 2 - g h"));
  assert.equal(wrong.line, 14);
  assert.match(wrong.message, /should stay the same/);
  assert.equal(wrong.once, undefined, "한 번 묻고 넘어가는 것이 아니라 고쳐야 한다");
  const [late] = audit("title 가\n=== a 나\nk = 0 in [0, 2]\nmotion t in [0, 3]\n  q = 1\n  q' = k q^2\ntext {{q(1)}} {{k}}");
  assert.equal(late.line, 4);
  assert.match(late.message, /infinity near t = 0\.\d+.*\{"k":2\}|infinity near t = 1.*\{"k":1\}/);
});

test("the audit sees solids leave the view and solids without a body", () => {
  const audit = (line, view = "view x [0, 4] y [0, 4] z [0, 4]") => plain(Audit.audit(good(`title 가\n=== a 나\na = 1 in [1, 3]\nplot3d\n  ${line}\n  ${view}`).steps[0]));
  assert.deepEqual(audit("sphere (2, 2, a) radius 1"), []);
  const [out] = audit("sphere (2, 2, a) radius 1.5");
  assert.equal(out.line, 5);
  assert.match(out.message, /^Sphere leaves the plot at .*z = -0\.5 is outside/);
  assert.match(audit("box (2, 2, 1) size (2, 2, 2) rotate a about (0, 1, 0)")[0].message, /^Box leaves the plot/);
  assert.match(audit("cylinder (1, 1, a) to (1, 1, a) radius 1")[0].message, /^Cylinder has no body/);
});
