const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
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

test("checked tools carry revision metadata and identical save upgrades unchecked tool", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const source = "print('checked')\n";
  const legacy = await store.save({ name: "Legacy", language: "python", source });
  assert.deepEqual(legacy, { id: legacy.id, name: "Legacy", language: "python" });
  assert.deepEqual(Object.keys(await store.get(legacy.id)).sort(), ["id", "language", "name", "source"]);

  const upgraded = await store.save({ name: "Renamed", language: "python", source, checks: 3 });
  assert.deepEqual(upgraded, { id: legacy.id, name: "Legacy", language: "python", checks: 3, revision: 1 });
  assert.equal(Object.hasOwn(upgraded, "baseId"), false);
  assert.equal(Object.hasOwn(upgraded, "source"), false);
  const storedUpgraded = await store.get(legacy.id);
  assert.equal(storedUpgraded.name, "Legacy");
  assert.equal(storedUpgraded.source, source);
  assert.equal(storedUpgraded.checks, 3);
  assert.equal(storedUpgraded.revision, 1);
  assert.equal(Object.hasOwn(storedUpgraded, "baseId"), false);

  const repeated = await store.save({ name: "Other", language: "python", source, checks: 1 });
  assert.deepEqual(repeated, upgraded);
  assert.deepEqual(await store.save({ name: "Legacy again", language: "python", source }), upgraded);
  assert.deepEqual(await store.list(), [upgraded]);

  const rawChecked = JSON.parse(fs.readFileSync(path.join(dir, "study-tools.json"), "utf8"));
  assert.deepEqual(Object.keys(rawChecked), ["version", "policy", "tools", "history"]);
  assert.deepEqual(Object.keys(rawChecked.tools[0]), ["id", "name", "language", "source", "checks", "revision"]);

  const fresh = await store.save({ name: "Fresh", language: "javascript", source: "console.log('ok')\n", checks: 5 });
  assert.deepEqual(fresh, { id: fresh.id, name: "Fresh", language: "javascript", checks: 5, revision: 1 });
  assert.equal(Object.hasOwn(fresh, "baseId"), false);
  const freshRaw = JSON.parse(fs.readFileSync(path.join(dir, "study-tools.json"), "utf8")).tools[1];
  assert.deepEqual(Object.keys(freshRaw), ["id", "name", "language", "source", "checks", "revision"]);

  const legacyAgain = await store.save({ name: "Plain", language: "python", source: "print('plain')\n" });
  assert.deepEqual(legacyAgain, { id: legacyAgain.id, name: "Plain", language: "python" });
  assert.equal(Object.hasOwn(legacyAgain, "checks"), false);
  assert.equal(Object.hasOwn(legacyAgain, "revision"), false);
  const legacyRaw = JSON.parse(fs.readFileSync(path.join(dir, "study-tools.json"), "utf8")).tools[2];
  assert.deepEqual(Object.keys(legacyRaw), ["id", "name", "language", "source"]);

  const restarted = createStore(dir);
  assert.deepEqual(await restarted.list(), [upgraded, fresh, legacyAgain]);
  const snapshot = await restarted.snapshot();
  assert.deepEqual(snapshot.tools, [upgraded, fresh, legacyAgain]);
  for (const item of snapshot.tools) assert.equal(Object.hasOwn(item, "source"), false);
  assert.deepEqual(fs.readdirSync(dir), ["study-tools.json"]);
});

