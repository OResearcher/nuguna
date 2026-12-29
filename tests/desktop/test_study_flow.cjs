"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createEngine } = require("../../electron/study-tools/engine.cjs");
const { createStore } = require("../../electron/study-tools/store.cjs");

async function setup(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-flow-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createStore(dir);
  const first = await store.save({ name: "A", language: "python", source: "A" });
  const last = await store.save({ name: "B", language: "javascript", source: "B" });
  const steps = [first.id, last.id];
  const calls = [], prompts = [];
  const run = mode => async ({ language, source, input }) => {
    calls.push({ mode, source, input });
    return JSON.stringify(language === "python" ? { n: input + 1 } : input.n * 2);
  };
  const engine = createEngine({ store, host: run("full"), workspace: run("workspace"),
    confirm: async request => { prompts.push(request); return true; }, ...options });
  const settings = engine.settings;
  const policy = { mode: "full", python: true, javascript: true, approval: "always" };
  await store.setPolicy(policy);
  const save = patch => settings({ action: "verifyAndSaveFlow", steps, name: "A → B",
    cases: [{ input: 1, expected: 4 }, { input: 0, expected: 2 }], ...patch });
  const execute = (id, patch) => settings({ action: "tryFlow", id, expectedMode: "full", input: 3, ...patch });
  return { engine, store, policy, calls, prompts, save, execute, settings, steps, dir };
}

test("checks run offline as a batch per stage and saved runs resolve original code and policy", async t => {
  const { save, execute, calls, prompts, dir, steps, settings } = await setup(t);
  const { flow } = await save({ checks: 5, source: "untrusted" });
  assert.equal(flow.checks, 2);
  assert.deepEqual(calls.map(x => x.mode), Array(4).fill("workspace"));
  assert.deepEqual(prompts.map(x => [x.step, x.caseCount, x.input]), [[1, 2, [1, 0]], [2, 2, [{ n: 2 }, { n: 1 }]]]);
  const reply = await execute(flow.id, { steps: steps.slice().reverse(), source: "other" });
  assert.deepEqual(reply, { ok: true, outputs: ['{"n":4}', "8"] });
  assert.deepEqual(calls.slice(-2), [{ mode: "full", source: "A", input: 3 }, { mode: "full", source: "B", input: { n: 4 } }]);
  assert.deepEqual(prompts.slice(-2).map(x => x.input), [3, { n: 4 }]);
  assert.deepEqual(await settings({ action: "listFlows" }), [flow]);
  assert.deepEqual(Object.keys(flow).sort(), ["checks", "id", "name", "steps"]);
  assert.doesNotMatch(await fs.readFile(path.join(dir, "study-flows.json"), "utf8"), /expected|input|source|outputs/);
  await settings({ action: "removeFlow", id: flow.id });
  assert.equal((await execute(flow.id)).ok, false);
  assert.equal((await settings()).tools.length, 2);
});

test("local planning ranks matches and never offers disabled tools, source or private metadata", async t => {
  const { store, settings, steps, policy, calls, prompts } = await setup(t);
  const tool = await store.save({ name: "Calculate speed", language: "python", source: "secret" });
  await store.organize(tool.id, { disabled: false, favorite: true, category: "private" });
  await store.organize(steps[0], { disabled: true, favorite: false, category: "" });
  await store.setPolicy({ ...policy, javascript: false });
  const find = () => settings({ action: "planCandidates", task: "speed" });
  assert.deepEqual(await find(), { languages: ["python"], tools: [tool], matches: 1 });
  await store.setPolicy({ ...policy, mode: "off" });
  assert.deepEqual(await find(), { languages: [], tools: [], matches: 0 });
  assert.deepEqual([calls, prompts], [[], []]);
});

