"use strict";
/* Checks in the real Electron what the unit tests only check against stubs: an
   experiment is filmed while it is operated, and the saved file really plays, with
   the right length and moving pictures. A video that is given up leaves nothing.

     npm ci
     npx electron scripts/smoke_artifact_video.cjs

   Shows a few windows for about 20 seconds, stays on this computer and uses no app data.
   Prints one line per check and exits with 1 when any of them failed. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");
const { createArtifactWindows } = require("../electron/study-tools/artifact-window.cjs");
const { createVideos } = require("../electron/study-tools/artifact-video.cjs");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-video-"));
const saved = path.join(folder, "saved");
fs.mkdirSync(saved);
app.setPath("userData", path.join(folder, "app"));
app.on("window-all-closed", () => {});

const wait = ms => new Promise(done => setTimeout(done, ms));
let failed = 0;
async function check(name, task) {
  try {
    const note = await task();
    console.log("ok    " + name + (note ? " (" + note + ")" : ""));
  } catch (error) {
    failed++;
    console.log("FAIL  " + name + "\n      " + String(error.message).replaceAll("\n", "\n      "));
  }
}
async function until(ready, what, ms = 15000) {
  for (const end = Date.now() + ms; !ready();) {
    if (Date.now() > end) throw new Error(what);
    await wait(20);
  }
}

// A blue block moves 150 pixels a second. The page is white and turns green on a click.
const speed = 150;
const artifact = { id: "0".repeat(64), kind: "artifact", version: 1, title: "Moving block", libraries: [], files: {
  "style.css": "body { margin: 0; background: #fff } #block { position: fixed; top: 100px; left: 0; width: 60px; height: 60px; background: #00f }",
  "index.html": '<div id="block"></div>',
  "main.js": `const block = document.getElementById("block"), begin = performance.now();
const move = () => { block.style.transform = "translateX(" + (performance.now() - begin) * ${speed / 1000} + "px)"; requestAnimationFrame(move); };
move();
addEventListener("mousedown", () => { document.body.style.background = "#0f0"; });`
} };

let file = path.join(saved, "block.webm"), history = [], ticket = 0;
const windows = createArtifactWindows();
const start = (limitMs, item = artifact) => {
  const id = "smoke-ticket-" + ++ticket;
  const videos = createVideos({ windows, limitMs, confirm: async () => true, chooseFile: async () => file,
    store: { getPolicy: async () => ({ mode: "workspace", approval: "auto", javascript: true, python: false }) },
    record: async (_language, _mode, status) => { history.push(status); } });
  const ask = action => videos.request({ action, ticket: id, artifact: item });
  return { ask, videos, result: ask("exportArtifact"), stage: () => ask("exportProgress")?.stage };
};
const recording = () => BrowserWindow.getAllWindows().find(win => win.isVisible());
const nothingLeft = () => {
  assert.equal(BrowserWindow.getAllWindows().length, 0, "a window is still open");
  assert.deepEqual(fs.readdirSync(saved).filter(name => name.endsWith(".tmp")), [], "a temporary file is left");
};

// Runs in an ordinary page: plays the file as any player would and looks at its pictures.
async function watch(base64) {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const video = document.createElement("video");
  const once = name => new Promise((done, fail) => {
    video.addEventListener(name, done, { once: true });
    video.addEventListener("error", () => fail(new Error("The player refused the file: " + video.error.message)), { once: true });
  });
  video.muted = true;
  video.src = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
  document.body.append(video);
  await once("loadeddata");
  const canvas = document.createElement("canvas"), paint = canvas.getContext("2d", { willReadFrequently: true });
  [canvas.width, canvas.height] = [video.videoWidth, video.videoHeight];
  const look = () => {
    paint.drawImage(video, 0, 0);
    const y = Math.round(130 * canvas.width / 960), row = paint.getImageData(0, y, canvas.width, 1).data;
    let first = -1, count = 0;
    for (let x = 0; x < canvas.width; x++) if (row[x * 4 + 2] > 150 && row[x * 4] < 100 && row[x * 4 + 1] < 100) { if (first < 0) first = x; count++; }
    const corner = paint.getImageData(canvas.width - 20, canvas.height - 20, 1, 1).data;
    return { time: video.currentTime, block: first, width: count, corner: [...corner.slice(0, 3)] };
  };
  const seen = { duration: video.duration, width: video.videoWidth, height: video.videoHeight, seeks: [] };
  for (const part of [0.8, 0.2, 0.5]) {
    const sought = once("seeked");
    video.currentTime = video.duration * part;
    await sought;
    seen.seeks.push(look());
  }
  video.currentTime = 0;
  await once("seeked");
  const shown = [], follow = (_now, { mediaTime }) => { shown.push({ ...look(), time: mediaTime }); video.requestVideoFrameCallback(follow); };
  video.requestVideoFrameCallback(follow);
  const ended = once("ended"), begin = performance.now();
  await video.play();
  await ended;
  // The block's speed over all pictures, against the video's own clock.
  const moving = shown.filter(({ block, width }) => block >= 0 && width > 50), mean = name => moving.reduce((sum, row) => sum + row[name], 0) / moving.length;
  const [time, block] = [mean("time"), mean("block")];
  const speed = moving.reduce((sum, row) => sum + (row.time - time) * (row.block - block), 0) / moving.reduce((sum, row) => sum + (row.time - time) ** 2, 0);
  return { ...seen, speed, playedMs: performance.now() - begin, pictures: new Set(shown.map(row => row.time)).size,
    sound: video.captureStream().getAudioTracks().length };
}

async function play() {
  const player = new BrowserWindow({ width: 1000, height: 760, show: false, webPreferences: { backgroundThrottling: false, sandbox: true } });
  try {
    await player.loadURL("about:blank");
    return await Promise.race([player.webContents.executeJavaScript(`(${watch})(${JSON.stringify(fs.readFileSync(file).toString("base64"))})`, true),
      wait(20000).then(() => { throw new Error("the video did not finish playing"); })]);
  } finally {
    player.destroy();
  }
}

async function main() {
  await check("an experiment is filmed up to the limit and the file plays with moving pictures", async () => {
    const { result, stage } = start(4000);
    await until(() => stage() === "recording", "the recording did not start");
    const win = recording();
    assert.ok(win.getTitle().startsWith("Moving block"));
    assert.equal(win.isResizable(), false);
    await wait(2400);
    for (const type of ["mouseDown", "mouseUp"]) win.webContents.sendInputEvent({ type, x: 500, y: 400, button: "left", clickCount: 1 });
    assert.deepEqual(await result, { ok: true });
    nothingLeft();
    assert.deepEqual(fs.readdirSync(saved), ["block.webm"]);
    const seen = await play();
    assert.ok(Math.abs(seen.duration - 4) < 0.05, "the length is " + seen.duration);
    assert.ok(Math.abs(seen.playedMs - 4000) < 700, "it played for " + seen.playedMs);
    assert.equal(seen.width, 960);
    assert.ok(seen.pictures >= 40, "only " + seen.pictures + " pictures were shown");
    assert.equal(seen.sound, 0);
    const [late, early, middle] = seen.seeks;
    assert.ok(early.block < middle.block && middle.block < late.block, "the block does not move: " + JSON.stringify(seen.seeks));
    assert.ok(Math.abs(seen.speed - speed) < speed * 0.05, "the block moves " + seen.speed + " pixels a second");
    assert.ok(early.corner.every(value => value > 230), "the page was not white first: " + early.corner);
    assert.ok(late.corner[1] > 180 && late.corner[0] < 90 && late.corner[2] < 90, "the click is not in the video: " + late.corner);
    return `${seen.duration.toFixed(2)} s, ${seen.width}×${seen.height}, ${seen.pictures} pictures, ${Math.round(seen.speed)} px/s, ${Math.ceil(fs.statSync(file).size / 1024)} KB`;
  });
  await check("what a graphics card draws is in the video too", async () => {
    const files = { "style.css": "body { margin: 0 } canvas { display: block; width: 100vw; height: 100vh }", "index.html": '<canvas id="view"></canvas>',
      "main.js": `const gl = document.getElementById("view").getContext("webgl");
const draw = () => { gl.clearColor(1, 0, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); requestAnimationFrame(draw); };
draw();` };
    assert.deepEqual(await start(800, { ...artifact, files }).result, { ok: true });
    const { corner } = (await play()).seeks[0];
    assert.ok(corner[0] > 200 && corner[1] < 60 && corner[2] > 200, "the picture is " + corner);
  });
  await check("finishing early saves what was filmed and replaces the older file", async () => {
    const before = fs.readFileSync(file), { result, ask, stage } = start(30000);
    await until(() => stage() === "recording", "the recording did not start");
    await wait(700);
    ask("finishExport");
    assert.deepEqual(await result, { ok: true });
    nothingLeft();
    assert.notDeepEqual(fs.readFileSync(file), before);
  });
  const kept = () => fs.readFileSync(file).toString("base64");
  const gaveUp = async (end, text, ready = "recording") => {
    const before = kept(), { result, ask, stage, videos } = start(30000);
    await until(() => stage() === ready, "the stage did not begin");
    if (ready === "recording") await wait(300);
    end({ ask, videos });
    const answer = await Promise.race([result, wait(3000).then(() => { throw new Error("it did not end"); })]);
    assert.deepEqual(answer, { ok: false, text });
    nothingLeft();
    assert.equal(kept(), before, "the older file changed");
  };
  await check("cancelling leaves the older file, no window and no temporary file", () => gaveUp(({ ask }) => ask("cancelExport"), "Program cancelled"));
  await check("so does cancelling before the recording begins", () => gaveUp(({ ask }) => ask("cancelExport"), "Program cancelled", "starting"));
  await check("so does stopping all programs", () => gaveUp(({ videos }) => videos.stop(), "Program cancelled"));
  await check("so does closing the recording window", () => gaveUp(() => recording().close(), "The experiment closed its window"));
  await check("a folder that is gone is reported without its name", async () => {
    file = path.join(folder, "missing", "block.webm");
    const { result, ask, stage } = start(30000);
    await until(() => stage() === "recording", "the recording did not start");
    ask("finishExport");
    assert.deepEqual(await result, { ok: false, text: "The video could not be saved" });
    nothingLeft();
  });
  await check("every start left one line in the history", () =>
    assert.deepEqual(history, ["success", "success", "success", "cancelled", "cancelled", "cancelled", "failed", "failed"]));
}

const late = () => wait(90000).then(() => { throw new Error("the checks did not finish in 90 seconds"); });
app.whenReady().then(() => Promise.race([main(), late()])).catch(error => { failed++; console.log("FAIL  " + error.stack); }).finally(() => {
  try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Still in use on Windows. */ }
  console.log(failed ? `${failed} failed` : "all passed");
  app.exit(failed ? 1 : 0);
});
