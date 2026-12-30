"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../../electron/study-tools/store.cjs");
const { createEngine } = require("../../electron/study-tools/engine.cjs");
const { recommendTools } = require("../../electron/study-tools/recommend.cjs");
const { countInputs } = require("../../electron/study-tools/learning.cjs");

const policy = { mode: "workspace", approval: "auto", python: true, javascript: true };
const source = "print(inputData['n'] * 2)";
const skill = { purpose: "Double a measured length", method: "Multiply the length by two", caution: "Only for finite numbers" };
const cases = [{ input: { n: 1234567 }, expected: 2469134 }, { input: { n: 7654321 }, expected: 15308642 }];
const work = { session: "s1", paper: "paper-secret", language: "python", source };

// Adds the agreed learning API to a store that does not have it yet.
function withLearning(store) {
  if (store.learn) return store;
  const skills = new Map();
  let learning = false;
  const add = tool => tool && skills.has(tool.id) ? { ...tool, skill: skills.get(tool.id) } : tool;
  return { ...store,
    async setLearning(value) { await store.getPolicy(); learning = value; },
    async learn({ skill, ...tool }) {
      const saved = await store.save(tool);
      skills.set(saved.id, skill);
      return saved;
    },
    async snapshot(options) {
      const view = await store.snapshot(options);
      return { ...view, tools: view.tools.map(add), ...(learning ? { learning: true } : {}) };
    },
    async get(id) { return add(await store.get(id)); } };
}

async function setup(t, { on = true, workspace, ...options } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-learning-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const base = withLearning(createStore(dir)), learned = [], runs = [], asked = [];
  await base.setPolicy(policy);
  const store = { ...base, learn(input) { learned.push(input); return base.learn(input); } };
  const adapter = workspace ?? (async ({ input }) => JSON.stringify(input.n * 2));
  const engine = createEngine({ store, host: async () => { throw new Error("never on the host"); },
    workspace: request => { runs.push(request.input); return adapter(request); },
    confirm: async request => { asked.push(request); return true; }, ...options });
  const { settings } = engine;
  const call = (patch, pending) => engine.execute({ ...work, ...patch }, new AbortController().signal, pending);
  const read = async patch => {
    const answer = await engine.execute({ session: "s1", paper: "p", ...patch }, new AbortController().signal);
    assert.equal(answer.ok, true, answer.text);
    return JSON.parse(answer.text);
  };
  const turn = enabled => settings({ action: "setLearning", enabled });
  const verify = patch => call({ action: "verify", cases, ...patch });
  const learn = (patch, pending) => call({ action: "learn", name: "Double", skill, ...patch }, pending);
  const teach = async patch => {
    assert.equal((await verify(patch?.source ? { source: patch.source } : {})).ok, true);
    const answer = await learn(patch);
    assert.equal(answer.ok, true, answer.text);
    return JSON.parse(answer.text);
  };
  const suggest = (task = "double length") => read({ action: "suggest", task });
  if (on) await turn(true);
  return { engine, store, settings, call, read, turn, verify, learn, teach, suggest, learned, runs, asked };
}

const refused = async (promise, reason) => {
  const answer = await promise;
  assert.equal(answer.ok, false);
  assert.match(answer.text, reason);
  return answer;
};

test("learning is off by default, adds no keys and is not a refusal of programs", async t => {
  const { settings, verify, learn, read, suggest, learned } = await setup(t, { on: false });
  const keys = ["approval", "canUndoRemove", "history", "javascript", "mode", "python", "running", "tools"];
  assert.deepEqual(Object.keys(await settings()).sort(), keys);
  await verify();
  assert.equal((await refused(learn(), /Learning is off/)).blocked, undefined);
  assert.deepEqual(learned, []);
  assert.deepEqual(Object.keys(await suggest()).sort(), ["approval", "javascript", "mode", "python", "tools"]);
  assert.deepEqual(Object.keys(await read({ action: "list" })).sort(),
    ["approval", "javascript", "mode", "nextOffset", "offset", "python", "tools", "total"]);
});

