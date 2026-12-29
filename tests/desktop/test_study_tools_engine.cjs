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

test("the AI learns why a picture cannot be drawn, while a library run shows the output as it is", async t => {
  const picture = { title: "Loop", width: 300, height: 200, svg: '<line x1="0" y1="0" x2="9" y2="9"/>' };
  let output = { I: 2, picture };
  const { engine, set, run, dir } = await setup(t, { workspace: async () => JSON.stringify(output) });
  await set({ mode: "workspace" });
  assert.deepEqual(JSON.parse((await run()).text), output);
  output = { I: 2, picture: { ...picture, svg: "<b>1</b>" } };
  const told = JSON.parse((await run()).text);
  assert.equal(told.I, 2);
  assert.deepEqual(Object.keys(told.picture), ["problem"]);
  assert.match(told.picture.problem, /line 1/);
  const tool = await createStore(dir).save({ name: "Loop", language: "python", source: "print(1)" });
  const tried = await engine.settings({ action: "tryTool", id: tool.id, input: 1 });
  assert.deepEqual(JSON.parse(tried.text), output);
});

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

const examples = [{ input: null, expected: 42 }, { input: { n: 7 }, expected: 42 }];
const authored = { action: "verifyAndSave", language: "python", source: "print(42)", name: "Authored", cases: examples };

test("draft preview and single-use save are bound to the exact reviewed code, schema and examples", async t => {
  const { engine, calls, set } = await setup(t);
  await set({ mode: "full" });
  const draft = { ...authored, action: "verifyDraft", cases: [{ input: 6, expected: 42 }],
    inputSchema: { kind: "scalar", fields: [{ key: "", type: "number" }] } };
  const preview = await engine.settings(draft);
  assert.ok(preview.ticket);
  assert.equal(JSON.parse(preview.text).passed, 1);
  assert.deepEqual((await engine.settings()).tools, []);
  const save = patch => engine.settings({ ...draft, action: "saveDraft", ticket: preview.ticket, ...patch });
  for (const patch of [{ ticket: undefined }, { name: "New" }, { source: "print(7)" }, { language: "javascript" },
    { inputSchema: null }, { baseId: "a".repeat(64) }, { cases: [{ input: 100, expected: 42 }] }])
    assert.equal((await save(patch)).ok, false);
  const concurrent = await Promise.all([save(), save()]);
  assert.deepEqual(concurrent.map(r => r.ok), [true, false]);
  assert.equal((await save()).ok, false);
  assert.deepEqual(calls, ["workspace"]);
  assert.equal((await engine.settings()).tools.length, 1);
});

test("draft verification tickets expire on stop, policy change and timeout", async t => {
  const { engine, set } = await setup(t);
  await set();
  for (const invalidate of [() => engine.stop(), () => set({ mode: "full" }), () => {
    const now = Date.now();
    t.mock.method(Date, "now", () => now + 610000);
  }]) {
    const { ticket } = await engine.settings({ ...authored, action: "verifyDraft" });
    assert.ok(ticket);
    await invalidate();
    assert.equal((await engine.settings({ ...authored, action: "saveDraft", ticket })).ok, false);
  }
  assert.deepEqual((await engine.settings()).tools, []);
});

test("draft failure reports the failing index without granting a save or exposing exceptions", async t => {
  const { engine, set } = await setup(t, { workspace: async ({ input }) => {
    if (input) throw Error("PRIVATE");
    return "42";
  } });
  await set();
  const result = await engine.settings({ ...authored, action: "verifyDraft" });
  assert.equal(result.ok, false);
  assert.equal(result.ticket, undefined);
  assert.equal(JSON.parse(result.text).failedCase, 2);
  assert.doesNotMatch(result.text, /PRIVATE/);
});

test("a stale workspace button cannot run a saved tool on the host after a policy change", async t => {
  const { engine, set, calls, dir } = await setup(t);
  const { id } = await createStore(dir).save({ name: "Saved", language: "python", source: "print(42)" });
  await set({ mode: "full", approval: "auto" });
  const reply = await engine.settings({ action: "tryTool", id, expectedMode: "workspace" });
  assert.equal(reply.ok, false);
  assert.match(reply.text, /mode changed/);
  assert.deepEqual(calls, []);
});