test("checked revisions derive from their base and survive parent removal", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const legacyBaseSource = "base = 1\n";
  const legacyBase = await store.save({ name: "Legacy base", language: "python", source: legacyBaseSource });
  const legacyChildSource = "base = 1\nchild = legacy\n";
  const legacyChild = await store.save({
    name: "Legacy child",
    language: "python",
    source: legacyChildSource,
    checks: 2,
    baseId: legacyBase.id,
  });
  assert.deepEqual(legacyChild, {
    id: legacyChild.id,
    name: "Legacy child",
    language: "python",
    checks: 2,
    revision: 2,
    baseId: legacyBase.id,
  });

  const rootSource = "let n = 1;\n";
  const root = await store.save({ name: "Root", language: "javascript", source: rootSource, checks: 1 });
  const childSource = "let n = 2;\n";
  const child = await store.save({ name: "Child", language: "javascript", source: childSource, checks: 4, baseId: root.id });
  const grandchildSource = "let n = 3;\n";
  const grandchild = await store.save({
    name: "Grandchild",
    language: "javascript",
    source: grandchildSource,
    checks: 5,
    baseId: child.id,
  });
  assert.deepEqual(root, { id: root.id, name: "Root", language: "javascript", checks: 1, revision: 1 });
  assert.equal(child.revision, 2);
  assert.equal(child.baseId, root.id);
  assert.equal(grandchild.revision, 3);
  assert.equal(grandchild.baseId, child.id);

  assert.deepEqual(await store.get(legacyBase.id), { ...legacyBase, source: legacyBaseSource });
  assert.equal((await store.get(root.id)).source, rootSource);
  assert.equal((await store.get(child.id)).source, childSource);
  assert.deepEqual((await store.list()).map((tool) => tool.id), [
    legacyBase.id,
    legacyChild.id,
    root.id,
    child.id,
    grandchild.id,
  ]);

  assert.equal(await store.remove(legacyBase.id), true);
  assert.equal(await store.remove(child.id), true);
  const restarted = createStore(dir);
  assert.deepEqual(await restarted.get(legacyChild.id), {
    id: legacyChild.id,
    name: "Legacy child",
    language: "python",
    source: legacyChildSource,
    checks: 2,
    revision: 2,
    baseId: legacyBase.id,
  });
  assert.deepEqual(await restarted.get(grandchild.id), {
    id: grandchild.id,
    name: "Grandchild",
    language: "javascript",
    source: grandchildSource,
    checks: 5,
    revision: 3,
    baseId: child.id,
  });
  assert.deepEqual((await restarted.list()).map((tool) => tool.id), [legacyChild.id, root.id, grandchild.id]);
  await assert.rejects(restarted.save({ name: "New root", language: "javascript", source: childSource }), /reparent/);
  assert.equal((await restarted.get(grandchild.id)).revision, 3);
});

test("checked save validates checks, base requirements and cycles", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const py = await store.save({ name: "Python", language: "python", source: "print(1)\n", checks: 1 });
  const js = await store.save({ name: "JS", language: "javascript", source: "console.log(1)\n", checks: 2 });
  const invalidChecks = [0, 6, -1, 1.5, NaN, Infinity, "1", true, null, [1], { count: 1 }];
  for (let index = 0; index < invalidChecks.length; index += 1) {
    await assert.rejects(
      store.save({ name: `Bad ${index}`, language: "python", source: `print(${index})\n`, checks: invalidChecks[index] }),
      /Invalid tool checks/,
    );
  }
  for (const bad of [
    { name: "No checks", language: "python", source: "print(99)\n", baseId: py.id },
    { name: "Undefined checks", language: "python", source: "print(96)\n", checks: undefined, baseId: py.id },
    { name: "Null base", language: "python", source: "print(98)\n", checks: 1, baseId: null },
  ]) {
    await assert.rejects(store.save(bad), /Invalid tool baseId/);
  }
  for (const badBaseId of ["", "abc", "A".repeat(64), "0".repeat(64), "f".repeat(63), 7]) {
    await assert.rejects(
      store.save({ name: "Bad base", language: "python", source: "print(97)\n", checks: 1, baseId: badBaseId }),
      /Invalid tool baseId/,
    );
  }
  await assert.rejects(
    store.save({ name: "Wrong language", language: "javascript", source: "console.log(2)\n", checks: 1, baseId: py.id }),
    /Invalid tool baseId/,
  );
  await assert.rejects(
    store.save({ name: "Self", language: "python", source: "print(1)\n", checks: 1, baseId: py.id }),
    /Invalid tool baseId: cycle/,
  );
  assert.deepEqual((await store.list()).map((tool) => tool.id), [py.id, js.id]);

  const child = await store.save({ name: "Child", language: "python", source: "print(2)\n", checks: 1, baseId: py.id });
  assert.equal(child.revision, 2);
  await assert.rejects(
    store.save({ name: "Cycle", language: "python", source: "print(1)\n", checks: 1, baseId: child.id }),
    /Invalid tool baseId: cycle/,
  );
  assert.deepEqual(await store.get(py.id), { ...py, source: "print(1)\n" });
  assert.equal((await createStore(dir).list()).length, 3);
});

