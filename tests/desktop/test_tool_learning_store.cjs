const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createStore } = require("../../electron/study-tools/store.cjs");

const POLICY = { mode: "workspace", python: true, javascript: true, approval: "always" };
const SKILL = { purpose: "Sum a list", method: "Add each number in turn", caution: "Numbers only" };
const SCHEMA = { kind: "object", fields: [{ key: "n", type: "number" }] };
const OUTPUT = { kind: "scalar", fields: [{ key: "", type: "number" }] };

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-tool-learning-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const bytes = (dir) => fs.readFileSync(path.join(dir, "study-tools.json"), "utf8");
const lesson = (n, extra = {}) => ({ name: `T${n}`, language: "python", source: `print(${n})`, checks: 2, skill: SKILL, ...extra });
const row = async (store, id) => (await store.snapshot()).tools.find((tool) => tool.id === id);

async function learningStore(t) {
  const dir = tempDir(t);
  const store = createStore(dir);
  await store.setPolicy(POLICY);
  await store.setLearning(true);
  return { dir, store };
}

test("learning is off by default, takes only a boolean, and leaves no trace once off again", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  assert.deepEqual(Object.keys(await store.snapshot()),
    ["mode", "python", "javascript", "approval", "tools", "history", "canUndoRemove"]);
  await store.setLearning(false);
  assert.deepEqual(fs.readdirSync(dir), []);

  await store.setPolicy(POLICY);
  await store.save({ name: "Manual", language: "python", source: "print(0)", checks: 2 });
  const before = bytes(dir), snapshot = await store.snapshot();
  for (const bad of [undefined, null, 1, 0, "true", {}, { enabled: true }]) {
    await assert.rejects(store.setLearning(bad), /Invalid learning setting/);
  }
  assert.equal(bytes(dir), before);

  await store.setLearning(true);
  assert.deepEqual(await store.snapshot(), { ...snapshot, learning: true });
  assert.deepEqual(await createStore(dir).snapshot(), { ...snapshot, learning: true });
  assert.deepEqual(await store.getPolicy(), POLICY);
  // Every other write keeps the setting.
  await store.setPolicy({ ...POLICY, approval: "auto" });
  await store.record({ time: 1, language: "python", mode: "workspace", status: "ok" });
  assert.equal((await createStore(dir).snapshot()).learning, true);

  const other = tempDir(t);
  fs.writeFileSync(path.join(other, "study-tools.json"), before);
  const toggled = createStore(other);
  await toggled.setLearning(true);
  await toggled.setLearning(false);
  assert.equal(bytes(other), before);
});

test("a learned tool is an ordinary checked tool with its skill and nothing else", async (t) => {
  const { dir, store } = await learningStore(t);
  const manual = await store.save({ name: "Manual", language: "python", source: "print(0)", checks: 2 });
  const learned = await store.learn(lesson(1, {
    name: "  Sum  ", checks: 3, inputSchema: SCHEMA, outputSchema: OUTPUT,
    skill: { purpose: "  Sum a list ", method: SKILL.method, caution: SKILL.caution },
    cases: ["CASE_SECRET"], input: "INPUT_SECRET", paper: "PAPER_SECRET", session: "CHAT_SECRET",
  }));
  assert.deepEqual(learned, { id: learned.id, name: "Sum", language: "python", checks: 3, revision: 1 });
  assert.doesNotMatch(bytes(dir), /_SECRET/);

  for (const current of [store, createStore(dir)]) {
    assert.deepEqual(await current.list(), [manual, learned]);
    assert.deepEqual(await row(current, learned.id), { ...learned, skill: SKILL });
    assert.deepEqual(await row(current, manual.id), manual);
    assert.deepEqual(await current.get(learned.id),
      { ...learned, source: "print(1)", inputSchema: SCHEMA, outputSchema: OUTPUT, skill: SKILL });
    assert.equal(Object.hasOwn(await current.get(manual.id), "skill"), false);
  }

  // A manual save takes no skill, whatever the request carries.
  const saved = await store.save(lesson(2));
  assert.equal(Object.hasOwn(await store.get(saved.id), "skill"), false);
});