test("live previews require the current offline auto-approval policy even with a stale renderer", async t => {
  const { set, engine, dir, calls } = await setup(t);
  const { id } = await createStore(dir).save({ name: "Preview", language: "python", source: "print(42)" });
  const preview = () => engine.settings({ action: "tryTool", id, live: true });
  await set({ approval: "auto" });
  assert.equal((await preview()).ok, true);
  await set();
  assert.equal((await preview()).ok, false);
  await set({ mode: "full", approval: "auto" });
  assert.equal((await preview()).ok, false);
  assert.deepEqual(calls, ["workspace"]);
});

test("the settings page tries saved tools only, under the same policy, approval and history", async t => {
  const requests = [], inputs = [];
  let accept = true;
  const { set, engine, dir } = await setup(t, {
    confirm: async request => { if (request.source) requests.push(request); return request.source ? accept : true; },
    workspace: async ({ source, input }) => { inputs.push([source, input]); return "42"; } });
  const saved = await createStore(dir).save({ name: "Saved", language: "python", source: "print(42)" });
  const attempt = patch => engine.settings({ action: "tryTool", id: saved.id, input: { n: 1 }, ...patch });
  assert.equal((await attempt()).blocked, true);
  await set();
  assert.deepEqual(await attempt({ source: "print('injected')", language: "javascript" }), { ok: true, text: "42" });
  assert.deepEqual(inputs, [["print(42)", { n: 1 }]]);
  assert.equal(requests[0].paper, undefined);
  accept = false;
  assert.deepEqual(await attempt(), { ok: false, text: "Permission declined", blocked: true });
  await set({ python: false });
  assert.equal((await attempt()).blocked, true);
  await assert.rejects(engine.settings({ action: "tryTool", source: "print(1)", language: "python" }), /Missing tool id/);
  assert.deepEqual(await attempt({ id: "a".repeat(64) }), { ok: false, text: "Tool not found" });
  assert.equal(inputs.length, 1);
  const { history } = await engine.settings();
  assert.deepEqual(history.map(row => row.status).sort(), ["denied", "success"]);
  // Leaving out the workbook is a right of the settings page, not of a request.
  assert.equal((await engine.execute({ action: "run", toolId: saved.id }, new AbortController().signal)).ok, false);
});

test("stopping cancels a try from the settings page", async t => {
  let started;
  const running = new Promise(resolve => { started = resolve; });
  const { set, engine, dir } = await setup(t, { workspace: ({ signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("cancelled")));
    started();
  }) });
  const saved = await createStore(dir).save({ name: "Saved", language: "python", source: "print(42)" });
  await set({ approval: "auto" });
  const result = engine.settings({ action: "tryTool", id: saved.id });
  await running;
  await engine.settings({ action: "stop" });
  assert.equal((await result).ok, false);
  const view = await engine.settings();
  assert.equal(view.running, 0);
  assert.equal(view.history[0].status, "cancelled");
});

test("verifyAndSave stores the exact source once every example passes and leaves no proof behind", async t => {
  const approvals = [];
  const { set, run, engine, calls } = await setup(t, { confirm: async r => { if (r.source) approvals.push(r); return true; } });
  assert.equal((await engine.settings(authored)).blocked, true);
  await set({ mode: "full" });
  const first = await engine.settings(authored);
  assert.equal(first.ok, true, first.text);
  const meta = JSON.parse(first.text);
  assert.deepEqual({ ...meta, id: "" }, { id: "", name: "Authored", language: "python", checks: 2, revision: 1 });
  assert.deepEqual(calls, ["workspace", "workspace"]);
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].caseCount, 2);
  assert.equal((await engine.settings({ action: "detail", id: meta.id })).source, authored.source);
  assert.equal((await run({ action: "save", name: "Stolen", requireVerified: true })).ok, false);
  const next = JSON.parse((await engine.settings({ ...authored, source: "print(6*7)", baseId: meta.id })).text);
  assert.equal(next.revision, 2);
  assert.equal(next.baseId, meta.id);
});

test("verifyAndSave saves nothing after a mismatch, a refusal or a stop, and refuses hopeless saves before running", async t => {
  let accept = true, during = () => {};
  const { set, engine, calls } = await setup(t, { confirm: async r => r.source ? accept : true,
    workspace: async () => { calls.push("workspace"); await during(); return "42"; } });
  await set();
  const wrong = await engine.settings({ ...authored, cases: [examples[0], { input: "private", expected: "SECRET" }] });
  assert.equal(wrong.ok, false);
  assert.equal(JSON.parse(wrong.text).failedCase, 2);
  assert.doesNotMatch(wrong.text, /SECRET|private/);
  calls.length = 0;
  for (const patch of [{ name: " " }, { name: undefined }, { baseId: "a".repeat(64) }, { source: "" }, { language: "ruby" },
    { cases: [] }, { cases: undefined }, { cases: Array(6).fill(examples[0]) }]) {
    const result = await engine.settings({ ...authored, ...patch });
    assert.equal(result.ok, false);
    assert.ok(result.text);
  }
  accept = false;
  assert.equal((await engine.settings(authored)).blocked, true);
  assert.deepEqual(calls, []);
  accept = true;
  during = () => engine.stop();
  assert.equal((await engine.settings(authored)).ok, false);
  assert.deepEqual((await engine.settings()).tools, []);
});

