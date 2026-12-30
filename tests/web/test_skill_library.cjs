const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const WEB = path.join(__dirname, "../../easyread/web");
const COMMON = path.join(WEB, "js/common");
const read = file => fs.readFileSync(path.join(WEB, file), "utf8");
const flush = () => new Promise(resolve => setImmediate(resolve));
const plain = value => JSON.parse(JSON.stringify(value));
const CARD = { id: "a".repeat(64), kind: "general", title: "Check units first", purpose: "Avoid unit slips",
  steps: ["List the units", "Convert once"], caution: "Watch prefixes", check: "Compare both sides", uses: 2, disabled: false };
const SPIN = { ...CARD, id: "b".repeat(64), kind: "3d", title: "Rotate a solid", purpose: "Show a cross-section", disabled: true };
const CLIP = { ...CARD, id: "c".repeat(64), kind: "video", title: "Slow the key step", purpose: "Pace a clip" };
const POLICY = { mode: "workspace", approval: "always", python: true, javascript: true, history: [], running: 0, canUndoRemove: false, tools: [] };

/* A host that keeps the agreed contract, so the view is driven through real snapshots. */
function host(skills = [CARD, SPIN, CLIP], enabled = false) {
  const state = { enabled, skills: skills.map(x => ({ ...x })) }, calls = [], reply = { exportSkill: { ok: true } };
  return { state, calls, reply, async bridge(payload) {
    calls.push(plain(payload));
    const { action, id } = payload;
    if (reply[action] instanceof Error) throw reply[action];
    if (action === "exportSkill") return reply[action];
    if (action === "get") return POLICY;
    if (action === "setSkillLearning") state.enabled = payload.enabled;
    if (action === "setSkillDisabled") state.skills.find(x => x.id === id).disabled = payload.disabled;
    if (action === "removeSkill") state.skills = state.skills.filter(x => x.id !== id);
    return plain(state);
  } };
}

