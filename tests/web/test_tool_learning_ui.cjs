const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const WEB = path.join(__dirname, "../../easyread/web");
const COMMON = path.join(WEB, "js/common");
const flush = () => new Promise(resolve => setImmediate(resolve));
const plain = value => JSON.parse(JSON.stringify(value));
const SKILL = { purpose: "Unit conversion", method: "Multiply by the factor", caution: "Check the unit" };
const TOOL = { id: "a".repeat(64), name: "Convert", language: "python", checks: 2, revision: 1 };
const LEARNED = { ...TOOL, id: "b".repeat(64), skill: SKILL };
const POLICY = { mode: "workspace", approval: "always", python: true, javascript: true, history: [], running: 0, canUndoRemove: false };

function load(bridge) {
  const PR = {
    settingsTabs: {}, $: () => null, toast() {}, confirm: async () => { PR.confirms++; return true; }, confirms: 0,
    t: (key, vars = {}) => key.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "{" + k + "}"),
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"),
  };
  const window = { PR, easyreadDesktop: { studyTools: bridge } };
  const context = { window, setTimeout, clearTimeout, console };
  for (const name of ["settings-tools.js", "tool-learning.js"])
    vm.runInNewContext(fs.readFileSync(path.join(COMMON, name), "utf8"), context);
  return { PR, context };
}

/* Just enough DOM to drive the real dialog: each selector keeps one stand-in element. */
async function openLibrary(reply, { id, draft } = {}) {
  const calls = [];
  const { PR, context } = load(async payload => { calls.push(plain(payload)); return reply(payload); });
  const element = () => {
    const found = new Map(), on = {};
    const el = { on, dataset: {}, hidden: false, checked: false, textContent: "", innerHTML: "", isConnected: true,
      classList: { values: new Set(), toggle(k, v) { v ? this.values.add(k) : this.values.delete(k); }, contains(k) { return this.values.has(k); } },
      querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
      get parentElement() { return el.querySelector(":parent"); },
      addEventListener: (type, fn) => { on[type] = fn; }, contains: () => false,
      appendChild() {}, focus() {}, showModal() {}, close() { el.closed = true; }, remove() {}, closest: () => null };
    return el;
  };
  const dialog = element();
  context.document = { querySelector: () => null, body: element(), activeElement: element() };
  const part = { reset() {}, invalidate() {}, click() {} };
  Object.assign(PR, { el: () => dialog, toolFlow: { create: () => part }, toolAuthor: { create: () => part },
    toolPlan: { create: () => part }, toolLinks: { outputs() {} },
    toolInput: { mount: () => ({ editing: () => false }) },
    toolPreview: { live: () => ({ cancel() {}, destroy() {}, changed() {} }) } });
  vm.runInNewContext(fs.readFileSync(path.join(COMMON, "tool-library.js"), "utf8"), context);
  PR.toolLibrary.open(id, undefined, draft);
  await flush();
  const fire = async (type, target) => {
    dialog.on[type]({ target: { closest: () => null, ...target }, stopPropagation() {}, preventDefault() {} });
    await flush();
  };
  return { PR, calls, dialog, fire, body: dialog.querySelector("section"), status: dialog.querySelector('[role="status"]'),
    rows: () => dialog.querySelector("#tlItems").innerHTML,
    async toggle(checked) {
      const box = { id: "tlLearning", checked, closest: () => null };
      dialog.on.input({ target: box });
      dialog.on.change({ target: box });
      await flush();
      return box;
    } };
}

test("the snapshot keeps its old shape until learning is on or a tool is learned", () => {
  const { PR } = load();
  const { normalize } = PR.studyToolSettings;
  const old = normalize({ ...POLICY, tools: [TOOL] });
  assert.equal("learning" in old, false);
  assert.deepEqual(plain(old.tools[0]), TOOL);
  for (const learning of [false, 1, "true", null]) assert.equal("learning" in normalize({ ...POLICY, tools: [], learning }), false);
  const now = normalize({ ...POLICY, tools: [LEARNED], learning: true });
  assert.equal(now.learning, true);
  assert.deepEqual(plain(now.tools[0].skill), SKILL);
  for (const skill of [null, "x", {}, { ...SKILL, method: " " }, { ...SKILL, caution: 3 }, { ...SKILL, purpose: "x".repeat(161) }])
    assert.equal("skill" in normalize({ ...POLICY, tools: [{ ...TOOL, skill }] }).tools[0], false);
});