test("learning needs the setting, a usable mode and the language at the moment of writing", async (t) => {
  const dir = tempDir(t);
  const store = createStore(dir);
  await store.setPolicy(POLICY);
  await assert.rejects(store.learn(lesson(1)), /turned off/);
  await store.setLearning(true);
  await store.setPolicy({ ...POLICY, mode: "off" });
  await assert.rejects(store.learn(lesson(1)), /Programs disabled/);
  await store.setPolicy({ ...POLICY, python: false });
  await assert.rejects(store.learn(lesson(1)), /Language disabled/);
  await store.learn(lesson(1, { language: "javascript" }));
  await store.setPolicy(POLICY);

  // Requests already waiting see the change that was made before them.
  const results = await Promise.allSettled([
    store.learn(lesson(2)), store.setLearning(false), store.learn(lesson(3)),
    store.setLearning(true), store.setPolicy({ ...POLICY, python: false }), store.learn(lesson(4)),
  ]);
  assert.deepEqual(results.map((result) => result.status),
    ["fulfilled", "fulfilled", "rejected", "fulfilled", "fulfilled", "rejected"]);
  assert.deepEqual((await createStore(dir).list()).map((tool) => tool.name), ["T1", "T2"]);
});

test("incomplete, oversized or unverified lessons are refused without writing", async (t) => {
  const { dir, store } = await learningStore(t);
  const before = bytes(dir);
  const { caution, ...partial } = SKILL;
  const skills = [undefined, null, [], "text", {}, partial, { ...SKILL, example: "n = 3" }, { ...partial, note: caution }];
  for (const key of Object.keys(SKILL)) {
    for (const bad of [undefined, null, 5, "", "   ", "...", "\u200b", "a\nb", "a\u0000b", "a\u2028b", "a\u202eb", "\tab",
      "a".repeat(161), "😀".repeat(80) + "a"]) skills.push({ ...SKILL, [key]: bad });
  }
  for (const skill of skills) await assert.rejects(store.learn(lesson(1, { skill })), /Invalid tool skill/);
  for (const checks of [undefined, null, 0, 1, 1.5, 6, "2", NaN]) {
    await assert.rejects(store.learn(lesson(1, { checks })), /checks|verified examples/);
  }
  for (const bad of [null, [], "x", lesson(1, { name: " " }), lesson(1, { source: "" }), lesson(1, { language: "mode" }),
    lesson(1, { source: "a".repeat(64 * 1024 + 1) }), lesson(1, { baseId: "nope" }),
    lesson(1, { inputSchema: { kind: "list", fields: [] } })]) {
    await assert.rejects(store.learn(bad), /Invalid tool|exceeds 64 KiB/);
  }
  assert.equal(bytes(dir), before);

  const skill = { purpose: "a".repeat(160), method: "é".repeat(160), caution: "😀".repeat(79) + "ab" };
  const { id } = await store.learn(lesson(1, { skill }));
  assert.deepEqual((await createStore(dir).get(id)).skill, skill);
});

test("the same source is learned once and never changes a tool already in the library", async (t) => {
  const { dir, store } = await learningStore(t);
  const plain = await store.save({ name: "Plain", language: "python", source: "print(1)" });
  const checked = await store.save({ name: "Checked", language: "python", source: "print(2)", checks: 1 });
  const learned = await store.learn(lesson(3));
  const before = bytes(dir);
  const again = { name: "Other", checks: 5, inputSchema: SCHEMA, skill: { ...SKILL, purpose: "Something else" } };
  assert.deepEqual(await store.learn(lesson(1, again)), plain);
  assert.deepEqual(await store.learn(lesson(2, again)), checked);
  assert.deepEqual(await store.learn(lesson(3, { ...again, baseId: checked.id })), learned);
  assert.equal(bytes(dir), before);

  const twins = await Promise.all([store.learn(lesson(4)), store.learn(lesson(4, again)), store.learn(lesson(5))]);
  assert.deepEqual(twins[0], twins[1]);
  assert.equal((await createStore(dir).list()).length, 5);
});

test("an improved version keeps the old one and follows its lineage", async (t) => {
  const { dir, store } = await learningStore(t);
  const manual = await store.save({ name: "Manual", language: "python", source: "print(1)" });
  const second = await store.learn(lesson(2, { baseId: manual.id }));
  const improved = { purpose: "Sum faster", method: "Use the formula", caution: "Whole numbers" };
  const third = await store.learn(lesson(3, { baseId: second.id, skill: improved }));
  assert.deepEqual([second.revision, second.baseId, third.revision, third.baseId], [2, manual.id, 3, second.id]);

  const restarted = createStore(dir);
  assert.deepEqual(await restarted.get(manual.id), { ...manual, source: "print(1)" });
  assert.deepEqual((await restarted.get(second.id)).skill, SKILL);
  assert.deepEqual((await restarted.get(third.id)).skill, improved);

  const before = bytes(dir);
  await assert.rejects(store.learn(lesson(4, { baseId: "a".repeat(64) })), /base tool not found/);
  await assert.rejects(store.learn(lesson(4, { baseId: third.id, language: "javascript" })), /base language differs/);
  assert.equal(bytes(dir), before);
});

