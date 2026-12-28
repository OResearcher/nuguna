const { test } = require("node:test");
const assert = require("node:assert/strict");
const schedule = require("../../easyread/web/js/study/schedule.js");

test("only graded work counts, including after a skipped-only retry and undo", () => {
  const rows = ["a", "b", "c", "later"].map(id => ({ id, lesson: true, topic: "RL" }));
  const at = "2026-07-03T10:00:00.000Z", now = Date.parse(at);
  const marks = { a: [{ mark: "tri", at }], later: [{ mark: "x", at }] };
  const result = () => schedule.progress(rows, marks, now, ["a", "b", "c"]);
  assert.deepEqual(result().pending, ["b", "c"]);
  assert.deepEqual(result().counts, { o: 0, tri: 1, x: 0 });
  marks.b = [{ mark: "x", at }];
  marks.c = [{ mark: "o", at }];
  assert.deepEqual(result().pending, []);
  assert.deepEqual(result().topics, [{ topic: "RL", count: 2, id: "a" }]);
  delete marks.b;
  assert.deepEqual(result().pending, ["b"]);
});

test("preview uses real intervals without changing the history", () => {
  const history = [{ mark:"o" }];
  assert.equal(schedule.preview("memory", history, "o"), 14);
  assert.equal(schedule.preview("memory", history, "x"), 1);
  assert.equal(schedule.preview("calc", history, "tri"), 2);
  assert.equal(history.length, 1);
});