test("only the settings page turns learning on, with a real boolean", async t => {
  const { settings, call, turn } = await setup(t, { on: false });
  for (const enabled of [undefined, null, 1, "true", {}]) await assert.rejects(turn(enabled), /boolean/);
  for (const action of ["setLearning", "set"]) await refused(call({ action, enabled: true, policy }), /Invalid action/);
  await assert.rejects(settings({ action: "learn", ...work, name: "Double", skill }), /Unknown settings operation/);
  assert.equal("learning" in await settings(), false);
  const on = await turn(true);
  assert.equal(on.learning, true);
  assert.equal(on.running, 0);
  assert.deepEqual(on, await settings());
  assert.equal("learning" in await turn(false), false);
});

test("a checked source is learned once, without running, asking or keeping what it was checked with", async t => {
  const { store, verify, learn, learned, runs, asked } = await setup(t);
  await store.setPolicy({ ...policy, approval: "always" });
  await verify();
  assert.deepEqual([runs.length, asked.length], [2, 1]);
  const answer = await learn({ skill: { ...skill, purpose: "  " + skill.purpose + " " } });
  assert.equal(answer.ok, true, answer.text);
  const meta = JSON.parse(answer.text);
  assert.deepEqual([meta.name, meta.language, meta.checks, meta.revision, meta.source], ["Double", "python", 2, 1, undefined]);
  assert.deepEqual([runs.length, asked.length], [2, 1]);
  assert.deepEqual(learned, [{ language: "python", source, name: "Double", checks: 2, skill,
    inputSchema: { kind: "object", fields: [{ key: "n", type: "number" }] },
    outputSchema: { kind: "scalar", fields: [{ key: "", type: "number" }] } }]);
  assert.doesNotMatch(JSON.stringify([learned, await store.snapshot(), await store.get(meta.id)]),
    /1234567|2469134|7654321|15308642|paper-secret|s1/);
  await refused(learn(), /at least 2 different inputs/);
  assert.equal(learned.length, 1);
});

test("the proof needs two different inputs of this exact source, workbook and session", async t => {
  const { call, verify, learn, learned, store } = await setup(t);
  const need = /at least 2 different inputs/;
  await refused(learn(), need);
  await call({ action: "run", input: { n: 1 } });
  await refused(learn(), need);
  await verify({ cases: cases.slice(0, 1) });
  await refused(learn(), need);
  await verify({ cases: [cases[0], cases[0]] });
  await refused(learn(), need);
  await verify({ cases: [cases[0], { ...cases[1], expected: 0 }] });
  await refused(learn(), need);
  await verify();
  for (const patch of [{ session: "s2" }, { paper: "p2" }, { source: source + " " }, { language: "javascript" }])
    await refused(learn(patch), need);
  // The latest check counts, so a weaker one takes the place of the better one.
  await verify({ cases: cases.slice(0, 1) });
  await refused(learn(), need);
  // Checking a saved tool proves nothing about newly written source.
  const saved = await store.save({ name: "Saved", language: "python", source });
  assert.equal((await verify({ toolId: saved.id, source: undefined, language: undefined })).ok, true);
  await refused(learn(), need);
  assert.deepEqual(learned, []);
});

test("inputs differ by value, not by the order of their keys", () => {
  assert.equal(countInputs([{ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 }]), 1);
  assert.equal(countInputs([[1, 2], [2, 1]]), 2);
  assert.equal(countInputs([1, "1", null, [1], { 0: 1 }]), 5);
  assert.equal(countInputs([JSON.parse('{"__proto__":1}'), JSON.parse('{"__proto__":2}'), {}]), 3);
});

test("source that ignores its input is not a tool worth learning", async t => {
  const { verify, learn, learned } = await setup(t, { workspace: async () => "42" });
  await verify({ source: "print(42)", cases: cases.map(c => ({ ...c, expected: 42 })) });
  await refused(learn({ source: "print(42)" }), /inputData/);
  assert.deepEqual(learned, []);
});

