const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const file = path.join(__dirname, "..", "..", "easyread", "web", "js", "study", "mode.js");

/* 문제집 모드의 틀(mode.js): [읽기|문제집] 전환과 서랍의 문제 목록 */
function load(mode, { source = "pdf", store = "server" } = {}) {
  const box = { innerHTML: "" };
  const PR = {
    mode, pid: "a b", t: (s) => s, esc: String, on() {}, store: { mode: store },
    state: { paper: { meta: { source_type: source } } },
    study: { rich: String, now: { problem: "" } },
  };
  const context = { PR, document: { getElementById: (id) => (id === "ngModeSwitch" ? box : null) }, console };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: "mode.js" });
  return { PR, box };
}

test("전환 링크: 두 주소와 지금 모드", () => {
  for (const [mode, current] of [["paper", "/read/a%20b"], ["study", "/study/a%20b"]]) {
    const { PR, box } = load(mode);
    PR.renderModeSwitch();
    assert.match(box.innerHTML, /href="\/read\/a%20b"/);
    assert.match(box.innerHTML, /href="\/study\/a%20b"/);
    assert.equal(box.innerHTML.match(/aria-current="page"/g).length, 1);
    assert.ok(box.innerHTML.includes('href="' + current + '" aria-current="page"'));
  }
});

test("전환 링크: 웹 기사와 정적 내보내기에서는 비운다", () => {
  for (const opts of [{ source: "web" }, { store: "static" }]) {
    const { PR, box } = load("paper", opts);
    PR.renderModeSwitch();
    assert.equal(box.innerHTML, "");
  }
});

test("논문 모드에서는 문제집 틀을 만들지 않는다", () => {
  assert.equal(load("paper").PR.studyMode, undefined);
});

test("문제 목록: 쪽 순서로 묶고 쪽 안 순서는 그대로", () => {
  const { byPage } = load("study").PR.studyMode.util;
  const groups = byPage([{ id: "c", page: 13 }, { id: "b", page: 12 }, { id: "a", page: 12 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(groups.map((g) => [g.page, g.items.map((p) => p.id)]))), [[12, ["b", "a"]], [13, ["c"]]]);
  assert.equal(byPage(undefined).length, 0);
});

test("문제 글 첫 줄: 잘린 수식은 뺀다", () => {
  const { firstLine } = load("study").PR.studyMode.util;
  assert.equal(firstLine("첫 줄 $x$\n둘째 줄"), "첫 줄 $x$");
  assert.equal(firstLine("값 $" + "x".repeat(200) + "$"), "값 ");
  assert.equal(firstLine(undefined), "");
});
