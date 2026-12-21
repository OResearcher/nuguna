const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

/* 작은 DOM: 요소와 글 노드, closest 는 시험에 쓰는 세 선택자만 */
function el(attrs, kids) {
  const node = {
    nodeType: 1, attrs, childNodes: kids || [], parentElement: null, classes: new Set(), scrolled: [],
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    closest(sel) {
      const key = /data-st-anchor/.test(sel) ? "data-st-anchor" : "data-st-text";
      for (let n = node; n; n = n.parentElement) if (key in n.attrs) return n;
      return null;
    },
    contains(n) { for (; n; n = n.parentElement) if (n === node) return true; return false; },
    querySelectorAll: () => node.childNodes.filter((c) => c.nodeType === 1 && "data-st-text" in c.attrs),
    matches: () => false,
    scrollIntoView(o) { node.scrolled.push(o); },
  };
  node.classList = { add: (c) => node.classes.add(c), remove: (c) => node.classes.delete(c) };
  node.childNodes.forEach((c) => (c.parentElement = node));
  return node;
}
const text = (data) => ({ nodeType: 3, data, textContent: data, parentElement: null });
const allText = (n) => (n.nodeType === 3 ? n.data : n.childNodes.map(allText).join(""));
function range(startContainer, endContainer, endOffset) {
  const r = {
    startContainer, endContainer, startOffset: 0, endOffset: endOffset ?? endContainer.data.length, collapsed: false,
    intersectsNode: () => true, getBoundingClientRect: () => "rect",
    cloneRange: () => Object.assign({}, r), setStart() {}, setEnd() {},
    cloneContents: () => text("고른 글"),
  };
  return r;
}

function boot(opts = {}) {
  const subs = {}, gone = [], replaced = [], marks = [];
  const title = text("작은 m은"), body = text("1,000분의 1이에요"), chip = text("용어");
  const scene = el({ "data-st-anchor": opts.anchor || "study/p/p1/s1" },
    [el({ "data-st-text": "" }, [title]), el({}, [chip]), el({ "data-st-text": "" }, [body])]);
  const other = text("다른 장면");
  el({ "data-st-anchor": "study/p/p1/s2" }, [el({ "data-st-text": "" }, [other])]);
  const mark = el({});
  marks.push(mark);
  const problems = opts.problems || [
    { id: "p2", page: 13, no: 1, text: "" },
    { id: "p1", page: 12, no: 1, text: "Original **text**" },
  ];
  const ctx = vm.createContext({ URLSearchParams, setTimeout: () => 0 });
  ctx.window = ctx;
  ctx.location = { hash: opts.hash || "", pathname: "/study/doc", search: "", href: "" };
  ctx.history = { state: null, replaceState: (s, t, u) => replaced.push(u) };
  ctx.matchMedia = () => ({ matches: true });
  ctx.document = {
    querySelector: (sel) => (sel === "#stLesson [data-st-anchor]" && !opts.noScene ? scene : null),
    querySelectorAll: (sel) => (sel.includes('data-note="n1"') ? marks : []),
  };
  const PR = ctx.PR = {
    mode: opts.mode || "study", pid: "doc", store: { mode: opts.store || "server" },
    state: { paper: { meta: opts.meta || {} } },
    t: (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s),
    on: (n, fn) => (subs[n] = subs[n] || []).push(fn),
    emit: (n, d) => (subs[n] || []).forEach((fn) => fn(d)),
    myNotes: () => opts.notes || [],
    applyMarks: (a) => gone.push(["marks", a]),
    mathSelectionRange: (r) => r,
    selectionMarkdown: () => "md",
    anchorText: {
      fullText: (roots) => roots.map(allText).join(""),
      findQuote: (full, q) => full.indexOf(q),
    },
    selectionPart: (roots, r, anchor, key) => ({ anchor, key, start: 0, quote: PR.anchorText.fullText(roots), prefix: "", suffix: "" }),
  };
  const data = { problems, jobs: [] };
  if (PR.mode === "study") {
    PR.study = {
      plain: (s) => String(s == null ? "" : s).replace(/\[\[[abct]\|([^\]]*)\]\]/g, "$1").replace(/\*\*|\$/g, ""),  // 진짜 함수의 시험은 test_study_core.cjs
      data, now: Object.assign({ mode: "learn", problem: "p1", scene: "s1" }, opts.now),
      lessons: { p1: { lesson: { scenes: [{ id: "s1", title: "**작은** $m$은" }, { id: "s2", title: "둘째" }] }, concept: null } },
      problem: (id) => problems.find((p) => p.id === id) || null,
      go(to) { Object.assign(this.now, to); gone.push(["go", to]); },
    };
    PR.studyLesson = {
      state: () => ({ idx: 0, scenes: PR.study.lessons.p1.lesson.scenes }),
      expand: (lesson) => lesson.scenes,
    };
  }
  for (const f of ["reader/surfaces.js", "study/surface.js"]) vm.runInContext(read("easyread/web/js/" + f), ctx);
  return { PR, ctx, gone, replaced, mark, title, body, chip, other, scene, s: PR.surfaces.get("study") };
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test("앵커 코덱 왕복: id 에 -, /, 한글이 있어도", () => {
  const { PR } = boot();
  const a = PR.studyAnchor.encode({ problem: "p-1/가 나", scene: "장면/2#" });
  assert.equal(a.split("/").length, 4);
  assert.deepEqual(plain(PR.studyAnchor.decode(a)), { kind: "p", scene: "장면/2#", problem: "p-1/가 나" });
  const c = PR.studyAnchor.encode({ concept: "c-6f/개념", scene: "make" });
  assert.deepEqual(plain(PR.studyAnchor.decode(c)), { kind: "c", scene: "make", concept: "c-6f/개념" });
  for (const bad of ["b12", "study/p/x", "study/x/a/b", "study/p/%/a", ""]) assert.equal(PR.studyAnchor.decode(bad), null, bad);
  assert.equal(PR.surfaces.of(a).id, "study");
});