test("a skill is exactly three short plain lines", async t => {
  const { verify, learn, learned } = await setup(t);
  await verify();
  const { caution, ...two } = skill;
  for (const bad of [undefined, null, "text", [], ["a", "b", "c"], two, { ...skill, paper: "p" }])
    await refused(learn({ skill: bad }), /exactly purpose, method, caution/);
  for (const text of ["", "  ", 7, null, "a\nb", "a\u0000", "a\u0085b", "a\u2028b", "x".repeat(161), "😀".repeat(81)])
    await refused(learn({ skill: { ...skill, method: text } }), /skill method must be plain text/);
  assert.deepEqual(learned, []);
  // A refusal keeps the proof, so the AI can correct its words. Length counts UTF-16 units.
  const longest = { purpose: "x".repeat(160), method: "😀".repeat(80), caution: "곱셈만" };
  assert.equal((await learn({ skill: longest })).ok, true);
  assert.deepEqual(learned[0].skill, longest);
});

test("learn and the other actions do not take each other's fields", async t => {
  const { call, verify, learn, read, learned, store } = await setup(t);
  await verify();
  for (const [patch, reason] of [[{ toolId: "a".repeat(64) }, /toolId/], [{ input: 1 }, /input/], [{ output: "table" }, /output/],
    [{ cases }, /Only verify/], [{ task: "x" }, /Only suggest/], [{ query: "x" }, /list/], [{ requireVerified: true }, /Only save/]])
    await refused(learn(patch), reason);
  for (const patch of [{ action: "run", input: { n: 1 } }, { action: "verify", cases }, { action: "save", name: "Double" }])
    await refused(call({ ...patch, skill }), /Only learn accepts skill/);
  await assert.rejects(read({ action: "suggest", task: "x", skill }), /Only learn accepts skill/);
  assert.deepEqual([learned, (await store.snapshot()).tools], [[], []]);
});

test("a manual save stays what it was, whether or not learning is on", async t => {
  const { call, verify, turn, read, suggest, learn, learned } = await setup(t, { on: false });
  await verify();
  const saved = JSON.parse((await call({ action: "save", name: "Double", requireVerified: true })).text);
  assert.deepEqual(Object.keys(saved), ["id", "name", "language", "checks", "revision"]);
  const inputs = [{ key: "n", type: "number" }];
  assert.deepEqual((await suggest("double")).tools, [{ ...saved, inputs }]);
  await turn(true);
  assert.deepEqual((await suggest("double")).tools, [{ ...saved, inputs }]);
  assert.deepEqual((await read({ action: "list" })).tools, [{ ...saved, inputs }]);
  // The save used up the proof, so it cannot be learned on the side.
  await refused(learn(), /different inputs/);
  assert.deepEqual(learned, []);
});

test("saving code that is already learned does not tell its skill", async t => {
  const { store, teach, turn, verify, call } = await setup(t);
  const { id } = await teach();
  await turn(false);
  const { save } = store;
  store.save = async input => ({ ...await save(input), skill });
  await verify();
  const saved = JSON.parse((await call({ action: "save", name: "Double" })).text);
  assert.deepEqual([saved.id, "skill" in saved], [id, false]);
});

test("suggest tells the skill while learning is on, and list looks as before", async t => {
  const { store, teach, suggest, read, turn } = await setup(t);
  const meta = await teach();
  const found = await suggest();
  assert.equal(found.learning, true);
  assert.deepEqual(found.tools, [{ ...meta, skill, inputs: [{ key: "n", type: "number" }] }]);
  const listed = await read({ action: "list" });
  assert.equal("learning" in listed, false);
  assert.deepEqual(listed.tools, [{ ...meta, inputs: [{ key: "n", type: "number" }] }]);
  await store.setPolicy({ ...policy, mode: "off" });
  const off = await suggest();
  assert.deepEqual([off.mode, "learning" in off, off.tools], ["off", false, []]);
  await store.setPolicy(policy);
  await turn(false);
  assert.equal("learning" in await suggest(), false);
});

