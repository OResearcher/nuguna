const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.join(__dirname, "..", "..", "easyread", "web", "js", "study");

/* DOM 없이 질문 줄·기록·개수·단추 글만 본다 */
function load(data) {
  const PR = {
    t: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] !== undefined ? v[k] : "")),
    esc: String, on: () => {}, study: { data, now: { mode: "learn" } },
  };
  const context = { PR };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, "ask.js"), "utf8"), context, { filename: "ask.js" });
  return PR.studyAsk;
}

const state = {
  whys: {
    w2: { problem: "p1", scene: "s1", title: "장면", text: "둘", at: "2026-12-02T00:00:00Z" },
    w1: { problem: "p1", scene: "", title: "", text: "하나", at: "2026-12-01T00:00:00Z" },
    w3: { problem: "p2", scene: "", title: "", text: "셋", at: "2026-12-03T00:00:00Z" },
    w4: { problem: "p1", scene: "", title: "", text: "지움", at: "2026-12-04T00:00:00Z", deleted: true },
    w5: { problem: "hidden", scene: "", title: "", text: "숨긴 문제", at: "2026-12-05T00:00:00Z" },
  },
};
const answers = { w1: { text: "답", by: { model: "M" } } };
const ids = (l) => Array.from(l, (q) => q.id);

test("질문 줄: 그 문제의 것만 오래된 것부터, 지운 것은 뺀다", () => {
  const A = load();
  const list = A.thread(state, answers, "p1");
  assert.deepEqual(ids(list), ["w1", "w2"]);
  assert.equal(list[0].answer.text, "답");
  assert.equal(list[1].answer, null);
  assert.deepEqual(ids(A.thread({}, undefined, "p1")), []);
});

test("기록: 새것부터, 목록에 없는 문제와 지운 것은 뺀다", () => {
  const list = load().history(state, answers, [{ id: "p1", page: 3 }, { id: "p2", page: 4 }]);
  assert.deepEqual(ids(list), ["w3", "w2", "w1"]);
  assert.equal(list[0].of.page, 4);
});

test("개수와 아래 단추 글", () => {
  const A = load({ state, answers });
  assert.equal(A.badge(state, "p1"), 2);
  assert.equal(A.badge(state, "none"), 0);
  assert.match(A.button("p1"), /data-sa-open="p1"[^>]*>问 AI · 2</);
  assert.match(A.button("none"), />问 AI</);
});

test("답 없는 질문의 상태: 작업 중, 오류, 아무것도 없음", () => {
  const A = load();
  const job = (s, error) => [{ kind: "why", key: "w1", state: s, error }];
  assert.equal(A.status(job("queued"), "w1").wait, true);
  assert.equal(A.status(job("done"), "w1").wait, true); // 답을 받아 오는 중
  assert.deepEqual({ ...A.status(job("error", "실패"), "w1") }, { wait: false, error: "실패" });
  assert.deepEqual({ ...A.status([], "w1") }, { wait: false, error: "" });
});

test("추천 질문은 장면이 있고 없고에 따라 다르다", () => {
  const A = load();
  const scene = Array.from(A.blank(true, true).tips), whole = Array.from(A.blank(true, false).tips);
  assert.equal(scene.length, 3);
  assert.equal(whole.length, 3);
  assert.ok(scene.includes("这个式子是从哪里来的？"));
  assert.ok(whole.includes("请从头讲一下这道题"));
  assert.ok(scene.every((x) => !whole.includes(x)));
});

test("문제를 아직 안 골랐으면 안내만", () => {
  const b = load().blank(false, false);
  assert.equal(b.title, "选一道题就能提问");
  assert.equal(b.tips.length, 0);
});
