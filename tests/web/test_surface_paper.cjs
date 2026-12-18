const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = (name) => fs.readFileSync(path.join(__dirname, "../../easyread/web/js/reader/" + name + ".js"), "utf8");

/* 가짜 화면: surfaces.js 와 anchor.js 를 올린다 */
function load({ mode = "paper", store = "server", notes = [] } = {}) {
  const events = {};
  const classes = new Set();
  const bar = {
    classList: { add: (s) => classes.add(s), remove: (s) => classes.delete(s), contains: (s) => classes.has(s) },
    toggleAttribute: () => {}, hasAttribute: () => false, offsetWidth: 400, offsetHeight: 36, style: {},
    addEventListener: () => {},
  };
  const scope = { normalize: () => {} };
  const PR = {
    mode, pid: "doc1", t: (s) => s, state: { discussion: { entries: [] }, reader: { notes: {} } }, store: { mode: store },
    prefs: {}, HL_COLORS: [], noteEl: () => null, throttle: (fn) => fn, icon: () => "", debounce: (fn) => fn, emit: () => {},
    $: (q) => (q === "#selbar" ? bar : scope), $$: () => [], myNotes: () => notes,
    blockById: { b1: { id: "b1", page: 2 } }, order: { b1: 1 },
  };
  const location = { href: "" };
  const document = { addEventListener: (e, fn) => { events[e] = fn; }, getElementById: () => null };
  const window = { PR, getSelection: () => null };
  const context = { window, document, location, getSelection: () => null, innerWidth: 1000, innerHeight: 800, setTimeout: (fn) => fn() };
  vm.runInNewContext(source("surfaces") + "\n" + source("anchor"), context);
  return { PR, bar, location, context };
}

const buttons = (extra, selected = {}) => {
  const { PR, bar } = load({ store: extra });
  PR.showSelectionBar({ anchor: "b1", quote: "x", rect: { left: 0, top: 100, bottom: 120, width: 10 }, ...selected });
  return [...bar.innerHTML.matchAll(/data-s="([a-z-]+)"/g)].map((m) => m[1]);
};

test("논문 선택 막대: 번역은 server 일 때만, 원문은 side·parts·math 면 숨김", () => {
  assert.deepEqual(buttons("server"), ["note", "paper-note", "question", "translate", "en", "copy"]);
  assert.deepEqual(buttons("static"), ["note", "paper-note", "question", "en", "copy"]);
  for (const hidden of [{ side: "en" }, { parts: [{}, {}] }, { math: true }]) assert.ok(!buttons("server", hidden).includes("en"));
});

test("applyMarks: 지금 그려지지 않는 앵커는 '잃음'으로 세지 않는다", () => {
  const note = { id: "n1", anchor: "b1", quote: "x" };
  const paper = load({ notes: [note] });
  paper.PR.applyMarks();
  assert.equal(paper.PR.quoteLost("n1"), true);  // 논문 모드: 화면에서 못 찾았다
  const study = load({ mode: "study", notes: [note] });
  study.PR.applyMarks();
  assert.equal(study.PR.quoteLost("n1"), false);
});

test("노트 패널의 순서와 묶음 머리는 표면 엔진을 따른다", () => {
  const notes = [{ id: "s", anchor: "study/p/1/1", created: "1" }, { id: "b", anchor: "b1", created: "2" }, { id: "h", anchor: "head", created: "3" }];
  const { PR, context } = load({ notes });
  PR.surfaces.add({ id: "study", mode: "study", owns: (a) => a.startsWith("study/"), where: () => ({ order: -5, section: "12쪽 1번" }) });
  const panel = { addEventListener: () => {} };
  Object.assign(PR, { $: () => panel, plain: (s) => s, textFor: () => "", unlink: (s) => s, noteMedia: { has: () => false }, anchorOfEntry: (e) => e.anchor });
  PR.state.paper = { meta: {}, blocks: [] };
  context.window.addEventListener = () => {};
  vm.runInNewContext(source("notespanel"), context);
  const md = PR.notesMarkdown({ note: true, highlight: true });
  assert.deepEqual(md.split("\n").filter((l) => l.startsWith("### ")), ["### 论文开头", "### 12쪽 1번"]);
  assert.equal(PR.surfaces.where("b1").section, "第 {page} 页 · 论文开头");
});

test("문제집 모드의 jumpTo: 논문 앵커는 /read/ 로, 문제집 앵커는 표면의 go 로", () => {
  const { PR, location, context } = load({ mode: "study" });
  const went = [];
  PR.surfaces.add({ id: "study", mode: "study", owns: (a) => a.startsWith("study/"), go: (a) => went.push(a) });
  PR.on = () => {};
  PR.$ = () => ({ addEventListener: () => {} });
  context.window.addEventListener = () => {};
  context.matchMedia = () => ({ matches: false, addEventListener: () => {} });
  vm.runInNewContext(source("actions"), context);
  PR.jumpTo("b-study/p/1/1");
  assert.deepEqual(went, ["study/p/1/1"]);
  assert.equal(location.href, "");
  PR.jumpTo("b-b1");
  assert.equal(location.href, "/read/doc1#b-b1");
});