test("turning learning off hides learned tools from the AI and leaves them to the user", async t => {
  const { settings, call, teach, suggest, read, turn, runs } = await setup(t);
  const { id } = await teach();
  const byId = { toolId: id, source: undefined, language: undefined };
  const candidates = () => settings({ action: "planCandidates", task: "double length" });
  assert.equal((await call({ action: "run", ...byId, input: { n: 4 } })).text, "8");
  assert.deepEqual([(await candidates()).matches, JSON.stringify(await candidates()).includes("caution")], [1, false]);
  await turn(false);
  const before = runs.length;
  assert.deepEqual([(await suggest()).tools, (await read({ action: "list", query: id })).total], [[], 0]);
  assert.deepEqual(await candidates(), { languages: ["python", "javascript"], tools: [], matches: 0 });
  for (const patch of [{ action: "run", input: { n: 4 } }, { action: "verify", cases }])
    assert.equal((await refused(call({ ...patch, ...byId }), /off in settings/)).blocked, undefined);
  assert.equal(runs.length, before);
  const view = await settings();
  assert.deepEqual(view.tools.map(tool => [tool.id, tool.skill]), [[id, skill]]);
  assert.deepEqual((await settings({ action: "detail", id })).skill, skill);
  assert.equal((await settings({ action: "tryTool", id, input: { n: 5 } })).text, "10");
  await turn(true);
  assert.equal((await call({ action: "run", ...byId, input: { n: 6 } })).text, "12");
});

test("permissions and disabled tools bind learning too", async t => {
  const { store, settings, verify, learn, teach, suggest, call, learned } = await setup(t);
  const { id } = await teach();
  const improved = source + "  # improved";
  const disable = disabled => settings({ action: "organize", id, favorite: false, category: "", disabled });
  await disable(true);
  assert.deepEqual((await suggest()).tools, []);
  await refused(call({ action: "run", toolId: id, source: undefined, language: undefined, input: { n: 1 } }), /disabled/);
  await verify();
  await refused(learn(), /disabled in settings/);
  await verify({ source: improved });
  await refused(learn({ source: improved, baseId: id }), /disabled in settings/);
  await disable(false);
  await store.setPolicy({ ...policy, python: false });
  assert.equal((await refused(learn({ source: improved }), /Language disabled/)).blocked, true);
  await store.setPolicy({ ...policy, mode: "off" });
  assert.equal((await refused(learn({ source: improved }), /Programs disabled/)).blocked, true);
  // Changing permissions in settings forgets every proof.
  await settings({ action: "set", policy });
  await refused(learn({ source: improved }), /different inputs/);
  assert.equal(learned.length, 1);
});

test("an improved version comes first and leaves the old one as it was", async t => {
  const { store, teach, suggest, learned, settings } = await setup(t);
  const first = await teach(), old = await store.get(first.id);
  const second = await teach({ source: source + "  # improved", baseId: first.id });
  assert.deepEqual([second.revision, second.baseId, learned[1].baseId], [2, first.id, first.id]);
  assert.deepEqual(await store.get(first.id), old);
  assert.deepEqual((await suggest()).tools.map(tool => tool.id), [second.id, first.id]);
  await settings({ action: "remove", id: second.id });
  assert.deepEqual((await suggest()).tools.map(tool => tool.id), [first.id]);
  await settings({ action: "undoRemove" });
  assert.deepEqual((await suggest()).tools.map(tool => tool.skill), [skill, skill]);
});

