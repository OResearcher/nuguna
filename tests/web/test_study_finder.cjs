const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.join(__dirname, "..", "..", "easyread", "web", "js", "study");

/* 문제 찾기 화면: DOM 없이 쪽 고르기와 미리 받기만 돌려 본다 */
function load() {
  const handlers = {}, runs = [], jobs = [];
  const PR = {
    t: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] !== undefined ? v[k] : "")),
    esc: String, on: (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn),
    emit: (ev, d) => (handlers[ev] || []).forEach((fn) => fn(d)),
  };
  const problems = ["p001-01", "p001-02", "p001-03", "p001-04", "p001-05", "p001-06"].map((id, i) => ({ id, page: 1, no: String(i + 1), topic: "t" + i, lesson: id === "p001-01" || id === "p001-02" }));
  PR.study = {
    data: { problems, pages: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n })), jobs },
    now: { mode: "learn", problem: "p001-01", page: 1 },
    setting: (k, d) => d, order: () => "concept", ordered: () => PR.studySchedule.order(problems, "concept"),
    jobFor: (kind, key) => jobs.find((j) => j.kind === kind && j.key === key) || null,
    run: async (kind, body) => { runs.push([kind, body]); return []; },
  };
  const context = { PR, document: { getElementById: () => null }, console };
  context.window = context;
  vm.createContext(context);
  for (const f of ["schedule.js", "finder.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), context, { filename: f });
  return { PR, F: PR.studyFinder, runs, jobs };
}

test("책 순서: 쪽 안에서는 책을 읽는 순서（seq）, 나중에 더한 문제도 제자리에", () => {
  const { PR } = load(), rows = [{ id: "p002-01", page: 2, seq: 0 }, { id: "p001-01", page: 1, seq: 0 }, { id: "p001-02", page: 1, seq: 2 }, { id: "p001-03", page: 1, seq: 1 }];
  assert.deepEqual(plain(PR.studySchedule.order(rows, "book").map((p) => p.id)), ["p001-01", "p001-03", "p001-02", "p002-01"]);
});

test("쪽 고르기: 넣으면 순서대로, 다시 누르면 뺀다", () => {
  const { F } = load();
  assert.deepEqual([...F.togglePick([], 44).pages], [44]);
  assert.deepEqual([...F.togglePick([44], 12).pages], [12, 44]);
  assert.deepEqual([...F.togglePick([12, 44], 44).pages], [12]);
  assert.equal(F.togglePick([12, 44], 44).error, undefined);
});

test("쪽 고르기: 한 번에 5쪽까지, 넘치면 그대로 두고 알린다", () => {
  const { F } = load(), five = [1, 2, 3, 4, 5];
  const r = F.togglePick(five, 6);
  assert.equal(r.error, "count");
  assert.deepEqual([...r.pages], five);
  assert.deepEqual([...F.togglePick(five, 3).pages], [1, 2, 4, 5]);
  assert.equal(F.togglePick([1, 2], 3, 2).error, "count");
});

test("답 입력: 보기 번호면 그 보기, 아니면 글", () => {
  const { F } = load(), choices = ["a", "b", "c", "d"];
  assert.deepEqual({ ...F.parseAnswer("2", choices) }, { no: 2, text: "b" });
  assert.deepEqual({ ...F.parseAnswer("③", choices) }, { no: 3, text: "c" });
  assert.deepEqual({ ...F.parseAnswer("9", choices) }, { no: 0, text: "9" });
  assert.deepEqual({ ...F.parseAnswer("0.5 초", choices) }, { no: 0, text: "0.5 초" });
  assert.deepEqual({ ...F.parseAnswer("2", []) }, { no: 0, text: "2" });
});

test("미리 받기: 바로 다음 문제 하나만, 해설도 작업도 없을 때 한 번 요청", async () => {
  const { PR, F, runs, jobs } = load();
  assert.equal(await F.prefetch(PR.study.now), null, "다음 문제（02）에는 해설이 있다");
  jobs.push({ id: "j1", kind: "lesson", key: "p001-03", state: "running" });
  PR.study.now = { mode: "learn", problem: "p001-02", page: 1 };
  assert.equal(await F.prefetch(PR.study.now), null, "다음 문제（03）를 이미 만들고 있다");
  PR.study.now = { mode: "learn", problem: "p001-03", page: 1 };
  await F.prefetch(PR.study.now);
  assert.equal(runs.length, 1);
  assert.deepEqual([runs[0][0], [...runs[0][1].problems], runs[0][1].ahead], ["lesson", ["p001-04"], true]);
  assert.equal(await F.prefetch(PR.study.now), null, "다시 열어도 다시 요청하지 않는다");
  assert.equal(runs.length, 1);
});

test("미리 받기: 배우기가 아니거나 문제가 없으면 요청하지 않고, study-now 이벤트로도 돈다", async () => {
  const { PR, runs } = load();
  PR.emit("study-now", { mode: "skim", problem: "p001-01", page: 1 });
  PR.emit("study-now", { mode: "learn", problem: "", page: 1 });
  PR.emit("study-now", { mode: "learn", problem: "nope", page: 1 });
  assert.equal(runs.length, 0);
  PR.emit("study-now", { mode: "learn", problem: "p001-02", page: 1 });
  assert.equal(runs.length, 1);
});

test("미리 받기: 지금 문제에 설명이 없으면 기다렸다가, 그 설명을 만들기 시작하면 준비한다", async () => {
  const { PR, F, runs, jobs } = load();
  PR.study.now = { mode: "learn", problem: "p001-04", page: 1 };
  assert.equal(await F.prefetch(PR.study.now), null);  // 다음 문제가 일꾼을 먼저 차지하지 않게
  jobs.push({ id: "j2", kind: "lesson", key: "p001-04", state: "queued" });
  PR.emit("study-jobs", jobs);
  assert.equal(runs.length, 0);  // 줄을 서 있는 동안도 기다린다
  jobs[0].state = "running";
  PR.emit("study-jobs", jobs);
  await Promise.resolve();
  assert.deepEqual([...runs[0][1].problems], ["p001-05"]);
});

test("미리 받기: 요청이 실패하면 다시 요청할 수 있다", async () => {
  const { PR, F, runs } = load();
  PR.study.now = { mode: "learn", problem: "p001-02", page: 1 };
  PR.study.run = async () => { runs.push(1); throw new Error("fail"); };
  await F.prefetch(PR.study.now);
  await F.prefetch(PR.study.now);
  assert.equal(runs.length, 2);
});

const plain = (v) => JSON.parse(JSON.stringify(v));

test("찾아 둔 쪽: 그대로 쓰기·다시 찾기·취소, 섞어 고른 경우", () => {
  const { F } = load(), scanned = { 12: { count: 4 } };
  assert.deepEqual(plain(F.planScan([12, 13], scanned, true)), { pages: [13], again: false, reuse: [12] });
  assert.deepEqual(plain(F.planScan([12, 13], scanned, "alt")), { pages: [12, 13], again: true, reuse: [] });
  assert.deepEqual(plain(F.planScan([12, 13], scanned, false)), { pages: [], again: false, reuse: [] });
  assert.deepEqual(plain(F.planScan([12], scanned, true)), { pages: [], again: false, reuse: [12] });
  assert.deepEqual(plain(F.planScan([13, 14], scanned, true)), { pages: [13, 14], again: false, reuse: [] });
});

