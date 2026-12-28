const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createStore } = require("../../electron/study-tools/store.cjs");

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-study-tools-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const DEFAULT_POLICY = { mode: "off", python: true, javascript: true, approval: "always" };
const WORKSPACE_POLICY = { mode: "workspace", python: false, javascript: true, approval: "auto" };

test("policy defaults, validates exactly, and survives a process restart", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  assert.deepEqual(await store.getPolicy(), DEFAULT_POLICY);

  const copy = await store.getPolicy();
  copy.mode = "full";
  copy.python = false;
  assert.deepEqual(await store.getPolicy(), DEFAULT_POLICY);

  assert.deepEqual(await store.setPolicy(WORKSPACE_POLICY), WORKSPACE_POLICY);
  assert.deepEqual(await createStore(dir).getPolicy(), WORKSPACE_POLICY);

  for (const bad of [
    null,
    [],
    {},
    { mode: "off", python: true, javascript: true },
    { ...WORKSPACE_POLICY, extra: true },
    { ...WORKSPACE_POLICY, mode: "all" },
    { ...WORKSPACE_POLICY, python: "yes" },
    { ...WORKSPACE_POLICY, javascript: 1 },
    { ...WORKSPACE_POLICY, approval: "never" },
  ]) {
    await assert.rejects(store.setPolicy(bad));
  }
  assert.deepEqual(await store.getPolicy(), WORKSPACE_POLICY);
});

test("tools save metadata, hide source in list, deduplicate by content, and persist", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  assert.deepEqual(await store.list(), []);

  const source = "print('hello')\n";
  const saved = await store.save({ name: "  Hello  ", language: "python", source });
  assert.match(saved.id, /^[a-f0-9]{64}$/);
  assert.deepEqual(saved, { id: saved.id, name: "Hello", language: "python" });
  assert.equal(Object.hasOwn(saved, "source"), false);

  const listed = await store.list();
  assert.deepEqual(listed, [saved]);
  assert.equal(Object.hasOwn(listed[0], "source"), false);
  assert.deepEqual(await store.get(saved.id), { ...saved, source });

  const duplicate = await store.save({ name: "Different name", language: "python", source });
  assert.deepEqual(duplicate, saved);
  assert.equal((await store.list()).length, 1);

  const js = await store.save({ name: "Hello", language: "javascript", source });
  const changed = await store.save({ name: "Hello", language: "python", source: `${source}print('x')` });
  assert.notEqual(js.id, saved.id);
  assert.notEqual(changed.id, saved.id);
  assert.equal((await store.list()).length, 3);

  const restarted = createStore(dir);
  assert.deepEqual(await restarted.list(), await store.list());
  assert.deepEqual(await restarted.get(js.id), { ...js, source });

  assert.equal(await store.remove(saved.id), true);
  assert.equal(await store.remove(saved.id), false);
  assert.equal(await createStore(dir).get(saved.id), null);
  assert.equal(await store.get("../../outside"), null);
  assert.equal(await store.remove("../../outside"), false);
  assert.equal(await store.get(42), null);

  const getCopy = await store.get(js.id);
  getCopy.source = "changed";
  assert.equal((await store.get(js.id)).source, source);
  assert.deepEqual(fs.readdirSync(dir), ["study-tools.json"]);
});

test("tool inputs enforce bounded plain text and 64 KiB UTF-8 source", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const exact = "a".repeat(64 * 1024);
  const exactSaved = await store.save({ name: "Exact", language: "python", source: exact });
  assert.equal((await store.get(exactSaved.id)).source.length, 64 * 1024);

  const mb = "é".repeat(32 * 1024);
  const mbSaved = await store.save({ name: "Unicode", language: "javascript", source: mb });
  assert.equal((await store.get(mbSaved.id)).source, mb);

  for (const bad of [
    null,
    { name: "", language: "python", source: "x" },
    { name: "   ", language: "python", source: "x" },
    { name: "bad\nname", language: "python", source: "x" },
    { name: "bad\u0000name", language: "python", source: "x" },
    { name: "n".repeat(81), language: "python", source: "x" },
    { name: "ok", language: "ruby", source: "x" },
    { name: "ok", language: "python", source: "" },
    { name: "ok", language: "python", source: " \n\t " },
    { name: "ok", language: "python", source: "a".repeat(64 * 1024 + 1) },
    { name: "ok", language: "python", source: `${mb}a` },
    { name: "ok", language: "python", source: 5 },
    { name: "ok", language: "python" },
  ]) {
    await assert.rejects(store.save(bad));
  }
  assert.equal((await store.list()).length, 2);
});

