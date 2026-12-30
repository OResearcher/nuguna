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
    t: (k, v) => k.replace(/\{(\w+)\}/g, (_, x) => (v || {})[x]),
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
  return { S: PR.study, calls, PR, context };
}

test("작업 목록의 서명은 id와 상태만 본다", () => {
  const { S } = load();
  const a = [{ id: "j1", state: "queued", at: "1" }, { id: "j2", state: "running" }];
  assert.equal(S.jobsSig(a), "j1:queued,j2:running");
  assert.equal(S.jobsSig(a), S.jobsSig([{ id: "j1", state: "queued", at: "2" }, a[1]]));
  assert.notEqual(S.jobsSig(a), S.jobsSig([{ id: "j1", state: "running" }, a[1]]));
  assert.equal(S.jobsSig(undefined), "");
  assert.notEqual(S.jobsSig([{ id: "j1", state: "running", stage: "plan" }]), S.jobsSig([{ id: "j1", state: "running", stage: "code" }]));
  /* 그림을 한 장 그릴 때마다 달라진다（해설을 다시 읽는 신호）. 셀 것이 없는 단계는 수를 보지 않는다 */
  const draw = (done) => [{ id: "j1", state: "running", stage: "draw", done, total: 9 }];
  assert.notEqual(S.jobsSig(draw(1)), S.jobsSig(draw(2)));
});

test("화면 낭독기에 넣을 글은 수식 표시를 벗긴다", () => {
  const { S } = load();
  assert.equal(S.plain("$s$에 따라 $\\frac{1}{s+7}$이 **왜** [[a|분수]]인가"), "s에 따라 (1)/(s+7)이 왜 분수인가");
  assert.equal(S.plain("$2 \\times \\sqrt{3}$"), "2 × √(3)");
  assert.equal(S.plain("$\\ct{\\tau} = \\ca{L} \\div 50\\,\\text{Ω}$"), "τ = L ÷ 50 Ω");
  assert.equal(S.plain(undefined), "");
});

test("걸린 시간: 초·분·시간, 어림하면 분（90초 아래는 10초 단위）", () => {
  const { S } = load();
  assert.deepEqual([0, 4400, 59000, 160000, 3725000].map((ms) => S.dur(ms)), ["0 秒", "4 秒", "59 秒", "2 分 40 秒", "1 小时 2 分"]);
  assert.deepEqual([3000, 44000, 89000, 90000, 250000].map((ms) => S.dur(ms, true)), ["10 秒", "40 秒", "90 秒", "2 分钟", "4 分钟"]);
  assert.equal(S.took("2026-12-18T08:00:00.000+09:00", "2026-12-18T08:02:30.000+09:00"), 150000);
  assert.equal(S.took("", "2026-12-18T08:02:30.000+09:00"), 0);
  assert.equal(S.took("2026-12-18T08:00:00.000+09:00", "", Date.parse("2026-12-18T08:00:05.000+09:00")), 5000);
});

test("작업 상태 글: 대기는 앞에 몇 개, 하는 중은 몇 분째와 보통 걸리는 시간, 끝나면 걸린 시간", () => {
  const { S } = load();
  const T = (s) => "2026-12-18T08:" + s + ".000+09:00";
  const jobs = [
    { id: "j1", kind: "lesson", state: "done", started: T("00:00"), done_at: T("03:00") },
    { id: "j2", kind: "lesson", state: "done", started: T("00:00"), done_at: T("05:00") },
    { id: "j3", kind: "lesson", state: "done", started: T("00:00"), done_at: T("04:10") },
    { id: "j4", kind: "lesson", state: "running", started: T("10:00"), prio: 1 },
    { id: "j9", kind: "lesson", state: "queued", prio: 1 },
    { id: "j7", kind: "lesson", state: "queued", prio: 3 },
    { id: "j8", kind: "scan", state: "queued", prio: 2 },
    { id: "j5", kind: "scan", state: "cancelled" },
    { id: "j6", kind: "scan", state: "error" },
  ];
  assert.equal(S.typical(jobs, "lesson"), 250000);  // 3분, 4분 10초, 5분의 가운데
  assert.equal(S.typical(jobs, "scan"), 0);
  assert.equal(S.jobStatus(jobs[3], jobs, false, Date.parse(T("12:40"))), "进行中 · 已 2 分 40 秒 · 通常约 4 分钟");
  assert.equal(S.jobStatus(jobs[3], jobs, true, Date.parse(T("12:40"))), "已 2 分 40 秒 · 通常约 4 分钟");
  for (const [stage, expected] of Object.entries({
    search: "查找工具和实验", fork: "复制实验到工作区", write: "编写实验代码", preview: "预览实验", publish: "保存实验"
  })) {
    assert.equal(S.jobStatus({ state: "running", stage: "workspace-" + stage }, [], true), expected);
  }
  assert.equal(S.jobStatus(jobs[4], jobs), "排队中 · 下一个就轮到");  // 우선순위 1이 먼저
  assert.equal(S.jobStatus(jobs[6], jobs), "排队中 · 前面还有 1 个");
  assert.equal(S.jobStatus(jobs[5], jobs, true), "前面还有 2 个");  // 미리 만드는 설명은 맨 뒤
  assert.equal(S.jobStatus(jobs[0], jobs), "完成 · 用了 3 分 0 秒");
  assert.equal(S.jobStatus(jobs[7], jobs), "已取消");
  assert.equal(S.jobStatus(jobs[8], jobs), "出错了");
  assert.equal(S.jobStatus({ id: "j10", kind: "scan", state: "running" }, []), "进行中");  // 시작 시각을 모르면 낱말만
});

