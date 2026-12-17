const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "easyread", "web", "js", "tabs.js"), "utf8");

/* 탭 줄: DOM 은 꼭 필요한 만큼만 흉내 낸다. 프레임의 src 와 주소 해시를 보고 확인한다 */
function el(tag) {
  const node = {
    tag, children: [], dataset: {}, style: {}, attrs: {}, listeners: {}, textContent: "", id: "", className: "", src: "",
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, toggle(c, on) { (on ?? !this._s.has(c)) ? this._s.add(c) : this._s.delete(c); } },
    append(...c) { this.children.push(...c); }, remove() {}, scrollIntoView() {},
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(n, f) { this.listeners[n] = f; },
    contentWindow: { focus() {}, document: {}, PR: undefined },
  };
  return node;
}
function boot(hash = "", search = "") {
  const strip = el("div"), panes = el("div"), notes = [], replaced = [];
  const nodes = { "#tabs": strip, "#panes": panes, "#newTab": el("button"), "#message": el("div") };
  const location = { href: "http://127.0.0.1:8800/" + search + hash, origin: "http://127.0.0.1:8800", hash, search };
  const context = {
    URL, URLSearchParams, location, console, requestAnimationFrame: (f) => f(), MutationObserver: class { observe() {} disconnect() {} },
    history: { replaceState(_, __, url) { replaced.push(String(url)); } },
    document: { querySelector: (s) => nodes[s] || null, createElement: el, addEventListener() {}, documentElement: { dataset: {} }, title: "" },
    fetch: async () => { throw new Error("no network"); },
  };
  context.window = context;
  context.window.PR = { t: (s) => s };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: "tabs.js" });
  return { tabs: context.easyreadTabs, panes, replaced, hash: () => (replaced.length ? new URL(replaced[replaced.length - 1]).hash : "") };
}
const frames = (panes) => panes.children.map((f) => [f.id, f.src]);

test("/study/<id> 는 study-<id> 탭으로 열린다", async () => {
  const { tabs, panes } = boot();
  await tabs.open("/study/abc123");
  assert.deepEqual(frames(panes), [["pane-library", "/"], ["pane-study-abc123", "http://127.0.0.1:8800/study/abc123"]]);
  /* 같은 문서를 다시 열면 탭을 새로 만들지 않는다 */
  await tabs.open("/study/abc123");
  assert.equal(panes.children.length, 2);
});

test("저장과 복원은 study= 를 따로 쓴다", async () => {
  const first = boot();
  await first.tabs.open("/read/p1");
  await first.tabs.open("/study/s1");
  const hash = first.hash();
  const params = new URLSearchParams(hash.slice(1));
  assert.deepEqual(params.getAll("paper"), ["p1"]);
  assert.deepEqual(params.getAll("study"), ["s1"]);
  assert.equal(params.get("active"), "study-s1");
  const second = boot(hash);
  assert.deepEqual(frames(second.panes).map((f) => f[0]), ["pane-library", "pane-p1", "pane-study-s1"]);
  assert.equal(second.panes.children[2].src, "/study/s1");
  assert.equal(second.panes.children[1].src, "/read/p1");
});

test("/read/ 는 그대로 열린다", async () => {
  const { tabs, panes } = boot();
  await tabs.open("/read/abc");
  assert.deepEqual(frames(panes), [["pane-library", "/"], ["pane-abc", "http://127.0.0.1:8800/read/abc"]]);
});

test("다른 주소와 잘못된 글자는 열지 않는다", async () => {
  const { tabs, panes } = boot("#study=a/b&study=ok1");
  assert.deepEqual(frames(panes).map((f) => f[0]), ["pane-library", "pane-study-ok1"]);
  await tabs.open("/study/a b");
  await tabs.open("/study/");
  await tabs.open("/other/x");
  assert.equal(panes.children.length, 2);
});
