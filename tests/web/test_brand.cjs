const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// Dictionary entries keep EasyRead's source text so upstream changes merge cleanly; the UI shows Nuguna.
const SRC = fs.readFileSync(path.join(__dirname, "..", "..", "easyread", "web", "js", "common", "i18n.js"), "utf8");

function load(lang, dict = {}) {
  const document = {
    documentElement: { lang, dataset: {} },
    title: "Nuguna",
    body: null,
    getElementById: (id) => (id === "pr-i18n" ? { textContent: JSON.stringify(dict) } : null),
    addEventListener() {},
  };
  const window = {};
  vm.runInNewContext(SRC, { window, document, NodeFilter: { SHOW_TEXT: 4 } });
  return window.PR;
}

test("translated and Chinese strings show Nuguna instead of EasyRead", () => {
  const en = load("en", { "需要重启 EasyRead 才能生效": "Restart EasyRead to apply this change" });
  assert.equal(en.APP, "Nuguna");
  assert.equal(en.t("需要重启 EasyRead 才能生效"), "Restart Nuguna to apply this change");
  const zh = load("zh-CN");
  assert.equal(zh.t("需要重启 EasyRead 才能生效"), "需要重启 Nuguna 才能生效");
});

test("filled-in values such as paper titles are left alone", () => {
  const en = load("en", { "EasyRead {v} 发布了": "EasyRead {v} is out" });
  assert.equal(en.t("EasyRead {v} 发布了", { v: "EasyRead fork" }), "Nuguna EasyRead fork is out");
});
