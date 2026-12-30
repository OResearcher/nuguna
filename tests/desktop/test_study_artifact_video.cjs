"use strict";
// Saving an experiment as a video, with Electron replaced by stubs.
// scripts/smoke_artifact_video.cjs films and plays a real one.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { writeWebm } = require("../../electron/study-tools/webm.cjs");
const { openEncoder } = require("../../electron/study-tools/video-encoder.cjs");
const { createVideos } = require("../../electron/study-tools/artifact-video.cjs");
const { createArtifactWindows } = require("../../electron/study-tools/artifact-window.cjs");
const { registerStudyTools } = require("../../electron/study-tools/index.cjs");
const { shellUrl } = require("../../electron/desktop-tabs.cjs");

const files = { "main.js": "const secret = 1;" };
const artifact = { id: "0".repeat(64), kind: "artifact", version: 1, title: "회전 자기장", description: "d", files, libraries: [], image: "x" };
const policy = { mode: "workspace", approval: "auto", python: true, javascript: true };
const ticket = "ticket-one";
const settled = () => new Promise(done => setTimeout(done, 15));
async function until(ready) {
  for (let i = 0; i < 400 && !ready(); i++) await new Promise(done => setTimeout(done, 5));
  assert.ok(ready());
}
async function temporary(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nuguna-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

// Reads elements as a player does. Containers are opened, everything else stays bytes.
function parse(data, from = 0, to = data.length) {
  const found = [], containers = ["1a45dfa3", "18538067", "1549a966", "1654ae6b", "ae", "e0", "1f43b675", "1c53bb6b", "bb", "b7"];
  for (let at = from; at < to;) {
    const start = at, length = Math.clz32(data[at]) - 23, id = data.subarray(at, at += length).toString("hex");
    const size = Number(data.readBigUInt64BE(at) & 0xffffffffffffffn);
    at += 8;
    assert.ok(at + size <= to, "an element is longer than what holds it");
    found.push({ id, start, body: at, data: data.subarray(at, at + size), inside: containers.includes(id) ? parse(data, at, at + size) : [] });
    at += size;
  }
  return found;
}
const all = (list, id) => list.flatMap(item => [...(item.id === id ? [item] : []), ...all(item.inside, id)]);
const value = item => item.data.readUInt32BE();

test("a video file states its length and size, and its index points at every key frame", () => {
  const frames = [0, 42, 83, 2000, 2042, 34000].map((time, i) => ({ time, key: [0, 2000, 34000].includes(time), data: Buffer.from([i, i]) }));
  const data = writeWebm({ width: 960, height: 642, duration: 34100, frames }), [header, segment, ...rest] = parse(data);
  assert.deepEqual([header.id, segment.id, rest.length], ["1a45dfa3", "18538067", 0]);
  assert.equal(String(all([header], "4282")[0].data), "webm");
  assert.equal(all([segment], "4489")[0].data.readDoubleBE(), 34100);
  assert.deepEqual([value(all([segment], "b0")[0]), value(all([segment], "ba")[0]), String(all([segment], "86")[0].data)], [960, 642, "V_VP9"]);
  const clusters = all([segment], "1f43b675"), points = all([segment], "bb");
  assert.deepEqual(clusters.map(item => value(all([item], "e7")[0])), [0, 2000, 34000]);
  assert.deepEqual(points.map(item => value(all([item], "b3")[0])), [0, 2000, 34000]);
  assert.deepEqual(points.map(item => segment.body + value(all([item], "f1")[0])), clusters.map(item => item.start));
  const read = clusters.flatMap(item => all([item], "a3").map(({ data }) => ({ time: value(all([item], "e7")[0]) + data.readUInt16BE(1), key: data[3] === 0x80, data: Buffer.from(data.subarray(4)) })));
  assert.deepEqual(read, frames);
});

test("frames that a player could not follow are refused", () => {
  const video = (...frames) => () => writeWebm({ width: 2, height: 2, duration: 1, frames: frames.map(([time, key]) => ({ time, key, data: Buffer.alloc(1) })) });
  for (const frames of [[], [[0, false]], [[5, true]], [[0, true], [0, false]], [[0, true], [9, false], [8, false]], [[0, true], [1.5, false]], [[0, true], [32768, false]]])
    assert.throws(video(...frames), /key frame|Invalid video time/);
  // The last picture is always inside the length.
  assert.equal(all(parse(video([0, true], [50, false])()), "4489")[0].data.readDoubleBE(), 51);
});

// A room as isolation.cjs gives it, without a window behind it.
function openRoom(run) {
  const room = { origin: "https://room.invalid/", closed: 0, calls: [], asked: [] };
  let fail;
  const interrupted = new Promise((_, reject) => { fail = reject; });
  interrupted.catch(() => {});
  Object.assign(room, {
    interrupt: text => fail(new Error(text)),
    race: task => Promise.race([task, interrupted]),
    serve: site => { room.site = site; },
    close: async () => { room.closed++; },
    ready: () => { room.isReady = true; },
    win: { loadURL: async () => {}, show: () => { room.shown = true; } },
    wc: { on() {}, removeListener() {}, debugger: { attach() {}, sendCommand: async () => {} }, capturePage: async () => room.shoot(),
      executeJavaScriptInIsolatedWorld: async () => ({ text: "ready" }), executeJavaScript: async code => { room.calls.push(code); return run?.(code, room) ?? []; } }
  });
  return { room, open: async options => { options.signal.throwIfAborted(); room.asked.push(options); return room; } };
}
const shot = (width, height, bytes = width * height * 4) => ({ isEmpty: () => width === 0, getSize: () => ({ width, height }), toBitmap: () => Buffer.alloc(bytes) });

test("the encoder gets only pixels, one picture at a time, in a hidden offline window", async () => {
  const taken = [];
  const { room, open } = openRoom(async (code, { site, origin }) => {
    if (code === "nugunaVideo.finish()") return [{ time: 2100, key: true, data: new Uint8Array([3]) }];
    if (!code.startsWith("nugunaVideo.add(")) return undefined;
    const { time, key, width } = JSON.parse(code.slice(16, -1)), get = { method: "GET", url: origin + "picture" };
    assert.equal(site.allows(get), true);
    taken.push([time, key, (await site.respond(get).arrayBuffer()).byteLength / width / 4]);
    assert.equal(site.respond(get).type, "error", "a picture is handed out once");
    return time < 2100 ? [{ time, key, data: new Uint8Array([1]) }] : [];
  });
  const encoder = await openEncoder({ signal: new AbortController().signal, timeoutMs: 9 }, open);
  assert.deepEqual([room.asked[0].kind, room.asked[0].timeoutMs, room.asked[0].window], ["encoder", 9, { skipTaskbar: true, focusable: false }]);
  for (const [method, name] of [["POST", ""], ["POST", "picture"], ["GET", "other"], ["GET", "picture/x"]])
    assert.equal(room.site.allows({ method, url: room.origin + name }), false);
  const page = room.site.respond({ method: "GET", url: room.origin });
  assert.match(page.headers.get("content-security-policy"), /^default-src 'none'; connect-src 'self';/);
  for (const time of [0, 50, 2100]) await encoder.add(shot(1440, 963), time);
  assert.deepEqual(taken, [[0, true, 963], [50, false, 963], [2100, true, 963]]);
  // Set up once, for the picture's own shape with even sides inside the limit.
  assert.deepEqual(room.calls.filter(code => code.includes("new VideoEncoder")).map(code => JSON.parse(code.match(/, ({[^{}]*})\)$/)[1])), [{ width: 960, height: 642 }]);
  assert.equal(all(parse(await encoder.finish(2200)), "4489")[0].data.readDoubleBE(), 2200);
  await assert.rejects(encoder.add(shot(10, 10, 7), 3000), /could not be drawn/);
  await encoder.close();
  assert.equal(room.closed, 1);
});