test("one proof teaches once, and nothing lands after the user turns learning off", async t => {
  const { verify, learn, learned, turn, store } = await setup(t);
  await verify();
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const first = learn({}, () => waiting);
  await store.getPolicy();
  await refused(learn(), /in progress/);
  const off = turn(false);
  release(true);
  await refused(first, /off in settings/);
  await off;
  // The change arrives while the library is being read.
  await turn(true);
  let late;
  const { snapshot } = store;
  store.snapshot = async options => {
    const view = await snapshot(options);
    store.snapshot = snapshot;
    late = turn(false);
    return view;
  };
  await refused(learn(), /off in settings/);
  await late;
  assert.deepEqual(learned, []);
  await turn(true);
  await refused(learn({}, async () => false), /expired/);
  assert.equal((await learn()).ok, true);
});

test("turning learning off stops the AI's learned tool, not the user's run or other programs", async t => {
  const started = [];
  let hold = false;
  const { call, teach, settings, turn } = await setup(t, { workspace: ({ input, signal }) => !hold
    ? Promise.resolve(JSON.stringify(input.n * 2)) : new Promise((resolve, reject) => {
      started.push(() => resolve("held"));
      signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }) });
  const { id } = await teach();
  hold = true;
  const wait = async count => { while (started.length < count) await new Promise(resolve => setImmediate(resolve)); };
  const learned = call({ action: "run", toolId: id, source: undefined, language: undefined, input: { n: 1 } });
  await wait(1);
  const own = settings({ action: "tryTool", id, input: { n: 1 } });
  await wait(2);
  await turn(false);
  await refused(learned, /cancelled/);
  const other = call({ action: "run", source: "print(1)", input: { n: 1 } });
  await wait(3);
  await turn(false);
  started.forEach(finish => finish());
  assert.deepEqual([(await own).text, (await other).text], ["held", "held"]);
});

const row = (id, name, text, extra) => ({ id, name, language: "python", checks: 2, revision: 1, skill: { ...skill, ...text }, ...extra });
const ids = (tools, query) => recommendTools(tools, query, 10).map(tool => tool.id);

test("a skill is found by its purpose and method, below a matching name and never by its caution", () => {
  const tools = [
    row("ci", "Helper", { purpose: "표본 평균의 신뢰구간", method: "Student t interval from summary data", caution: "matrix determinant" }),
    row("series", "Tool", { purpose: "Sum a geometric series", method: "Closed form of the ratio" }),
    { id: "named", name: "Geometric series", language: "python" }
  ];
  assert.deepEqual(ids(tools, "geometric series"), ["named", "series"]);
  // The same words count more in a name, whatever their order there.
  assert.deepEqual(ids([tools[1], { ...tools[2], name: "Series, geometric" }], "geometric series"), ["named", "series"]);
  assert.deepEqual(ids(tools, "신뢰구간"), ["ci"]);
  assert.deepEqual(ids(tools, "student interval"), ["ci"]);
  assert.deepEqual(ids(tools, "matrix determinant"), []);
});

test("one word shared by chance does not recommend a learned tool", () => {
  const tools = [row("a", "Helper", { purpose: "Sum the data of a table", method: "Add each row in turn" })];
  assert.deepEqual(ids(tools, "fourier transform data"), []);
  assert.deepEqual(ids([row("b", "Helper", { purpose: "Go so far", method: "Step by step" })], "gold solar"), []);
  assert.deepEqual(ids(tools, "sum table"), ["a"]);
});

test("equal skills prefer the later version, and only a sound skill is passed on", () => {
  const first = row("v1", "Helper", {}), second = row("v2", "Helper", {}, { revision: 2, baseId: "v1" });
  assert.deepEqual(ids([first, second], "measured length"), ["v2", "v1"]);
  const [copy] = recommendTools([first], "measured length");
  assert.deepEqual(copy.skill, skill);
  assert.notEqual(copy.skill, first.skill);
  for (const bad of [null, "x", { ...skill, extra: 1 }, { ...skill, method: "x".repeat(161) }]) {
    const [tool] = recommendTools([{ ...first, skill: bad }], "helper");
    assert.deepEqual(tool, { id: "v1", name: "Helper", language: "python", checks: 2, revision: 1 });
  }
});
