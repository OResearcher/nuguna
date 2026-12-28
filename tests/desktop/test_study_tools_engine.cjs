"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../../electron/study-tools/store.cjs");
const { createEngine } = require("../../electron/study-tools/engine.cjs");
const { registerStudyTools } = require("../../electron/study-tools/index.cjs");

const policy = { mode: "workspace", approval: "always", python: true, javascript: true };
const work = { action: "run", session: "s1", paper: "p", language: "python", source: "print(42)" };
async function setup(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createStore(dir), calls = [];
  const engine = createEngine({ store, confirm: async () => true, host: async () => { calls.push("host"); return "host"; },
    workspace: async () => { calls.push("workspace"); return "42"; }, ...options });
  const run = (patch, signal = new AbortController().signal) => engine.execute({ ...work, ...patch }, signal);
  const set = (patch) => engine.settings({ action: "set", policy: { ...policy, ...patch } });
  return { calls, engine, set, run, dir };
}

test("off, denied escalation, language and execution approval are independent", async t => {
  let accept = false;
  const { run, set, calls } = await setup(t, { confirm: async () => accept });
  assert.equal((await set({ mode: "full" })).mode, "off");
  assert.equal((await run()).ok, false);
  accept = true;
  await set({ python: false });
  assert.equal((await run()).ok, false);
  await set();
  assert.equal((await run({ source: "print(1)\0print(2)" })).ok, false);
  accept = false;
  assert.equal((await run()).ok, false);
  assert.equal((await set({ approval: "auto" })).approval, "always");
  assert.deepEqual(calls, []);
  accept = true;
  await set({ mode: "full" });
  assert.deepEqual(await run(), { ok: true, text: "host" });
  assert.deepEqual(calls, ["host"]);
  await assert.rejects(set({ mode: "unknown" }), /Invalid/);
});

test("saving requires the exact successful program and authoring session", async t => {
  const { run, set, calls, engine } = await setup(t);
  const save = { action: "save", name: "factorial" };
  await set();
  assert.equal((await run(save)).ok, false);
  assert.deepEqual(await run(), { ok: true, text: "42" });
  assert.equal((await run({ ...save, session: "other" })).ok, false);
  assert.equal((await run({ ...save, source: "print(10)" })).ok, false);
  const meta = JSON.parse((await run(save)).text);
  assert.equal(meta.source, undefined);
  const reuse = { toolId: meta.id, source: undefined, language: undefined };
  assert.equal((await run(reuse)).ok, true);
  await set({ python: false });
  assert.equal((await run(reuse)).ok, false);
  const view = await engine.settings({ action: "remove", id: meta.id });
  assert.equal(view.tools.length, 0);
  assert.equal(JSON.stringify(view.history).includes("print"), false);
  assert.deepEqual(calls, ["workspace", "workspace"]);
});

test("stop cancels active work and invalidates approvals still pending", async t => {
  let approve, entered;
  const waiting = new Promise(resolve => { entered = resolve; });
  const { run, set, engine, calls } = await setup(t, {
    confirm: async ({ source }) => !source || new Promise(resolve => { approve = resolve; entered(); })
  });
  await set();
  const result = run();
  await waiting;
  assert.equal((await engine.settings()).running, 1);
  engine.stop();
  approve(true);
  assert.equal((await result).ok, false);
  assert.deepEqual(calls, []);
});

test("bounded parallelism, cancellation, stale requests and setting changes", async t => {
  let started;
  const both = new Promise(resolve => { started = resolve; });
  let n = 0;
  const { run, set, engine } = await setup(t, { workspace: ({ signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("cancelled")));
    if (++n === 2) started();
  }) });
  await set({ approval: "auto" });
  assert.equal((await engine.execute(work, new AbortController().signal, async () => false)).ok, false);
  const job = new AbortController();
  const a = run({}, job.signal), b = run();
  await both;
  await engine.settings({ action: "remove", id: "another-tool" });
  assert.equal((await engine.settings()).running, 2);
  assert.match((await run()).text, /capacity/);
  job.abort();
  await set({ mode: "off" });
  assert.equal((await a).ok, false);
  assert.equal((await b).ok, false);
  assert.equal((await engine.settings()).running, 0);
});

test("the desktop bridge never accepts execution requests or untrusted frames", async t => {
  const { dir } = await setup(t);
  let handle;
  registerStudyTools({ app: { getPath: () => dir }, ipcMain: { handle: (_, fn) => { handle = fn; } },
    trustedWindow: event => { if (!event.trusted) throw Error("untrusted"); }, getWindow: () => null });
  await assert.rejects(handle({}, work), /untrusted/);
  const { shellUrl } = require("../../electron/desktop-tabs.cjs");
  const event = { trusted: true, senderFrame: { url: shellUrl("http://127.0.0.1:1234", "/read/other") } };
  assert.equal((await handle(event, { action: "get" })).mode, "off");
  await assert.rejects(handle(event, work), /Unknown/);
  event.senderFrame.url = "http://127.0.0.1:1234/";
  await assert.rejects(handle(event, { action: "get" }), /desktop shell/);
});
