const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const web = path.join(__dirname, "../../easyread/web/js");
const read = (p) => fs.readFileSync(path.join(web, p), "utf8");
const BLOCK = (ops) => "```nuguna-edit\n" + JSON.stringify({ problem: "p1", ops }) + "\n```";
const plain = (x) => JSON.parse(JSON.stringify(x)); // vm 안의 객체는 realm 이 달라 비교 전에 평평하게
const OPS = [{ op: "edit", scene: "s1", title: "새 제목" }];

/* 채팅 블록 엔진과 edits.js 를 가짜 PR 위에 올린다 */
function load({ now = { mode: "learn", problem: "p1", scene: "s1" }, edits = [], scenes = ["s1", "s2", "s3"] } = {}) {
  const on = {}, calls = { relesson: [], go: [], load: 0, api: [], flash: [], say: [] };
  let list = scenes.slice();
  const PR = {
    mode: "study", esc: (s) => String(s), icon: () => "", t: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]),
    on: (n, fn) => { (on[n] = on[n] || []).push(fn); },
    emit: (n, d) => (on[n] || []).forEach((fn) => fn(d)),
    study: {
      now, lessons: { p1: { lesson: { scenes: [{ id: "s1", title: "옛 제목" }] } } }, data: { problems: [{ id: "p1", page: 3, no: 2 }, { id: "p2", page: 4, no: 1 }], jobs: [] },
      problem: (id) => [{ id: "p1", page: 3, no: 2 }, { id: "p2", page: 4, no: 1 }].find((p) => p.id === id) || null,
      api: async (p, body) => { calls.api.push([p, body]); return p.startsWith("edits/") ? { edits } : { version: 5, scenes: ["s2"], removed: [] }; },
      lesson: async (id) => ({ lesson: { scenes: [] } }),
      relesson: async (id, shared) => { calls.relesson.push([id, shared]); if (PR.study.after) list = PR.study.after; },
      load: async () => { calls.load++; },
      go: (to) => { calls.go.push(to); Object.assign(now, to); },
      setting: (k, d) => d, set: () => {}, rich: (s) => s, paras: (s) => s || "", tex: (s) => s,
    },
    studyLesson: { state: () => ({ scenes: list.map((id) => ({ id })) }), flash: (ids) => calls.flash.push(ids) },
  };
  const el = { className: "", setAttribute() {}, textContent: "" };
  const clicks = [];
  const document = {
    body: { appendChild: (e) => { Object.defineProperty(e, "textContent", { set: (v) => calls.say.push(v), get: () => "" }); } },
    createElement: () => ({ className: "", setAttribute() {} }), addEventListener: (n, fn) => { if (n === "click") clicks.push(fn); },
    querySelector: () => null, querySelectorAll: () => [],
  };
  const ctx = { window: { PR }, document, CSS: { escape: (s) => s } };
  vm.runInNewContext(read("reader/chat-blocks.js"), ctx);
  vm.runInNewContext(read("study/edits.js"), ctx);
  return { PR, on, calls, now, setList: (l) => { PR.study.after = l; }, clicks };
}
const msg = (extra) => Object.assign({ id: "m1", role: "assistant", study_turn: "abc1234567", study: { problem: "p1", scene: "s1" }, content: "답\n" + BLOCK(OPS) }, extra);
const render = (T, m, live = false) => T.PR.chatBlocks.body(m, (x) => x.content.replace(/```[\s\S]*$/, ""), live);

test("source numbering ignores other block kinds", async () => {
  // 기록에는 b1 뿐: 두 번째 nuguna-edit 카드（전체 key m2:3）만 적용됨이어야 한다
  const T = load({ edits: [{ version: 2, source: "turn:abc1234567:b1", before: {} }] });
  T.PR.chatBlocks.add("other-card", { render: () => "<o>" });
  const m = msg({ id: "m2", content: "```other-card\nx\n```\n" + BLOCK(OPS) + "\n```other-card\ny\n```\n" + BLOCK([{ op: "remove", scene: "s2" }]) });
  render(T, m);
  T.PR.chatBlocks.mount({ querySelectorAll: () => [{ dataset: { block: "m2:3" } }] });
  await new Promise((r) => setTimeout(r, 5));
  const paint = (k) => T.PR.chatBlocks.get(k);
  const html = T.PR.chatBlocks.body(m, () => "", false);
  const cards = html.split('<div class="ch-block"').filter((x) => x.includes("ch-edit"));
  assert.strictEqual(cards.length, 2);
  assert.ok(!cards[0].includes("已立即应用") && cards[1].includes("已立即应用"));
  void paint;
});

test("card states: writing, applying, applied, error, undone", async () => {
  const T = load({ edits: [{ version: 2, source: "turn:abc1234567:b0", before: {} }] });
  // 쓰는 중
  assert.match(render(T, msg({ id: "", content: "```nuguna-edit\n{\"prob" }), true), /正在写修改内容…/);
  // 끝났는데 기록·오류 없음, 방금 끝난 답（id 없음）
  assert.match(render(T, msg({ id: "" })), /应用中…/);
  // 기록을 받으면 적용됨
  await T.PR.study.api("edits/p1");
  const bind = T.PR.chatBlocks.get("live:0");
  assert.ok(bind);
  // 기록 불러오기: bind 가 history 를 채운다
  const B = T.PR.chatBlocks; B.mount({ querySelectorAll: () => [{ dataset: { block: "live:0" } }] });
  await new Promise((r) => setTimeout(r, 5));
  assert.match(render(T, msg()), /已立即应用/);
  assert.match(render(T, msg()), /撤销这次修改/);
  // 오류
  const bad = msg({ id: "m9", study_edit_errors: [{ source: "turn:abc1234567:b0", message: "boom" }] });
  // 기록에 없는 다른 턴의 같은 문제
  const other = msg({ id: "m9", study_turn: "ffffffffff", study_edit_errors: [{ source: "turn:ffffffffff:b0", message: "boom" }] });
  const out = render(T, other);
  assert.match(out, /boom/);
  assert.match(out, /再次应用/);
  // 기록에 없는 저장된 답 = 되돌림
  const un = render(T, msg({ id: "m10", study_turn: "0000000000" }));
  assert.match(un, /已撤销/);
  assert.match(un, /再次应用/);
  void bad;
});