test("duplicate ids keep their existing lineage while base ids stay validated", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const baseA = await store.save({ name: "Base A", language: "python", source: "a = 1\n", checks: 1 });
  const baseB = await store.save({ name: "Base B", language: "python", source: "b = 1\n", checks: 1 });
  const revisionSource = "a = 1\na += 1\n";
  const revision = await store.save({
    name: "Revision",
    language: "python",
    source: revisionSource,
    checks: 2,
    baseId: baseA.id,
  });
  assert.equal(revision.revision, 2);
  const rawBefore = fs.readFileSync(path.join(dir, "study-tools.json"), "utf8");

  assert.deepEqual(
    await store.save({ name: "Same lineage", language: "python", source: revisionSource, checks: 4, baseId: baseA.id }),
    revision,
  );
  await assert.rejects(
    store.save({ name: "Other lineage", language: "python", source: revisionSource, checks: 3, baseId: baseB.id }),
    /Conflicting tool baseId/,
  );
  assert.deepEqual(
    await store.save({ name: "Plain duplicate", language: "python", source: revisionSource, checks: 5 }),
    revision,
  );
  assert.equal(fs.readFileSync(path.join(dir, "study-tools.json"), "utf8"), rawBefore);
  assert.equal((await store.list()).length, 3);
  assert.deepEqual(await store.get(revision.id), { ...revision, source: revisionSource });

  const legacySource = "legacy = 1\n";
  const legacy = await store.save({ name: "Legacy", language: "python", source: legacySource });
  const upgradedChild = await store.save({
    name: "Legacy child",
    language: "python",
    source: legacySource,
    checks: 3,
    baseId: baseB.id,
  });
  assert.deepEqual(upgradedChild, {
    id: legacy.id,
    name: "Legacy",
    language: "python",
    checks: 3,
    revision: 2,
    baseId: baseB.id,
  });

  const parent = await store.save({ name: "Legacy root", language: "python", source: "parent = 1\n" });
  const dependent = await store.save({
    name: "Dependent",
    language: "python",
    source: "parent = 1\ndep = 1\n",
    checks: 1,
    baseId: parent.id,
  });
  assert.equal(dependent.revision, 2);
  await assert.rejects(
    store.save({ name: "Reparent", language: "python", source: "parent = 1\n", checks: 2, baseId: baseA.id }),
    /reparent/,
  );
  assert.deepEqual(await store.get(parent.id), { ...parent, source: "parent = 1\n" });

  const legacyRoot = await store.save({ name: "Legacy JS root", language: "javascript", source: "let r = 1;\n" });
  const legacyRevision = await store.save({
    name: "Legacy JS revision",
    language: "javascript",
    source: "let r = 2;\n",
    checks: 2,
    baseId: legacyRoot.id,
  });
  assert.equal(legacyRevision.revision, 2);
  await assert.rejects(
    store.save({ name: "Cycle", language: "javascript", source: "let r = 1;\n", checks: 1, baseId: legacyRevision.id }),
    /Invalid tool baseId: cycle/,
  );
  assert.deepEqual(await store.get(legacyRoot.id), { ...legacyRoot, source: "let r = 1;\n" });
  assert.equal((await store.list()).length, 8);
});

