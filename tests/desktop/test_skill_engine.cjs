"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { createSkillEngine } = require("../../electron/study-tools/skill-engine.cjs");
const { checkedArtifact } = require("../../electron/study-tools/artifact-contract.cjs");

const allowed = { mode: "workspace", approval: "auto", python: true, javascript: true };
const files = { "index.html": '<input id="load" type="range"><output id="sum"></output>', "main.js": 'at("view").getContext("2d");' };
const technique = { title: "Compare two loads", purpose: "Show how a result follows a load", steps: ["Keep one state", "Redraw from it"],
  caution: "Not for dynamic loads", check: "Compare with a separate calculation" };
const place = { paper: "paper-secret", session: "session-secret" };
const act = [{ type: "input", id: "load", value: "7" }];
const seen = (text = "Load 1", image = "AAAA", notes = "") => ({ ok: true, image, text: "Visible text:\n" + text + (notes && "\n\nConsole:\n" + notes) });
const template = name => JSON.parse(fs.readFileSync(path.join(__dirname, "../../easyread/web/study-templates", name + ".json"), "utf8"));

// The card contract, written out apart from the code that is tested.
function assertCard(card) {
  assert.deepEqual(Object.keys(card).sort(), ["caution", "check", "kind", "purpose", "steps", "title"]);
  assert.ok(["general", "3d", "video"].includes(card.kind));
  assert.ok(Array.isArray(card.steps) && card.steps.length >= 1 && card.steps.length <= 5);
  assert.ok(card.title.length <= 80, card.title);
  for (const line of [card.title, card.purpose, card.caution, card.check, ...card.steps]) {
    assert.ok(typeof line === "string" && line === line.trim() && line.length <= 240 && line.isWellFormed(), line);
    assert.match(line, /[\p{L}\p{N}]/u);
    assert.doesNotMatch(line, /[\p{Cc}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]|undefined|null/u);
  }
}

function setup({ enabled = true, cards = [], policy = allowed, ...options } = {}) {
  const state = { enabled, policy, calls: [], kept: [], cards: cards.map(card => ({ uses: 1, disabled: false, ...card })) };
  const skills = {
    // Tells everything even when off, as a settings page may want. Hiding it from the AI is up to the engine.
    async snapshot() { state.calls.push("snapshot"); return structuredClone({ enabled: state.enabled, skills: state.cards }); },
    async keep(card) {
      state.calls.push("keep");
      assertCard(card);
      if (!state.enabled) return null;
      state.kept.push(card);
      return { ...card, id: createHash("sha256").update(card.kind + card.title).digest("hex"), uses: 1, disabled: false };
    },
    ...options.skills
  };
  const clock = { time: 1000 };
  const engine = createSkillEngine({ skills, store: { getPolicy: async () => state.policy }, now: () => clock.time });
  const ask = (work, { signal = new AbortController().signal, pending } = {}) =>
    engine.execute({ id: "0123456789ab", kind: "skill", ...place, ...work }, signal, pending);
  const look = (result, work) => engine.preview({ kind: "artifact", ...place, files, libraries: [], actions: [], ...work }, result);
  const prove = async work => {
    await look(seen(), work);
    await look(seen("Load 7", "BBBB"), { ...work, actions: act });
  };
  const capture = (work, extra) => ask({ action: "capture", files, libraries: [], ...work }, extra);
  return { engine, state, clock, ask, look, prove, capture };
}

const answer = async promise => {
  const result = await promise;
  assert.equal(result.ok, true, result.text);
  return JSON.parse(result.text);
};
const refused = async (promise, reason, blocked) => {
  const result = await promise;
  assert.equal(result.ok, false);
  assert.match(result.text, reason);
  assert.equal(result.blocked, blocked);
};
const unproven = /First preview these exact files/;

test("a proven experiment is kept once, with the given technique and nothing about the project", async () => {
  const { state, prove, capture } = setup();
  await prove();
  const { saved, id } = await answer(capture({ technique: { ...technique, title: "  Compare two loads " } }));
  assert.equal(saved, true);
  assert.match(id, /^[0-9a-f]{64}$/);
  assert.deepEqual(state.kept, [{ kind: "general", ...technique }]);
  await refused(capture({ technique }), unproven);
  assert.equal(state.kept.length, 1);
});

