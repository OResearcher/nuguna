"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const { analyze, points } = require("../../easyread/web/js/common/tool-result.js");
const result = value => analyze(JSON.stringify(value));

test("a picture comes first and the values beside it stay readable", () => {
  const picture = { title: "Loop", width: 300, height: 200, svg: '<line x1="0" y1="0" x2="9" y2="9"/>' };
  const both = result({ I: 2, V: 6, picture });
  assert.deepEqual(both.views, ["picture", "bar", "table"]);
  assert.deepEqual(both.rows, result({ I: 2, V: 6 }).rows);
  assert.deepEqual(both.picture, picture);
  assert.deepEqual(result({ picture }).views, ["picture"]);
  assert.deepEqual(result({ note: { a: 1 }, picture }).views, ["picture"]);
  const broken = result({ I: 2, V: 6, picture: { ...picture, svg: "<b>1</b>" } });
  assert.deepEqual(broken.views, ["bar", "table"]);
  assert.match(broken.problem, /line 1/);
  assert.deepEqual(result({ picture: 3 }).views, ["raw"]);
});

test("numeric outputs preserve spelling and samples, with no fabricated x order", () => {
  assert.deepEqual(analyze("6.0\n"), { views: ["number"], text: "6.0\n" });
  const series = result([2, -1, 0]);
  assert.deepEqual(series.rows, [[1, 2], [2, -1], [3, 0]]);
  assert.deepEqual(series.views, ["line", "scatter", "bar", "table"]);
  for (const rows of [[[2, 1], [1, 2]], [[0, 1], [0, 2]]]) {
    assert.deepEqual(result(rows).views, ["scatter", "bar", "table"]);
    assert.deepEqual(result(rows).rows, rows);
  }
  assert.deepEqual(result({ y: [3, 9], x: [1, 2] }).rows, [[1, 3], [2, 9]]);
  assert.deepEqual(result([{ y: 1, x: 2 }, { x: 3, y: 8 }]).columns, ["x", "y"]);
});

test("labels and table values stay data, including unusual property names", () => {
  const data = analyze('{"__proto__":1,"<b>hi</b>":-2}');
  assert.deepEqual(data.rows, [["__proto__", 1], ["<b>hi</b>", -2]]);
  assert.deepEqual(data.views, ["bar", "table"]);
  assert.deepEqual(result({ kind: "table", columns: ["a", "b"], rows: [[1, 3], [2, 6]] }).views,
    ["table", "line", "scatter", "bar"]);
  assert.deepEqual(result([{ a: "abc", b: false }, { a: null, b: true }]).views, ["table"]);
  assert.deepEqual(result([{ id: 0, age: 2, score: 6 }]).views, ["table"]);
});

test("unsupported or oversized data stays raw without partial output", () => {
  for (const text of ["", "3\n5", "1e400", "9007199254740993", "true", "null", "[]",
    '{"x":[1,2],"y":[3]}', '[{"a":1},{"b":2}]', '[[1,2],[3]]', '{"a":{"b":1}}',
    JSON.stringify(Array(513).fill(2)), JSON.stringify([Array(25).fill(1)])]) assert.equal(analyze(text), null);
  assert.equal(result(Array(512).fill(2)).rows.length, 512);
});

test("3D output is numeric only, ordered and parsed as data by the workbook engine", () => {
  const context = vm.createContext({});
  context.self = context.window = context;
  vm.runInContext(fs.readFileSync(require.resolve("../../easyread/web/vendor/study-plot.js"), "utf8"), context);
  const data = result([{ y: 1, z: 2, x: 1.23e-7 }, { z: -2, x: -5, y: 6 }]);
  assert.deepEqual(data.views, ["space", "table"]);
  const doc = context.StudyPlot.parsePlot(points(data));
  assert.equal(doc.errors.length, 0);
  assert.equal(doc.dimension, 3);
  assert.equal(doc.statements[0].point.coords[0].value, 1.23e-7);
  assert.deepEqual(result([["point (1,2,3)", 2, 3]]).views, ["table"]);
  assert.deepEqual(result(Array(129).fill([1, 2, 3])).views, ["table"]);
});