test("persisted checked tool schema is exact and legacy-only state still reads", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const legacy = await store.save({ name: "Legacy", language: "python", source: "print(0)\n" });
  const root = await store.save({ name: "Root", language: "python", source: "print(1)\n", checks: 2 });
  const child = await store.save({ name: "Child", language: "python", source: "print(2)\n", checks: 3, baseId: root.id });
  const file = path.join(dir, "study-tools.json");
  const valid = fs.readFileSync(file, "utf8");
  const parsed = JSON.parse(valid);
  assert.deepEqual(Object.keys(parsed), ["version", "policy", "tools", "history"]);
  assert.deepEqual(Object.keys(parsed.tools[0]), ["id", "name", "language", "source"]);
  assert.deepEqual(Object.keys(parsed.tools[1]), ["id", "name", "language", "source", "checks", "revision"]);
  assert.deepEqual(Object.keys(parsed.tools[2]), ["id", "name", "language", "source", "checks", "revision", "baseId"]);

  const mutations = [
    (state) => delete state.tools[1].checks,
    (state) => delete state.tools[1].revision,
    (state) => { state.tools[1].checks = 0; },
    (state) => { state.tools[1].checks = 6; },
    (state) => { state.tools[1].checks = "2"; },
    (state) => { state.tools[1].checks = true; },
    (state) => { state.tools[1].revision = 0; },
    (state) => { state.tools[1].revision = -1; },
    (state) => { state.tools[1].revision = 1.5; },
    (state) => { state.tools[1].revision = 2; },
    (state) => { state.tools[2].revision = 3; },
    (state) => { state.tools[1].revision = "1"; },
    (state) => { state.tools[1].extra = true; },
    (state) => { state.tools[1].baseId = root.id; },
    (state) => { state.tools[1].baseId = child.id; },
    (state) => { state.tools[2].baseId = "not-an-id"; },
    (state) => { state.tools[2].baseId = null; },
    (state) => { state.tools[0].checks = 1; },
    (state) => { state.tools[0].extra = true; },
  ];
  for (const mutate of mutations) {
    const state = JSON.parse(valid);
    mutate(state);
    fs.writeFileSync(file, JSON.stringify(state));
    await assert.rejects(createStore(dir).list(), /Invalid persisted/);
  }
  fs.writeFileSync(file, valid);
  assert.deepEqual(await createStore(dir).list(), [legacy, root, child]);

  const legacyDir = tempDir(t);
  const legacySource = "print('old')\n";
  const legacyId = createHash("sha256").update(JSON.stringify(["python", legacySource]), "utf8").digest("hex");
  fs.writeFileSync(
    path.join(legacyDir, "study-tools.json"),
    JSON.stringify({
      version: 1,
      policy: DEFAULT_POLICY,
      tools: [{ id: legacyId, name: "Old", language: "python", source: legacySource }],
      history: [],
    }),
  );
  const legacyStore = createStore(legacyDir);
  assert.deepEqual(await legacyStore.list(), [{ id: legacyId, name: "Old", language: "python" }]);
  assert.deepEqual(await legacyStore.get(legacyId), {
    id: legacyId,
    name: "Old",
    language: "python",
    source: legacySource,
  });
});

test("organization is written only when chosen, validated exactly, and reset to the original schema", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const file = path.join(dir, "study-tools.json");
  const plain = await store.save({ name: "Plain", language: "python", source: "print(1)\n" });
  const root = await store.save({ name: "Root", language: "python", source: "print(2)\n", checks: 2 });
  const child = await store.save({ name: "Child", language: "python", source: "print(3)\n", checks: 1, baseId: root.id });
  const before = fs.readFileSync(file, "utf8");
  const chosen = { favorite: true, category: "  기하 ", disabled: true };
  for (const tool of [plain, root, child]) {
    assert.deepEqual(await store.organize(tool.id, chosen), { ...tool, favorite: true, category: "기하", disabled: true });
  }
  const restarted = createStore(dir);
  assert.deepEqual((await restarted.snapshot()).tools[2], { ...child, favorite: true, category: "기하", disabled: true });
  assert.equal((await restarted.get(child.id)).category, "기하");
  // The agent's view stays free of the user's arrangement, also after the same source is saved again.
  assert.deepEqual(await restarted.list(), [plain, root, child]);
  assert.deepEqual(await restarted.save({ name: "Again", language: "python", source: "print(2)\n", checks: 1 }), root);
  const upgraded = await restarted.save({ name: "Again", language: "python", source: "print(1)\n", checks: 1 });
  assert.equal(upgraded.checks, 1);
  assert.equal((await restarted.get(plain.id)).disabled, true);

  const arranged = fs.readFileSync(file, "utf8");
  for (const [key, value] of [["favorite", false], ["favorite", "yes"], ["disabled", 1], ["category", ""],
    ["category", " a"], ["category", "a\nb"], ["category", 5], ["category", "가".repeat(41)], ["extra", true]]) {
    const state = JSON.parse(arranged);
    state.tools[1][key] = value;
    fs.writeFileSync(file, JSON.stringify(state));
    await assert.rejects(createStore(dir).list(), /Invalid persisted/, key + "=" + value);
  }
  fs.writeFileSync(file, before);
  for (const bad of [null, {}, { ...chosen, favorite: 1 }, { ...chosen, disabled: undefined }, { ...chosen, category: null },
    { ...chosen, category: "a\u0000" }, { ...chosen, category: "a".repeat(41) }])
    await assert.rejects(store.organize(root.id, bad), /Invalid tool/);
  await assert.rejects(store.organize("a".repeat(64), chosen), /not found/);
  await store.organize(root.id, chosen);
  await store.organize(root.id, { favorite: false, category: " ", disabled: false });
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("one removal can be undone in this session, in place and with its arrangement", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  await assert.rejects(store.undoRemove(), /No removed tool/);
  const tools = [];
  for (const n of [1, 2, 3]) tools.push(await store.save({ name: "T" + n, language: "python", source: "print(" + n + ")" }));
  await store.organize(tools[1].id, { favorite: true, category: "수열", disabled: false });
  const before = await store.snapshot();
  assert.equal(before.canUndoRemove, false);
  await store.remove(tools[1].id);
  assert.equal((await store.snapshot()).canUndoRemove, true);
  assert.equal(await store.remove("missing"), false);
  assert.equal((await createStore(dir).snapshot()).canUndoRemove, false);
  await store.undoRemove();
  assert.deepEqual(await store.snapshot(), before);
  await assert.rejects(store.undoRemove(), /No removed tool/);

  // Only the latest removal is kept, and saving the same source again settles it.
  await store.remove(tools[0].id);
  await store.remove(tools[2].id);
  await store.save({ name: "Again", language: "python", source: "print(3)" });
  assert.equal((await store.snapshot()).canUndoRemove, false);
  await assert.rejects(store.undoRemove(), /saved again/);
  assert.deepEqual((await store.list()).map(tool => tool.name), ["T2", "Again"]);
});

