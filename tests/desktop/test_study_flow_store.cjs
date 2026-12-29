"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createStore, validateFlow } = require("../../electron/study-tools/store.cjs");

async function setup(t, count = 3) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-study-flows-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = createStore(dir), ids = [];
  for (let n = 0; n < count; n++)
    ids.push((await store.save({ name: "T" + n, language: "python", source: "print(" + n + ")" })).id);
  return { dir, store, ids, file: path.join(dir, "study-flows.json"), tools: path.join(dir, "study-tools.json") };
}
const MISSING = "f".repeat(64);

test("a flow is saved apart from the tools, survives a restart and is removed once", async t => {
  const { dir, store, ids, file, tools } = await setup(t);
  const before = fs.readFileSync(tools, "utf8"), snapshot = await store.snapshot();
  assert.deepEqual(await store.listFlows(), []);
  assert.equal(await store.removeFlow(MISSING), false);
  assert.deepEqual(fs.readdirSync(dir), ["study-tools.json"], "reading creates nothing");

  const steps = [ids[1], ids[0], ids[1]];
  const saved = await store.saveFlow({ name: "  넓이 뒤 부피 ", steps, checks: 3 });
  const id = createHash("sha256").update(JSON.stringify(["넓이 뒤 부피", steps]), "utf8").digest("hex");
  assert.deepEqual(saved, { id, name: "넓이 뒤 부피", steps, checks: 3 });
  assert.deepEqual(await createStore(dir).listFlows(), [saved]);
  assert.equal(fs.readFileSync(tools, "utf8"), before);
  assert.deepEqual(await store.snapshot(), snapshot);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["study-flows.json", "study-tools.json"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), { version: 1, flows: [saved] });

  assert.equal(await store.removeFlow(id), true);
  assert.equal(await store.removeFlow(id), false);
  assert.equal(await store.removeFlow(42), false);
  assert.deepEqual(await createStore(dir).listFlows(), []);
});

test("the same name and steps are one flow; order and name make another", async t => {
  const { store, ids } = await setup(t);
  const flow = { name: "A", steps: [ids[0], ids[1]], checks: 1 };
  const first = await store.saveFlow(flow);
  assert.deepEqual(await store.saveFlow(flow), first);
  const other = await store.saveFlow({ ...flow, steps: [ids[1], ids[0]] });
  await store.saveFlow({ ...flow, name: "B" });
  assert.notEqual(other.id, first.id);
  assert.deepEqual(await store.saveFlow({ ...flow, checks: 4 }), { ...first, checks: 4 });
  assert.deepEqual((await store.listFlows()).map(f => [f.name, f.checks]), [["A", 4], ["A", 1], ["B", 1]]);
});

test("flows are validated before anything is written", async t => {
  const { store, ids, file } = await setup(t);
  const good = { name: "A", steps: [ids[0], ids[1]], checks: 1 };
  assert.deepEqual(validateFlow({ ...good, name: " A ", extra: 1 }), good);
  const holes = [ids[0], ids[1]];
  holes.length = 3;
  for (const bad of [null, [], {}, { ...good, name: " " }, { ...good, name: "a\nb" }, { ...good, name: "n".repeat(81) },
    { ...good, checks: 0 }, { ...good, checks: 6 }, { ...good, checks: "1" }, { ...good, steps: null }, { ...good, steps: ids[0] },
    { ...good, steps: [ids[0]] }, { ...good, steps: Array(9).fill(ids[0]) }, { ...good, steps: [ids[0], "x"] },
    { ...good, steps: [ids[0], ids[1].toUpperCase() + "g"] }, { ...good, steps: [ids[0], null] }, { ...good, steps: holes }]) {
    assert.throws(() => validateFlow(bad), /Invalid/);
    await assert.rejects(store.saveFlow(bad), /Invalid/);
  }
  await assert.rejects(store.saveFlow({ ...good, steps: [ids[0], MISSING] }), /not found/);
  await store.organize(ids[1], { favorite: false, category: "", disabled: true });
  await assert.rejects(store.saveFlow(good), /disabled/);
  assert.equal(fs.existsSync(file), false);
  const eight = await store.saveFlow({ ...good, steps: Array(8).fill(ids[0]) });
  assert.equal(eight.steps.length, 8);
  // A flow is not itself a tool.
  await assert.rejects(store.saveFlow({ ...good, steps: [ids[0], eight.id] }), /not found/);
});