test("a video that grows too large or an encoder that does not start is given up", async () => {
  const big = openRoom(code => code.startsWith("nugunaVideo.add(") ? [{ time: 0, key: true, data: { length: 49 * 1024 * 1024 } }] : undefined);
  const encoder = await openEncoder({ signal: new AbortController().signal, timeoutMs: 9 }, big.open);
  await assert.rejects(encoder.add(shot(4, 4), 0), /too large/);
  const { room, open } = openRoom();
  room.win.loadURL = async () => { throw new Error("no page"); };
  await assert.rejects(openEncoder({ signal: new AbortController().signal, timeoutMs: 9 }, open), /no page/);
  assert.equal(room.closed, 1);
});

function filming(change = {}) {
  const { room, open } = openRoom(), stop = new AbortController(), times = [], seen = [];
  room.shoot = () => shot(960, 640);
  const windows = createArtifactWindows({ open, libraries: { load: async () => ({}) } });
  const result = windows.record({ project: { files: new Map([["main.js", ""]]), libraries: [], actions: [] }, title: "녹화 중 · 자기장", signal: new AbortController().signal,
    timeoutMs: 60000, limitMs: 200, stop: stop.signal, add: async (_shot, time) => { times.push(time); }, progress: time => seen.push(time), ...change });
  return { room, stop, times, seen, result };
}

