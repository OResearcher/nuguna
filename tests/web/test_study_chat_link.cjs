const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../../easyread/web/js/study/chat-link.js"), "utf8");
const plain = (v) => JSON.parse(JSON.stringify(v));
const POS = { step: "slow", title: "천천히 늘어요", at: "2/9", values: { L: 0.2 }, picked: "왜? → 반대로" };

function load(now, pos = POS) {
  const on = {}, went = [], calls = [], clicks = [], blocks = {};
  const PR = {
    mode: "study", icon: () => "", esc: (s) => String(s), toast: (s) => calls.push(["toast", s]), chatBlocks: { add: (k, v) => { blocks[k] = v; } },
    t: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    on: (name, fn) => { on[name] = fn; },
    studyLessonPos: (id) => (id === "p012-01" ? pos : null),
    studyLesson: { flash: (ids) => calls.push(["flash", ...ids]) },
    study: {
      now, problem: (id) => (id === "p012-01" ? { id, page: 12, no: 1, lesson: true } : null), go: (to) => { went.push(to); Object.assign(now, to); },
      refresh: async (id) => { calls.push(["refresh", id]); },
      backLesson: async (id, version) => { calls.push(["back", id, version]); if (version === 0) throw new Error("없어요"); return { lesson: { version: 9 } }; },
    },
  };
  const document = { addEventListener: (n, fn) => clicks.push(fn) };
  vm.runInNewContext(source, { window: { PR }, document, Map, Set });
  return { PR, on, went, calls, blocks, click: (b) => clicks[0]({ target: { closest: () => b } }) };
}
const button = (html, act) => {
  const tag = new RegExp('<button[^>]*data-foot="' + act + '"[^>]*>').exec(html)[0], row = { outerHTML: html };
  const dataset = {}; for (const [, k, v] of tag.matchAll(/data-([a-z]+)(?:="([^"]*)")?/g)) dataset[k] = v || "";
  return { dataset, row, closest: () => row };
};

test("배우는 중이면 단계·값·고른 답이 함께 간다", () => {
  assert.deepEqual(plain(load({ mode: "learn", problem: "p012-01" }).PR.chatContext()),
    { study: { problem: "p012-01", step: "slow", values: { L: 0.2 }, picked: "왜? → 반대로" }, label: "第 12 页 1 题 · 천천히 늘어요 · 2/9" });
  assert.deepEqual(plain(load({ mode: "learn", problem: "p012-01" }, null).PR.chatContext()), { study: { problem: "p012-01" }, label: "第 12 页 1 题" });
  assert.deepEqual(plain(load({ mode: "skim", problem: "p012-01" }).PR.chatContext().study), { problem: "p012-01" });
});

test("문제가 없거나 문제 찾기 화면이면 맥락이 없다", () => {
  for (const now of [{ mode: "find", problem: "p012-01" }, { mode: "learn", problem: "" }, { mode: "learn", problem: "gone" }]) assert.equal(load(now).PR.chatContext(), null);
});

test("채팅의 자리 표시를 누르면 그 문제로. 옛 기록의 scene 도 받는다", () => {
  const { on, went } = load({ mode: "find" });
  on["chat-study-open"]({ problem: "p012-01", step: "slow" });
  on["chat-study-open"]({ problem: "p012-01", scene: "read" });
  on["chat-study-open"]({ problem: "gone" });
  assert.deepEqual(plain(went), [{ mode: "learn", problem: "p012-01", scene: "slow" }, { mode: "learn", problem: "p012-01", scene: "read" }]);
});

test("고친 해설은 곧바로 다시 받아 그 단계를 보여 준다. 다른 문제를 보고 있으면 옮기지 않는다", async () => {
  const here = load({ mode: "learn", problem: "p012-01", scene: "a" });
  here.on["study-edited"]({ problem: "p012-01", steps: ["b"], show: "b" });
  await new Promise(setImmediate);
  assert.deepEqual(plain(here.went), [{ scene: "b" }]);
  assert.deepEqual(here.calls, [["refresh", "p012-01"], ["flash", "b"]]);
  const away = load({ mode: "learn", problem: "p012-02", scene: "a" });
  away.on["study-edited"]({ problem: "p012-01", steps: ["b"], show: "b" });
  await new Promise(setImmediate);
  assert.deepEqual([away.went.length, away.calls], [0, [["refresh", "p012-01"]]]);
});

test("답 아래의 줄: 되돌리면 그 답이 고치기 전으로, 다시 적용하면 마지막 판으로", async () => {
  const { PR, went, calls, click } = load({ mode: "find" });
  assert.equal(PR.chatFoot({ study_turn: "" }), "");
  assert.equal(PR.chatFoot({ study_turn: "t0", study_edits: [] }), "");
  const m = { study_turn: "t1", study_edits: [{ problem: "p012-01", version: 4, steps: ["a"], show: "a" }, { problem: "p012-01", version: 5, steps: ["a", "b"], show: "b" }] };
  const html = PR.chatFoot(m);
  assert.match(html, /· 2 步/);
  await click(button(html, "show"));
  assert.deepEqual(plain(went), [{ mode: "learn", problem: "p012-01", scene: "b" }]);
  const undo = button(html, "back");
  await click(undo);
  assert.deepEqual(calls.pop(), ["back", "p012-01", 3]);
  assert.match(undo.row.outerHTML, /已撤销修改/);
  assert.match(PR.chatFoot(m), /已撤销修改/, "대화를 다시 그려도 되돌린 채로");
  const redo = button(undo.row.outerHTML, "back");
  await click(redo);
  assert.deepEqual(calls.pop(), ["back", "p012-01", 5]);
  assert.match(redo.row.outerHTML, /讲解已修改/);
});

test("옛 고치기 제안은 한 줄 안내로만 남는다", () => {
  assert.doesNotMatch(load({ mode: "find" }).blocks["nuguna-edit"].render("{}"), /button/);
});

test("논문 모드에는 아무것도 달지 않는다", () => {
  const PR = { mode: "paper" };
  vm.runInNewContext(source, { window: { PR } });
  assert.equal(PR.chatContext, undefined);
});
