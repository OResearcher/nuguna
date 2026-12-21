const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../../easyread/web/js/study/chat-link.js"), "utf8");

function load(now, lessons = {}) {
  const on = {}, went = [];
  const PR = {
    mode: "study",
    t: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    on: (name, fn) => { on[name] = fn; },
    study: {
      plain: (s) => String(s == null ? "" : s).replace(/\[\[[abct]\|([^\]]*)\]\]/g, "$1").replace(/\*\*|\$/g, ""),  // 진짜 함수의 시험은 test_study_core.cjs
      now, lessons,
      problem: (id) => (id === "p012-01" ? { id, page: 12, no: 1, lesson: true } : null),
      lesson: () => Promise.resolve(),
      go: (to) => went.push(to),
    },
  };
  vm.runInNewContext(source, { window: { PR } });
  return { PR, on, went };
}
const lessons = { "p012-01": { lesson: { scenes: [{ id: "read", title: "값 읽기" }] }, concept: { scenes: [{ id: "make", title: "개념 만들기" }] } } };
const context = (now) => JSON.parse(JSON.stringify(load(now, lessons).PR.chatContext()));

test("label carries page, number and the scene title while learning", () => {
  assert.deepStrictEqual(context({ mode: "learn", problem: "p012-01", scene: "read" }),
    { study: { problem: "p012-01", scene: "read" }, label: "第 12 页 1 题 · 값 읽기" });
  assert.match(context({ mode: "learn", problem: "p012-01", scene: "concept/make" }).label, /개념 만들기$/);
});

test("skim and recall send the problem without a scene", () => {
  assert.deepStrictEqual(context({ mode: "skim", problem: "p012-01", scene: "read" }),
    { study: { problem: "p012-01", scene: "" }, label: "第 12 页 1 题" });
});

test("no context without a problem or on the problem list", () => {
  assert.strictEqual(load({ mode: "find", problem: "p012-01" }).PR.chatContext(), null);
  assert.strictEqual(load({ mode: "learn", problem: "" }).PR.chatContext(), null);
  assert.strictEqual(load({ mode: "learn", problem: "gone" }).PR.chatContext(), null);
});

test("the chip in the chat goes back to the problem", () => {
  const { on, went } = load({ mode: "find" });
  on["chat-study-open"]({ problem: "p012-01", scene: "read" });
  on["chat-study-open"]({ problem: "gone", scene: "" });
  assert.strictEqual(JSON.stringify(went), JSON.stringify([{ mode: "learn", problem: "p012-01", scene: "read" }]));
});

test("paper mode gets no hooks", () => {
  const PR = { mode: "paper" };
  vm.runInNewContext(source, { window: { PR } });
  assert.strictEqual(PR.chatContext, undefined);
});
