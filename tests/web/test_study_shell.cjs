const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

/* 화면 틀(shell.js): 도크 열고 닫기와 탭. 필요한 만큼만 흉내 낸 화면에서 돌린다 */
function el() {
  const on = {}, attrs = {};
  return {
    on, attrs, hidden: false, textContent: "", dataset: {}, style: { setProperty() {} },
    addEventListener: (n, f) => { on[n] = f; },
    setAttribute: (k, v) => { attrs[k] = v; }, getAttribute: (k) => attrs[k],
    querySelector: () => null, contains: () => false, focus() {},
  };
}
function load({ narrow = false, stored = null } = {}) {
  const ids = {}, events = [], listeners = {}, store = { "easyread-study-dock": stored };
  for (const id of ["stDock", "stBook", "stAsk", "stBookBtn", "stAskBtn", "stGrip"]) ids[id] = el();
  const tabs = { book: el(), ask: el() };
  ids.stDock.querySelector = (q) => (q.includes('"book"') ? tabs.book : q.includes('"ask"') && !q.includes("st-badge") ? tabs.ask : null);
  const PR = {
    ls: { get: (k, d) => store[k] || d, set: (k, v) => { store[k] = v; } },
    on: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
    emit: (n, d) => events.push([n, JSON.parse(JSON.stringify(d))]),
  };
  const document = {
    getElementById: (id) => ids[id] || null,
    body: { classList: { toggle() {}, add() {}, remove() {} }, dataset: {} },
    documentElement: el(),
  };
  const context = { PR, document, matchMedia: () => ({ matches: narrow }), innerWidth: 1440 };
  context.window = context;
  vm.createContext(context);
  const file = path.join(__dirname, "..", "..", "easyread", "web", "js", "study", "shell.js");
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: "shell.js" });
  const fire = (n, d) => (listeners[n] || []).forEach((f) => f(d));
  return { shell: PR.studyShell, ids, events, store, fire };
}
const state = (s) => ({ ...s.state() });
const names = (events) => events.map((e) => e[0]);

test("처음에는 책 탭. 좁은 창에서는 닫힌 채, 넓은 창에서는 기억한 대로", () => {
  assert.deepEqual(state(load().shell), { open: true, tab: "book" });
  assert.deepEqual(state(load({ narrow: true }).shell), { open: false, tab: "book" });
  assert.deepEqual(state(load({ stored: { open: false } }).shell), { open: false, tab: "book" });
});

test("열고 닫기와 탭: 바뀔 때만 한 번씩 알린다", () => {
  const { shell, events, ids, store } = load();
  shell.dock("book");
  assert.equal(events.length, 0);
  shell.dock("ask");
  assert.deepEqual(events, [["study-book", false], ["study-dock", { open: true, tab: "ask" }]]);
  assert.equal(ids.stBook.hidden, true);
  assert.equal(ids.stAsk.hidden, false);
  events.length = 0;
  shell.dock(null);
  assert.deepEqual(events, [["study-dock", { open: false, tab: "ask" }]]);
  assert.deepEqual({ ...store["easyread-study-dock"] }, { open: false });
  events.length = 0;
  shell.dock(null);
  assert.equal(events.length, 0);
});

test("위 단추는 같은 탭이 열려 있으면 닫고, 아니면 그 탭을 연다", () => {
  const { shell, ids } = load();
  ids.stAskBtn.on.click();
  assert.deepEqual(state(shell), { open: true, tab: "ask" });
  assert.equal(ids.stAskBtn.attrs["aria-pressed"], "true");
  assert.equal(ids.stBookBtn.attrs["aria-pressed"], "false");
  ids.stAskBtn.on.click();
  assert.equal(state(shell).open, false);
  ids.stBookBtn.on.click();
  assert.deepEqual(state(shell), { open: true, tab: "book" });
});

test("문제 찾기에 들어가면 책을 연다. 덮는 창에서는 열지 않는다", () => {
  const wide = load({ stored: { open: false } });
  wide.fire("study-now", { mode: "find" });
  assert.deepEqual(state(wide.shell), { open: true, tab: "book" });
  assert.ok(names(wide.events).includes("study-book"));
  wide.shell.dock(null);
  wide.fire("study-now", { mode: "find" });
  assert.equal(state(wide.shell).open, false);
  const small = load({ narrow: true });
  small.fire("study-now", { mode: "find" });
  assert.equal(state(small.shell).open, false);
});
