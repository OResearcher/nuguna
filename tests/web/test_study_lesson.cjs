const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const fixture = (n) => JSON.parse(read("tests/study/fixtures/" + n));
const tick = () => new Promise((r) => setImmediate(r));

function element() {
  return {
    innerHTML: "", hidden: false, value: "", dataset: {}, children: [], attrs: {},
    appendChild(c) { this.children.push(c); }, focus() {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; }, removeAttribute(k) { delete this.attrs[k]; },
  };
}
function figEl() {
  return {
    dataset: {}, attrs: {}, html: "", setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; },
    get innerHTML() { return this.html; }, set innerHTML(v) { this.html = v; },
    querySelectorAll: () => [],
  };
}

/* 화면 파일을 vm 에 읽고, core.js 대신 같은 약속을 지키는 작은 PR.study 를 둔다 */
function boot(opts = {}) {
  const ctx = vm.createContext({});
  const subs = {}, els = new Map(), handlers = {};
  const lessonFix = fixture("lesson.json"), concept = fixture("concept.json"), state = fixture("state.json");
  const problems = fixture("page-012.json").problems.map((p) => Object.assign({}, p, { lesson: true }));
  const events = [];
  const doc = {
    createElement: figEl, activeElement: null,
    querySelector: (sel) => { if (!els.has(sel)) els.set(sel, element()); return els.get(sel); },
    querySelectorAll: () => [],
    addEventListener: (name, fn) => { (handlers[name] = handlers[name] || []).push(fn); },
  };
  ctx.window = ctx; ctx.document = doc;
  const PR = ctx.PR = {
    esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    t: (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s),
    on: (n, fn) => (subs[n] = subs[n] || []).push(fn),
    emit: (n, d) => (subs[n] || []).forEach((fn) => fn(d)),
  };
  const data = { id: "doc", pages: [{ n: 12, w: 1000, h: 1400, img: "pages/p12.webp" }], problems, state, answers: fixture("answers.json").answers || {}, jobs: opts.jobs || [] };
  const S = PR.study = {
    pid: "doc", data, now: { mode: "learn", problem: "", scene: "", page: 12 }, ops: [],
    rich: (s) => "<r>" + s + "</r>", plain: (s) => String(s || ""), tex: (s) => "<k>" + s + "</k>", paras: (l) => [].concat(l || []).map((p) => "<p>" + p + "</p>").join(""),
    problem: (id) => problems.find((p) => p.id === id) || null,
    setting: (k, f) => { const v = state.settings[k]; return v === undefined ? f : v; },
    set: (o) => { Object.assign(state.settings, o); PR.emit("study-data", data); },
    go(to) {
      const next = Object.assign({}, S.now, to);
      if (to.problem && to.problem !== S.now.problem && !("scene" in to)) next.scene = "";
      S.now = next; PR.emit("study-now", S.now);
    },
    spots: (d) => { events.push(d); PR.emit("study-spots", d); },
    op(o) { const op = Object.assign({ at: new Date().toISOString() }, o); S.ops.push(op); if (o.op === "seen") state.seen[o.problem] = Math.max(state.seen[o.problem] || 0, o.n); PR.emit("study-data", data); return op; },
    flush: async () => true, run: async () => [], cancel: async () => {}, jobFor: () => null,
    typical: () => 0, jobStatus: (j, jobs, bare) => (bare ? "" : j.state + " ") + "1 分 5 秒",
    lesson: async (id) => {
      if (opts.empty && opts.empty.includes(id)) return { lesson: null, concept: null };
      const l = Object.assign({}, lessonFix, { id }, opts.check && id === "p012-01" ? { check: opts.check } : {});
      return { lesson: l, concept };
    },
  };
  PR.mode = "study";
  for (const f of ["../reader/surfaces.js", "surface.js", "schedule.js", "figures.js", "lesson.js"]) vm.runInContext(read("easyread/web/js/study/" + f), ctx);
  return { ctx, PR, S, els, events, handlers, data, state, L: PR.studyLesson, route: () => els.get("#stLesson .st-route").innerHTML, scene: () => els.get("#stLesson .st-scene").innerHTML, say: () => els.get("#stLesson .st-say").innerHTML };
}
const dots = (html) => (html.match(/data-st-go=/g) || []).length;

