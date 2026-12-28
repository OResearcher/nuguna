/* 배우기 화면（lesson.js）: 단계 이동, 두어 둔 값, 만드는 중의 모습. 그리는 일（StudyBoard）은 대역이다 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const fixture = (n) => JSON.parse(read("tests/study/fixtures/" + n));
const tick = () => new Promise((r) => setImmediate(r));
const plain = (v) => JSON.parse(JSON.stringify(v));
const board = (...steps) => "title 제목\n" + steps.map(([id, title, parts]) => "=== " + id + " " + title + "\ntext 글" + "\n---\ntext 더".repeat((parts || 1) - 1)).join("\n");
const SOURCE = board(["feel", "느껴 봐요"], ["ask", "짐작해요", 3], ["answer", "답이에요"]);

function element() {
  return {
    innerHTML: "", hidden: false, dataset: {}, attrs: {}, scrollTop: 0, classes: new Set(), kids: [],
    classList: { add() {}, remove() {} }, append() {}, prepend(k) { this.kids.push(k); }, focus() {}, querySelector: () => null, remove() {},
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, get firstChild() { return element(); },
  };
}

function boot(opts = {}) {
  const timers = [], ctx = vm.createContext({ setTimeout: (fn) => timers.push(fn), clearTimeout() {}, requestAnimationFrame: (fn) => fn() });
  const subs = {}, els = new Map(), handlers = {}, mounted = [], ops = [], ran = [];
  const problems = fixture("page-012.json").problems, state = { settings: { order: "book" }, seen: {} };
  const lessons = opts.lessons || { "p012-01": { version: 1, source: SOURCE }, "p012-02": { version: 1, source: SOURCE } };
  const doc = {
    hidden: false, activeElement: null, createElement: element, querySelectorAll: () => [],
    querySelector: (sel) => { if (!els.has(sel)) els.set(sel, element()); return els.get(sel); },
    addEventListener: (name, fn) => { (handlers[name] = handlers[name] || []).push(fn); },
  };
  ctx.window = ctx; ctx.document = doc;
  const PR = ctx.PR = {
    mode: "study", esc: (s) => String(s == null ? "" : s), toast() {},
    t: (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s),
    on: (n, fn) => (subs[n] = subs[n] || []).push(fn), emit: (n, d) => (subs[n] || []).forEach((fn) => fn(d)),
    studyAnchor: { encode: (x) => "study/p/" + x.problem + "/" + x.scene },
    studySchedule: { order: (list) => list },
    studyRecord: { who: (by) => (by && by.model) || "" }, icon: () => "",
  };
  const data = { problems, state, jobs: opts.jobs || [] };
  const S = PR.study = {
    data, now: { mode: "learn", problem: "", scene: "" }, draft: null, order: () => "concept", ordered: () => PR.studySchedule.order(problems, "concept"),
    rich: (s) => s, problem: (id) => problems.find((p) => p.id === id) || null, setting: (k, f) => (k in state.settings ? state.settings[k] : f), answerText: (p) => (p && p.answer ? p.answer.text : ""), clip: () => "", tick() {},
    go(to) { const moved = to.problem && to.problem !== S.now.problem && !("scene" in to); S.now = Object.assign({}, S.now, to, moved ? { scene: "" } : {}); PR.emit("study-now", S.now); },
    spots() {}, op: (o) => { ops.push(o); state.seen[o.problem] = o.n; }, run: async (kind, body) => { ran.push([kind, body]); return []; }, cancel: async (id) => { ran.push(["cancel", id]); },
    jobFor: (kind, key) => data.jobs.find((j) => j.kind === kind && j.key === key && /queued|running/.test(j.state)) || null, typical: () => 0, jobStatus: (j) => j.state,
    lesson: async (id) => ({ lesson: lessons[id] || null, draft: S.draft, photo: null }),
    simulation: (problem, version, scene) => ({ problem, version, scene }),
  };
  ctx.StudyClip = { image() {} };
  ctx.StudyBoard = {
    plainTitle: (s) => s,
    parse(source) {
      const lines = source.split("\n"), cuts = lines.flatMap((l, i) => (l.startsWith("===") ? [i] : []));
      const params = opts.timed ? [{ name: "a", play: true }] : [];
      return { source, steps: cuts.map((a, i) => { const end = cuts[i + 1] || lines.length, [, id, title] = /^=== (\S+) (.*)$/.exec(lines[a]); return { id, title, line: a + 1, end, env: { params }, uses: params.map(p => p.name), parts: lines.slice(a, end).join("\n").split("---").map(() => []) }; }) };
    },
    mount(host, step, o) {
      let open = Math.min(o.open || 1, step.parts.length), values = o.values;
      const b = { step, o, gone: false, open: () => open, more: () => step.parts.length - open, reveal(n) { open = n; o.onOpen(n, null); }, values: () => values, set(v) { values = v; o.onValues(v); }, destroy() { b.gone = true; } };
      mounted.push(b); return b;
    },
  };
  vm.runInContext(read("easyread/web/js/study/lesson.js"), ctx);
  const L = PR.studyLesson, part = (name) => els.get("#stLesson " + name).innerHTML;
  return { PR, S, L, data, state, lessons, mounted, ops, ran, timers, handlers, last: () => mounted[mounted.length - 1], route: () => part(".st-route"), scene: () => part(".st-scene"), foot: () => part(".st-say") };
}
async function open(opts, to = { problem: "p012-01" }) { const b = boot(opts); b.S.go(to); await tick(); return b; }

test("saved experiment settings and live values are scoped to one lesson version", async () => {
  const b = await open({ timed: true });
  assert.deepEqual(b.last().o.simulation, { problem: "p012-01", version: 1, scene: "feel" });
  b.last().set({ a: 3 });
  b.lessons["p012-01"] = { version: 2, source: SOURCE };
  await b.L.load("p012-01", true);
  assert.equal(b.last().o.simulation.version, 2);
  assert.deepEqual(plain(b.last().values()), {});
});

test("첫 단계부터 열고, [다음]은 접힌 묶음을 먼저 펼친 뒤 단계를, 끝에서는 다음 문제로", async () => {
  const b = await open();
  assert.equal(b.S.now.scene, "feel");
  assert.match(b.route(), /1 \/ 3/);
  b.L.advance();
  assert.equal(b.S.now.scene, "ask");
  assert.match(b.foot(), /继续/);
  b.L.advance(); b.L.advance();
  assert.deepEqual([b.S.now.scene, b.last().open()], ["ask", 3]);
  assert.match(b.foot(), /下一步/);
  b.L.advance();
  assert.equal(b.S.now.scene, "answer");
  assert.match(b.foot(), /下一题/);
  assert.deepEqual(plain(b.ops), [{ op: "seen", problem: "p012-01", n: 3 }]);
  b.L.advance(); await tick();
  assert.deepEqual([b.S.now.problem, b.S.now.scene], ["p012-02", "feel"]);
  assert.ok(b.mounted.slice(0, -1).every((x) => x.gone), "지나온 보드는 놓아준다");
});

test("마지막 문제의 끝에서는 꺼내기로", async () => {
  const b = await open({ lessons: { "p012-03": { version: 1, source: board(["a", "하나"]) } } }, { problem: "p012-03" });
  assert.match(b.foot(), /去回想/);
  b.L.advance();
  assert.equal(b.S.now.mode, "recall");
});

test("앞뒤로 오가도 움직여 둔 값·펼친 자리·고른 답이 그대로다", async () => {
  const b = await open();
  b.S.go({ scene: "ask" });
  b.last().set({ a: 3 }); b.L.advance(); b.last().o.onAnswer(7, 1, false);
  b.L.retreat();
  assert.equal(b.S.now.scene, "feel");
  b.S.go({ scene: "ask" });
  assert.deepEqual(plain([b.last().o.values, b.last().o.open, b.last().o.answers]), [{ a: 3 }, 2, { 7: 1 }]);
});

test("채팅이 읽는 자리: 움직인 값만, 다른 문제면 없음", async () => {
  const b = await open();
  assert.deepEqual(plain(b.PR.studyLessonPos("p012-01")), { step: "feel", title: "느껴 봐요", at: "1/3", values: null, picked: "" });
  b.last().set({ a: 3 });
  assert.deepEqual(plain(b.PR.studyLessonPos("p012-01").values), { a: 3 });
  assert.equal(b.PR.studyLessonPos("p012-02"), null);
});

test("고친 해설이 오면 보던 단계에 남고, 안 바뀐 단계는 다시 그리지 않는다", async () => {
  const b = await open();
  b.S.go({ scene: "ask" });
  const n = b.mounted.length;
  b.lessons["p012-01"] = { version: 2, source: SOURCE.replace("답이에요", "답은 이거예요") };
  await b.L.load("p012-01", true);
  assert.deepEqual([b.S.now.scene, b.mounted.length], ["ask", n]);
  assert.match(b.route(), /답은 이거예요/);
  b.lessons["p012-01"] = { version: 3, source: board(["feel", "느껴 봐요"], ["answer", "답"]) };
  await b.L.load("p012-01", true);
  assert.equal(b.S.now.scene, "feel", "보던 단계가 없어지면 첫 단계로");
});

test("해설이 없으면 만들기 단추 하나, 실패했으면 까닭과 다시 하기", async () => {
  const b = await open({ lessons: {} });
  assert.match(b.scene(), /data-st-make/);
  assert.match(b.scene(), /还没有讲解/);
  const bad = await open({ lessons: {}, jobs: [{ id: "j1", kind: "lesson", key: "p012-01", state: "error", error: "한도" }] });
  assert.match(bad.scene(), /生成失败：한도/);
  assert.match(bad.scene(), /重试/);
});

test("만드는 중에는 써진 단계가 바로 보이고, 다 되면 첫 단계부터", async () => {
  const jobs = [{ id: "j1", kind: "lesson", key: "p012-01", state: "running" }], b = await open({ lessons: {}, jobs });
  assert.equal(b.L.state().state, "making");
  assert.match(b.scene(), /data-st-cancel="j1"/);
  b.S.draft = { source: board(["feel", "느껴 봐요"]) };
  await b.L.load("p012-01", true);
  assert.match(b.route(), /1 \/ 1/);
  b.S.draft = { source: board(["feel", "느껴 봐요"], ["ask", "짐작해요", 2]) };
  await b.L.load("p012-01", true);
  assert.match(b.route(), /2 \/ 2/, "방금 쓴 단계를 따라간다");
  assert.equal(b.last().o.open, 99, "만드는 중에는 모두 펼쳐 보인다");
  assert.equal(b.ops.length, 0, "초안을 본 것은 배운 것이 아니다");
  jobs[0].state = "done"; b.S.draft = null; b.S.now.scene = "";
  b.lessons["p012-01"] = { version: 1, source: SOURCE };
  await b.L.load("p012-01", true);
  assert.deepEqual([b.L.state().state, b.S.now.scene], ["ready", "feel"]);
});

test("늦게 온 답은 버린다: 그사이 다른 문제로 갔으면", async () => {
  const b = boot(); let late;
  const real = b.S.lesson;
  b.S.lesson = (id) => (id === "p012-01" ? new Promise((r) => { late = () => r({ lesson: { version: 1, source: board(["old", "옛것"]) } }); }) : real(id));
  b.S.go({ problem: "p012-01" }); b.S.go({ problem: "p012-02" }); await tick();
  late(); await tick();
  assert.deepEqual([b.L.state().id, b.S.now.scene], ["p012-02", "feel"]);
});

test("아래 막대에 만든 AI 가 보이고 누르면 제작 기록. 누가 만들었는지 모르면 없다", async () => {
  const b = await open({ lessons: { "p012-01": { version: 1, source: SOURCE, by: { model: "Claude Sonnet 5.6" } }, "p012-02": { version: 1, source: SOURCE } } });
  assert.match(b.foot(), /data-st-record="p012-01"[^]*Claude Sonnet 5\.6/);
  b.S.go({ problem: "p012-02" }); await tick();
  assert.doesNotMatch(b.foot(), /data-st-record/);
});
