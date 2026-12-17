const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const file = path.join(__dirname, "..", "..", "easyread", "web", "js", "study", "core.js");

/* 공통부: DOM 없이 순수 함수와 설명 받기만 돌려 본다 */
function load() {
  const calls = [];
  const PR = {
    api: (url) => new Promise((resolve, reject) => calls.push({ url, resolve, reject })),
    ls: { get: (k, d) => d, set: () => {} },
    on: () => {}, emit: () => {},
  };
  const context = {
    PR, console, setTimeout, clearTimeout,
    location: { pathname: "/study/demo" },
    document: { addEventListener: () => {}, removeEventListener: () => {} },
    addEventListener: () => {},
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: "core.js" });
  return { S: PR.study, calls };
}

test("작업 목록의 서명은 id와 상태만 본다", () => {
  const { S } = load();
  const a = [{ id: "j1", state: "queued", at: "1" }, { id: "j2", state: "running" }];
  assert.equal(S.jobsSig(a), "j1:queued,j2:running");
  assert.equal(S.jobsSig(a), S.jobsSig([{ id: "j1", state: "queued", at: "2" }, a[1]]));
  assert.notEqual(S.jobsSig(a), S.jobsSig([{ id: "j1", state: "running" }, a[1]]));
  assert.equal(S.jobsSig(undefined), "");
});

test("묻는 간격은 오래 걸릴수록 늘어난다", () => {
  const { S } = load();
  assert.deepEqual([0, 19999, 20000, 59999, 60000, 600000].map(S.pollDelay), [1500, 1500, 3000, 3000, 5000, 5000]);
});

test("미리 받을 문제: 다음 k개 가운데 설명이 있는 것", () => {
  const { S } = load();
  const list = [{ id: "a", lesson: true }, { id: "b" }, { id: "c", lesson: true }, { id: "d", lesson: true }];
  assert.deepEqual([...S.nextIds(list, "a", 2)], ["c"]);
  assert.deepEqual([...S.nextIds(list, "b", 2)], ["c", "d"]);
  assert.deepEqual([...S.nextIds(list, "d", 2)], []);
  assert.deepEqual([...S.nextIds(list, "없음", 2)], []);
});

test("같은 설명을 받는 중이면 요청은 한 번이고, 받은 뒤에는 기억한다", async () => {
  const { S, calls } = load();
  const a = S.lesson("p1"), b = S.lesson("p1");
  assert.equal(a, b);
  assert.equal(calls.length, 1);
  calls[0].resolve({ lesson: { x: 1 } });
  assert.equal(await a, await b);
  await S.lesson("p1");
  assert.equal(calls.length, 1);
});

test("실패하거나 설명이 없으면 다시 묻는다", async () => {
  const { S, calls } = load();
  const failed = S.lesson("p1");
  calls[0].reject(new Error("끊김"));
  await assert.rejects(failed, /끊김/);
  const empty = S.lesson("p1");
  calls[1].resolve({ lesson: null });
  await empty;
  S.lesson("p1");
  assert.equal(calls.length, 3);
});

test("역할별 값: 새 키가 없으면 옛 model/effort, 빈 글은 설정 따름", () => {
  const { S } = load();
  const role = (settings, name) => { S.data = { state: { settings } }; return { ...S.roleSetting(name) }; };
  assert.deepEqual(role({}, "scan"), { model: "", effort: "" });
  assert.deepEqual(role({ model: "gpt", effort: "low" }, "scan"), { model: "gpt", effort: "low" });
  assert.deepEqual(role({ model: "gpt", effort: "low", lesson_model: "", lesson_effort: "" }, "lesson"), { model: "", effort: "" });
  assert.deepEqual(role({ model: "gpt", effort: "low", lesson_effort: "high" }, "lesson"), { model: "gpt", effort: "high" });
});

test("작업을 보낼 때 역할의 값을 싣고, body 의 값이 이긴다", async () => {
  const { S, calls } = load();
  S.data = { state: { settings: { scan_model: "a", scan_effort: "low", lesson_model: "b", lesson_effort: "" } }, jobs: [] };
  const sent = [];
  S.api = (kind, body) => { sent.push([kind, body.model, body.effort]); return Promise.resolve({ jobs: [] }); };
  await S.run("scan", { pages: [1] });
  await S.run("lesson", { problems: ["p1"] });
  await S.run("why", { id: "w1", model: "c" });
  assert.deepEqual(sent, [["scan", "a", "low"], ["lesson", "b", ""], ["why", "c", ""]]);
  assert.equal(calls.length, 0);
});