test("a disabled tool is hidden from the agent and cannot run anywhere until enabled again", async t => {
  const { store, saved, readList, callList, engine } = await listSetup(t, [
    { name: "Area", source: "print(42)", language: "python", checks: 2 },
    { name: "Area two", source: "print(43)", language: "python" },
  ]);
  const organize = patch => engine.settings({ action: "organize", id: saved[0].id, favorite: true, category: "넓이", disabled: true, ...patch });
  const view = await organize();
  assert.deepEqual(view.tools[0], { ...saved[0], favorite: true, category: "넓이", disabled: true });
  assert.equal(view.canUndoRemove, false);
  assert.equal(view.running, 0);
  assert.deepEqual((await readList()).tools, [saved[1]]);
  assert.deepEqual(JSON.parse((await callList({ action: "suggest", task: "Area" })).text).tools, [saved[1]]);
  for (const patch of [{ action: "run" }, { action: "verify", cases: examples }])
    assert.deepEqual(await callList({ ...patch, toolId: saved[0].id }), { ok: false, text: "This tool is disabled in settings" });
  assert.match((await engine.settings({ action: "tryTool", id: saved[0].id })).text, /disabled/);
  const detail = await engine.settings({ action: "detail", id: saved[0].id });
  assert.deepEqual(detail, { ...saved[0], source: "print(42)", favorite: true, category: "넓이", disabled: true });
  await assert.rejects(engine.settings({ action: "detail", id: "missing" }), /not found/);
  await assert.rejects(organize({ category: 3 }), /category/);
  await organize({ disabled: false });
  // The agent sees the tool again, still without the user's own arrangement.
  assert.deepEqual((await readList()).tools, saved);
  assert.deepEqual(await store.list(), saved);
});

test("disabling a tool stops its run but not others", async t => {
  let started, n = 0;
  const both = new Promise(resolve => { started = resolve; });
  const { set, engine, dir, run } = await setup(t, { workspace: ({ signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("cancelled")));
    if (++n === 2) started();
  }) });
  const saved = await createStore(dir).save({ name: "Saved", language: "python", source: "print(1)" });
  await set({ approval: "auto" });
  const mine = engine.settings({ action: "tryTool", id: saved.id }), other = run();
  await both;
  const arrange = disabled => engine.settings({ action: "organize", id: saved.id, favorite: false, category: "", disabled });
  assert.equal((await arrange(false)).running, 2);
  await arrange(true);
  assert.equal((await mine).ok, false);
  assert.equal((await engine.settings()).running, 1);
  engine.stop();
  assert.equal((await other).ok, false);
});

test("a removal is undone through settings", async t => {
  const { saved, engine } = await listSetup(t, [{ name: "Area", source: "print(42)", language: "python" }]);
  const gone = await engine.settings({ action: "remove", id: saved[0].id });
  assert.deepEqual([gone.tools, gone.canUndoRemove], [[], true]);
  const back = await engine.settings({ action: "undoRemove" });
  assert.deepEqual([back.tools, back.canUndoRemove], [saved, false]);
  await assert.rejects(engine.settings({ action: "undoRemove" }), /No removed tool/);
});

test("the approval dialog for a settings run names no workbook", async t => {
  const { dir } = await setup(t);
  await fs.mkdir(path.join(dir, "study-tools"));
  const store = createStore(path.join(dir, "study-tools"));
  await store.setPolicy(policy);
  const saved = await store.save({ name: "Saved", language: "python", source: "print(42)" });
  let handle;
  const shown = [];
  registerStudyTools({ app: { getPath: () => dir, getLocale: () => "ko" }, trustedWindow: () => {},
    ipcMain: { handle: (_, fn) => { handle = fn; } }, getWindow: () => ({ isDestroyed: () => false }),
    dialog: { showMessageBox: async (_, options) => { shown.push(options.detail); return { response: 0 }; } } });
  const { shellUrl } = require("../../electron/desktop-tabs.cjs");
  const event = { senderFrame: { url: shellUrl("http://127.0.0.1:1234", "/read/other") } };
  const result = await handle(event, { action: "tryTool", id: saved.id, input: 3 });
  assert.deepEqual(result, { ok: false, text: "Permission declined", blocked: true });
  assert.match(shown[0], /python\n\nprint\(42\)/);
  assert.doesNotMatch(shown[0], /undefined|문제집/);
});

