const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.join(__dirname, "..", "..", "easyread", "web", "js", "study");

/* 문제 찾기 화면: DOM 없이 쪽 입력 해석과 미리 받기만 돌려 본다 */
function load() {
  const handlers = {}, runs = [], jobs = [];
  const PR = {
    t: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] !== undefined ? v[k] : "")),
    esc: String, on: (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn),
    emit: (ev, d) => (handlers[ev] || []).forEach((fn) => fn(d)),
  };
  const problems = ["p001-01", "p001-02", "p001-03", "p001-04", "p001-05", "p001-06"].map((id, i) => ({ id, page: 1, no: String(i + 1), topic: "t" + i, lesson: id === "p001-02" }));
  PR.study = {
    data: { problems, pages: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n })), jobs },
    now: { mode: "learn", problem: "p001-01", page: 1 },
    setting: (k, d) => d,
    jobFor: (kind, key) => jobs.find((j) => j.kind === kind && j.key === key) || null,
    run: async (kind, body) => { runs.push([kind, body]); return []; },
  };
  const context = { PR, document: { getElementById: () => null }, console };
  context.window = context;
  vm.createContext(context);
  for (const f of ["schedule.js", "finder.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), context, { filename: f });
  return { PR, F: PR.studyFinder, runs, jobs };
}

test("쪽 입력: 한 쪽, 범위, 쉼표", () => {
  const { F } = load(), valid = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual([...F.parsePages("3", valid).pages], [3]);
  assert.deepEqual([...F.parsePages("12-14", [...valid, 12, 13, 14]).pages], [12, 13, 14]);
  assert.deepEqual([...F.parsePages("3,5", valid).pages], [3, 5]);
  assert.deepEqual([...F.parsePages(" 5 , 3 ,3 ", valid).pages], [3, 5]);
  assert.deepEqual([...F.parsePages("2 - 4", valid).pages], [2, 3, 4]);
  assert.deepEqual([...F.parsePages("１-２", valid).pages], [1, 2]);
  assert.deepEqual([...F.parsePages("1-5", valid).pages], [1, 2, 3, 4, 5]);
});

test("쪽 입력: 6쪽 넘으면 거절, 범위 밖 거절, 잘못된 글 거절", () => {
  const { F } = load(), valid = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.equal(F.parsePages("1-6", valid).error, "count");
  assert.equal(F.parsePages("1,2,3,4,5,6", valid).error, "count");
  assert.equal(F.parsePages("1-100", valid).error, "count");
  assert.equal(F.parsePages("9", valid).error, "range");
  assert.equal(F.parsePages("0", valid).error, "range");
  assert.equal(F.parsePages("7-9", valid).error, "range");
  assert.equal(F.parsePages("", valid).error, "empty");
  assert.equal(F.parsePages("abc", valid).error, "format");
  assert.equal(F.parsePages("4-2", valid).error, "format");
  assert.equal(F.parsePages("1-", valid).error, "format");
});

test("답 입력: 보기 번호면 그 보기, 아니면 글", () => {
  const { F } = load(), choices = ["a", "b", "c", "d"];
  assert.deepEqual({ ...F.parseAnswer("2", choices) }, { no: 2, text: "b" });
  assert.deepEqual({ ...F.parseAnswer("③", choices) }, { no: 3, text: "c" });
  assert.deepEqual({ ...F.parseAnswer("9", choices) }, { no: 0, text: "9" });
  assert.deepEqual({ ...F.parseAnswer("0.5 초", choices) }, { no: 0, text: "0.5 초" });
  assert.deepEqual({ ...F.parseAnswer("2", []) }, { no: 0, text: "2" });
});

test("미리 받기: 다음 3문제 중 설명도 작업도 없는 것만 한 번 요청", async () => {
  const { PR, F, runs, jobs } = load();
  jobs.push({ id: "j1", kind: "lesson", key: "p001-03", state: "running" });
  /* 순서: 01 → [02 설명 있음, 03 작업 중, 04] 만 남는다 */
  await F.prefetch(PR.study.now);
  assert.equal(runs.length, 1);
  assert.deepEqual([...runs[0][1].problems], ["p001-04"]);
  assert.equal(runs[0][0], "lesson");
  /* 같은 문제를 다시 열어도 다시 요청하지 않는다 */
  assert.equal(await F.prefetch(PR.study.now), null);
  assert.equal(runs.length, 1);
  /* 다음 문제로 가면 아직 요청하지 않은 것만（04는 이미 요청, 05·06만） */
  PR.study.now = { mode: "learn", problem: "p001-03", page: 1 };
  await F.prefetch(PR.study.now);
  assert.deepEqual([...runs[1][1].problems], ["p001-05", "p001-06"]);
  assert.equal(runs.length, 2);
});

test("미리 받기: 배우기가 아니거나 문제가 없으면 요청하지 않고, study-now 이벤트로도 돈다", async () => {
  const { PR, runs } = load();
  PR.emit("study-now", { mode: "skim", problem: "p001-01", page: 1 });
  PR.emit("study-now", { mode: "learn", problem: "", page: 1 });
  PR.emit("study-now", { mode: "learn", problem: "nope", page: 1 });
  assert.equal(runs.length, 0);
  PR.emit("study-now", { mode: "learn", problem: "p001-01", page: 1 });
  assert.equal(runs.length, 1);
});

test("미리 받기: 요청이 실패하면 다시 요청할 수 있다", async () => {
  const { PR, F, runs } = load();
  PR.study.run = async () => { runs.push(1); throw new Error("fail"); };
  await F.prefetch(PR.study.now);
  await F.prefetch(PR.study.now);
  assert.equal(runs.length, 2);
});
