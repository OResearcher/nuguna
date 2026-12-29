/* Measuring board curves (board-measure.js): extremes, zeros, period and crossings, checked against known answers. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const file = path.resolve(__dirname, "..", "..", "easyread/web/js/study/board-measure.js");
const { sample, intersections } = require(file);
const PI = Math.PI;
const near = (actual, expected, error = 1e-5) => assert.ok(typeof actual === "number" && Math.abs(actual - expected) <= error, `${actual} should be ${expected}`);
const nearAll = (actual, expected, error) => { assert.equal(actual.length, expected.length, JSON.stringify(actual)); actual.forEach((v, i) => near(v, expected[i], error)); };
const of = (read, min = 0, max = 10, count) => sample({ min, max, read, count });

test("the browser gets the same functions as a global", () => {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx);
  assert.deepEqual(Object.keys(ctx.StudyBoardMeasure), ["sample", "intersections"]);
});

test("the grid covers the range exactly", () => {
  const { points } = of((t) => t, 0.1, 0.7);
  assert.equal(points.length, 241);
  assert.deepEqual([points[0], points[240]], [[0.1, 0.1], [0.7, 0.7]]);
  assert.equal(of((t) => t, 0, 1, 11).points.length, 11);
  assert.equal(of((t) => t, 0, 1, NaN).points.length, 241);
  assert.equal(of((t) => t, 0, 1, 1).points.length, 2);
});

test("extremes and zeros are finer than the grid", () => {
  const m = of((t) => 3 * Math.sin(2 * t + 0.4), 0, 7);
  near(m.max.y, 3, 1e-9); near(m.max.t, (PI / 2 - 0.4) / 2);
  near(m.min.y, -3, 1e-9); near(m.min.t, (1.5 * PI - 0.4) / 2);
  nearAll(m.zeros, [1, 2, 3, 4].map((k) => (k * PI - 0.4) / 2), 1e-9);
  near(m.period, PI);
});

test("extremes at the ends and the first of equal extremes", () => {
  const line = of((t) => 2 * t - 1);
  assert.deepEqual([line.min, line.max, line.period], [{ t: 0, y: -1 }, { t: 10, y: 19 }, null]);
  nearAll(line.zeros, [0.5], 1e-9);
  near(of((t) => Math.cos(t + 1), 0, 30).max.t, 2 * PI - 1);
});

test("period of waves with harmonics, few cycles, many cycles and sharp edges", () => {
  near(of((t) => Math.sin(t) + 0.9 * Math.sin(2 * t), 0, 20).period, 2 * PI, 1e-4);
  near(of((t) => Math.sin(t), 0, 4 * PI).period, 2 * PI, 1e-3);
  near(of((t) => 5 + 1e-6 * Math.sin(20 * t), 0, 10).period, PI / 10, 1e-4);
  near(of((t) => Math.abs(Math.sin(t))).period, PI, 1e-3);
  for (const p of [2, 1.7, 0.83, 3.1]) near(of((t) => (t % p < p / 2 ? 1 : -1)).period, p, 0.05);
  near(of((t) => ((t + 0.3) % 1.897 < 0.76 ? 1 : -1)).period, 1.897, 0.05);
  const rare = of((t) => (t % 3 < 0.15 ? 1 : 0)).period;
  assert.ok(rare === null || Math.abs(rare - 3) < 0.05, "a rare pulse may be missed, never misread: " + rare);
  near(of((t) => Math.sin(4 * t) * (1 + 0.1 * Math.sin(2 * t))).period, PI, 1e-3);
  for (const p of [0.37, 1.234, 2.9, 4.99]) near(of((t) => Math.sin(2 * PI * t / p) - 0.3 * Math.cos(6 * PI * t / p)).period, p, 1e-3);
});

test("no period is claimed when the curve does not repeat", () => {
  const curves = {
    "one cycle and a half": (t) => Math.sin(0.3 * PI * t),
    fading: (t) => Math.exp(-0.2 * t) * Math.cos(4 * t),
    "speeding up": (t) => Math.sin(t * t),
    "two rhythms": (t) => Math.sin(3 * t) + Math.sin(3 * Math.SQRT2 * t),
    parabola: (t) => (t - 5) ** 2,
    "one pulse": (t) => (Math.abs(t - 4) < 0.2 ? 1 : 0),
    "faster than the grid": (t) => Math.sin(2 * PI * 23.9 * t),
    noise: (t) => Math.abs((Math.sin(t * 12.9898) * 43758.5453) % 1),
  };
  for (const [name, read] of Object.entries(curves)) assert.equal(of(read).period, null, name);
});

test("a constant has equal extremes, no period and no single zero", () => {
  for (const c of [4, 0, -1e-19]) {
    const m = of(() => c);
    assert.deepEqual([m.min, m.max, m.period, m.zeros], [{ t: 0, y: c }, { t: 0, y: c }, null, []]);
  }
});

test("jumps and poles are not zeros, and a pole does not become an endless maximum", () => {
  assert.deepEqual(of((t) => (t < PI ? 1 : -1)).zeros, []);
  assert.deepEqual(of((t) => 1 / (t - PI)).zeros, []);
  const tan = of(Math.tan, 0, 6);
  nearAll(tan.zeros, [0, PI], 1e-9);
  assert.equal(tan.max.y, Math.max(...tan.points.map((p) => p[1])));
});

test("touching zero, zero at the ends and resting at zero", () => {
  nearAll(of((t) => 1 + Math.cos(t)).zeros, [PI, 3 * PI], 1e-4);
  nearAll(of((t) => Math.abs(t - PI)).zeros, [PI], 1e-6);
  assert.deepEqual(of((t) => 1.0001 + Math.cos(t)).zeros, []);
  nearAll(of(Math.sin, 0, 2 * PI).zeros, [0, PI, 2 * PI], 1e-6);
  nearAll(of((t) => Math.max(0, 5 - t)).zeros, [5], 0.05);
  assert.deepEqual(of((t) => Math.exp(-4 * t)).zeros, []);
});

test("undefined values become gaps", () => {
  const m = of((t) => { if (t < 2) throw Error("no"); return t < 4 ? NaN : t < 6 ? undefined : t < 8 ? "7" : t - 9; });
  assert.ok(m.points.every(([t, y]) => (t < 8 ? y === null : y === t - 9)));
  near(m.min.y, -1, 0.05);
  assert.deepEqual(m.max, { t: 10, y: 1 });
  nearAll(m.zeros, [9], 1e-9);
  const none = of(() => Infinity);
  assert.deepEqual([none.points.length, none.min, none.max, none.period, none.zeros], [241, null, null, null, []]);
});

test("a range or a reader that cannot be used gives an empty result", () => {
  const empty = { points: [], min: null, max: null, period: null, zeros: [] };
  const read = (t) => t;
  for (const input of [undefined, {}, { min: 1, max: 1, read }, { min: 2, max: 1, read }, { min: 0, max: Infinity, read }, { min: 0, max: 1 }]) assert.deepEqual(sample(input), empty);
});

test("a measurement stays cheap", () => {
  const reads = (f) => { let n = 0; of((t) => { n++; return f(t); }); return n; };
  for (const [name, f, most] of [["sine", (t) => Math.sin(3 * t), 900], ["fading", (t) => Math.exp(-0.3 * t) * Math.cos(4 * t), 700], ["parabola", (t) => 20 * t - 2.45 * t * t, 400]]) {
    assert.ok(reads(f) < most, name + ": " + reads(f) + " reads");
  }
});

const cross = (f, g, min = 0, max = 10) => intersections(of(f, min, max).points, of(g, min, max).points);

test("crossings of two curves", () => {
  const met = cross(Math.sin, Math.cos);
  nearAll(met.map((p) => p.t), [PI / 4, 1.25 * PI, 2.25 * PI], 1e-5);
  nearAll(met.map((p) => p.y), [1, -1, 1].map((s) => s * Math.SQRT1_2), 1e-5);
  const [one] = cross((t) => t, (t) => 6 - t);
  near(one.t, 3, 1e-9); near(one.y, 3, 1e-9);
  const ends = cross((t) => t * t, (t) => 10 * t);
  nearAll(ends.map((p) => p.t), [0, 10], 1e-9);
});

test("curves that touch, run together or never meet", () => {
  nearAll(cross(Math.cos, () => -1).map((p) => p.t), [PI, 3 * PI], 1e-3);
  assert.deepEqual(cross(Math.sin, Math.sin), []);
  assert.deepEqual(cross(Math.sin, (t) => Math.cos(t - PI / 2)), [], "equal up to rounding");
  assert.deepEqual(cross(Math.sin, () => 1.01), []);
  assert.deepEqual(cross((t) => Math.max(0, t - 5), () => 0), [{ t: 0, y: 0 }]);
});

test("a jump across the other curve is not a crossing, and gaps are skipped", () => {
  assert.deepEqual(cross((t) => (t < PI ? 1 : -1), () => 0), []);
  assert.deepEqual(cross((t) => 1 / (t - PI), () => 0), []);
  assert.deepEqual(cross((t) => 1 - ((t + 0.01) % 2), () => 0).map((p) => Math.round(p.t)), [1, 3, 5, 7, 9]);
  assert.deepEqual(intersections([[0, 1], [1, null], [2, -1]], [[0, 0], [1, 0], [2, 0]]), []);
  assert.deepEqual(intersections([[0, 1], [1, -1]], [[0, 0], [1.5, 0]]), [], "different times");
  assert.deepEqual([intersections(null, []), intersections([], []), intersections([null], [[0, 1]])], [[], [], []]);
});