const formCases = [{ input: { word: "PRIVATE-A", n: 1234567 }, expected: 42 }, { input: { word: "PRIVATE-B", n: 7654321 }, expected: 42 }];
const inferredForm = { kind: "object", fields: [{ key: "word", type: "string" }, { key: "n", type: "number" }] };
const detailOf = async (engine, result) => engine.settings({ action: "detail", id: JSON.parse(result.text).id });

test("checked saves keep the form shared by the examples, never the examples", async t => {
  const { run, set, engine, dir } = await setup(t);
  await set({ approval: "auto" });
  await run({ action: "verify", cases: formCases });
  const agent = await run(checkedSave);
  assert.doesNotMatch(agent.text, /inputSchema/);
  assert.deepEqual((await detailOf(engine, agent)).inputSchema, inferredForm);
  const own = await engine.settings({ ...authored, source: "print(6*7)", cases: formCases });
  assert.deepEqual((await detailOf(engine, own)).inputSchema, inferredForm);
  assert.doesNotMatch(await fs.readFile(path.join(dir, "study-tools.json"), "utf8"), /PRIVATE|1234567|7654321/);
  const listed = await run({ action: "list", language: undefined, source: undefined });
  assert.doesNotMatch(JSON.stringify([await engine.settings(), listed]), /inputSchema/);

  // Mixed shapes and ordinary runs leave the plain JSON input.
  const mixed = await engine.settings({ ...authored, source: "print(42) # mixed" });
  assert.equal(mixed.ok, true, mixed.text);
  assert.equal(Object.hasOwn(await detailOf(engine, mixed), "inputSchema"), false);
  await run({ source: "print(42) # run", input: { n: 1 } });
  const plain = await run({ action: "save", name: "Plain", source: "print(42) # run" });
  assert.equal(Object.hasOwn(await detailOf(engine, plain), "inputSchema"), false);
});

test("an authored form must be valid and fit every example before anything runs", async t => {
  const { set, engine, calls } = await setup(t);
  await set({ approval: "auto" });
  const inputSchema = { kind: "object", fields: [{ key: "n", type: "number", label: "개수", min: 0, max: 10 }] };
  const save = patch => engine.settings({ ...authored, cases: [{ input: { n: 1 }, expected: 42 }, { input: { n: 2 }, expected: 42 }],
    inputSchema, ...patch });
  const misfit = await save({ cases: [{ input: { n: 1 }, expected: 42 }, { input: { n: 99 }, expected: 42 }] });
  assert.deepEqual(misfit, { ok: false, text: "Example 2 does not fit the input form" });
  for (const patch of [{ inputSchema: {} }, { inputSchema: "x" }, { cases: undefined }]) assert.equal((await save(patch)).ok, false);
  assert.deepEqual(calls, []);
  assert.deepEqual((await engine.settings()).tools, []);
  const saved = await save();
  assert.equal(saved.ok, true, saved.text);
  assert.deepEqual((await detailOf(engine, saved)).inputSchema, inputSchema);
  // null asks for the inferred form, and a tool keeps the form it already has.
  const inferred = await save({ source: "print(6*7)", inputSchema: null });
  assert.deepEqual((await detailOf(engine, inferred)).inputSchema, { kind: "object", fields: [{ key: "n", type: "number" }] });
  assert.deepEqual((await detailOf(engine, await save({ inputSchema: null }))).inputSchema, inputSchema);
});

test("setInputSchema edits any saved tool and never limits what it can run", async t => {
  const inputs = [];
  const { set, engine, dir, run } = await setup(t, { workspace: async ({ input }) => { inputs.push(input); return "42"; } });
  const saved = await createStore(dir).save({ name: "Old", language: "python", source: "print(42)" });
  const edit = inputSchema => engine.settings({ action: "setInputSchema", id: saved.id, inputSchema });
  assert.deepEqual(await edit(inferredForm), { ...saved, source: "print(42)", inputSchema: inferredForm });
  await assert.rejects(edit(undefined), /schema/);
  await assert.rejects(edit({ kind: "object" }), /schema/);
  await set({ approval: "auto" });
  assert.equal((await engine.settings({ action: "tryTool", id: saved.id, input: [1, { deep: null }] })).ok, true);
  assert.equal((await run({ toolId: saved.id, source: undefined, language: undefined, input: "anything" })).ok, true);
  assert.deepEqual(inputs, [[1, { deep: null }], "anything"]);
  assert.deepEqual(await edit(null), { ...saved, source: "print(42)" });
});