test("what the user disabled or removed stays that way", async (t) => {
  const { dir, store } = await learningStore(t);
  const { id } = await store.learn(lesson(1));
  await store.organize(id, { favorite: true, category: "Sums", disabled: true });
  const disabled = await row(store, id);
  assert.deepEqual([disabled.disabled, disabled.skill], [true, SKILL]);
  assert.deepEqual(await row(createStore(dir), id), disabled);
  let before = bytes(dir);
  await assert.rejects(store.learn(lesson(1)), /disabled in settings/);
  await assert.rejects(store.learn(lesson(2, { baseId: id })), /disabled in settings/);
  assert.equal(bytes(dir), before);

  await store.remove(id);
  before = bytes(dir);
  await assert.rejects(store.learn(lesson(1)), /removed from the library/);
  await assert.rejects(store.learn(lesson(2, { baseId: id })), /base tool not found/);
  assert.equal(bytes(dir), before);
  await store.undoRemove();
  assert.deepEqual(await row(createStore(dir), id), disabled);

  // The user may still bring it back by hand.
  await store.remove(id);
  await store.save({ name: "By hand", language: "python", source: "print(1)", checks: 2 });
  assert.equal(Object.hasOwn(await row(store, id), "skill"), false);
});

test("turning learning off keeps learned tools in the user's library", async (t) => {
  const { dir, store } = await learningStore(t);
  const { id } = await store.learn(lesson(1));
  await store.setLearning(false);
  const restarted = createStore(dir);
  assert.equal(Object.hasOwn(await restarted.snapshot(), "learning"), false);
  assert.deepEqual((await row(restarted, id)).skill, SKILL);
  assert.deepEqual((await restarted.get(id)).skill, SKILL);
  await restarted.organize(id, { favorite: true, category: "", disabled: false });
  assert.deepEqual((await row(createStore(dir), id)).skill, SKILL);
});

test("the library limit holds for learned tools", async (t) => {
  const { dir, store } = await learningStore(t);
  const { id } = await store.learn(lesson(0));
  const state = JSON.parse(bytes(dir));
  const seed = createStore(tempDir(t));
  const many = await Promise.all(Array.from({ length: 199 }, async (_, n) => {
    const saved = await seed.save({ name: `S${n}`, language: "python", source: `# ${n}` });
    return { ...saved, source: `# ${n}` };
  }));
  fs.writeFileSync(path.join(dir, "study-tools.json"), JSON.stringify({ ...state, tools: [...state.tools, ...many] }));
  const before = bytes(dir);
  await assert.rejects(store.learn(lesson(1)), /Too many study tools/);
  assert.equal((await store.learn(lesson(0))).id, id);
  assert.equal(bytes(dir), before);
});

test("damaged learning state is rejected and never overwritten", async (t) => {
  const { dir, store } = await learningStore(t);
  await store.learn(lesson(1));
  const valid = bytes(dir), file = path.join(dir, "study-tools.json");
  const mutations = [
    (state) => { state.learning = false; },
    (state) => { state.learning = "true"; },
    (state) => { state.learning = null; },
    (state) => { state.learned = true; },
    (state) => { state.tools[0].skill = null; },
    (state) => { state.tools[0].skill = {}; },
    (state) => { delete state.tools[0].skill.caution; },
    (state) => { state.tools[0].skill.example = "n = 3"; },
    (state) => { state.tools[0].skill.purpose = " padded "; },
    (state) => { state.tools[0].skill.method = "a".repeat(161); },
    (state) => { state.tools[0].checks = 1; },
    (state) => { delete state.tools[0].checks; delete state.tools[0].revision; },
  ];
  for (const mutate of mutations) {
    const state = JSON.parse(valid);
    mutate(state);
    const damaged = JSON.stringify(state);
    fs.writeFileSync(file, damaged);
    await assert.rejects(createStore(dir).snapshot(), /Invalid persisted/);
    await assert.rejects(createStore(dir).setLearning(false), /Invalid persisted/);
    await assert.rejects(createStore(dir).learn(lesson(2)), /Invalid persisted/);
    assert.equal(bytes(dir), damaged);
  }
  fs.writeFileSync(file, valid);
  assert.equal((await createStore(dir).list()).length, 1);
});