test("the proof needs a first screen and an action that changes what is shown", async () => {
  const first = [seen(), []], changed = [seen("Load 7", "BBBB"), act];
  for (const [looks, saved] of [
    [[], false], [[first], false], [[changed], false], [[first, first], false],
    [[first, [seen(), act]], false],
    [[first, [seen("Load 1", "AAAA", "log: moved"), act]], false],
    [[first, [seen("Load 7"), act]], true],
    [[first, [seen("Load 1", "BBBB"), act]], true],
    [[changed, first], true],
    // A picture that differs between two first screens moves by itself.
    [[first, [seen("Load 1", "CCCC"), []], [seen("Load 1", "BBBB"), act]], false],
    [[first, [seen("Load 1", "CCCC"), []], [seen("Load 7", "BBBB"), act]], true]
  ]) {
    const { look, capture, state } = setup();
    for (const [result, actions] of looks) await look(result, { actions });
    if (saved) assert.equal((await answer(capture())).saved, true);
    else await refused(capture(), unproven);
    assert.equal(state.kept.length, saved ? 1 : 0, JSON.stringify(looks));
  }
});

test("a proof belongs to exact files, libraries, workbook and session", async () => {
  const { state, prove, capture } = setup();
  await prove();
  for (const other of [{ files: { ...files, "main.js": files["main.js"] + " " } }, { files: { "main.js": files["main.js"] } },
    { libraries: ["three"] }, { paper: "another-paper" }, { session: "another-session" }])
    await refused(capture(other), unproven);
  assert.deepEqual(state.kept, []);
  // The order of the files is not a difference.
  assert.equal((await answer(capture({ files: Object.fromEntries(Object.entries(files).reverse()) }))).saved, true);
});

test("a failed preview, time, a reset and too many other projects end a proof", async () => {
  const { engine, clock, look, prove, capture } = setup();
  for (const result of [{ ok: false, text: "The experiment reported errors" }, undefined, { ok: true, text: "no picture" }]) {
    await prove();
    await look(result, { actions: act });
    await refused(capture(), unproven);
    // Only the operated screen is seen again, so the first one is still missing.
    await look(seen("Load 7", "BBBB"), { actions: act });
    await refused(capture(), unproven);
  }
  await prove();
  clock.time += 30 * 60 * 1000;
  await refused(capture(), unproven);
  await prove();
  engine.reset();
  await refused(capture(), unproven);
  await prove();
  for (let i = 0; i < 64; i++) await look(seen(), { session: "other-session-" + i });
  await refused(capture(), unproven);
  await prove();
  assert.equal((await answer(capture())).saved, true);
});

test("previews are followed without touching skills, and broken ones are ignored", async () => {
  const { state, look, prove } = setup({ enabled: false });
  await prove();
  for (const work of [{ files: null }, { files: { "a.js": "" } }, { libraries: ["react"] }, { paper: "" }, { actions: "x" }])
    await look(seen(), work);
  assert.deepEqual(state.calls, []);
});

test("while the setting is off nothing is told or kept", async () => {
  const card = { ...technique, id: "a".repeat(64), kind: "general" };
  const { engine, state, ask, prove, capture } = setup({ enabled: false, cards: [card] });
  assert.deepEqual(await answer(ask({ action: "search", query: "load" })), { enabled: false, skills: [] });
  await refused(ask({ action: "read", skillId: card.id }), /off in settings/);
  await prove();
  assert.deepEqual(await answer(capture()), { saved: false });
  assert.deepEqual(state.calls.includes("keep"), false);
  assert.equal(await engine.video(checkedArtifact({ kind: "artifact", version: 1, title: "t", files, libraries: [] })), null);
  // The proof was not used up.
  state.enabled = true;
  assert.equal((await answer(capture())).saved, true);
});

test("the current permissions apply, also when they change during a request", async () => {
  const { state, ask, prove, capture } = setup();
  await prove();
  state.policy = { ...allowed, mode: "off" };
  for (const work of [{ action: "search" }, { action: "read", skillId: "a".repeat(64) }]) await refused(ask(work), /Programs disabled/, true);
  await refused(capture(), /Programs disabled/, true);
  state.policy = { ...allowed, javascript: false };
  await refused(capture(), /Language disabled/, true);
  assert.deepEqual((await answer(ask({ action: "search" }))).skills, []);
  state.policy = allowed;
  await refused(capture({}, { pending: async () => { state.policy = { ...allowed, mode: "off" }; return true; } }), /Programs disabled/, true);
  assert.deepEqual(state.kept, []);
});