test("개념 자리: 펼치면 7-1+5 = 11장면, 접으면 7장면", async () => {
  const { L, PR, S, route } = boot();
  const lesson = fixture("lesson.json"), concept = fixture("concept.json");
  const open = L.expand(lesson, concept, false), shut = L.expand(lesson, concept, true);
  assert.equal(lesson.scenes.length, 7);
  assert.equal(open.length, 11);
  assert.equal(shut.length, 7);
  assert.ok(open.some((s) => s.id === "concept/make") && open.every((s) => s.id !== "concept"));
  assert.deepEqual(Array.from(shut.filter((s) => s.fromConcept).map((s) => s.id)), ["concept/short"]);
  assert.ok(open.filter((s) => s.fromConcept).every((s) => s.at === 2), "개념 장면은 걸음 2 자리에 들어간다");
  assert.equal(L.expand(lesson, null, false).length, 6);

  S.go({ problem: "p012-01" }); await tick();
  assert.equal(L.state().scenes.length, 11);
  assert.equal(dots(route()), 11);
  assert.ok(route().includes("1장으로") === false);
  S.set({ fold: { "c-6f2d8a1e": true } });
  assert.equal(L.state().scenes.length, 7);
  assert.equal(dots(route()), 7);
  S.set({ fold: { "c-6f2d8a1e": false } });
  assert.equal(L.state().scenes.length, 11);
});

test("진행 머리에 늘 정답, check.same 이 false 면 첫 장면에 확인 띠", async () => {
  const same = boot();
  same.S.go({ problem: "p012-01" }); await tick();
  assert.equal(same.L.state().scenes[same.L.state().idx].at, "intro");
  assert.ok(!same.scene().includes("st-answer"), "답 줄은 장면에 없다");
  assert.ok(!same.scene().includes("st-band"));
  assert.ok(same.route().includes('class="st-goal"') && same.route().includes("4 \\times 10^{-3}"), "진행 머리에 늘 정답");

  const diff = boot({ check: { same: false, mine: "$0.5$초", note: "책과 다르게 나와요" } });
  diff.S.go({ problem: "p012-01" }); await tick();
  const html = diff.scene();
  assert.ok(html.includes("st-band") && html.includes("需要确认") && html.includes("$0.5$초") && html.includes("책과 다르게 나와요"));
});

test("접기 단추는 단계 목록 팝오버의 개념 묶음 줄에 있다", async () => {
  const { S, route } = boot();
  S.go({ problem: "p012-01" }); await tick();
  const [head, menu] = route().split('class="st-steps st-glass"');
  assert.ok(menu.startsWith(" hidden"), "처음에는 닫혀 있다");
  assert.ok(!head.includes("data-st-fold"), "길 위에는 없다");
  const rows = menu.split('class="st-steps-row"').slice(1);
  assert.equal(rows.filter((r) => r.includes("data-st-fold")).length, 1);
});

test("lines 장면에는 식 띠가 없고, 설명 글은 장면 스크롤 안에 있다", async () => {
  const { S, scene, say } = boot();
  S.go({ problem: "p012-01" }); await tick();
  S.go({ scene: "read" });
  assert.ok(scene().includes("st-strip"), "그림이 svg 면 식 띠");
  assert.ok(scene().includes('class="st-body"') && !say().includes("st-body") && say().includes("st-foot"));
  S.go({ scene: "put" });
  assert.ok(!scene().includes("st-strip"));
});

test("장면을 옮기면 study-spots 가 책에서 짚을 곳을 보낸다", async () => {
  const { S, L, events } = boot();
  S.go({ problem: "p012-01" }); await tick();
  const first = events[events.length - 1];
  assert.deepEqual({ problem: first.problem, keys: first.keys, cover: first.cover }, { problem: "p012-01", keys: ["stem"], cover: false });
  assert.equal(first.spots.length, 2);
  assert.ok(first.terms.some((x) => x.name === "코일"));
  S.go({ scene: "read" });
  const read = events[events.length - 1];
  assert.deepEqual(Array.from(read.keys), ["a"]);
  assert.equal(read.problem, "p012-01");
  S.go({ scene: "concept/make" });
  assert.equal(S.now.scene, "concept/make");
  assert.deepEqual(Array.from(events[events.length - 1].keys), ["a", "b"]);
  assert.ok(events[events.length - 1].terms.some((x) => x.name === "시정수"), "개념 장면에서는 개념의 용어도 함께");
  assert.ok(L.state().scenes[L.state().idx].fromConcept);
});