test("read: 장면 안의 글만, 원문·place·label, 장면 밖이나 걸친 선택은 null", () => {
  const { PR, title, body, chip, other } = boot();
  const got = PR.surfaces.read(range(title, body));
  assert.equal(got.surface, "study");
  assert.equal(got.anchor, "study/p/p1/s1");
  assert.equal(got.key, got.anchor);
  assert.equal(got.quote, "작은 m은1,000분의 1이에요", "용어 단추 글은 빠진다");
  assert.equal(got.sourceText, "Original **text**");
  assert.equal(got.markdown, "md");
  assert.equal(got.rect, "rect");
  assert.equal(got.quoteContent.length, 2);
  assert.deepEqual(plain(got.place), { problem: "p1", scene: "s1", page: 12, no: 1, label: "第 12 页 1 题 · 작은 m은" });
  assert.equal(PR.surfaces.get("study").place(got), got.place);
  assert.equal(PR.surfaces.read(range(title, other)), null, "여러 장면");
  assert.equal(PR.surfaces.read(range(chip, body)), null, "글 밖에서 시작");
  assert.equal(PR.surfaces.read(range(title, chip)), null, "글 밖에서 끝");
  assert.ok(PR.surfaces.read(range(title, chip, 0)), "끝이 다음 요소의 0 번째면 고른 글이 없다");
  assert.equal(boot({ now: { mode: "recall" } }).PR.surfaces.read(range(title, body)), null);
  assert.equal(boot({ mode: "paper" }).PR.surfaces.read(range(title, body)), null);
});

test("locate·scope·shown: 지금 그려진 장면만", () => {
  const { s, scene } = boot();
  assert.equal(s.shown("study/p/p1/s1"), true);
  assert.equal(s.shown("study/p/p1/s2"), false);
  assert.equal(s.scope(), scene);
  assert.equal(s.scope("study/p/p1/s2"), null);
  assert.equal(s.host("study/p/p1/s1"), scene);
  const at = s.locate({ anchor: "study/p/p1/s1", quote: "1,000" });
  assert.equal(at.i, "작은 m은".length);
  assert.equal(at.el.length, 2);
  assert.equal(s.locate({ anchor: "study/p/p1/s1", quote: "없는 말" }), null);
  assert.equal(boot({ mode: "paper" }).s.scope(), null);
});

