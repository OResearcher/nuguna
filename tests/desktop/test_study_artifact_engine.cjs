"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../../electron/study-tools/store.cjs");
const { createEngine } = require("../../electron/study-tools/engine.cjs");
const { registerStudyTools } = require("../../electron/study-tools/index.cjs");
const boardRoom = require("../../electron/board-room.cjs");

const policy = { mode: "workspace", approval: "auto", python: true, javascript: true };
const files = { "main.js": "const secret = 1;", "style.css": "p{}" };
const work = { kind: "artifact", id: "w1", session: "s1", paper: "Maxwell", files, libraries: [], actions: [] };
const artifact = { id: "0".repeat(64), kind: "artifact", version: 1, title: "회전 자기장", description: "d", files, libraries: ["three"], image: "x" };
const settled = () => new Promise(done => setTimeout(done, 20));
async function until(ready) {
  for (let i = 0; i < 200 && !ready(); i++) await new Promise(done => setTimeout(done, 5));
  assert.ok(ready());
}

async function setup(t, patch = {}, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createStore(dir), runs = [], asked = [];
  await store.setPolicy({ ...policy, ...patch });
  const start = kind => request => new Promise((resolve, reject) => {
    request.signal.addEventListener("abort", () => reject(new Error("Program cancelled")), { once: true });
    runs.push({ kind, ...request, reject, done: (result = { image: "aGk=", text: "ok" }) => resolve(result) });
  });
  // An opened window settles `closed` when the reader closes it or its signal aborts.
  const show = request => {
    let close;
    const closed = new Promise(done => { close = done; });
    request.signal.addEventListener("abort", close, { once: true });
    const opened = start("show")(request);
    Object.assign(runs.at(-1), { close, ready: () => runs.find(run => run.close === close).done({ closed }) });
    return opened;
  };
  const engine = createEngine({ store, workspace: async () => "42", host: async () => "42",
    confirm: async request => { asked.push(request); return true; }, experiments: { preview: start("preview"), show }, ...options });
  const preview = (change, signal = new AbortController().signal, pending) => engine.execute({ ...work, ...change }, signal, pending);
  const open = change => engine.settings({ action: "openArtifact", artifact: { ...artifact, ...change } });
  const statuses = async () => (await store.snapshot()).history.map(row => row.status);
  return { dir, store, engine, runs, asked, preview, open, statuses };
}

test("the AI's check runs the agreed project once and returns its picture and summary", async t => {
  const { preview, runs, asked, statuses } = await setup(t, { mode: "full" });
  const result = preview({ libraries: ["three"], actions: [{ type: "click", id: "swap" }], extra: "ignored" });
  await until(() => runs.length);
  const [{ kind, project, timeoutMs }] = runs;
  assert.deepEqual([kind, timeoutMs], ["preview", 20000]);
  assert.deepEqual(project, { files: new Map(Object.entries(files)), libraries: ["three"], actions: [{ type: "click", id: "swap" }] });
  runs[0].done();
  assert.deepEqual(await result, { ok: true, image: "aGk=", text: "ok" });
  assert.deepEqual(asked, []);
  assert.deepEqual(await statuses(), ["success"]);
});

test("nothing runs while programs are off or JavaScript is not allowed", async t => {
  for (const [patch, text] of [[{ mode: "off" }, "Programs disabled"], [{ javascript: false }, "Language disabled"], [{ mode: "full", javascript: false }, "Language disabled"]]) {
    const { preview, open, runs, asked, statuses } = await setup(t, { approval: "always", ...patch });
    assert.deepEqual(await preview(), { ok: false, text, blocked: true });
    assert.deepEqual(await open(), { ok: false, text, blocked: true });
    assert.deepEqual([runs, asked], [[], []]);
    assert.deepEqual(await statuses(), ["denied", "denied"]);
  }
});

test("the reader is asked every time, and is told that an experiment stays offline even with full access", async t => {
  let answer = true;
  const asked = [];
  const { preview, open, runs, statuses } = await setup(t, { mode: "full", approval: "always" }, { confirm: async request => { asked.push(request); return answer; } });
  for (const start of [preview, open]) {
    answer = false;
    assert.deepEqual(await start(), { ok: false, text: "Permission declined", blocked: true });
    answer = true;
    const count = runs.length, result = start();
    await until(() => runs.length > count);
    (runs.at(-1).ready ?? runs.at(-1).done)();
    assert.equal((await result).ok, true);
  }
  assert.equal(asked.length, 4);
  assert.ok(asked.every(request => request.policy.mode === "workspace" && request.signal instanceof AbortSignal));
  assert.deepEqual([asked[0].paper, asked[2].experiment.title], ["Maxwell", "회전 자기장"]);
  assert.deepEqual(await statuses(), ["success", "denied", "success", "denied"]); // Newest first.
});