test("→ 로 장면을 끝까지 넘기면 seen 이 가고, 접힌 개념을 가리키는 pick 은 1장으로", async () => {
  const { S, L, PR } = boot();
  S.go({ problem: "p012-01" }); await tick();
  let guard = 0;
  while (L.state().idx < L.state().scenes.length - 1 && guard++ < 40) L.advance();
  assert.equal(S.now.scene, "whole");
  const seen = S.ops.filter((o) => o.op === "seen");
  assert.equal(seen[seen.length - 1].n, 11);
  S.set({ fold: { "c-6f2d8a1e": true } });
  PR.emit("study-pick", { key: "b", scene: "concept/end" });
  assert.equal(S.now.scene, "concept/short");
  L.retreat();
  assert.equal(S.now.scene, "read");
});

test("설명이 없으면 만들기 단추 하나, 작업 중이면 취소", async () => {
  const idle = boot({ empty: ["p012-01"] });
  idle.S.go({ problem: "p012-01" }); await tick();
  assert.ok(idle.scene().includes("data-st-make") && idle.scene().includes("还没有讲解"));
  assert.equal(idle.L.state().state, "empty");

  const busy = boot({ empty: ["p012-01"], jobs: [{ id: "j1", kind: "lesson", key: "p012-01", state: "running", model: "Claude" }] });
  busy.S.jobFor = (kind, key) => busy.data.jobs.find((j) => j.kind === kind && j.key === key && j.state === "running") || null;
  busy.S.go({ problem: "p012-01" }); await tick();
  assert.ok(busy.scene().includes('data-st-cancel="j1"') && !busy.scene().includes("data-st-make"));
  /* 시간은 알림 영역 밖（1초마다 바뀌어도 읽어 주지 않게）, 보통 걸리는 시간을 모르면 몇 분 걸린다는 안내 */
  assert.ok(/<span role="status">[^<]*<\/span><span class="st-clock" data-clock="j1" data-bare>1 分 5 秒<\/span>/.test(busy.scene()));
  assert.ok(busy.scene().includes("几分钟后文字先出现"));

  const failed = boot({ empty: ["p012-01"], jobs: [{ id: "j2", kind: "lesson", key: "p012-01", state: "error", error: "시간 초과" }] });
  failed.S.go({ problem: "p012-01" }); await tick();
  assert.ok(failed.scene().includes("시간 초과") && failed.scene().includes("data-st-make"));
});

test("개념 영상: 접으면 short 대신 film, 영상은 제목 바로 아래, can.film 이면 만들기 단추", async () => {
  const { L, S, scene } = boot();
  const lesson = fixture("lesson.json"), concept = fixture("concept.json");
  concept.scenes.unshift({ id: "film", title: "영상", body: [] });
  const shut = L.expand(lesson, concept, true);
  assert.deepEqual(Array.from(shut.filter((s) => s.fromConcept).map((s) => s.id)), ["concept/film"]);

  const plain = S.lesson;
  S.lesson = async (id) => Object.assign(await plain(id), { concept, can: { film: true } });
  S.go({ problem: "p012-01" }); await tick();
  S.go({ scene: "concept/film" });
  const html = scene();
  assert.ok(html.includes("data-st-film"));
  assert.ok(html.indexOf('class="st-title"') < html.indexOf('class="st-fig"'));
  assert.ok(html.indexOf('class="st-fig"') < (html.indexOf('class="st-terms"') + 1 || Infinity));
});

test("새 해설: 장면의 생각 이름, 어려운 까닭의 장면에만 영상 단추, 공통 개념 자리가 없다", async () => {
  const { S, L, scene, route } = boot();
  const lesson = Object.assign(fixture("lesson.json"), { schema: 2, id: "p012-01", concept: "", why: { q: "왜?", scene: "" } });
  lesson.scenes = lesson.scenes.filter((s) => !/^(concept|road|whole)$/.test(s.id) && !(s.fig && s.fig.kind === "road"));
  const [first, hard] = lesson.scenes;
  first.idea = "$I$ 물통"; lesson.why.scene = hard.id;
  S.lesson = async () => ({ lesson, concept: null, can: { film: true } });
  S.go({ problem: "p012-01" }); await tick();
  S.go({ scene: first.id });
  assert.ok(scene().includes('class="st-eyebrow"') && scene().includes("<r>$I$ 물통</r>") && !scene().includes("data-st-film"));
  S.go({ scene: hard.id });
  assert.ok(scene().includes("data-st-film"));
  assert.ok(!L.state().scenes.some((s) => s.fromConcept));
  assert.ok(route().includes("先弄懂这些") && !route().includes("答案和路线"));
});