test("a single recommendation checks the saved code offline without creating a flow", async t => {
  const { store, settings, calls, steps } = await setup(t);
  const verify = expected => settings({ action: "verifyPlanTool", id: steps[0], source: "not used",
    cases: [{ input: 2, expected }] });
  assert.deepEqual(await verify({ n: 3 }), { ok: true, passed: 1 });
  const error = await verify(4);
  assert.deepEqual([error.text, error.step, error.failedCase], ["Flow mismatch", 1, 1]);
  assert.ok(calls.every(x => x.mode === "workspace" && x.source === "A"));
  assert.deepEqual(await store.listFlows(), []);
  await store.remove(steps[0]);
  assert.equal((await verify(4)).ok, false);
  assert.equal(calls.length, 2);
});

test("preflight blocks all stages on missing, disabled or disallowed dependencies and stale mode", async t => {
  const { store, policy, save, execute, calls, steps, settings } = await setup(t);
  const { flow } = await save();
  calls.length = 0;
  assert.equal((await execute(flow.id, { expectedMode: "workspace" })).ok, false);
  await store.setPolicy({ ...policy, javascript: false });
  assert.equal((await execute(flow.id)).step, 2);
  await store.setPolicy(policy);
  const set = disabled => settings({ action: "organize", id: steps[1], disabled, favorite: false, category: "" });
  await set(true);
  assert.equal((await execute(flow.id)).step, 2);
  await set(false);
  await settings({ action: "remove", id: steps[1] });
  assert.equal((await execute(flow.id)).step, 2);
  assert.deepEqual(calls, []);
  await settings({ action: "undoRemove" });
  assert.equal((await execute(flow.id)).ok, true);
});

test("invalid JSON, unsafe numbers, oversized outputs, runtime errors and wrong answers cannot save", async t => {
  let text, runs = 0;
  const { save, settings, steps } = await setup(t, { workspace: async () => {
    runs++;
    if (text === null) throw new Error("private input");
    return text;
  } });
  for (text of ["untrusted", "1\n2", "1e400", "9007199254740993", " ".repeat(65536) + "1", null]) {
    const response = await save();
    assert.equal(response.ok, false);
    assert.equal(response.step, 1);
    assert.equal(response.failedCase, 1);
    assert.doesNotMatch(JSON.stringify(response), /private|untrusted/);
  }
  assert.equal(runs, 6);
  text = "4";
  const result = await save();
  assert.deepEqual([result.step, result.failedCase, result.text], [2, 2, "Flow mismatch"]);
  assert.equal((await save({ steps: [steps[0]] })).ok, false);
  assert.equal((await save({ cases: [] })).ok, false);
  assert.deepEqual(await settings({ action: "listFlows" }), []);
});

test("declining a later approval stops execution and retains no example results", async t => {
  const { calls, save, store } = await setup(t, { confirm: async request => request.step === 1 });
  assert.equal((await save()).text, "Permission declined");
  assert.equal(calls.length, 2);
  assert.deepEqual(await store.listFlows(), []);
});

test("flows share the program capacity and stop cancels a pending approval", async t => {
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  let count = 0;
  const { settings, save, steps, calls } = await setup(t, { confirm: async () => {
    if (++count === 2) started.resolve();
    return gate.promise;
  } });
  const a = save(), b = settings({ action: "tryTool", id: steps[0], input: 2 });
  await started.promise;
  assert.equal((await settings()).running, 2);
  assert.match((await save()).text, /capacity/);
  await settings({ action: "stop" });
  gate.resolve(false);
  assert.equal((await a).text, "Program cancelled");
  assert.equal((await b).ok, false);
  assert.equal((await settings()).running, 0);
  assert.deepEqual(calls, []);
});

test("disabling a downstream tool aborts a running stage, including during verification", async t => {
  const waiting = Promise.withResolvers();
  const { save, steps, settings, store } = await setup(t, { workspace: ({ signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("stop")), { once: true });
    waiting.resolve();
  }) });
  const active = save();
  await waiting.promise;
  assert.equal((await settings()).running, 1);
  await settings({ action: "organize", id: steps[1], disabled: true, favorite: false, category: "" });
  assert.equal((await active).text, "Program cancelled");
  assert.equal((await settings()).running, 0);
  assert.deepEqual(await store.listFlows(), []);
});