test("full access without the language runs in the workspace and says so", async t => {
  let ready = false;
  const { calls, engine, set, run } = await setup(t, { installed: async language => { assert.equal(language, "python"); return ready; } });
  await set({ mode: "full", approval: "auto" });
  assert.deepEqual(await run({}), { ok: true, text: "42", offline: "python" });
  assert.deepEqual(calls, ["workspace"]);
  assert.equal((await engine.settings({ action: "get" })).history.at(-1).mode, "workspace");
  ready = true;
  assert.deepEqual(await run({}), { ok: true, text: "host" });
  assert.deepEqual(calls, ["workspace", "host"]);
});

test("a failed fallback explains where the program ran", async t => {
  const { set, run } = await setup(t, { installed: async () => false, workspace: async () => { throw new Error("no file"); } });
  await set({ mode: "full", approval: "auto" });
  const result = await run({});
  assert.equal(result.ok, false);
  assert.match(result.text, /^no file\nPython was not found on this computer, so this ran in the offline workspace\.$/);
});

const circuitForm = { kind: "object", fields: [{ key: "circuit", type: "string", label: "name from to value; ..." }] };
test("suggest and list tell the AI what a tool takes", async t => {
  const { saved, callList, readList } = await listSetup(t, [
    { name: "Circuit", source: "print(1)", language: "python", checks: 1, inputSchema: circuitForm },
    { name: "Circuit plain", source: "print(2)", language: "python", checks: 1 },
  ]);
  const { tools } = JSON.parse((await callList({ action: "suggest", task: "Circuit" })).text);
  assert.deepEqual(tools.find(tool => tool.id === saved[0].id).inputs, circuitForm.fields);
  assert.equal("inputs" in tools.find(tool => tool.id === saved[1].id), false);
  assert.deepEqual((await readList({ query: saved[0].id })).tools[0].inputs, circuitForm.fields);
});

test("a long list drops whole forms instead of growing past the reply limit", async t => {
  const fields = Array.from({ length: 24 }, (_, i) => ({ key: "k" + i, type: "string", label: "가".repeat(60) }));
  const { readList } = await listSetup(t, Array.from({ length: 25 }, (_, i) => ({ name: "Tool " + i, source: `print(${i})`,
    language: "python", checks: 1, inputSchema: { kind: "object", fields } })));
  const { text, tools } = await readList({ limit: 25 });
  assert.ok(text.length < 20000, String(text.length));
  assert.ok(tools.some(tool => tool.inputs?.length === 24) && tools.some(tool => !tool.inputs));
});

test("a saved tool that crashes on a wrong input explains its form, only to the AI", async t => {
  const { engine, set, run } = await setup(t, { workspace: async ({ input }) => {
    if (!input?.circuit) throw new Error("KeyError: 'circuit'");
    return "1";
  } });
  await set({ approval: "auto" });
  const saved = JSON.parse((await engine.settings({ action: "verifyAndSave", name: "Circuit", language: "python", source: "print(1)",
    cases: [{ input: { circuit: "R1 a 0 1" }, expected: 1 }] })).text);
  const asked = { source: undefined, language: undefined, toolId: saved.id };
  const failed = await run({ ...asked, action: "verify", cases: [{ input: { secret: "x" }, expected: 1 }] });
  assert.equal(failed.crashed, true);
  assert.match(failed.text, /^Program failed while checking an example\nThe input does not fit this tool\. It takes: \[\{"key":"circuit"/);
  assert.equal(failed.text.includes("secret"), false);
  const ran = await run({ ...asked, input: { L1: 20 } });
  assert.match(ran.text, /KeyError: 'circuit'\nThe input does not fit/);
  assert.equal("crashed" in ran, false);
  assert.equal((await run({ ...asked, input: { circuit: "R1 a 0 1" } })).ok, true);
  assert.equal((await engine.settings({ action: "tryTool", id: saved.id, input: {}, expectedMode: "workspace" })).text, "KeyError: 'circuit'");
});
