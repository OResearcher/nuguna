const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

function load() {
  const toasts = [];
  const PR = {
    settingsTabs: {}, ls: { get: (key, fallback) => fallback }, t: (key, vars) => (vars ? key.replace("{lang}", vars.lang) : key),
    lists: [], opt(list, value) { PR.lists.push({ list, value }); return ""; },
    lang: "ko", target: "ko", targetChoice: "auto", TARGETS: [["zh", "Chinese"], ["ko", "Korean"]], targetName: (code) => code + "-name",
    typeValues: () => [], readingFontField: () => "", savedDockSide: () => "right",
    FEATURES: [["chat", "Ask AI", true, ""], ["retranslate", "Retranslate", false, ""]],
    KEY_ACTIONS: [["next", "Next", "j", "Reading"]], keyName: (k) => k, esc: (s) => s,
    defaultKeys: () => ({ next: "j" }), toast: (msg) => toasts.push(msg), applied: [], applyTheme(theme) { PR.applied.push(theme); },
  };
  const context = { window: { PR }, location: { protocol: "http:" } };
  for (const name of ["reader-typography.js", "settings-tabs.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/common", name), "utf8"), context);
  }
  PR.savedDockSide = () => "right";
  return { PR, toasts };
}
const click = (selector) => ({ target: { closest: (s) => (s === selector ? {} : null) } });

test("reading tab reset restores layout, tools, theme and the follow-interface target, but keeps the interface language", () => {
  const { PR, toasts } = load();
  const state = {
    theme: "dark", lang: "ko", target: "zh",
    type: { ...PR.TYPE_DEFAULTS, fs: 26, measure: 44, font: "sans", mode: "bi", lead: "original", biOrder: "original", dockSide: "left" },
    ui: { features: { chat: false, retranslate: true }, keys_on: true, keys: {} },
  };
  assert.match(PR.settingsTabs.reading.render(state), /data-tab-reset/);
  assert.equal(PR.settingsTabs.reading.click(click("[data-tab-reset]"), state), true);
  assert.deepEqual({ ...state.type }, { ...PR.TYPE_DEFAULTS, mode: "zh", lead: "translation", biOrder: "translation", dockSide: "right" });
  assert.deepEqual({ ...state.ui.features }, { chat: true, retranslate: false });
  assert.equal(state.theme, "auto");
  assert.deepEqual(PR.applied, ["auto"]);
  assert.deepEqual([state.lang, state.target], ["ko", "auto"]);
  assert.equal(toasts.length, 1);
});

test("the default translation language offers following the interface language first", () => {
  const { PR } = load();
  const state = { theme: "auto", ui: { features: {}, keys: {} } };
  PR.settingsTabs.reading.render(state);
  const targetList = () => PR.lists.find(({ list }) => list[1] === PR.TARGETS[0]);  // 主题、界面语言也有 auto，按语言表认
  const target = targetList();
  assert.deepEqual(JSON.parse(JSON.stringify(target.list)), [["auto", "跟随界面语言（ko-name）"], ...PR.TARGETS]);  // 沙箱里的数组原型不同，比内容
  assert.equal(target.value, "auto");
  state.target = "zh";
  PR.lists.length = 0;
  PR.settingsTabs.reading.render(state);
  assert.equal(targetList().value, "zh");
});

test("reading tab layout reset still keeps the display mode", () => {
  const { PR } = load();
  const state = { theme: "dark", type: { ...PR.TYPE_DEFAULTS, fs: 26, mode: "bi" }, ui: { features: {} } };
  PR.settingsTabs.reading.click(click("[data-type-reset]"), state);
  assert.equal(state.type.fs, PR.TYPE_DEFAULTS.fs);
  assert.equal(state.type.mode, "bi");
  assert.equal(state.theme, "dark");
});

test("keys tab reset restores the default keys and turns shortcuts back on", () => {
  const { PR } = load();
  const state = { ui: { features: {}, keys_on: false, keys: { next: "" } }, recording: "next" };
  assert.match(PR.settingsTabs.keys.render(state), /data-kreset/);
  assert.equal(PR.settingsTabs.keys.click(click("[data-kreset]"), state), true);
  assert.deepEqual({ ...state.ui.keys }, { next: "j" });
  assert.equal(state.ui.keys_on, true);
  assert.equal(state.recording, null);
});