test("undo never restores a broken lineage or exceeds the tool limit", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const save = (n, baseId) => store.save({ name: "T" + n, language: "python", source: "print(" + n + ")", checks: 1, baseId });
  const root = await save(1), middle = await save(2, root.id), leaf = await save(3, middle.id);
  await store.remove(middle.id);
  await store.remove(leaf.id);
  await save(2);  // the same source, now a first revision
  const kept = fs.readFileSync(path.join(dir, "study-tools.json"), "utf8");
  await assert.rejects(store.undoRemove(), /base has changed/);
  assert.equal(fs.readFileSync(path.join(dir, "study-tools.json"), "utf8"), kept);

  // The parent of a surviving revision comes back with its lineage intact.
  const other = createStore(tempDir(t));
  const make = (n, baseId) => other.save({ name: "T" + n, language: "python", source: "print(" + n + ")", checks: 1, baseId });
  const parent = await make(1);
  await make(2, parent.id);
  const lineage = await other.list();
  await other.remove(parent.id);
  await other.undoRemove();
  assert.deepEqual(await other.list(), lineage);

  const fullDir = tempDir(t);
  const full = Array.from({ length: 200 }, (_, n) => {
    const source = "print(" + n + ")";
    return { id: createHash("sha256").update(JSON.stringify(["python", source]), "utf8").digest("hex"),
      name: "T" + n, language: "python", source };
  });
  fs.writeFileSync(path.join(fullDir, "study-tools.json"),
    JSON.stringify({ version: 1, policy: DEFAULT_POLICY, tools: full, history: [] }));
  const crowded = createStore(fullDir);
  await crowded.remove(full[0].id);
  await crowded.save({ name: "New", language: "python", source: "print('new')" });
  await assert.rejects(crowded.undoRemove(), /Too many/);
  assert.equal((await crowded.list()).length, 200);
});

test("checking a save applies its rules without writing", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const root = await store.save({ name: "Root", language: "python", source: "print(1)", checks: 1 });
  const before = fs.readFileSync(path.join(dir, "study-tools.json"), "utf8");
  await store.checkSave({ name: "Next", language: "python", source: "print(2)", checks: 1, baseId: root.id });
  for (const patch of [{ name: " " }, { source: "" }, { baseId: "a".repeat(64) }, { language: "javascript" }, { source: "print(1)" }])
    await assert.rejects(store.checkSave({ name: "Next", language: "python", source: "print(2)", checks: 1, baseId: root.id, ...patch }));
  assert.equal(fs.readFileSync(path.join(dir, "study-tools.json"), "utf8"), before);
});

