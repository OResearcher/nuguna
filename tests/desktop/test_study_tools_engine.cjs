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

async function listSetup(t, tools = [], policyPatch = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createStore(dir);
  await store.setPolicy({ ...policy, ...policyPatch });
  const saved = [];
  for (const tool of tools) saved.push(await store.save(tool));
  const engine = createEngine({ store,
    confirm: async () => { throw new Error("list must not ask for approval"); },
    host: async () => { throw new Error("list must not execute on the host"); },
    workspace: async () => { throw new Error("list must not execute in the workspace"); } });
  const callList = (patch = {}) => engine.execute({ action: "list", session: "s1", paper: "p", ...patch },
    new AbortController().signal);
  const readList = async (patch = {}) => {
    const result = await callList(patch);
    assert.equal(result.ok, true, result.text);
    return { text: result.text, ...JSON.parse(result.text) };
  };
  return { engine, store, saved, callList, readList };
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

const verify = { action: "verify", cases: [{ input: null, expected: 42 }, { input: { n: 7 }, expected: 42 }] };
const checkedSave = { action: "save", name: "Checked", requireVerified: true };

test("verification is workspace-only, approves the batch and binds the proof to one source and session", async t => {
  const requests = [];
  const { run, set, calls, engine } = await setup(t, { confirm: async request => {
    if (request.source) requests.push(request);
    return true;
  } });
  await set({ mode: "full" });
  assert.deepEqual(JSON.parse((await run(verify)).text), { passed: 2, total: 2, failedCase: null, reason: "" });
  assert.deepEqual(calls, ["workspace", "workspace"]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].policy.mode, "workspace");
  assert.equal(requests[0].caseCount, 2);
  assert.deepEqual(requests[0].input, [null, { n: 7 }]);
  for (const patch of [{ paper: "other" }, { session: "other" }, { source: "print(43)" }, { language: "javascript" }])
    assert.equal((await run({ ...checkedSave, ...patch })).ok, false);
  assert.equal((await run()).text, "host");
  const saved = JSON.parse((await run(checkedSave)).text);
  assert.equal(saved.checks, 2);
  assert.equal(saved.revision, 1);
  assert.equal((await run(checkedSave)).ok, false);
  const byId = { ...verify, source: undefined, language: undefined, toolId: saved.id };
  assert.equal((await run(byId)).ok, true);
  assert.equal((await run(checkedSave)).ok, false);
  const view = await engine.settings();
  assert.ok(view.history.some(row => row.mode === "workspace" && row.status === "verified"));
  assert.equal(view.mode, "full");
});

test("mismatch stops the batch, invalidates an earlier proof and never leaks case values", async t => {
  const { run, set, calls, engine } = await setup(t);
  await set();
  await run(verify);
  const cases = [verify.cases[0], { input: "private", expected: "SECRET" }, verify.cases[1]];
  const report = JSON.parse((await run({ action: "verify", cases })).text);
  assert.equal(report.failedCase, 2);
  assert.equal(report.passed, 1);
  assert.equal(report.total, 3);
  assert.equal(calls.length, 4);
  assert.equal((await run(checkedSave)).ok, false);
  await run();
  assert.equal((await run(checkedSave)).ok, false);
  assert.equal((await run({ action: "save", name: "Revision", baseId: "a".repeat(64) })).ok, false);
  const view = await engine.settings();
  assert.ok(view.history.some(row => row.status === "mismatch"));
  assert.doesNotMatch(JSON.stringify([view, report]), /SECRET|private|print/);
});

test("verification enforces policy, cancellation between examples, and strict arguments", async t => {
  const { run, set, engine, calls } = await setup(t, { confirm: async r => !r.source });
  assert.equal((await run(verify)).ok, false);
  await set();
  const denied = await run(verify);
  assert.match(denied.text, /declined/);
  assert.equal(denied.blocked, true);
  await set({ approval: "auto", python: false });
  assert.equal((await run(verify)).ok, false);
  await set({ approval: "auto" });
  for (const patch of [{ input: null }, { output: "series" }, { cases: [] }, { toolId: "x" }, { requireVerified: true }])
    assert.equal((await run({ ...verify, ...patch })).ok, false);
  assert.deepEqual(calls, []);
  let polls = 0;
  const expired = await engine.execute({ ...work, ...verify }, new AbortController().signal, async () => ++polls < 2);
  assert.equal(expired.ok, false);
  assert.deepEqual(calls, ["workspace"]);
  assert.equal((await run(checkedSave)).ok, false);
  await run(verify);
  engine.stop();
  assert.equal((await run(checkedSave)).ok, false);
});

