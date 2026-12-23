/* 대화 목록: 거르기, 여럿 고르기, 지우기와 되돌리기 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.join(__dirname, "../../easyread/web/js/reader");
const settled = () => new Promise((resolve) => setImmediate(resolve));

function make(over = {}) {
  const calls = [], toasts = [];
  const node = { scrollTop: 0, innerHTML: "", contains: () => false, querySelectorAll: () => [] };
  const PR = {
    pid: "x", t: (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s), esc: (s) => String(s ?? ""), md: (s) => s, icon: () => "", shortTime: (s) => s,
    canChat: () => true, $: (sel) => (sel.endsWith(".ch-list") ? node : null), toast: (text, action) => toasts.push({ text, action }), confirm: async () => true,
    chatContext: () => ({ study: { problem: "p1" } }),
    api: async (url, opts) => { calls.push([url.split("/chat/")[1], JSON.parse(JSON.stringify(opts.body))]); return over.api ? over.api(url, opts.body) : { deleted: opts.body.threads, busy: [], batch: "b", threads: [], trash: [] }; },
  };
  const ctx = { window: { PR }, document: { activeElement: null } };
  for (const f of ["pick.js", "chat-list.js"]) vm.runInNewContext(fs.readFileSync(path.join(root, f), "utf8"), ctx);
  const st = { listOpen: true, cur: "b", streaming: null, threads: [
    { id: "a", title: "하나", mode: "study", updated: "4", messages: [{ study: { problem: "p1" } }] },
    { id: "b", title: "둘", mode: "study", updated: "3", messages: [{ study: { problem: "p2" } }] },
    { id: "c", title: "셋", updated: "2", messages: [{ study: { problem: "p1" } }] },
    { id: "d", title: "넷", mode: "paper", updated: "1", messages: [{}] },
  ] };
  const left = [], list = PR.createChatList(st, { render() {}, left: () => { left.push(st.cur); st.cur = null; } });
  const act = async (c, data = {}, e) => { const did = list.act(c, { dataset: { c, ...data }, checked: data.checked !== false }, e); await settled(); return did; };
  const shown = () => [...list.html().matchAll(/data-(?:t|id)="(\w)"/g)].map((m) => m[1]);
  return { PR, st, list, act, shown, calls, toasts, left, html: () => list.html() };
}

test("종류와 지금 문제로 거르고, 보이는 것만 모두 고른다", async () => {
  const r = make();
  assert.deepEqual(r.shown(), ["a", "b", "c", "d"]);
  await r.act("list-filter", { f: "here" });
  assert.deepEqual(r.shown(), ["a", "c"]);
  await r.act("list-filter", { f: "study" });
  await r.act("pick-start"); await r.act("pick-all");
  await r.act("pick-del");
  assert.deepEqual(r.calls, [["delete", { threads: ["a", "b", "c"] }]]);
  assert.deepEqual([r.st.threads.map((t) => t.id), r.left], [["d"], ["b"]]);
});

test("거르기를 바꾸면 안 보이는 것은 고른 데서 빠진다", async () => {
  const r = make();
  await r.act("pick-start"); await r.act("pick-all");
  await r.act("list-filter", { f: "paper" });
  await r.act("list-filter", { f: "all" });
  await r.act("pick-del");
  assert.deepEqual(r.calls[0][1].threads, ["d"]);
});

test("Shift 로 사이를 한꺼번에 고르고, 답하는 중인 대화는 빠진다", async () => {
  const r = make();
  r.st.streaming = {};
  await r.act("pick-start");
  await r.act("pick-row", { id: "a" });
  await r.act("pick-row", { id: "d" }, { shiftKey: true });
  assert.match(r.html(), /已选 3 个/);
  assert.match(r.html(), /data-id="b" disabled/);
  await r.act("pick-all");
  assert.match(r.html(), /已选 0 个/);
});

test("보내지 못한 대화는 서버에 묻지 않고 지운다", async () => {
  const r = make();
  r.st.threads.unshift({ id: "local", local: true, title: "새", messages: [] });
  r.list.remove("local"); await settled();
  assert.deepEqual([r.calls, r.toasts[0].text, r.toasts[0].action], [[], "已删除 1 个对话", null]);
});

test("지운 대화는 목록에서 하나씩 되돌리고 모두 비운다", async () => {
  const back = { id: "z", title: "옛", updated: "3.5", messages: [] };
  const r = make({ api: (url) => (url.endsWith("restore") ? { restored: ["z"], threads: [back], trash: [{ id: "y", title: "y", count: 2 }] } : { trash: [] }) });
  r.st.trash = [{ id: "z", title: "옛", count: 0 }, { id: "y", title: "y", count: 2 }];
  assert.match(r.html(), /已删除的对话 2/);
  await r.act("bin-open"); await r.act("bin-back", { id: "z" });
  assert.deepEqual([r.calls[0], r.st.threads.map((t) => t.id)], [["restore", { threads: ["z"] }], ["a", "z", "b", "c", "d"]]);
  await r.act("bin-empty"); await settled();
  assert.deepEqual([r.calls[1][0], r.st.trash], ["purge", []]);
});

test("실패하면 목록은 그대로이고 까닭을 알린다", async () => {
  const r = make({ api: () => { throw new Error("끊김"); } });
  r.list.remove("a"); await settled();
  assert.equal(r.st.threads.length, 4);
  assert.equal(r.toasts[0].text, "操作没有完成：끊김");
});

test("Esc 는 한 겹씩 물러난다", async () => {
  const r = make();
  await r.act("pick-start");
  assert.equal(r.list.back(), true); assert.equal(r.st.listOpen, true);
  assert.equal(r.list.back(), true); assert.equal(r.st.listOpen, false);
  assert.equal(r.list.back(), false);
});