test("history keeps only metadata newest first, bounded to 50, without raw data", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  assert.deepEqual(await store.history(), []);

  const recorded = await store.record({
    time: 20,
    language: "python",
    mode: "workspace",
    status: "ok",
    input: "RAW_INPUT_SECRET",
    output: "RAW_OUTPUT_SECRET",
    stdout: "STDOUT_SECRET",
    stderr: "STDERR_SECRET",
    token: "TOKEN_SECRET",
    secret: "SECRET_VALUE",
    source: "SOURCE_SECRET",
    extra: { nested: "EXTRA_SECRET" },
  });
  assert.deepEqual(recorded, { time: 20, language: "python", mode: "workspace", status: "ok" });
  await store.record({ time: 40, language: "javascript", mode: "full", status: "error" });
  await store.record({ time: "2024-01-01T00:00:00.000Z", language: "python", mode: "off", status: "denied" });
  await store.record({ time: 30, language: "python", mode: "workspace", status: "ok" });
  await store.record({ time: 30, language: "python", mode: "workspace", status: "timeout" });

  const history = await store.history();
  assert.deepEqual(history, [
    { time: "2024-01-01T00:00:00.000Z", language: "python", mode: "off", status: "denied" },
    { time: 40, language: "javascript", mode: "full", status: "error" },
    { time: 30, language: "python", mode: "workspace", status: "timeout" },
    { time: 30, language: "python", mode: "workspace", status: "ok" },
    { time: 20, language: "python", mode: "workspace", status: "ok" },
  ]);
  assert.deepEqual(Object.keys(history[4]), ["time", "language", "mode", "status"]);

  const raw = fs.readFileSync(path.join(dir, "study-tools.json"), "utf8");
  for (const secret of [
    "RAW_INPUT_SECRET",
    "RAW_OUTPUT_SECRET",
    "STDOUT_SECRET",
    "STDERR_SECRET",
    "TOKEN_SECRET",
    "SECRET_VALUE",
    "SOURCE_SECRET",
    "EXTRA_SECRET",
  ]) {
    assert.equal(raw.includes(secret), false);
  }

  const copy = await store.history();
  copy[0].status = "changed";
  assert.equal((await store.history())[0].status, "denied");

  for (const bad of [
    null,
    { time: 1, language: "ruby", mode: "off", status: "ok" },
    { time: 1, language: "python", mode: "all", status: "ok" },
    { time: 1, language: "python", mode: "off", status: "" },
    { time: 1, language: "python", mode: "off", status: "has space" },
    { time: 1, language: "python", mode: "off", status: "line\nbreak" },
    { time: -1, language: "python", mode: "off", status: "ok" },
    { time: Number.NaN, language: "python", mode: "off", status: "ok" },
    { time: "not a date", language: "python", mode: "off", status: "ok" },
    { time: new Date(), language: "python", mode: "off", status: "ok" },
  ]) {
    await assert.rejects(store.record(bad));
  }
  assert.equal((await store.history()).length, 5);
  assert.deepEqual(await createStore(dir).history(), history);
});

test("history drops entries older than the newest 50", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  for (let time = 1; time <= 60; time += 1) {
    await store.record({ time, language: "python", mode: "workspace", status: "ok" });
  }
  const history = await store.history();
  assert.equal(history.length, 50);
  assert.deepEqual(history.map((entry) => entry.time), Array.from({ length: 50 }, (_, i) => 60 - i));
});

test("concurrent writes are serialized without losing updates", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const records = Array.from({ length: 20 }, (_, i) => store.record({
    time: i + 1,
    language: i % 2 ? "javascript" : "python",
    mode: "workspace",
    status: "ok",
  }));
  const tools = Array.from({ length: 12 }, (_, i) => store.save({
    name: `tool-${i}`,
    language: "python",
    source: `print(${i})\n`,
  }));
  const policy = store.setPolicy(WORKSPACE_POLICY);
  await Promise.all([...records, ...tools, policy]);

  const restarted = createStore(dir);
  assert.deepEqual(await restarted.getPolicy(), WORKSPACE_POLICY);
  assert.equal((await restarted.list()).length, 12);
  const history = await restarted.history();
  assert.equal(history.length, 20);
  assert.deepEqual(history.map((entry) => entry.time), Array.from({ length: 20 }, (_, i) => 20 - i));
  assert.deepEqual(fs.readdirSync(dir), ["study-tools.json"]);
});

test("invalid persisted state is rejected and never overwritten", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  await store.setPolicy(WORKSPACE_POLICY);
  const file = path.join(dir, "study-tools.json");
  const saved = await store.save({ name: "ok", language: "python", source: "print(1)" });
  const valid = fs.readFileSync(file, "utf8");

  fs.writeFileSync(file, "{broken");
  const broken = createStore(dir);
  await assert.rejects(broken.getPolicy(), /Invalid persisted/);
  await assert.rejects(broken.setPolicy(DEFAULT_POLICY), /Invalid persisted/);
  await assert.rejects(broken.list(), /Invalid persisted/);
  await assert.rejects(broken.get(saved.id), /Invalid persisted/);
  await assert.rejects(broken.history(), /Invalid persisted/);
  await assert.rejects(broken.record({ time: 1, language: "python", mode: "off", status: "ok" }), /Invalid persisted/);
  assert.equal(fs.readFileSync(file, "utf8"), "{broken");

  const badPolicy = JSON.parse(valid);
  badPolicy.policy = { ...badPolicy.policy, extra: true };
  fs.writeFileSync(file, JSON.stringify(badPolicy));
  await assert.rejects(createStore(dir).getPolicy(), /Invalid persisted/);

  const badTool = JSON.parse(valid);
  badTool.tools[0].id = "0".repeat(64);
  fs.writeFileSync(file, JSON.stringify(badTool));
  await assert.rejects(createStore(dir).list(), /Invalid persisted/);

  const leakedHistory = JSON.parse(valid);
  leakedHistory.history = [{ time: 1, language: "python", mode: "off", status: "ok", stdout: "leak" }];
  fs.writeFileSync(file, JSON.stringify(leakedHistory));
  await assert.rejects(createStore(dir).history(), /Invalid persisted/);

  fs.writeFileSync(file, valid);
  assert.deepEqual(await createStore(dir).getPolicy(), WORKSPACE_POLICY);
  assert.deepEqual(await createStore(dir).get(saved.id), { ...saved, source: "print(1)" });
});