test("one proof cannot authorize two concurrent saves, and workspace exceptions stay private", async t => {
  const { run, set, engine } = await setup(t, { workspace: async ({ input }) => {
    if (typeof input === "string") throw new Error(input);
    return "42";
  } });
  await set();
  const failed = await run({ action: "verify", cases: [{ input: "SECRET", expected: 42 }] });
  assert.equal(failed.ok, false);
  assert.doesNotMatch(failed.text, /SECRET/);
  await run(verify);
  let release, enter;
  const saving = new Promise(resolve => { enter = resolve; });
  const first = engine.execute({ ...work, ...checkedSave }, new AbortController().signal, () =>
    new Promise(resolve => { release = resolve; enter(); }));
  await saving;
  assert.match((await run(checkedSave)).text, /in progress/);
  release(true);
  assert.equal((await first).ok, true);
  assert.equal((await run(checkedSave)).ok, false);
});

test("suggest ranks only allowed metadata without approval, execution or recording", async t => {
  const { saved, store, callList } = await listSetup(t, [
    { name: "Area", source: "print(42)", language: "python", checks: 2 },
    { name: "Area JS", source: "console.log(42)", language: "javascript" },
  ], { javascript: false });
  const suggest = patch => callList({ action: "suggest", task: "Area", ...patch });
  const response = JSON.parse((await suggest()).text);
  assert.deepEqual(response.tools, [saved[0]]);
  assert.equal(response.mode, "workspace");
  assert.equal(response.javascript, false);
  for (const patch of [{ task: null }, { task: " " }, { task: "가".repeat(161) }, { query: "x" },
    { limit: 1 }, { source: "code" }, { toolId: saved[0].id }, { cases: [] }]) {
    assert.equal((await suggest(patch)).ok, false);
  }
  await store.setPolicy({ ...policy, mode: "off" });
  assert.deepEqual(JSON.parse((await suggest()).text).tools, []);
  assert.deepEqual(await store.history(), []);
});

test("list search matches trimmed name and id prefixes and language case-insensitively", async t => {
  const { saved, callList, readList } = await listSetup(t, [
    { name: "Area circle", language: "python", source: "print(1)" },
    { name: "area triangle", language: "python", source: "print(2)" },
    { name: "Perimeter", language: "javascript", source: "console.log(3)" },
    { name: "Area square", language: "javascript", source: "console.log(4)" },
    { name: "Other", language: "python", source: "print(5)" },
  ]);
  const plain = await callList();
  assert.equal(plain.ok, true, plain.text);
  const all = JSON.parse(plain.text);
  assert.deepEqual(Object.keys(all),
    ["mode", "approval", "python", "javascript", "tools", "total", "offset", "nextOffset"]);
  assert.deepEqual({ mode: all.mode, approval: all.approval, python: all.python, javascript: all.javascript },
    { mode: "workspace", approval: "always", python: true, javascript: true });
  assert.deepEqual(all.tools.map(tool => tool.name), ["Area circle", "area triangle", "Perimeter", "Area square", "Other"]);
  assert.equal(all.total, 5);
  assert.equal(all.offset, 0);
  assert.equal(all.nextOffset, null);

  let found = await readList({ query: "  AREA  " });
  assert.deepEqual(found.tools.map(tool => tool.name), ["Area circle", "area triangle", "Area square"]);
  assert.equal(found.total, 3);
  found = await readList({ query: "rea" });
  assert.deepEqual(found.tools, []);
  assert.equal(found.total, 0);
  found = await readList({ query: saved[0].id.slice(0, 12).toUpperCase() });
  assert.deepEqual(found.tools.map(tool => tool.id), [saved[0].id]);
  assert.equal(found.total, 1);
  found = await readList({ query: "PyThOn" });
  assert.deepEqual(found.tools.map(tool => tool.name), ["Area circle", "area triangle", "Other"]);
  assert.equal(found.total, 3);
  found = await readList({ query: "JAVAscript" });
  assert.deepEqual(found.tools.map(tool => tool.name), ["Perimeter", "Area square"]);
  assert.equal(found.total, 2);
  found = await readList({ query: "   " });
  assert.equal(found.total, 5);
  found = await readList({ query: "missing" });
  assert.deepEqual(found.tools, []);
  assert.equal(found.total, 0);
});