test("이어 읽기는 각 문단의 필기 위치와 실험을 유지하고 이전 결론을 도움말에 둔다", async () => {
  const { S, L, scene, els, PR } = boot();
  const lesson = Object.assign(fixture("lesson.json"), {
    schema: 2, id: "p012-01", concept: "",
    scenes: [
      { id: "open", at: "intro", title: "시작", body: ["전류가 늘어요."] },
      { id: "measure", at: 1, title: "시간", body: ["처음 기울기를 이어요."] },
    ],
    explanation: { version: 1, rule: "rl.series.tau@1", experiment: { kind: "rl" }, steps: {
      open: { question: "언제까지 늘까요?", conclusion: "전류가 천천히 늘어요." },
      measure: { reason: "기울기가 작아져요.", more: "한 번 더 살펴봐요." },
    } },
  });
  let mounts = 0;
  PR.studyExperiment = { mount: () => mounts++ };
  S.lesson = async () => ({ lesson });
  S.go({ problem: lesson.id }); await tick();
  assert.match(scene(), /study\/p\/p012-01\/open.*언제까지 늘까요.*study\/p\/p012-01\/measure.*처음 기울기를 이어요.*st-experiment/);
  assert.match(scene(), /id="st-help-1" hidden>.*전류가 천천히 늘어요.*기울기가 작아져요/);
  assert.match(scene(), /data-st-more.*한 번 더 살펴봐요/);
  assert.equal(els.get("#stLesson .st-scene").getAttribute("data-st-anchor"), null);
  L.advance();
  assert.equal(S.now.scene, "measure");
  assert.equal(mounts, 1);
});

test("글이 먼저 나오면 빈 화면이 바로 해설로 바뀐다", async () => {
  const opts = { empty: ["p012-01"] }, { S, PR, L } = boot(opts);
  S.go({ problem: "p012-01" }); await tick();
  assert.equal(L.state().state, "empty");
  opts.empty.length = 0;
  PR.emit("study-lesson", { problem: "p012-01" }); await tick();
  assert.equal(L.state().state, "ready");
});

test("마지막 장면에서 검은 단추 글은 다음 문제가 된다", () => {
  const { L, PR } = boot();
  assert.equal(L.mainText(false, true), PR.t("下一步"));
  assert.equal(L.mainText(true, true), PR.t("下一题"));
  assert.equal(L.mainText(true, false), PR.t("去回想"));
});

test("장면에 data-st-anchor·data-st-text, 새로 그리면 study-scene 한 번, 장면이 아닌 화면에서는 뗀다", async () => {
  const { PR, S, L, els, scene } = boot({ check: { same: false, mine: "0.5" } });
  const seen = [];
  PR.on("study-scene", (e) => seen.push(e.anchor));
  const attr = () => els.get("#stLesson .st-scene").attrs["data-st-anchor"];

  S.go({ problem: "p012-01" }); await tick();
  const first = "study/p/p012-01/" + encodeURIComponent(L.state().scenes[0].id);
  assert.deepEqual(seen, [first]);
  assert.equal(attr(), first);
  const html = scene();
  for (const cls of ["st-title", "st-band", "st-body"]) assert.match(html, new RegExp('class="' + cls + '" data-st-text'), cls);
  assert.ok(!/class="st-(terms|term-note|fig|eyebrow)"[^>]*data-st-text/.test(html));

  S.go({ scene: L.state().scenes[0].id });
  assert.equal(seen.length, 1, "같은 장면은 다시 알리지 않는다");

  S.go({ scene: "concept/make" });
  assert.equal(seen.at(-1), "study/c/c-6f2d8a1e/make");
  assert.equal(attr(), "study/c/c-6f2d8a1e/make");

  S.go({ mode: "recall" });
  assert.equal(attr(), undefined);
  S.go({ mode: "learn" });
  assert.equal(attr(), "study/c/c-6f2d8a1e/make");
});
