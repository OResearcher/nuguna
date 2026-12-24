const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

function load() {
  const saves = [];
  const PR = {
    icon: () => "", confirm: async () => PR.sure, sure: true,
    saveTypeSettings: () => saves.push("type"), saveUiSettings: () => saves.push("ui"), saveTheme: () => saves.push("theme"),
    saveLanguage: (path, body) => saves.push([path, JSON.stringify(body)]), langChoice: "ko",
    settingsTabs: {}, ls: { get: (key, fallback) => fallback }, t: (key, vars) => (vars ? key.replace("{lang}", vars.lang) : key),
    lists: [], opt(list, value) { PR.lists.push({ list, value }); return ""; },
    lang: "ko", target: "ko", targetChoice: "auto", TARGETS: [["zh", "Chinese"], ["ko", "Korean"]], targetName: (code) => code + "-name",
    typeValues: () => [], readingFontField: () => "", savedDockSide: () => "right",
    FEATURES: [["chat", "Ask AI", true, ""], ["retranslate", "Retranslate", false, ""]],
    KEY_ACTIONS: [["next", "Next", "j", "Reading"]], keyName: (k) => k, esc: (s) => s,
    defaultKeys: () => ({ next: "j" }),
  };
  const context = { window: { PR }, location: { protocol: "http:" } };
  for (const name of ["reader-typography.js", "settings-rows.js", "settings-tabs.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/common", name), "utf8"), context);
  }
  PR.savedDockSide = () => "right";
  return { PR, saves };
}
const click = (selector) => ({ target: { closest: (s) => (s === selector ? {} : null) } });

test("reading tab reset asks first, then restores and saves layout and tools; theme and languages stay", async () => {
  const { PR, saves } = load();
  const state = {
    theme: "dark", lang: "ko", target: "zh",
    type: { ...PR.TYPE_DEFAULTS, fs: 26, measure: 44, font: "sans", mode: "bi", lead: "original", biOrder: "original", dockSide: "left" },
    ui: { features: { chat: false, retranslate: true }, keys_on: true, keys: {} },
  };
  assert.match(PR.settingsTabs.reading.render(state), /data-tab-reset/);
  PR.sure = false;
  assert.equal(await PR.settingsTabs.reading.click(click("[data-tab-reset]"), state), false);
  assert.equal(state.type.fs, 26);
  assert.deepEqual(saves, []);
  PR.sure = true;
  assert.equal(await PR.settingsTabs.reading.click(click("[data-tab-reset]"), state), true);
  assert.deepEqual({ ...state.type }, { ...PR.TYPE_DEFAULTS, mode: "zh", lead: "translation", biOrder: "translation", dockSide: "right" });
  assert.deepEqual({ ...state.ui.features }, { chat: true, retranslate: false });
  assert.deepEqual([state.theme, state.lang, state.target], ["dark", "ko", "zh"]);
  assert.deepEqual(saves, ["type", "ui"]);
});

test("every change on the reading, general and keys tabs is saved at once", () => {
  const { PR, saves } = load();
  const state = { theme: "auto", ui: { features: {}, keys_on: true, keys: { next: "j" } } };
  PR.settingsTabs.reading.render(state);
  const el = (o) => ({ target: { dataset: {}, matches: () => false, ...o } });
  PR.settingsTabs.reading.change(el({ dataset: { type: "fs" }, value: "20" }), state);
  assert.equal(state.type.fs, 20);
  PR.settingsTabs.reading.change(el({ dataset: { feat: "chat" }, checked: false }), state);
  assert.equal(state.ui.features.chat, false);
  assert.equal(PR.settingsTabs.reading.change(el({ dataset: { type: "measureFit" }, value: "true" }), state), true);
  assert.match(PR.settingsTabs.reading.render(state), /data-type="measure" disabled/);
  PR.settingsTabs.general.change(el({ id: "themeSel", value: "dark" }), state);
  PR.settingsTabs.general.change(el({ id: "langSel", value: "ko" }), state);  // 没换就不刷新
  PR.settingsTabs.general.change(el({ id: "langSel", value: "en" }), state);
  PR.settingsTabs.general.change(el({ id: "targetSel", value: "zh" }), state);
  state.recording = "next";
  PR.settingsTabs.keys.key({ key: "x" }, state);
  assert.equal(state.ui.keys.next, "x");
  assert.deepEqual(saves, ["type", "ui", "type", "theme", ["/api/prefs", '{"ui":{"lang":"en"}}'], ["/api/config", '{"target":"zh"}'], "ui"]);
});

test("the default translation language offers following the interface language first", () => {
  const { PR } = load();
  const state = { theme: "auto", ui: { features: {}, keys: {} } };
  PR.settingsTabs.general.render(state);
  const targetList = () => PR.lists.find(({ list }) => list[1] === PR.TARGETS[0]);  // 主题、界面语言也有 auto，按语言表认
  const target = targetList();
  assert.deepEqual(JSON.parse(JSON.stringify(target.list)), [["auto", "跟随界面语言（ko-name）"], ...PR.TARGETS]);  // 沙箱里的数组原型不同，比内容
  assert.equal(target.value, "auto");
  state.target = "zh";
  PR.lists.length = 0;
  PR.settingsTabs.general.render(state);
  assert.equal(targetList().value, "zh");
});

test("keys tab reset restores the default keys and turns shortcuts back on", async () => {
  const { PR, saves } = load();
  const state = { ui: { features: {}, keys_on: false, keys: { next: "" } }, recording: "next" };
  assert.match(PR.settingsTabs.keys.render(state), /data-kreset/);
  assert.equal(await PR.settingsTabs.keys.click(click("[data-kreset]"), state), true);
  assert.deepEqual({ ...state.ui.keys }, { next: "j" });
  assert.equal(state.ui.keys_on, true);
  assert.equal(state.recording, null);
  assert.deepEqual(saves, ["ui"]);
});