test("a recording is shown, keeps the time each picture was taken and ends at the limit", async () => {
  const { room, times, seen, result } = filming();
  assert.equal(await result, 200);
  const [{ window, kind, timeoutMs }] = room.asked;
  assert.deepEqual([kind, timeoutMs, window.title, window.resizable, window.minimizable, window.width, window.height],
    ["experiment", 60000, "녹화 중 · 자기장 · Nuguna", false, false, 960, 640]);
  assert.ok(room.shown && !room.isReady, "the time limit stays on");
  assert.equal(room.closed, 1);
  assert.equal(times[0], 0);
  assert.ok(times.length >= 2 && times.length <= 7, "at most 24 pictures a second: " + times);
  assert.ok(times.every((time, i) => time < 200 && (i === 0 || time > times[i - 1])));
  assert.deepEqual(seen, times);
});

test("a recording can end early, and any failure closes its window", async () => {
  const early = filming({ limitMs: 60000 });
  await until(() => early.times.length > 1);
  early.stop.abort();
  assert.ok(await early.result >= early.times.at(-1));
  assert.equal(early.room.closed, 1);

  const closed = filming({ limitMs: 60000 });
  await until(() => closed.times.length > 0);
  closed.room.interrupt("The experiment closed its window");
  await assert.rejects(closed.result, /closed its window/);
  assert.equal(closed.room.closed, 1);

  const broken = filming({ limitMs: 60000, add: async () => { throw new Error("The video is too large"); } });
  await assert.rejects(broken.result, /too large/);
  assert.equal(broken.room.closed, 1);
});

async function setup(t, options = {}) {
  const dir = await temporary(t), file = path.join(dir, "자기장.webm"), log = [], history = [], asked = [];
  let finish;
  const current = { ...policy, ...options.policy };
  const windows = { record: ({ signal, stop, progress, ...rest }) => new Promise((resolve, reject) => {
    log.push("record");
    asked.push(rest);
    signal.addEventListener("abort", () => reject(new Error("Program cancelled")), { once: true });
    stop.addEventListener("abort", () => resolve(1234), { once: true });
    finish = { resolve, reject, progress };
  }) };
  const encoder = async () => { log.push("encoder"); return { add() {}, finish: async length => Buffer.from("video " + length), close: async () => { log.push("closed"); } }; };
  const videos = createVideos({ store: { getPolicy: async () => current }, windows, encoder, chooseFile: async title => { log.push("choose " + title); return file; },
    confirm: async request => { log.push("confirm"); asked.push(request); return true; }, record: async (...row) => { history.push(row.join(" ")); }, ...options.replace });
  const ask = (action, more) => videos.request({ action, ticket, artifact, ...more });
  return { dir, file, log, history, asked, videos, ask, current, recording: () => finish };
}

test("a video is asked for, filmed, encoded and saved under the chosen name only", async t => {
  const { dir, file, log, history, asked, videos, ask, recording } = await setup(t, { policy: { approval: "always", mode: "full" } });
  await fs.writeFile(file, "older");
  const result = ask("exportArtifact", { file: "C:/evil.webm", path: "C:/evil.webm" });
  assert.equal(videos.running(), 1);
  await until(recording);
  assert.deepEqual(log, ["confirm", "choose 회전 자기장", "encoder", "record"]);
  assert.deepEqual([asked[0].video, asked[0].policy.mode], [true, "workspace"]);
  assert.deepEqual(asked[1].project.files, new Map(Object.entries(files)));
  assert.ok(asked[1].timeoutMs > asked[1].limitMs && asked[1].limitMs === 30000);
  assert.deepEqual(ask("exportProgress"), { stage: "starting", elapsed: 0, limit: 30000 });
  assert.equal(ask("finishExport").stage, "starting", "nothing to finish yet");
  recording().progress(1200);
  assert.deepEqual(ask("exportProgress"), { stage: "recording", elapsed: 1200, limit: 30000 });
  assert.equal(await fs.readFile(file, "utf8"), "older");
  ask("finishExport");
  assert.deepEqual(await result, { ok: true });
  assert.equal(await fs.readFile(file, "utf8"), "video 1234");
  assert.deepEqual(await fs.readdir(dir), [path.basename(file)]);
  assert.deepEqual([log.at(-1), history, videos.running(), ask("exportProgress")], ["closed", ["javascript workspace success"], 0, null]);
});