test("a request that expired, was cancelled or was overtaken by a reset keeps nothing", async () => {
  const { engine, state, prove, capture, ask } = setup();
  await prove();
  await refused(capture({}, { pending: async () => false }), /expired/);
  const controller = new AbortController();
  await refused(capture({}, { signal: controller.signal, pending: async () => { controller.abort(); return true; } }), /cancelled/);
  await refused(ask({ action: "search" }, { signal: controller.signal }), /cancelled/);
  await refused(capture({}, { pending: async () => { engine.reset(); return true; } }), /cancelled/);
  assert.deepEqual(state.kept, []);
});

test("one proof cannot be used twice at once, and stays when the store did not keep it", async () => {
  const waiting = Promise.withResolvers();
  let round = 0;
  const { prove, capture } = setup({ skills: { async keep(card) {
    round++;
    if (round === 1) return waiting.promise;
    if (round === 2) throw Object.assign(new Error("EPERM C:\\Users\\someone\\skills"), { code: "EPERM" });
    return { ...card, id: "b".repeat(64) };
  } } });
  await prove();
  const first = capture(), second = capture();
  await refused(second, /already being kept/);
  waiting.resolve(null);
  assert.deepEqual(await answer(first), { saved: false });
  await refused(capture(), /^The skill could not be saved$/);
  assert.deepEqual(await answer(capture()), { saved: true, id: "b".repeat(64) });
});

test("a technique has the exact fields of the contract", async () => {
  const { state, prove, capture } = setup();
  await prove();
  const { check, ...short } = technique;
  for (const bad of ["text", [], short, { ...technique, kind: "video" }, { ...technique, steps: [] }, { ...technique, steps: "one" },
    { ...technique, steps: Array(6).fill("step") }, { ...technique, steps: ["ok", 3] }, { ...technique, title: "x".repeat(81) },
    { ...technique, check: "x".repeat(241) }])
    await refused(capture({ technique: bad }), /^Invalid technique/);
  for (const text of ["", "  ", "...", null, "a\nb", "a\u0000", "a\u0085b", "a\u2028b", "a\u202eb", "a\u200fb", "a\ud800"])
    for (const patch of [{ purpose: text }, { steps: ["ok", text] }]) await refused(capture({ technique: { ...technique, ...patch } }), /^Invalid technique/);
  assert.deepEqual(state.kept, []);
  const longest = { ...technique, title: "가".repeat(80), purpose: "😀".repeat(119) + "ok" };
  assert.equal((await answer(capture({ technique: longest }))).saved, true);
});

test("a technique that carries text or names of its project is refused", async () => {
  const { state, prove, capture } = setup();
  const long = "학번 20261234 학생이 직접 적은 실험 조건이라서 다른 곳에 남으면 안 되는 문장이에요.";
  const own = { files: { ...files, "index.html": `<p>${long}</p>` } };
  await prove(own);
  for (const patch of [{ purpose: long }, { steps: ["먼저 읽어요.", "참고: " + long] }, { caution: "For paper-secret only" }, { title: "session-secret" }])
    await refused(capture({ ...own, technique: { ...technique, ...patch } }), /without text or names from this project/);
  assert.deepEqual(state.kept, []);
});

test("without a technique the real templates give fitting, fixed Korean instructions", async () => {
  const expected = {
    "gear-model": ["3d", /^시간에 따라 단면으로 만든 3D 입체를 움직이기$/, /ExtrudeGeometry.*WebGL/s],
    "fourier-series": ["general", /^시간에 따라 캔버스 그림을 움직이기$/, /캔버스.*지난 시간.*슬라이더/s],
    "projectile-motion": ["general", /^시간에 따라 캔버스 그림을 움직이기$/, /캔버스.*지난 시간.*슬라이더/s],
    // Its icons are drawn in the page, which does not make it an SVG experiment.
    "sorting-game": ["general", /^조건을 골라 화면 글과 수치를 바꿔 보기$/, /버튼과 선택 칸/]
  };
  for (const [name, [kind, title, steps]] of Object.entries(expected)) {
    const { engine, state, prove, capture } = setup(), project = template(name);
    const own = { files: project.files, libraries: project.libraries };
    await prove(own);
    assert.equal((await answer(capture(own))).saved, true);
    const video = await engine.video(checkedArtifact({ kind: "artifact", version: 1, title: project.title, ...own }));
    const [card, film] = state.kept;
    assert.equal(card.kind, kind);
    assert.match(card.title, title);
    assert.match(card.steps.join("\n"), steps);
    assert.equal(film.kind, "video");
    assert.equal(video.title, film.title);
    assert.match(film.title, /영상으로 담기$/);
    assert.match(film.steps.join("\n"), /30초/);
    assert.doesNotMatch(JSON.stringify(state.kept), new RegExp([project.title, "톱니", "포물선", "secret", "기어"].join("|")));
  }
});