test("끝난 작업 지우기: 하나 또는 모두, 받은 목록으로 바꾼다", async () => {
  const { S } = load();
  S.data = { jobs: [{ id: "j1", state: "done" }] };
  const sent = [];
  S.api = (path, body) => { sent.push([path, body]); return Promise.resolve({ jobs: [] }); };
  await S.clearJobs("j1");
  await S.clearJobs();
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [["clear", { job: "j1" }], ["clear", {}]]);
  assert.equal(S.data.jobs.length, 0);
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

test("overlapping saves drain each mark once and retain the pending tail", async () => {
  const { S, PR } = load();
  PR.token = "test";
  let n = 0;
  PR.nowIso = () => String(++n);
  S.data = { state: {} };
  const writes = [];
  S.api = (_, body) => new Promise(resolve => writes.push({ ops: body.ops, resolve }));
  S.op({ op:"mark", problem:"p1", mark:"o" });
  const a = S.flush();
  S.op({ op:"mark", problem:"p2", mark:"tri" });
  const b = S.flush();
  assert.equal(writes.length, 1);
  writes[0].resolve({ state:{ marks:{ p1:[writes[0].ops[0]] } } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(writes.length, 2);
  assert.equal(writes[1].ops.length, 1);
  assert.equal(writes[1].ops[0].problem, "p2");
  assert.equal(S.data.state.marks.p2[0].mark, "tri");
  writes[1].resolve({});
  assert.deepEqual(await Promise.all([a,b]), [true,true]);
});

test("prefetch drops stale plans and shares requests with foreground reads", async () => {
  const { S, context, calls } = load();
  const idle = [];
  context.requestIdleCallback = f => idle.push(f);
  S.prefetch(["stale"]);
  S.prefetch(["p2", "p3", "p4"]);
  idle.shift()();
  const req = S.lesson("p2");
  assert.equal(calls.length, 2);
  assert.ok(calls[0].url.endsWith("/p2"));
  calls.forEach(c => c.resolve({ lesson:{ steps:[] } }));
  await req;
});

test("a superseded refresh cannot publish obsolete lesson metadata", async () => {
  const { S, PR, calls } = load();
  S.data = { problems: [{ id:"p1", lesson:false }] };
  const events = [];
  PR.emit = (_, e) => events.push(e);
  const older = S.refresh("p1"), newer = S.refresh("p1");
  calls[1].resolve({ lesson:{ version:2 } });
  await newer;
  calls[0].resolve({ lesson:null });
  await older;
  assert.equal(events.length, 1);
  assert.equal(S.problem("p1").lesson, true);
  assert.equal((await S.lesson("p1")).lesson.version, 2);
});

test("an index response started before a successful save cannot drop the grade", async () => {
  const { S, PR, calls } = load();
  PR.token = "test";
  PR.nowIso = () => "2026-12-01T00:00:00Z";
  S.data = { state: {} };
  const index = S.load();
  S.op({ op:"mark", problem:"p1", mark:"o" });
  const saved = S.flush();
  calls[1].resolve({ state: S.data.state });
  await saved;
  calls[0].resolve({ jobs:[], state:{ marks:{} } });
  await index;
  assert.equal(S.data.state.marks.p1[0].mark, "o");
});