test("only a saved video offers timing advice, without the path, frames or timestamps", async t => {
  const results = [];
  for (const stop of ["cancelExport", "finishExport"]) {
    const run = await setup(t, { replace: { onSaved: async (_, timing) => {
      results.push([timing, await fs.readFile(run.file, "utf8")]);
    } } });
    const result = run.ask("exportArtifact");
    await until(run.recording);
    for (const elapsed of [0, 42, 350, 670]) run.recording().progress(elapsed);
    run.ask(stop);
    assert.equal((await result).ok, stop === "finishExport");
  }
  assert.deepEqual(results, [[{ stalled: true }, "video 1234"]]);
});

test("nothing is asked or started while programs are off, JavaScript is not allowed or the experiment is damaged", async t => {
  for (const [change, text] of [[{ mode: "off" }, "Programs disabled"], [{ javascript: false }, "Language disabled"]]) {
    const { ask, log, history } = await setup(t, { policy: change });
    assert.deepEqual(await ask("exportArtifact"), { ok: false, text, blocked: true });
    assert.deepEqual([log, history], [[], ["javascript workspace denied"]]);
  }
  const declined = await setup(t, { policy: { approval: "always" }, replace: { confirm: async () => false } });
  assert.deepEqual(await declined.ask("exportArtifact"), { ok: false, text: "Permission declined", blocked: true });
  assert.deepEqual(declined.log, []);
  const { ask, log, history, videos } = await setup(t);
  assert.equal((await ask("exportArtifact", { artifact: { ...artifact, version: 2 } })).ok, false);
  for (const bad of [undefined, "", "../../x", "x".repeat(65), 7]) assert.equal((await ask("exportArtifact", { ticket: bad })).ok, false);
  assert.deepEqual([log, history, videos.running()], [[], [], 0]);
});

test("only one video is made at a time, and only its own card can steer it", async t => {
  const { ask, log, recording, videos } = await setup(t);
  const first = ask("exportArtifact");
  assert.deepEqual(await ask("exportArtifact"), { ok: false, text: "Video export in progress" });
  assert.deepEqual(await ask("exportArtifact", { ticket: "ticket-two" }), { ok: false, text: "Video export in progress" });
  await until(recording);
  recording().progress(10);
  for (const action of ["cancelExport", "finishExport", "exportProgress"]) assert.equal(ask(action, { ticket: "ticket-two" }), null);
  await settled();
  assert.equal(videos.running(), 1);
  ask("cancelExport");
  assert.deepEqual(await first, { ok: false, text: "Program cancelled" });
  assert.equal(log.filter(entry => entry === "record").length, 1);
});

test("cancelling at any point leaves the older file and no other", async t => {
  const untouched = async ({ dir, file }) => { assert.equal(await fs.readFile(file, "utf8"), "older"); assert.deepEqual(await fs.readdir(dir), [path.basename(file)]); };
  // In the save dialog, by the reader or because programs were stopped meanwhile.
  for (const choice of ["", "file"]) {
    const run = await setup(t, { replace: { chooseFile: async () => { if (choice) run.videos.stop(); return choice && run.file; } } });
    await fs.writeFile(run.file, "older");
    assert.deepEqual(await run.ask("exportArtifact"), { ok: false, text: "Program cancelled" });
    assert.deepEqual([run.log, run.history], [[], ["javascript workspace cancelled"]]);
    await untouched(run);
  }
  // While recording, and at the last moment, when everything is already encoded.
  for (const late of [false, true]) {
    const run = await setup(t, late ? { replace: { encoder: async () => ({ add() {}, close: async () => {}, finish: async () => { run.videos.stop(); return Buffer.from("new"); } }) } } : {});
    await fs.writeFile(run.file, "older");
    const result = run.ask("exportArtifact");
    await until(run.recording);
    run.recording().progress(5);
    run.ask(late ? "finishExport" : "cancelExport");
    assert.deepEqual(await result, { ok: false, text: "Program cancelled" });
    assert.equal(run.videos.running(), 0);
    await untouched(run);
  }
});