test("old messages without a turn keep the manual apply flow", () => {
  const T = load();
  const html = render(T, { id: "m1", content: BLOCK(OPS) });
  assert.match(html, /data-edit="apply"/);
  assert.doesNotMatch(html, /已立即应用/);
});

test("the footer lists only the m sources of this turn", async () => {
  const hist = [
    { version: 1, source: "turn:abc1234567:m0", scenes: ["s1", "s2", "s3"] },
    { version: 2, source: "turn:abc1234567:b0", scenes: ["s1"] },
    { version: 3, source: "turn:other00000:m0", scenes: ["s1"] },
  ];
  const T = load({ edits: hist });
  const m = msg({ content: "텍스트만" });
  T.PR.chatFoot(m, false); // 기록을 받기 시작
  await new Promise((r) => setTimeout(r, 5));
  const foot = T.PR.chatFoot(m, false);
  assert.match(foot, /讲解已修改 · 3 张/);
  assert.strictEqual((foot.match(/ch-edit-foot"/g) || []).length, 1);
  assert.doesNotMatch(foot, /b0|other00000/);
  assert.strictEqual(T.PR.chatFoot({ id: "x", content: "" }, false), "");
});

test("the footer shows live tool edits and hides them once undone", () => {
  const T = load();
  const m = msg({ id: "", content: "텍스트", study_edits: [{ problem: "p1", version: 7, source: "turn:abc1234567:m0", scenes: ["s2"], show: "s2" }] });
  assert.match(T.PR.chatFoot(m, true), /讲解已修改 · 1 张/);
  T.PR.emit("study-edited", { problem: "p1", version: 7, source: "turn:abc1234567:m0", undone: true });
  assert.doesNotMatch(T.PR.chatFoot(m, true), /ch-edit-foot"/);
});

test("the footer undo sends the version string as the server wrote it", async () => {
  const T = load();
  const version = "20261221-092853-618942"; // 서버의 버전은 날짜 글자다（숫자로 바꾸면 NaN 이 된다）
  const b = { dataset: { footAct: "undo", source: "turn:abc1234567:m0", problem: "p1", version }, disabled: false };
  const seen = [];
  T.PR.on("study-edited", (d) => seen.push(d));
  await T.clicks[0]({ target: { closest: (sel) => (sel === "[data-foot-act]" ? b : null) } });
  const sent = T.calls.api.find(([p]) => p === "edit");
  assert.deepStrictEqual(plain(sent[1]), { problem: "p1", undo: version, source: "turn:abc1234567:m0" });
  assert.strictEqual(seen[0].version, version);
});

test("study-edited refetches once and navigates only when the problem is current", async () => {
  const T = load({ now: { mode: "learn", problem: "p1", scene: "s1" } });
  T.PR.emit("study-edited", { problem: "p1", version: 5, source: "turn:abc1234567:b0", scenes: ["s2"], removed: [], show: "s2" });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(plain(T.calls.relesson), [["p1", false]]);
  assert.deepStrictEqual(plain(T.calls.go), [{ mode: "learn", problem: "p1", scene: "s2" }]);
  assert.deepStrictEqual(plain(T.calls.flash), [["s2"]]);
  assert.strictEqual(T.calls.load, 1);

  const U = load({ now: { mode: "learn", problem: "p2", scene: "x" } });
  U.PR.emit("study-edited", { problem: "p1", version: 5, source: "turn:abc1234567:b0", scenes: ["concept/s1"], removed: [], show: "concept/s1" });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(plain(U.calls.relesson), [["p1", true]]); // 공통 개념이면 전체를 비운다
  assert.deepStrictEqual(plain(U.calls.go), []);
  assert.strictEqual(U.calls.load, 1);
});

test("undo from the page is shared and keeps the scene, or moves to the nearest one", async () => {
  const T = load({ now: { mode: "learn", problem: "p1", scene: "s3" }, scenes: ["s1", "s2", "s3"] });
  T.setList(["s1", "s2"]); // s3 이 없어졌다
  T.PR.emit("study-edited", { problem: "p1", version: 5, source: "turn:abc1234567:m0", undone: true });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(plain(T.calls.relesson), [["p1", true]]);
  assert.deepStrictEqual(plain(T.calls.go), [{ mode: "learn", problem: "p1", scene: "s2" }]);
});

test("chatContext carries the lesson position", () => {
  const PR = {
    mode: "study", t: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), on() {},
    study: { now: { mode: "learn", problem: "p1", scene: "s1" }, lessons: {}, problem: (id) => ({ id, page: 3, no: 2, lesson: true }), lesson: () => Promise.resolve(), go() {} },
    studyLessonPos: (id) => (id === "p1" ? { at: "6/13", step: "2 계산" } : null),
  };
  vm.runInNewContext(read("study/chat-link.js"), { window: { PR } });
  const c = JSON.parse(JSON.stringify(PR.chatContext()));
  assert.deepStrictEqual(c.study, { problem: "p1", scene: "s1", at: "6/13", step: "2 계산" });
  assert.match(c.label, /· 6\/13$/);
});

test("an AI edit sends the redrawn picture back to its chat turn", async () => {
  const T = load();
  T.PR.studyLesson.shot = async () => ({ problem: "p1", scene: "s2", image: "data:image/png;base64,AAA" });
  T.PR.emit("study-edited", { problem: "p1", version: "v1", source: "turn:abc1234567:m0", scenes: ["s2"], removed: [], show: "s2" });
  await new Promise((r) => setTimeout(r, 20));
  const sent = T.calls.api.find(([p]) => p === "snapshot");
  assert.deepStrictEqual(plain(sent[1]), { turn: "abc1234567", problem: "p1", scene: "s2", source: "turn:abc1234567:m0", image: "data:image/png;base64,AAA" });
});

test("an edit on another problem tells the turn there is no picture, and page edits send nothing", async () => {
  const T = load({ now: { mode: "learn", problem: "p2", scene: "x" } });
  T.PR.studyLesson.shot = async () => { throw new Error("must not shoot"); };
  T.PR.emit("study-edited", { problem: "p1", version: "v1", source: "turn:abc1234567:m1", scenes: ["s2"], removed: [], show: "s2" });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepStrictEqual(plain(T.calls.api.find(([p]) => p === "snapshot")[1]), { turn: "abc1234567", problem: "p1", scene: "", source: "turn:abc1234567:m1", image: null });
  const U = load();
  U.PR.emit("study-edited", { problem: "p1", version: "v1", source: "m1:0", undone: true });
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(U.calls.api.filter(([p]) => p === "snapshot").length, 0);
});