test("getSteps returns full tools in order, null for missing ones and disabled ones as they are", async t => {
  const { store, ids } = await setup(t);
  const flow = await store.saveFlow({ name: "A", steps: [ids[0], ids[1], ids[0]], checks: 1 });
  await store.organize(ids[0], { favorite: false, category: "", disabled: true });
  await store.remove(ids[1]);
  const steps = await store.getSteps(flow.steps);
  assert.deepEqual(steps, [await store.get(ids[0]), null, await store.get(ids[0])]);
  assert.equal(steps[0].source, "print(0)");
  assert.equal(steps[0].disabled, true);
  steps[0].source = "changed";
  assert.equal(steps[2].source, "print(0)");
  assert.deepEqual(await store.getSteps([MISSING, null, 3]), [null, null, null]);
  for (const bad of [null, "x", {}, Array(9).fill(ids[0])]) await assert.rejects(store.getSteps(bad), /Invalid/);

  // The flow outlives its tool and is whole again once the removal is undone.
  assert.deepEqual(await store.listFlows(), [flow]);
  await store.undoRemove();
  assert.equal((await store.getSteps(flow.steps))[1].id, ids[1]);
});

test("at most 100 flows, and concurrent saves lose nothing", async t => {
  const { store, ids } = await setup(t, 2);
  const flow = n => ({ name: "F" + n, steps: ids, checks: 1 });
  await Promise.all(Array.from({ length: 100 }, (_, n) => store.saveFlow(flow(n))));
  const flows = await store.listFlows();
  assert.deepEqual(flows.map(f => f.name), Array.from({ length: 100 }, (_, n) => "F" + n));
  await assert.rejects(store.saveFlow(flow(100)), /Too many/);
  assert.equal((await store.saveFlow({ ...flow(5), checks: 2 })).checks, 2, "an existing flow can still be updated");
  await store.removeFlow(flows[0].id);
  await store.saveFlow(flow(100));
  assert.equal((await store.listFlows()).length, 100);
});

test("mapping is part of identity and malformed or altered links are rejected", async t => {
  const { dir, store, ids, file } = await setup(t);
  const base = { name: "Plan", steps: ids, checks: 1 };
  const link = { from: "scalar", to: "object", fields: [{ source: "", target: "n", type: "number" }] };
  const original = await store.saveFlow(base);
  const mapped = await store.saveFlow({ ...base, links: [null, link] });
  assert.notEqual(mapped.id, original.id);
  for (const links of [[link], [null, {}], [null, { ...link, code: "x" }], [], null])
    await assert.rejects(store.saveFlow({ ...base, links }), /Invalid tool link/);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  data.flows.find(f => f.id === mapped.id).links[1].fields[0].target = "other";
  fs.writeFileSync(file, JSON.stringify(data));
  await assert.rejects(createStore(dir).listFlows(), /Invalid persisted study flows/);
});

test("a damaged flow file is never overwritten and never touches the tools", async t => {
  const { dir, store, ids, file } = await setup(t);
  await store.saveFlow({ name: "A", steps: [ids[0], ids[1]], checks: 1 });
  const valid = fs.readFileSync(file, "utf8");
  const change = fn => { const state = JSON.parse(valid); fn(state, state.flows[0]); return JSON.stringify(state); };
  for (const text of ["{broken", "[]", "{}", change(s => { s.version = 2; }), change(s => { s.extra = 1; }), change(s => { s.flows = {}; }),
    change((_, f) => { f.extra = 1; }), change((_, f) => { delete f.checks; }), change((_, f) => { f.checks = 9; }),
    change((_, f) => { f.name = " A"; }), change((_, f) => { f.name = "B"; }), change((_, f) => { f.steps.reverse(); }),
    change((_, f) => { f.steps = [ids[0]]; }), change((_, f) => { f.id = MISSING; }), change(s => { s.flows.push(s.flows[0]); })]) {
    fs.writeFileSync(file, text);
    const reopened = createStore(dir);
    await assert.rejects(reopened.listFlows(), /Invalid persisted study flows/, text.slice(0, 60));
    await assert.rejects(reopened.saveFlow({ name: "B", steps: [ids[0], ids[1]], checks: 1 }), /Invalid persisted/);
    await assert.rejects(reopened.removeFlow(MISSING), /Invalid persisted/);
    assert.equal(fs.readFileSync(file, "utf8"), text);
    assert.equal((await reopened.list()).length, 3);
    assert.equal((await reopened.getSteps([ids[0]]))[0].id, ids[0]);
  }
});