test("a video that cannot be made or saved says why without naming a folder", async t => {
  const wrong = await setup(t, { replace: { chooseFile: async () => path.join(os.tmpdir(), "video.exe") } });
  assert.deepEqual(await wrong.ask("exportArtifact"), { ok: false, text: "Unsupported video file name" });
  assert.deepEqual(wrong.log, []);

  const closed = await setup(t), result = closed.ask("exportArtifact");
  await until(closed.recording);
  closed.recording().reject(new Error("The experiment closed its window"));
  assert.deepEqual(await result, { ok: false, text: "The experiment closed its window" });
  assert.deepEqual([closed.log.at(-1), closed.history], ["closed", ["javascript workspace failed"]]);

  const warnings = t.mock.method(console, "warn", () => {});
  const gone = await setup(t, { replace: { chooseFile: async () => path.join(os.tmpdir(), "nuguna-none", "secret", "a.webm") } }), missing = gone.ask("exportArtifact");
  await until(gone.recording);
  gone.recording().resolve(5);
  assert.deepEqual(await missing, { ok: false, text: "The video could not be saved" });
  assert.doesNotMatch(JSON.stringify(warnings.mock.calls.map(call => call.arguments)), /secret/);
});

test("the desktop bridge names the file after the lesson, and new permissions stop the video", async t => {
  const dir = await temporary(t), questions = [], saves = [];
  let handle, choose;
  const engine = registerStudyTools({ app: { getPath: name => path.join(dir, name), getLocale: () => "ko-KR" }, ipcMain: { handle: (_, fn) => { handle = fn; } }, trustedWindow() {},
    dialog: { showMessageBox: async (_window, options) => { questions.push(options); return { response: 1 }; },
      showSaveDialog: (_window, options) => { saves.push(options); return new Promise(done => { choose = done; }); } }, getWindow: () => ({ isDestroyed: () => false }) });
  const ask = (request, page = shellUrl("http://127.0.0.1:1234", "/read/other")) => handle({ senderFrame: { url: page } }, request);
  await assert.rejects(ask({ action: "exportArtifact", ticket, artifact }, "http://127.0.0.1:1234/read/other"), /Not the desktop shell/);
  await ask({ action: "set", policy: { ...policy, approval: "always" } });
  questions.length = 0;
  for (const [end, title, name] of [
    [() => ask({ action: "set", policy: { ...policy, mode: "off", approval: "always" } }), "회전 자기장", "회전 자기장 - Nuguna.webm"],
    [() => ask({ action: "stop" }), "..\\../a:b?*", "a b - Nuguna.webm"],
    [() => engine.stop(), "///", "Nuguna.webm"],
    [() => ask({ action: "cancelExport", ticket }), "CON", "CON - Nuguna.webm"]
  ]) {
    await ask({ action: "set", policy: { ...policy, approval: "always" } });
    questions.length = 0;
    const result = ask({ action: "exportArtifact", ticket, artifact: { ...artifact, title } });
    await until(() => saves.length === 1);
    assert.equal(questions[0].message, "이 실험을 작업 공간에서 실행하고 영상으로 저장할까요?");
    assert.match(questions[0].detail, /컴퓨터의 파일과 인터넷에 접근할 수 없습니다/);
    const [{ defaultPath, filters, properties }] = saves.splice(0);
    assert.equal(defaultPath, path.join(dir, "downloads", name));
    assert.deepEqual([filters, properties], [[{ name: "WebM 영상", extensions: ["webm"] }], ["showOverwriteConfirmation", "createDirectory"]]);
    assert.equal((await ask({ action: "get" })).running, 1);
    await end();
    choose({ canceled: false, filePath: path.join(dir, "never.webm") });
    assert.deepEqual(await result, { ok: false, text: "Program cancelled" });
    assert.equal((await ask({ action: "get" })).running, 0);
  }
  await assert.rejects(fs.access(path.join(dir, "never.webm")));
});
