/* Board simulation presets: state-hook API, strict value/row validation and bounded history. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));

function load() {
  const clock = { now: Date.UTC(2026, 0, 1) };
  const ctx = vm.createContext({ console, clock });
  ctx.window = ctx.self = ctx.globalThis = ctx;
  vm.runInContext("Date.now = () => clock.now;", ctx);
  vm.runInContext(read("easyread/web/js/study/board-presets.js"), ctx);
  return { api: ctx.StudyBoardPresets, clock };
}

function makeState(initialRows) {
  const state = {
    rows: initialRows === undefined ? [] : initialRows,
    reads: 0,
    commits: [],
    failRead: null,
    failCommit: null,
    commitReturnsFalse: false,
    read() {
      state.reads++;
      if (state.failRead) throw state.failRead;
      return state.rows;
    },
    commit(rows) {
      state.commits.push(rows);
      if (state.failCommit) throw state.failCommit;
      if (state.commitReturnsFalse) return false;
      state.rows = JSON.parse(JSON.stringify(rows));
      return true;
    },
  };
  return state;
}

const PARAMS = [
  { name: "a", min: -2, max: 4, step: 0.5, value: 0, label: "A" },
  { name: "b", min: 0, max: 10, step: 1, value: 5, label: "B" },
];

test("browser global exposes synchronous list/save/remove and validates the state hooks", () => {
  const { api } = load();
  const state = makeState();
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  assert.deepEqual(Object.keys(presets).sort(), ["list", "remove", "save"]);
  assert.deepEqual(plain(presets.list()), []);
  assert.equal(state.reads, 1);
  assert.equal(state.commits.length, 0);
  assert.throws(() => api.create(), /read and commit/);
  assert.throws(() => api.create({ params: PARAMS }), /read and commit/);
  assert.throws(() => api.create({ read: state.read, commit: state.commit, params: {} }), /params array/);
});

test("save keeps only active finite in-range values and an allowed speed", () => {
  const { api, clock } = load();
  const state = makeState();
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });

  const saved = presets.save({ a: 2.5, b: 99, extra: 1, label: "ignored" }, 2);
  assert.match(saved.id, /^[A-Za-z0-9_-]{1,80}$/);
  assert.deepEqual(plain(saved.values), { a: 2.5 });
  assert.equal(saved.speed, 2);
  assert.equal(saved.created, clock.now);
  assert.equal(state.commits.length, 1);
  assert.deepEqual(plain(state.rows), [plain(saved)]);

  clock.now += 1000;
  const edges = presets.save({ a: -2, b: 10 }, 0.5);
  assert.deepEqual(plain(edges.values), { a: -2, b: 10 });
  assert.equal(edges.speed, 0.5);

  clock.now += 1000;
  const rejected = presets.save({ a: 4.01, b: Infinity, extra: "x" }, 0);
  assert.deepEqual(plain(rejected.values), {});
  assert.equal(Object.prototype.toString.call(rejected.values), "[object Object]");
  assert.equal(rejected.speed, 1);

  clock.now += 1000;
  const nan = presets.save({ a: NaN, b: "3" }, 4);
  assert.deepEqual(plain(nan.values), {});
  assert.equal(nan.speed, 1);
});

test("list returns newest first, caps at five, and accepts only the four allowed speeds", () => {
  const { api, clock } = load();
  const state = makeState();
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  const speeds = [0.25, 0.5, 1, 2];
  const created = [];
  for (let i = 0; i < 4; i++) {
    clock.now += 1000;
    created.push(clock.now);
    const saved = presets.save({ a: 0, b: i }, speeds[i]);
    assert.equal(saved.speed, speeds[i]);
  }
  let rows = plain(presets.list());
  assert.deepEqual(rows.map((row) => row.speed), [2, 1, 0.5, 0.25]);
  assert.deepEqual(rows.map((row) => row.values.b), [3, 2, 1, 0]);
  assert.deepEqual(rows.map((row) => row.created), created.slice().reverse());

  for (let i = 4; i < 8; i++) {
    clock.now += 1000;
    presets.save({ a: 0, b: i }, 1);
  }
  rows = plain(presets.list());
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map((row) => row.values.b), [7, 6, 5, 4, 3]);
  assert.ok(rows.every((row, i) => i === 0 || rows[i - 1].created >= row.created));
  assert.equal(state.rows.length, 5);
  assert.ok(state.commits.every((batch) => Array.isArray(batch) && batch.length <= 5));

  const commitsBefore = state.commits.length;
  presets.list();
  assert.equal(state.commits.length, commitsBefore);
});

test("read validation drops corrupt rows, filters inactive/out-of-range values, sorts and dedupes", () => {
  const { api } = load();
  const id80 = "x".repeat(80);
  const state = makeState([
    { id: "good-new", values: { a: 1, b: 10, stale: 4 }, speed: 2, created: 900 },
    { id: "good-old", values: { a: -2, b: 0 }, speed: 0.25, created: 800 },
    { id: id80, values: { a: 2, b: 3 }, speed: 1, created: 850 },
    { id: "bad.id", values: { a: 1 }, speed: 1, created: 1000 },
    { id: "x".repeat(81), values: { a: 1 }, speed: 1, created: 1000 },
    { id: "", values: { a: 1 }, speed: 1, created: 1000 },
    { id: "bad speed", values: { a: 1 }, speed: 1, created: 1000 },
    { id: "bad-speed", values: { a: 1 }, speed: 3, created: 999 },
    { id: "bad-created", values: { a: 1 }, speed: 1, created: Infinity },
    { id: "bad-array", values: [1], speed: 1, created: 998 },
    { id: "bad-null", values: null, speed: 1, created: 997 },
    { id: "dup", values: { a: 2 }, speed: 1, created: 950 },
    { id: "dup", values: { a: 3 }, speed: 1, created: 940 },
    { id: "clipped", values: { a: 99, b: 2, extra: 5 }, speed: 0.5, created: 700 },
    { id: "oldest", values: { a: 0, b: 5 }, speed: 1, created: 600 },
    null,
    "nope",
    7,
  ]);
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  const listed = plain(presets.list());
  assert.deepEqual(listed.map((row) => row.id), ["dup", "good-new", id80, "good-old", "clipped"]);
  assert.deepEqual(listed[0].values, { a: 2 });
  assert.deepEqual(listed[1].values, { a: 1, b: 10 });
  assert.deepEqual(listed[4].values, { b: 2 });
  for (const row of listed) assert.deepEqual(Object.keys(row).sort(), ["created", "id", "speed", "values"]);

  const rawList = presets.list();
  rawList[0].values.a = 999;
  rawList.splice(0);
  assert.deepEqual(plain(presets.list())[0].values, { a: 2 });

  const onlyB = api.create({
    read: state.read,
    commit: state.commit,
    params: [{ name: "b", min: 0, max: 10, step: 1 }],
  });
  const listB = plain(onlyB.list());
  assert.deepEqual(listB.map((row) => row.id), ["dup", "good-new", id80, "good-old", "clipped"]);
  assert.ok(listB.every((row) => Object.keys(row.values).every((key) => key === "b")));
  assert.deepEqual(listB[0].values, {});
  assert.deepEqual(listB[1].values, { b: 10 });
});

test("non-array read values are empty and save commits a clean record without extra fields", () => {
  const { api, clock } = load();
  for (const bad of [null, {}, "x", 5]) {
    const state = makeState();
    state.rows = bad;
    const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
    assert.deepEqual(plain(presets.list()), []);
    clock.now += 1000;
    const saved = presets.save({ a: 1, b: 2, source: "raw source", secret: 9 }, 1);
    assert.deepEqual(plain(saved.values), { a: 1, b: 2 });
    assert.equal(state.rows.length, 1);
    assert.ok(!JSON.stringify(state.rows).includes("raw source"));
    assert.ok(!JSON.stringify(state.rows).includes("secret"));
  }

  const state = makeState();
  state.rows = undefined;
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  assert.deepEqual(plain(presets.list()), []);
  clock.now += 1000;
  presets.save({ a: 1 }, 1);
  assert.equal(state.rows.length, 1);
});

test("save and remove commit only validated newest-first arrays of at most five rows", () => {
  const { api, clock } = load();
  const state = makeState([{ id: "stale row", values: { a: 1 }, speed: 9, created: 1 }]);
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  for (let i = 0; i < 7; i++) {
    clock.now += 1000;
    presets.save({ a: i % 3, b: i }, i % 2 ? 2 : 0.25);
  }
  const last = plain(state.commits.at(-1));
  assert.equal(last.length, 5);
  assert.ok(last.every((row, i) => i === 0 || last[i - 1].created >= row.created));
  for (const row of last) {
    assert.deepEqual(Object.keys(row).sort(), ["created", "id", "speed", "values"]);
    assert.match(row.id, /^[A-Za-z0-9_-]{1,80}$/);
    assert.ok(Number.isFinite(row.created));
    assert.ok([0.25, 0.5, 1, 2].includes(row.speed));
    for (const value of Object.values(row.values)) assert.equal(typeof value, "number");
  }
  assert.ok(!JSON.stringify(last).includes("stale row"));
  assert.ok(!JSON.stringify(last).includes("source"));

  const victim = plain(presets.list())[2].id;
  const commitsBefore = state.commits.length;
  assert.equal(presets.remove(victim), true);
  assert.equal(state.commits.length, commitsBefore + 1);
  const after = plain(state.commits.at(-1));
  assert.equal(after.length, 4);
  assert.ok(after.every((row) => row.id !== victim));
  assert.deepEqual(plain(presets.list()).map((row) => row.id), after.map((row) => row.id));
});

test("active params are capped at 64, invalid descriptors ignored, and caller mutation cannot widen them", () => {
  const { api, clock } = load();
  const many = Array.from({ length: 70 }, (_, i) => ({ name: "p" + i, min: 0, max: 100, step: 1, value: 0, label: "P" + i }));
  const values = {};
  for (let i = 0; i < 70; i++) values["p" + i] = i;
  const state = makeState();
  const presets = api.create({ read: state.read, commit: state.commit, params: many });
  const saved = presets.save(values, 1);
  assert.deepEqual(Object.keys(saved.values), Array.from({ length: 64 }, (_, i) => "p" + i));
  assert.equal(saved.values.p64, undefined);
  assert.equal(Object.keys(plain(state.rows[0]).values).length, 64);
  assert.ok(!JSON.stringify(state.rows).includes("p64"));

  const paramList = [
    { name: "good", min: 0, max: 2, step: 1 },
    { name: "good", min: 0, max: 999, step: 1 },
    { name: "bad", min: 5, max: 1, step: 1 },
    { name: "infinite", min: 0, max: Infinity, step: 1 },
  ];
  const state2 = makeState();
  const second = api.create({ read: state2.read, commit: state2.commit, params: paramList });
  paramList.push({ name: "late", min: 0, max: 2, step: 1 });
  clock.now += 1000;
  const saved2 = second.save({ good: 2, late: 1, bad: 0 }, 1);
  assert.deepEqual(plain(saved2.values), { good: 2 });
});

test("remove deletes only the matching validated id and skips commit for unknown ids", () => {
  const { api, clock } = load();
  const state = makeState();
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  clock.now += 1000;
  const first = presets.save({ a: 1, b: 2 }, 1);
  clock.now += 1000;
  const second = presets.save({ a: 2, b: 3 }, 2);
  const commitsBefore = state.commits.length;
  assert.equal(presets.remove("missing-id"), false);
  assert.equal(presets.remove("bad id"), false);
  assert.equal(presets.remove(""), false);
  assert.equal(presets.remove(123), false);
  assert.equal(state.commits.length, commitsBefore);
  assert.equal(presets.remove(first.id), true);
  assert.deepEqual(plain(presets.list()).map((row) => row.id), [second.id]);

  state.rows = [
    { id: "keep-me", values: { a: 1, ghost: 9 }, speed: 2, created: 10 },
    { id: "bad id", values: { a: 1 }, speed: 1, created: 20 },
    { id: "drop-me", values: { a: 2 }, speed: 1, created: 30 },
  ];
  assert.equal(presets.remove("drop-me"), true);
  assert.deepEqual(plain(state.commits.at(-1)), [{ id: "keep-me", values: { a: 1 }, speed: 2, created: 10 }]);
});

test("list safely returns empty on read failure while save/remove propagate read and commit failures", () => {
  const { api, clock } = load();
  const state = makeState();
  const presets = api.create({ read: state.read, commit: state.commit, params: PARAMS });
  clock.now += 1000;
  const saved = presets.save({ a: 1 }, 1);
  const snapshot = JSON.stringify(state.rows);

  const readError = new Error("read failed");
  state.failRead = readError;
  assert.deepEqual(plain(presets.list()), []);
  assert.throws(() => presets.save({ a: 2 }, 1), (err) => err === readError);
  assert.throws(() => presets.remove(saved.id), (err) => err === readError);
  state.failRead = null;

  const commitError = new Error("quota exceeded");
  state.failCommit = commitError;
  assert.throws(() => presets.save({ a: 2 }, 1), (err) => err === commitError);
  assert.throws(() => presets.remove(saved.id), (err) => err === commitError);
  assert.equal(JSON.stringify(state.rows), snapshot);
  assert.deepEqual(plain(presets.list()), [plain(saved)]);

  state.failCommit = null;
  state.commitReturnsFalse = true;
  assert.throws(() => presets.save({ a: 2 }, 1), /Could not save/);
  assert.throws(() => presets.remove(saved.id), /Could not remove/);
  assert.equal(JSON.stringify(state.rows), snapshot);
});

test("values remain plain data, ignore inherited keys, and cannot pollute prototypes", () => {
  const { api } = load();
  const state = makeState();
  const presets = api.create({
    read: state.read,
    commit: state.commit,
    params: [
      { name: "__proto__", min: 0, max: 10, step: 1 },
      { name: "constructor", min: 0, max: 10, step: 1 },
    ],
  });
  const input = Object.fromEntries([["__proto__", 3], ["constructor", 4], ["polluted", 9]]);
  const saved = presets.save(input, 1);
  assert.deepEqual(plain(saved.values), JSON.parse('{"__proto__":3,"constructor":4}'));
  assert.equal(Object.prototype.hasOwnProperty.call(saved.values, "__proto__"), true);
  assert.equal(Object.prototype.toString.call(saved.values), "[object Object]");
  assert.equal({}.polluted, undefined);

  state.rows = [{ id: "safe", values: JSON.parse('{"__proto__":2,"other":1}'), speed: 1, created: 5 }];
  const row = presets.list()[0];
  assert.equal(Object.prototype.hasOwnProperty.call(row.values, "other"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row.values, "__proto__"), true);
  assert.equal(row.values.__proto__, 2);

  const tricky = Object.defineProperty({ ["__proto__"]: 1 }, "constructor", {
    enumerable: true,
    get() { throw new Error("boom"); },
  });
  const safe = presets.save(tricky, 1);
  assert.deepEqual(plain(safe.values), JSON.parse('{"__proto__":1}'));
});