test("only learned tools carry the badge, and skill text is escaped", () => {
  const { PR } = load();
  const { toolLearning: learning, studyToolSettings: api } = PR;
  assert.doesNotMatch(api.toolMetaHtml(TOOL), /tool-learned/);
  assert.match(api.toolMetaHtml(LEARNED), /tool-learned">AI 学到的</);
  assert.equal(learning.detail({}, TOOL), "");
  const html = learning.detail({ learning: true }, { ...LEARNED,
    skill: { purpose: "<img src=x onerror=alert(1)>", method: '"><script>', caution: "a & b" } });
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(html, /&#60;img src=x/);
  assert.match(html, /a &#38; b/);
  assert.equal(html.match(/<dd dir="auto">/g).length, 3);
});

test("the switch is off by default, labelled, and opens its disclosure before opt-in", () => {
  const { panel } = load().PR.toolLearning;
  const off = panel({ mode: "workspace" }), on = panel({ mode: "workspace", learning: true });
  assert.match(off, /<input type="checkbox" role="switch"[^>]*aria-labelledby="tlLearningName" aria-describedby="tlLearningHint tlLearningPrivacy">/);
  assert.match(off, /<details open>/);
  assert.match(on, /role="switch"[^>]* checked>/);
  assert.match(on, /<details>/);
  for (const fact of ["保存在这台电脑上", "不会另外保存", "使用外部模型时", "不会增加代码权限"]) assert.ok(off.includes(fact), fact);
  assert.doesNotMatch(off, /运行模式未启用时/);
  assert.match(panel({ mode: "off" }), /运行模式未启用时不会学习/);
});

test("toggling asks the host, follows its answer and never counts as an unsaved edit", async () => {
  const lib = await openLibrary(({ action, enabled }) => ({ ...POLICY, tools: [LEARNED], ...(action === "setLearning" && enabled && { learning: true }) }));
  assert.match(lib.body.innerHTML, /id="tlLearning"/);
  assert.match(lib.rows(), /tool-learned/);
  assert.equal((await lib.toggle(true)).checked, true);
  assert.deepEqual(lib.calls.at(-1), { action: "setLearning", enabled: true });
  assert.equal(lib.status.textContent, "已开启 AI 学习。");
  assert.equal((await lib.toggle(false)).checked, false);
  assert.deepEqual(lib.calls.at(-1), { action: "setLearning", enabled: false });
  assert.match(lib.status.textContent, /仍在工具库中/);
  assert.match(lib.rows(), /tool-learned/);
  const close = { dataset: { lib: "close" } };
  await lib.fire("click", { closest: () => close });
  assert.equal(lib.dialog.closed, true);
  assert.equal(lib.PR.confirms, 0);
});

test("a failed change puts the switch back and shows the error", async () => {
  const lib = await openLibrary(({ action }) => {
    if (action === "setLearning") throw new Error("disk full");
    return { ...POLICY, tools: [] };
  });
  assert.equal((await lib.toggle(true)).checked, false);
  assert.equal(lib.status.textContent, "disk full");
  assert.ok(lib.status.classList.contains("bad"));
});

test("with learning off, a learned tool stays runnable but cannot be handed to the AI", async () => {
  const open = (tool, learning) => openLibrary(({ action }) => action === "detail" ? { ...tool, source: "print(1)", category: "" }
    : { ...POLICY, tools: [tool], ...(learning && { learning }) }, { id: tool.id, draft() {} });
  const state = lib => ["use", "try"].map(key => !!lib.dialog.querySelector('[data-lib="' + key + '"]').disabled);
  const off = await open(LEARNED), on = await open(LEARNED, true), manual = await open(TOOL);
  assert.deepEqual(state(off), [true, false]);
  assert.match(off.body.innerHTML, /AI 学习已关闭/);
  assert.match(off.body.innerHTML, /data-lib="remove"/);
  assert.match(off.body.innerHTML, /id="tlDisabled"/);
  assert.deepEqual(state(on), [false, false]);
  assert.match(on.body.innerHTML, /Multiply by the factor/);
  assert.deepEqual(state(manual), [false, false]);
  assert.doesNotMatch(manual.body.innerHTML, /tl-skill/);
});

test("both pages load the module between its helper and the library, with every string translated", () => {
  for (const page of ["reader", "library"]) {
    const html = fs.readFileSync(path.join(WEB, page + ".html"), "utf8");
    const at = ["settings-tools.js", "tool-learning.js", "tool-library.js"].map(name => html.indexOf("/web/js/common/" + name));
    assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2]);
  }
  const keys = [...fs.readFileSync(path.join(COMMON, "tool-learning.js"), "utf8").matchAll(/\bt\("([^"]+)"\)/g)].map(m => m[1]);
  assert.ok(keys.length >= 15);
  for (const lang of ["en", "ko", "zh-Hant"]) {
    const words = JSON.parse(fs.readFileSync(path.join(WEB, "i18n", lang + ".json"), "utf8"));
    assert.deepEqual(keys.filter(key => !words[key]), [], lang);
  }
});
