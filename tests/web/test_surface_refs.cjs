const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = name => fs.readFileSync(path.join(__dirname, "../../easyread/web/js/reader", name + ".js"), "utf8");
const SCENE = "study/p/%EB%AC%B8%EC%A0%9C(1)/s1";

function setup() {
  const calls = { go: [], host: [], rows: [] }, events = {};
  const el = () => ({ dataset: {}, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {}, addEventListener() {}, remove() {} });
  const host = { appendChild: row => calls.rows.push(row) };
  let links = [];
  const PR = {
    mode: "study",
    t: (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s,
    esc: s => String(s), icon: () => "", debounce: fn => fn,
    on: (name, fn) => { events[name] = fn; },
    $: () => el(), $$: () => [],
    blockById: { p1: { type: "para" } }, textFor: () => "", blockKeys: () => [], sectionOf: () => "3 방법",
    paperNoteEditor: { getBody: () => "" },
    state: { reader: {} },
    mdBlocks: () => "",
  };
  const document = {
    body: el(), addEventListener() {},
    createElement(tag) {
      if (tag !== "template") return el();
      return { content: { querySelectorAll: () => links }, set innerHTML(v) {} };
    },
  };
  const context = { window: { PR }, document };
  vm.runInNewContext(source("surfaces"), context);
  PR.surfaces.add({ id: "paper", cite: a => !!PR.blockById[a] || a === "head" });
  PR.surfaces.add({
    id: "study", mode: "study", owns: a => a.startsWith("study/"),
    where: () => ({ order: 1, section: "12쪽 1번 · 장면", page: 12 }),
    host: a => { calls.host.push(a); return host; },
    go: a => { calls.go.push(a); return true; },
  });
  vm.runInNewContext(source("chat-references"), context);
  vm.runInNewContext(source("paper-note-sources"), context);
  return { PR, calls, events, context, setLinks: hrefs => {
    links = hrefs.map(href => ({ getAttribute: () => href, closest: () => null, parentElement: { textContent: "quote" } }));
  } };
}

test("study anchors can be quoted and are named by the surface; paper names are unchanged", () => {
  const { PR } = setup();
  const st = { refs: [] };
  const panel = { addEventListener() {} };
  const refs = PR.createChatReferences(st, () => panel, () => {}, () => {}, () => {});
  assert.equal(refs.add(SCENE, "작은 m"), true);
  assert.equal(refs.label(st.refs[0]), "12쪽 1번 · 장면 · 「작은 m」");
  assert.equal(refs.add("p1", "hello"), true);
  assert.equal(refs.label(st.refs[1]), "3 방법 · 「hello」");
  assert.equal(refs.add("missing", "x"), false);
  assert.equal(refs.add("head", ""), false);
});

test("source links round-trip study anchors and keep the old paper form", () => {
  const { PR } = setup();
  assert.equal(PR.noteSource.href("p1"), "#b-p1");
  assert.equal(PR.noteSource.anchor("#b-p1"), "p1");
  for (const anchor of [SCENE, "study/c/a_b!*'~.x/y-z"]) {
    const href = PR.noteSource.href(anchor);
    assert.match(href, /^#b-[\w-]+$/);  // the editor's quote card and markdown renderer only accept this
    assert.equal(PR.noteSource.anchor(href), anchor);
  }
});

test("badges sit on the surface host and follow a redrawn study scene", () => {
  const { PR, calls, events, setLinks } = setup();
  setLinks([PR.noteSource.href(SCENE)]);
  events["study-scene"]({ anchor: SCENE });
  assert.deepEqual(calls.host, [SCENE]);
  assert.equal(calls.rows.length, 1);
});

test("the chat go button and the note source link call the engine", () => {
  const { PR, calls } = setup();
  assert.equal(PR.surfaces.canGo(SCENE), true);
  assert.match(source("chat"), /if \(c === "go"\) return PR\.surfaces\.go\(b\.dataset\.anchor\);/);
  assert.match(source("paper-note-editor"), /PR\.surfaces\.go\(id, \{ instant: true \}\);/);
  PR.surfaces.go(SCENE);
  assert.deepEqual(calls.go, [SCENE]);
});
