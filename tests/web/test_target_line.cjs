const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// 开始翻译前、进行中提一句译成什么：论文自己的语言优先于默认
const WEB = path.join(__dirname, "..", "..", "easyread", "web", "js");
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "easyread", "web", "i18n", "en.json"), "utf8"));
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : "{" + k + "}"));
const load = () => {
  const window = { PR: { lang: "en", target: "ko", t: (s, v) => fill(EN[s] || s, v) }, addEventListener() {} };
  const ctx = { window, document: { addEventListener() {} }, location: {}, navigator: {} };
  vm.runInNewContext(fs.readFileSync(path.join(WEB, "common", "util.js"), "utf8"), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(WEB, "common", "page-cap.js"), "utf8"), ctx);
  return window.PR;
};

test("paperTarget: task target, then the paper's own, then the default", () => {
  const PR = load();
  assert.equal(PR.paperTarget({ target: "ja" }, { target: "fr" }), "ja");
  assert.equal(PR.paperTarget({}, { target: "fr" }), "fr");
  assert.equal(PR.paperTarget(null, null), "ko");
  // 只整理原文的任务没有译文语言
  assert.equal(PR.paperTarget({ read: true, target: "ja" }, { target: "fr" }), "fr");
});

test("targetLine names one language, or each when papers differ", () => {
  const PR = load();
  assert.equal(PR.targetLine("ja"), "Target language: <b>Japanese</b>");
  assert.equal(PR.targetLine(["ja", "fr"]), "Target language: <b>Japanese / French</b>");
});

test("page-cap confirmation names the paper's language and sends it back", async () => {
  const PR = load();
  const calls = [];
  PR.api = async (url, opts) => calls.push({ url, ...opts });
  const job = { state: "confirm", total: 80, page_cap: 30, scope: "all" };
  const html = PR.pageCapHtml(job, "fr");
  assert.match(html, /into French/);
  assert.match(html, /data-target="fr"/);
  const button = { dataset: { pageCap: "all" }, closest: () => ({ dataset: { target: "fr" }, querySelectorAll: () => [] }) };
  await PR.handlePageCap(button, "p1", job, async () => {});
  assert.equal(calls[0].body.target, "fr");
});