test("where: 문제집 모드는 책 순서×1000+장면, 논문 모드는 note.place", () => {
  const study = boot().s;
  assert.deepEqual(plain(study.where("study/p/p1/s2")), { order: 1, section: "第 12 页 1 题 · 둘째", page: 12 });
  assert.equal(study.where("study/p/p2/s1").order, 1000);
  const place = { problem: "p2", page: 13, no: 1, label: "저장한 이름" };
  assert.deepEqual(plain(study.where("study/c/c1/make", { place })), { order: 1000, section: "저장한 이름", page: 13 }, "개념 장면은 place 의 문제");
  assert.equal(study.where("study/c/c1/make").page, 12, "place 가 없으면 지금 문제");
  const paper = boot({ mode: "paper" }).s;
  assert.deepEqual(plain(paper.where("study/p/p2/s1", { place })), { order: 13001, section: "저장한 이름", page: 13 });
  assert.equal(paper.where("study/p/p2/s1").section, "习题集");
  assert.equal(paper.where("study/p/p2/s1", { place: { page: 12, no: "1" } }).order, 12001, "문제 번호는 글자로도 온다");
});

test("link: 서버의 책에서만", () => {
  const a = "study/p/p1/s1";
  assert.equal(boot({ mode: "paper" }).s.link(a, "n1"), "/study/doc#a=" + encodeURIComponent(a) + "&n=n1");
  assert.equal(boot().s.link(a), "/study/doc#a=" + encodeURIComponent(a));
  assert.equal(boot({ store: "static" }).s.link(a, "n1"), "");
  assert.equal(boot({ meta: { source_type: "web" } }).s.link(a, "n1"), "");
});

test("tools: 번역은 서버에서, 원문은 원래 글이 있을 때", () => {
  const all = { pens: true, note: true, docNote: true, question: true, ask: true, copy: true };
  assert.deepEqual(plain(boot().s.tools({ sourceText: "x" })), Object.assign({ translate: true, original: true }, all));
  assert.deepEqual(plain(boot({ store: "static" }).s.tools({ sourceText: "" })), Object.assign({ translate: false, original: false }, all));
  assert.equal(boot().s.noteHome, "panel");
  assert.equal(boot().s.cite("study/p/p1/s1"), true);
});

test("go: 다른 장면이면 옮기고 그려진 뒤에 표시를 보인다. 같은 장면이면 바로", () => {
  const { s, PR, gone, mark } = boot({ notes: [{ id: "n1", place: { problem: "p2" } }] });
  assert.equal(s.go("study/c/c1/make", { note: "n1" }), true);
  assert.deepEqual(plain(gone.at(-1)), ["go", { mode: "learn", problem: "p2", scene: "concept/make" }]);
  assert.equal(mark.scrolled.length, 0);
  PR.emit("study-scene", { anchor: "study/c/c1/make" });
  assert.deepEqual(gone.at(-1), ["marks", "study/c/c1/make"]);
  assert.deepEqual(plain(mark.scrolled), [{ block: "center", behavior: "auto" }]);
  assert.ok(mark.classes.has("active"));
  PR.emit("study-scene", { anchor: "study/c/c1/make" });
  assert.equal(mark.scrolled.length, 1, "한 번만");

  const here = boot();
  assert.equal(here.s.go("study/p/p1/s1", { note: "n1" }), true);
  assert.equal(here.gone.length, 0);
  assert.equal(here.mark.scrolled.length, 1);
  assert.equal(here.s.go("study/p/none/s1"), false);
  assert.equal(here.s.canGo("study/p/p2/s1"), true);
  assert.equal(here.s.canGo("study/p/none/s1"), false);
  assert.equal(boot({ mode: "paper" }).s.go("study/p/p1/s1"), false);
});

test("도착: #a= 주소는 study-open 뒤에 한 번 가고 hash 를 지운다", () => {
  const { PR, gone, replaced, ctx } = boot({ hash: "#a=" + encodeURIComponent("study/p/p2/s1") + "&n=n1" });
  assert.equal(gone.length, 0);
  PR.emit("study-open", {});
  assert.deepEqual(plain(gone), [["go", { mode: "learn", problem: "p2", scene: "s1" }]]);
  assert.deepEqual(replaced, ["/study/doc"]);
  ctx.location.hash = "";
  PR.emit("study-open", {});
  assert.equal(gone.length, 1);
  const none = boot({ hash: "#b-3" });
  none.PR.emit("study-open", {});
  assert.equal(none.gone.length + none.replaced.length, 0);
});