/* Just enough DOM to drive the real dialog: each selector keeps one stand-in element. */
async function openLibrary(h = host()) {
  const PR = {
    settingsTabs: {}, $: () => null, toast() {}, confirms: [], answer: true,
    confirm: async o => { PR.confirms.push(plain(o)); return PR.answer; },
    t: (key, vars = {}) => key.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "{" + k + "}"),
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"),
  };
  const element = () => {
    const found = new Map(), on = {};
    const el = { on, dataset: {}, hidden: false, checked: false, textContent: "", innerHTML: "",
      classList: { values: new Set(), toggle(k, v) { v ? this.values.add(k) : this.values.delete(k); }, contains(k) { return this.values.has(k); } },
      querySelector(s) { if (!found.has(s)) found.set(s, element()); return found.get(s); },
      addEventListener: (type, fn) => { on[type] = fn; }, contains: () => false,
      appendChild() {}, focus() {}, showModal() {}, close() { el.closed = true; }, remove() {}, closest: () => null };
    return el;
  };
  const dialog = element(), part = { reset() {}, invalidate() {}, click() {} };
  const context = { window: { PR, easyreadDesktop: { studyTools: h.bridge } }, setTimeout, clearTimeout, console,
    document: { querySelector: () => null, body: element(), activeElement: element() } };
  Object.assign(PR, { el: () => dialog, toolFlow: { create: () => part }, toolAuthor: { create: () => part }, toolPlan: { create: () => part } });
  for (const name of ["settings-tools.js", "tool-learning.js", "skill-library.js", "tool-library.js"])
    vm.runInNewContext(fs.readFileSync(path.join(COMMON, name), "utf8"), context);
  PR.toolLibrary.open();
  await flush();
  const $ = selector => dialog.querySelector(selector);
  return { ...h, PR, dialog, $, body: $("section"), status: $('[role="status"]'),
    title: () => $("#tlTitle").textContent, rows: () => $("#tlSkills").innerHTML,
    async click(lib, id) {
      const b = { dataset: { lib, id } };
      dialog.on.click({ target: { closest: () => b }, stopPropagation() {} });
      await flush();
    },
    async set(id, props) {
      const box = { id, closest: () => null, ...props };
      dialog.on.input({ target: box });
      dialog.on.change({ target: box });
      await flush();
      return box;
    } };
}
const ids = html => [...html.matchAll(/data-id="(\w)/g)].map(m => m[1]).join("");

test("the library opens the skills view with a separate switch that is off and disclosed", async () => {
  const lib = await openLibrary();
  assert.match(lib.body.innerHTML, /data-lib="skills"[^>]*>可复用技能</);
  assert.equal(lib.calls.some(x => x.action === "skillLibrary"), false);
  await lib.click("skills");
  assert.deepEqual(lib.calls.at(-1), { action: "skillLibrary" });
  assert.equal(lib.title(), "可复用技能");
  const html = lib.body.innerHTML;
  assert.match(html, /role="switch"[^>]*id="tlSkillEnabled" aria-labelledby="tlSkillName" aria-describedby="tlSkillHint tlSkillPrivacy">/);
  assert.match(html, /<details open>/);
  for (const fact of ["SKILL.md", "WebM", "3D", "不会自动安装", "其他习题集", "使用外部模型时", "已保存的文件会保留", "与工具学习分开"])
    assert.ok(html.includes(fact), fact);
  assert.equal(ids(lib.rows()), "abc");
});

test("the switch follows the host, leaves tool learning alone and is never an unsaved edit", async () => {
  const lib = await openLibrary();
  await lib.click("skills");
  assert.equal((await lib.set("tlSkillEnabled", { checked: true })).checked, true);
  assert.deepEqual(lib.calls.at(-1), { action: "setSkillLearning", enabled: true });
  assert.equal(lib.status.textContent, "已开启技能复用。");
  assert.equal((await lib.set("tlSkillEnabled", { checked: false })).checked, false);
  assert.match(lib.status.textContent, /已保存的文件会保留/);
  assert.equal(ids(lib.rows()), "abc");
  lib.reply.setSkillLearning = new Error("disk full");
  assert.equal((await lib.set("tlSkillEnabled", { checked: true })).checked, false);
  assert.equal(lib.status.textContent, "disk full");
  assert.ok(lib.status.classList.contains("bad"));
  assert.equal(lib.calls.some(x => x.action === "setLearning"), false);
  await lib.click("close");
  assert.equal(lib.dialog.closed, true);
  assert.equal(lib.PR.confirms.length, 0);
});

test("search and type narrow the list locally and survive a visit to a card", async () => {
  const lib = await openLibrary();
  await lib.click("skills");
  const before = lib.calls.length;
  await lib.set("tlSkillKind", { value: "3d" });
  assert.equal(ids(lib.rows()), "b");
  await lib.set("tlSkillSearch", { value: "clip" });
  assert.match(lib.rows(), /没有找到匹配的技能/);
  await lib.set("tlSkillKind", { value: "" });
  assert.equal(ids(lib.rows()), "c");
  await lib.set("tlSkillSearch", { value: "  视频 SLOW " });
  assert.equal(ids(lib.rows()), "c");
  assert.equal(lib.calls.length, before);
  await lib.click("skillDetail", CLIP.id);
  await lib.click("skills");
  assert.match(lib.body.innerHTML, /id="tlSkillSearch"[^>]* value="  视频 SLOW "/);
  assert.equal(ids(lib.rows()), "c");
});

test("an empty list says what turning the switch on does", async () => {
  const lib = await openLibrary(host([]));
  await lib.click("skills");
  assert.match(lib.rows(), /开启后，AI 才会保存/);
  await lib.set("tlSkillEnabled", { checked: true });
  assert.match(lib.rows(), /会显示在这里/);
});

test("card text is escaped everywhere and damaged cards are ignored", async () => {
  const evil = "<img src=x onerror=alert(1)>";
  const lib = await openLibrary(host([{ ...CARD, title: evil, purpose: evil, steps: [evil], caution: evil, check: evil },
    null, { ...SPIN, id: '"><b>' }, { ...SPIN, kind: "constructor" }, { ...SPIN, steps: [] }, { ...SPIN, steps: Array(6).fill("x") },
    { ...SPIN, title: "x".repeat(81) }, { ...SPIN, check: 3 }]));
  await lib.click("skills");
  assert.equal(ids(lib.rows()), "a");
  assert.doesNotMatch(lib.rows(), /<img/);
  await lib.click("skillDetail", CARD.id);
  assert.equal(lib.title(), evil);
  assert.doesNotMatch(lib.body.innerHTML, /<img/);
  assert.equal(lib.body.innerHTML.match(/&#60;img/g).length, 4);
});

test("a card can be disabled and enabled at once, and a failure restores the checkbox", async () => {
  const lib = await openLibrary(host([CARD], true));
  await lib.click("skills");
  await lib.click("skillDetail", CARD.id);
  for (const label of ["用途", "步骤", "注意事项", "核对方法"]) assert.ok(lib.body.innerHTML.includes("<dt>" + label), label);
  assert.match(lib.body.innerHTML, /<ol><li dir="auto">List the units<\/li><li dir="auto">Convert once<\/li><\/ol>/);
  await lib.set("tlSkillDisabled", { checked: true });
  assert.deepEqual(lib.calls.at(-1), { action: "setSkillDisabled", id: CARD.id, disabled: true });
  assert.match(lib.$("#tlSkillMeta").innerHTML, /已停用/);
  assert.match(lib.$("#tlSkillNote").textContent, /AI 不会使用它/);
  await lib.set("tlSkillDisabled", { checked: false });
  assert.doesNotMatch(lib.$("#tlSkillMeta").innerHTML, /已停用/);
  assert.equal(lib.status.textContent, "已启用技能。");
  lib.reply.setSkillDisabled = new Error("locked");
  assert.equal((await lib.set("tlSkillDisabled", { checked: true })).checked, false);
  assert.equal(lib.status.textContent, "locked");
});

test("deleting asks first and returns to the list", async () => {
  const lib = await openLibrary();
  await lib.click("skills");
  await lib.click("skillDetail", CARD.id);
  lib.PR.answer = false;
  await lib.click("skillRemove");
  assert.equal(lib.PR.confirms[0].danger, true);
  assert.match(lib.PR.confirms[0].title, /Check units first/);
  assert.equal(lib.calls.some(x => x.action === "removeSkill"), false);
  lib.PR.answer = true;
  await lib.click("skillRemove");
  assert.deepEqual(lib.calls.at(-1), { action: "removeSkill", id: CARD.id });
  assert.equal(lib.title(), "可复用技能");
  assert.equal(ids(lib.rows()), "bc");
  assert.equal(lib.status.textContent, "已删除技能。");
});

test("export goes through the host dialog: done, cancelled or failed", async () => {
  const lib = await openLibrary();
  await lib.click("skills");
  await lib.click("skillDetail", CARD.id);
  await lib.click("skillExport");
  assert.deepEqual(lib.calls.at(-1), { action: "exportSkill", id: CARD.id });
  assert.equal(lib.status.textContent, "已导出");
  lib.status.textContent = "";
  lib.reply.exportSkill = { ok: false, cancelled: true };
  await lib.click("skillExport");
  assert.equal(lib.status.textContent, "");
  lib.reply.exportSkill = { ok: false };
  await lib.click("skillExport");
  assert.match(lib.status.textContent, /未能导出技能/);
  assert.ok(lib.status.classList.contains("bad"));
});

test("both pages load the module before the library, with every string translated", () => {
  for (const page of ["reader.html", "library.html"]) {
    const at = ["settings-tools.js", "skill-library.js", "tool-library.js"].map(name => read(page).indexOf("/web/js/common/" + name));
    assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2]);
  }
  const keys = [...read("js/common/skill-library.js").matchAll(/\bt\("([^"]+)"/g)].map(m => m[1]);
  assert.ok(keys.length >= 35);
  for (const lang of ["en", "ko", "zh-Hant"]) {
    const words = JSON.parse(read("i18n/" + lang + ".json"));
    assert.deepEqual(keys.filter(key => !words[key]), [], lang);
    for (const key of keys) assert.deepEqual(words[key].match(/\{\w+\}/g), key.match(/\{\w+\}/g), key);
  }
});