test("a request that is cancelled or changed while the reader is asked never runs", async t => {
  const reply = [];
  const { preview, open, runs, engine, store, statuses } = await setup(t, { approval: "always" }, { confirm: () => new Promise(done => reply.push(done)) });
  const cancelled = { ok: false, text: "Program cancelled" };
  const job = new AbortController(), first = preview({}, job.signal);
  await until(() => reply.length === 1);
  job.abort();
  reply[0](true); // The answer comes too late.
  assert.deepEqual(await first, cancelled);
  reply.length = 0;

  // Electron closes the question with "no" when it is cancelled. The reader refused nothing.
  for (const [start, answer] of [[open, false], [open, true], [preview, false]]) {
    const result = start();
    await until(() => reply.length);
    engine.stop();
    reply.at(-1)(answer);
    assert.deepEqual(await result, cancelled);
    reply.length = 0;
  }

  const last = preview();
  await until(() => reply.length);
  await engine.settings({ action: "set", policy: { ...policy, mode: "off" } });
  reply[0](true);
  assert.deepEqual(await last, cancelled);
  assert.equal((await store.getPolicy()).mode, "off");
  assert.deepEqual(await statuses(), Array(5).fill("cancelled"));

  await store.setPolicy({ ...policy, approval: "auto" });
  assert.deepEqual(await preview({}, undefined, async () => false), { ok: false, text: "Request expired" });
  assert.deepEqual(await preview({}, AbortSignal.abort()), cancelled);
  assert.deepEqual(runs, []);
});

test("two previews run at once, the rest wait in order and programs are not held up", async t => {
  const { preview, runs, engine } = await setup(t);
  const named = name => ({ files: { "main.js": name } }), started = () => runs.map(run => run.project.files.get("main.js")).join("");
  const jobs = ["a", "b", "c", "d", "e"].map(name => {
    const controller = new AbortController();
    return { controller, result: preview(named(name), controller.signal) };
  });
  await until(() => runs.length === 2);
  await settled();
  assert.equal(started(), "ab");
  assert.equal((await engine.settings()).running, 5);
  assert.deepEqual(await engine.execute({ action: "run", session: "s2", paper: "p", language: "javascript", source: "42" }, new AbortController().signal), { ok: true, text: "42" });
  jobs[2].controller.abort();
  assert.equal((await jobs[2].result).text, "Program cancelled");
  runs[1].done();
  await until(() => runs.length === 3);
  assert.equal(started(), "abd");
  runs[0].reject(new Error("The experiment reported errors"));
  assert.deepEqual(await jobs[0].result, { ok: false, text: "The experiment reported errors" });
  await until(() => runs.length === 4);
  assert.equal(started(), "abde");
  const more = Array.from({ length: 7 }, () => preview());
  assert.deepEqual(await more.at(-1), { ok: false, text: "Program capacity reached. Try again later." });
  engine.stop();
  for (const result of [...jobs.slice(3).map(job => job.result), ...more.slice(0, -1)]) assert.equal((await result).text, "Program cancelled");
  assert.equal((await engine.settings()).running, 0);
});

test("an opened experiment holds its place until it is closed, and stopping programs closes it", async t => {
  const { open, runs, engine } = await setup(t);
  const opened = Array.from({ length: 4 }, () => open());
  await until(() => runs.length === 4);
  assert.equal(runs[0].title, "회전 자기장");
  runs.forEach(run => run.ready());
  for (const result of opened) assert.deepEqual(await result, { ok: true });
  assert.deepEqual(await open(), { ok: false, text: "Program capacity reached. Try again later." });
  runs[0].close();
  await until(() => !runs[0].signal.aborted);
  await settled();
  assert.equal((await engine.settings()).running, 3);
  const again = open();
  await until(() => runs.length === 5);
  runs[4].reject(new Error("The experiment could not start"));
  assert.deepEqual(await again, { ok: false, text: "The experiment could not start" });
  assert.equal((await engine.settings()).running, 3);
  // Turning programs off takes the running ones with it.
  await engine.settings({ action: "set", policy: { ...policy, mode: "off" } });
  assert.ok(runs.slice(1, 4).every(run => run.signal.aborted));
  await settled();
  assert.equal((await engine.settings()).running, 0);
});