const SPEED_FORM = { kind: "object", fields: [{ key: "speed", type: "number", label: "속력", unit: "m/s", min: 0, max: 10, step: 0.5 }] };
const SCALAR_FORM = { kind: "scalar", fields: [{ key: "", type: "number" }] };

test("an input form is stored with its tool, shown only in detail, and never replaced by saving", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const file = path.join(dir, "study-tools.json");
  const base = { name: "Tool", language: "python", source: "print(1)", checks: 2 };
  const saved = await store.save({ ...base, inputSchema: SCALAR_FORM });
  assert.equal(Object.hasOwn(saved, "inputSchema"), false);
  assert.deepEqual(await store.list(), [saved]);
  assert.deepEqual((await store.snapshot()).tools, [saved]);
  assert.deepEqual((await createStore(dir).get(saved.id)).inputSchema, SCALAR_FORM);

  const detail = await store.setInputSchema(saved.id, SPEED_FORM);
  assert.deepEqual(detail, { ...saved, source: base.source, inputSchema: SPEED_FORM });
  assert.deepEqual(await store.get(saved.id), detail);
  await store.save({ ...base, inputSchema: SCALAR_FORM });
  assert.deepEqual((await store.get(saved.id)).inputSchema, SPEED_FORM);
  await store.organize(saved.id, { favorite: true, category: "", disabled: false });
  const before = await store.get(saved.id);
  assert.deepEqual(before.inputSchema, SPEED_FORM);
  await store.remove(saved.id);
  await store.undoRemove();
  assert.deepEqual(await store.get(saved.id), before);

  const kept = fs.readFileSync(file, "utf8");
  for (const bad of [undefined, 1, {}, { ...SPEED_FORM, extra: 1 }, { kind: "object", fields: [] }])
    await assert.rejects(store.setInputSchema(saved.id, bad));
  await assert.rejects(store.setInputSchema("missing", SPEED_FORM), /not found/);
  await assert.rejects(store.checkSave({ ...base, source: "print(2)", inputSchema: {} }), /schema/);
  assert.equal(fs.readFileSync(file, "utf8"), kept);

  const removed = await store.setInputSchema(saved.id, null);
  assert.equal(Object.hasOwn(removed, "inputSchema"), false);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /inputSchema/);
  await store.save({ ...base, inputSchema: SCALAR_FORM });
  assert.deepEqual((await store.get(saved.id)).inputSchema, SCALAR_FORM);
});

test("tools saved before input forms accept one and keep their unchecked schema", async (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, "study-tools.json");
  const old = await createStore(dir).save({ name: "Old", language: "python", source: "print(1)" });
  const before = fs.readFileSync(file, "utf8");
  const store = createStore(dir);
  assert.equal(Object.hasOwn(await store.get(old.id), "inputSchema"), false);
  assert.deepEqual((await store.setInputSchema(old.id, SPEED_FORM)).inputSchema, SPEED_FORM);
  assert.deepEqual(await createStore(dir).list(), [old]);
  await store.setInputSchema(old.id, null);
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("a damaged input form is dropped without locking the library", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  const file = path.join(dir, "study-tools.json");
  const saved = await store.save({ name: "A", language: "python", source: "print(1)", checks: 1, inputSchema: SCALAR_FORM });
  const other = await store.save({ name: "B", language: "python", source: "print(2)", checks: 1, inputSchema: SPEED_FORM });
  const valid = fs.readFileSync(file, "utf8");
  for (const bad of [null, 5, "x", [], {}, { kind: "future", fields: [] }, { kind: "scalar", fields: [null] }]) {
    const state = JSON.parse(valid);
    state.tools[0].inputSchema = bad;
    fs.writeFileSync(file, JSON.stringify(state));
    const reopened = createStore(dir);
    assert.deepEqual(await reopened.list(), [saved, other]);
    assert.deepEqual(await reopened.get(saved.id), { ...saved, source: "print(1)" });
    assert.deepEqual((await reopened.get(other.id)).inputSchema, SPEED_FORM);
  }
  // Everything else about a tool is still checked exactly.
  const state = JSON.parse(valid);
  state.tools[0].inputSchemas = SCALAR_FORM;
  fs.writeFileSync(file, JSON.stringify(state));
  await assert.rejects(createStore(dir).list(), /Invalid persisted/);
});