test("list defaults to 20 items, pages by 25 at most, and keeps 200 tools below the 20k output limit", async t => {
  const tool = (i) => {
    const language = i % 2 ? "javascript" : "python";
    const name = `${String(i).padStart(4, "0")}${'"\\'.repeat(38)}`;
    return { name, language, source: `${language === "python" ? "print" : "console.log"}(${i})` };
  };
  const { readList } = await listSetup(t, Array.from({ length: 200 }, (_, i) => tool(i)));
  const first = await readList();
  assert.equal(first.total, 200);
  assert.equal(first.offset, 0);
  assert.equal(first.tools.length, 20);
  assert.equal(first.nextOffset, 20);
  assert.ok(first.text.length < 20_000, `default list JSON is ${first.text.length} characters`);
  assert.ok(first.tools.every(entry => entry.name.length === 80));

  const seen = new Set();
  let offset = 0, pages = 0, last = null;
  while (offset !== null) {
    const page = await readList({ offset, limit: 25 });
    assert.equal(page.total, 200);
    assert.equal(page.offset, offset);
    assert.ok(page.tools.length <= 25);
    assert.ok(page.text.length < 20_000, `page ${pages + 1} JSON is ${page.text.length} characters`);
    for (const entry of page.tools) {
      assert.equal(seen.has(entry.id), false);
      seen.add(entry.id);
      assert.equal(entry.name.length, 80);
    }
    pages += 1;
    offset = page.nextOffset;
    last = page;
  }
  assert.equal(pages, 8);
  assert.equal(seen.size, 200);
  assert.equal(last.tools.length, 25);
  assert.equal(last.nextOffset, null);

  const tail = await readList({ offset: 195, limit: 25 });
  assert.equal(tail.tools.length, 5);
  assert.equal(tail.total, 200);
  assert.equal(tail.offset, 195);
  assert.equal(tail.nextOffset, null);
  const beyond = await readList({ offset: 500, limit: 25 });
  assert.deepEqual(beyond.tools, []);
  assert.equal(beyond.total, 200);
  assert.equal(beyond.offset, 500);
  assert.equal(beyond.nextOffset, null);
});

test("list validates query, offset and limit", async t => {
  const { callList } = await listSetup(t);
  const bad = [
    { query: null }, { query: 1 }, { query: ["x"] }, { query: "x".repeat(81) },
    { query: " " + "x".repeat(81) },
    { offset: null }, { offset: -1 }, { offset: 1.5 }, { offset: "0" }, { offset: true },
    { limit: null }, { limit: 0 }, { limit: 26 }, { limit: 1.5 }, { limit: "20" }, { limit: false },
  ];
  for (const patch of bad) {
    const result = await callList(patch);
    assert.equal(result.ok, false, JSON.stringify(patch));
    assert.match(result.text, /query|offset|limit/);
  }
  const accepted = [
    { query: "  " + "x".repeat(80) + "  " }, { query: "" },
    { offset: 0 }, { offset: 10 ** 9 }, { limit: 1 }, { limit: 25 },
  ];
  for (const patch of accepted) {
    const result = await callList(patch);
    assert.equal(result.ok, true, `${JSON.stringify(patch)}: ${result.text}`);
  }
});

test("list search, totals and pages preserve permission filtering", async t => {
  const { store, readList } = await listSetup(t, [
    { name: "Python one", language: "python", source: "print(1)" },
    { name: "Python two", language: "python", source: "print(2)" },
    { name: "Script one", language: "javascript", source: "console.log(1)" },
    { name: "Script two", language: "javascript", source: "console.log(2)" },
    { name: "Script three", language: "javascript", source: "console.log(3)" },
  ]);
  await store.setPolicy({ ...policy, python: false });
  let found = await readList({ limit: 2 });
  assert.deepEqual(found.tools.map(tool => tool.name), ["Script one", "Script two"]);
  assert.equal(found.total, 3);
  assert.equal(found.nextOffset, 2);
  found = await readList({ offset: 2, limit: 2 });
  assert.deepEqual(found.tools.map(tool => tool.name), ["Script three"]);
  assert.equal(found.total, 3);
  assert.equal(found.nextOffset, null);
  found = await readList({ query: "python" });
  assert.deepEqual(found.tools, []);
  assert.equal(found.total, 0);
  found = await readList({ query: "script" });
  assert.deepEqual(found.tools.map(tool => tool.name), ["Script one", "Script two", "Script three"]);
  assert.equal(found.total, 3);
  await store.setPolicy({ ...policy, mode: "off" });
  found = await readList({ query: "script" });
  assert.deepEqual(found.tools, []);
  assert.equal(found.total, 0);
  assert.equal(found.mode, "off");
  await store.setPolicy({ ...policy, python: true, javascript: false });
  found = await readList({ query: "script" });
  assert.equal(found.total, 0);
  found = await readList({ query: "python" });
  assert.equal(found.total, 2);
});

test("list-only fields are rejected for run and save", async t => {
  const { run, set, calls, engine } = await setup(t);
  await set();
  for (const [field, value] of [["query", "x"], ["offset", 0], ["limit", 5]]) {
    const runResult = await run({ [field]: value });
    assert.equal(runResult.ok, false);
    assert.match(runResult.text, new RegExp(`${field}.*list`));
    const saveResult = await run({ action: "save", name: "x", [field]: value });
    assert.equal(saveResult.ok, false);
    assert.match(saveResult.text, new RegExp(`${field}.*list`));
  }
  assert.deepEqual(calls, []);
  const view = await engine.settings();
  assert.deepEqual(view.tools, []);
  assert.deepEqual(view.history, []);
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