test("a damaged project is refused before anyone is asked, and the history holds no content", async t => {
  const { preview, open, runs, asked, dir, statuses } = await setup(t, { approval: "always" });
  for (const change of [{ files: {} }, { files: { ...files, "../x.js": "" } }, { libraries: ["react"] }, { actions: [{ type: "eval", id: "a" }] }])
    assert.deepEqual(Object.keys(await preview(change)), ["ok", "text"]);
  for (const change of [{ version: 2 }, { title: "" }, { files: { "main.js": 1 } }]) assert.equal((await open(change)).ok, false);
  assert.equal((await preview({ session: "" })).text, "Program unavailable");
  assert.deepEqual([runs, asked, await statuses()], [[], [], []]);
  const result = preview();
  await until(() => runs.length);
  runs[0].reject(new Error("console: secret"));
  await result;
  for (const name of await fs.readdir(dir)) assert.doesNotMatch(await fs.readFile(path.join(dir, name), "utf8"), /secret|Maxwell/);
});

test("the desktop bridge asks with the title, files and offline notice, and answers without throwing", async t => {
  const { dir } = await setup(t, { mode: "off" });
  const dialogs = [];
  let handle, answer = 1;
  const engine = registerStudyTools({ app: { getPath: () => dir, getLocale: () => "ko-KR" }, ipcMain: { handle: (_, fn) => { handle = fn; } }, trustedWindow() {},
    dialog: { showMessageBox: async (_window, options) => { dialogs.push(options); return { response: answer }; } }, getWindow: () => ({ isDestroyed: () => false }) });
  const { shellUrl } = require("../../electron/desktop-tabs.cjs");
  const ask = request => handle({ senderFrame: { url: shellUrl("http://127.0.0.1:1234", "/read/other") } }, request);
  assert.deepEqual(await ask({ action: "openArtifact", artifact }), { ok: false, text: "Programs disabled", blocked: true });
  assert.equal((await ask({ action: "openArtifact" })).ok, false);
  await ask({ action: "set", policy: { ...policy, mode: "full", approval: "always" } });
  dialogs.length = 0;
  answer = 0;
  assert.deepEqual(await ask({ action: "openArtifact", artifact }), { ok: false, text: "Permission declined", blocked: true });
  assert.deepEqual(await engine.execute(work, new AbortController().signal), { ok: false, text: "Permission declined", blocked: true });
  const [opened, checked] = dialogs;
  assert.deepEqual([opened.type, opened.message, opened.defaultId, opened.cancelId], ["question", "이 실험을 작업 공간에서 실행할까요?", 0, 0]);
  assert.equal(opened.detail, "임시 작업 공간에서만 실행합니다. 컴퓨터의 파일과 인터넷에 접근할 수 없습니다.\n\n회전 자기장\n\nmain.js · 1 KB\nstyle.css · 1 KB\nthree");
  assert.match(checked.detail, /\n\n문제집 Maxwell\n\nmain\.js/);
});

test("the board queue hands an experiment to the program path and keeps drawing while the reader is asked", async t => {
  const queue = [{ work, token: "t1" }, { work: { kind: "artifact", id: "w2", session: "s2" }, token: "t2" }], done = [], paths = [];
  const server = http.createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, "http://x");
    paths.push(pathname);
    const reply = value => res.end(JSON.stringify(value));
    if (pathname.endsWith("/next")) return queue.length ? reply(queue.shift()) : void setTimeout(reply, 20, {});
    if (pathname.endsWith("/pending")) return searchParams.has("watch") ? void setTimeout(reply, 20, { pending: true }) : reply({ pending: true });
    let body = "";
    req.on("data", part => { body += part; });
    req.on("end", () => { done.push([req.headers["x-token"], JSON.parse(body)]); reply({}); });
  });
  await new Promise(ready => server.listen(0, "127.0.0.1", ready));
  const base = "http://127.0.0.1:" + server.address().port;
  let allow;
  const execute = async (request, signal, pending) => {
    assert.equal(await pending(), true);
    if (request.id === "w1") await new Promise(resolve => { allow = resolve; });
    return { ok: true, image: "aGk=", text: request.id };
  };
  const room = boardRoom.start({ BrowserWindow: class { constructor() { throw new Error("must not be drawn as a board"); } }, base: () => base, roomKey: "k", studyTools: { execute } });
  t.after(() => { room.stop(); server.closeAllConnections(); server.close(); });
  await until(() => done.length === 1);
  assert.deepEqual(done, [["t2", { id: "w2", result: { ok: true, image: "aGk=", text: "w2" } }]]);
  allow();
  await until(() => done.length === 2);
  assert.deepEqual(done[1], ["t1", { id: "w1", result: { ok: true, image: "aGk=", text: "w1" } }]);
});