test("repeated frame stalls leave a distinct troubleshooting method for the next recording", async () => {
  const { engine } = setup();
  const project = checkedArtifact({ kind: "artifact", version: 1, title: "secret", files, libraries: ["three"] });
  const normal = await engine.video(project), slow = await engine.video(project, { stalled: true });
  assert.notEqual(normal.id, slow.id);
  assert.match(slow.title, /끊김/);
  assert.match(slow.steps[0], /재질/);
  assert.doesNotMatch(JSON.stringify(slow), /secret|load/);
});

test("only what the code really does is taken for a feature", async () => {
  const cards = [];
  for (const source of [
    '// requestAnimationFrame(now) getContext("2d")\nshow("requestAnimationFrame now");',
    "/* setInterval elapsed ",
    // This only delays a redraw.
    "requestAnimationFrame(draw);",
    'const pen = view.getContext("2d");',
    'const pen = view.getContext("2d"); requestAnimationFrame(function tick(now) {});'
  ]) {
    const { state, prove, capture } = setup(), own = { files: { "main.js": source } };
    await prove(own);
    await answer(capture(own));
    cards.push(state.kept[0].title);
  }
  assert.deepEqual(cards, [...Array(3).fill("직접 화면 글과 수치를 바꿔 보기"), "직접 캔버스 그림을 바꿔 보기", "시간에 따라 캔버스 그림을 움직이기"]);
});

test("hostile source is read quickly", async () => {
  for (const [name, unit] of [["main.js", "/*"], ["main.js", '\\"'], ["main.js", "`\\"], ["main.js", "'\\'"], ["index.html", "<!--"], ["index.html", "<input "]]) {
    const own = { files: { "main.js": "", [name]: unit.repeat(Math.floor(60000 / unit.length)) } };
    const { prove, capture } = setup();
    await prove(own);
    const start = performance.now();
    assert.equal((await answer(capture(own))).saved, true);
    assert.ok(performance.now() - start < 1000, unit);
  }
});

test("a learned tool becomes a general skill from its checked words alone", async () => {
  const { engine, state } = setup();
  const skill = { purpose: "길이를 두 배로 바꿔요", method: "길이에 2를 곱해요", caution: "유한한 수만 넣어요" };
  const work = { ...place, action: "learn", kind: "program", name: "draft", language: "python", source: "print(inputData['private'])", skill };
  const result = { ok: true, text: JSON.stringify({ id: "c".repeat(64), name: "Double", language: "python", checks: 2, revision: 1 }) };
  assert.match((await engine.tool(work, result)).id, /^[0-9a-f]{64}$/);
  const [card] = state.kept;
  assert.deepEqual([card.kind, card.title, card.purpose, card.steps[1], card.caution], ["general", "Double", skill.purpose, skill.method, skill.caution]);
  assert.doesNotMatch(JSON.stringify(card), /private|secret|python/);
  for (const [other, outcome] of [[{ ...work, action: "save" }, result], [work, { ok: false, text: result.text }], [work, { ok: true, text: "x" }],
    [{ ...work, skill: undefined }, result], [undefined, undefined]])
    assert.equal(await engine.tool(other, outcome), null);
  assert.equal(state.kept.length, 1);
});

test("a problem while keeping never reaches the work it follows", async () => {
  const { engine } = setup({ skills: { async keep() { throw new Error("disk full"); } } });
  assert.equal(await engine.video(checkedArtifact({ kind: "artifact", version: 1, title: "t", files, libraries: ["three"] })), null);
  assert.equal(await engine.video(undefined), null);
});

const library = [
  { kind: "3d", title: "3D 화살표를 슬라이더로 바꿔 보기", purpose: "크기와 방향을 입체로 견줄 때 써요.", steps: ["화살표의 길이는 계산한 값에서 얻어요."] },
  { kind: "general", title: "캔버스 그림을 시간에 따라 움직이기", purpose: "변하는 과정을 살펴볼 때 써요.", steps: ["지난 시간만큼 상태를 옮겨요."] },
  { kind: "video", title: "캔버스 그림을 움직이는 장면을 영상으로 담기", purpose: "실험을 열지 않고 보여 줄 때 써요.", steps: ["30초 안에 마쳐요."] },
  { kind: "general", title: "Solve a circuit with node voltages", purpose: "Find currents in a resistor network", steps: ["Write one equation for each node"] },
  { kind: "general", title: "Canvas animation, turned off", purpose: "Disabled", steps: ["none"], disabled: true }
].map((card, i) => ({ caution: "전자기 유도에는 쓰지 않아요.", check: "확인해요.", id: String(i).repeat(64), ...card }));

test("search works across Korean and English, by title, purpose, steps and kind", async () => {
  const { ask } = setup({ cards: library });
  const find = async query => (await answer(ask({ action: "search", query }))).skills.map(({ id }) => Number(id[0]));
  for (const [query, first] of [["캔버스 애니메이션", 1], ["canvas animation", 1], ["슬라이더로 조절하는 화살표", 0], ["three.js vector slider", 0],
    ["3차원", 0], ["영상", 2], ["record a video", 2], ["회로 node voltage", 3], ["resistor currents", 3], ["one equation", 3]])
    assert.equal((await find(query))[0], first, query);
  // The caution, one chance word of a sentence and a skill that is turned off are no reason to suggest one.
  for (const query of ["전자기", "양자 얽힘", "find a recipe for bread", "disabled"]) assert.deepEqual(await find(query), [], query);
  assert.deepEqual(await find("캔버스 그림"), await find("캔버스 그림"));
});

test("search tells short summaries only, a few at a time, and read tells one whole skill", async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ ...library[1], id: String(i).padStart(64, "0"), uses: i + 1 }));
  const { ask } = setup({ cards: [...many, library[4]] });
  for (const work of [{}, { query: "캔버스" }, { query: null }, { query: "만들기" }]) {
    const { enabled, skills } = await answer(ask({ action: "search", ...work }));
    assert.equal(enabled, true);
    assert.equal(skills.length, 10);
    assert.deepEqual(skills[0], { id: many[29].id, kind: "general", title: many[29].title, purpose: many[29].purpose });
  }
  assert.deepEqual(await answer(ask({ action: "read", skillId: many[3].id })), { ...many[3], disabled: false });
  // Without a room in between, the plain id also works. The room's own id is never taken for a skill.
  assert.equal((await answer(ask({ action: "read", id: many[3].id }))).id, many[3].id);
  await refused(ask({ action: "read" }), /needs a skillId/);
  await refused(ask({ action: "read", skillId: "f".repeat(64) }), /not found/);
  await refused(ask({ action: "read", skillId: library[4].id }), /disabled in settings/);
});

test("requests outside the contract are refused", async () => {
  const { engine, state, ask, capture } = setup({ cards: library });
  for (const action of [undefined, "keep", "remove", "setSkillLearning", "constructor", "__proto__"]) await refused(ask({ action }), /Invalid action/);
  for (const work of [{ action: "search", files }, { action: "read", skillId: library[0].id, query: "x" }, { action: "search", skillId: "x" }])
    await refused(ask(work), /does not accept/);
  await refused(capture({ actions: act }), /does not accept actions/);
  for (const query of [7, ["a"], "가".repeat(161)]) await refused(ask({ action: "search", query }), /at most 160/);
  assert.equal((await ask({ action: "search", query: "😀".repeat(160) })).ok, true);
  for (const missing of [{ paper: "" }, { session: undefined }]) await refused(ask({ action: "search", ...missing }), /unavailable/);
  await refused(capture({ files: { "../main.js": "" } }), /file name/);
  const broken = setup({ skills: { async snapshot() { throw new Error("ENOENT C:\\Users\\someone"); } } });
  await refused(broken.ask({ action: "search" }), /^Skills could not be read$/);
  assert.deepEqual(Object.keys(engine).sort(), ["execute", "preview", "reset", "tool", "video"]);
  assert.deepEqual(state.kept, []);
});
