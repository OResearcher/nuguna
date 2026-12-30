"use strict";
// Runs one experiment in a window of its own: hidden and photographed for the
// AI, shown to the reader until it is closed, or shown and filmed for a video.
const path = require("node:path");
const { openIsolated } = require("./isolation.cjs");
const { createLibraries } = require("./artifact-libraries.cjs");
const { loadMath } = require("./artifact-math.cjs");
const { createSite, protect, play } = require("./artifact-page.cjs");

const world = 1200; // Any world but 0, the page's own, and 999, Electron's.
const size = { width: 960, height: 640, useContentSize: true };
const icon = path.join(__dirname, "..", "assets", "icon.ico");
const maxImage = 131072, maxText = 2000, maxLines = 20;
const reasons = { cancelled: "Program cancelled", closed: "The experiment closed its window", late: "Program timed out",
  gone: "Program renderer stopped" };

// What an experiment wrote is kept short and never logged.
function watchConsole({ wc, end, origin }) {
  const errors = new Map(), notes = new Map();
  let since = 0, count = 0, uncaught = false;
  // Leaves "main.js" of the address a file was served from.
  const clean = text => String(text).slice(0, 600).replaceAll(origin, "").replace(/[0-9a-f-]{36}\//g, "");
  const note = ({ level, message, sourceId, lineNumber }) => {
    const now = Date.now();
    if (now - since > 10000) [since, count] = [now, 0];
    // Every message costs this app time, so an endless stream ends the experiment.
    if (++count > 3000) return end("The experiment wrote too much to the console");
    const kind = level === "error" ? errors : notes, source = clean(sourceId || "");
    const line = `${level}: ${clean(message).slice(0, 300)}${source ? ` (${source}:${lineNumber})` : ""}`;
    if (level === "error" && String(message).startsWith("Uncaught")) uncaught = true;
    if (kind.has(line) || kind.size < maxLines) kind.set(line, (kind.get(line) ?? 0) + 1);
  };
  wc.on("console-message", note);
  return {
    stop: () => wc.removeListener("console-message", note),
    failed: () => errors.size > 0,
    uncaught: () => uncaught,
    text: () => [...errors, ...notes].map(([line, times]) => times > 1 ? `${line} ×${times}` : line).join("\n")
  };
}

function report(first, log) {
  const console = log?.text();
  return (first + (console ? "\n\nConsole:\n" + console : "")).replace(/[^\P{Cc}\n\t]+/gu, " ").slice(0, maxText).toWellFormed();
}

// Without this a page could open a system dialog and ask for the reader's files.
async function refuseFiles(debug) {
  debug.attach("1.3");
  await debug.sendCommand("Page.enable");
  await debug.sendCommand("Page.setInterceptFileChooserDialog", { enabled: true, cancel: true });
}

// Only what this window's page has drawn, never the screen around it.
async function photograph({ wc, race }) {
  let shot = await race(wc.capturePage());
  for (let i = 0; i < 5 && shot.isEmpty(); i++) {
    await race(new Promise(done => setTimeout(done, 200)));
    shot = await race(wc.capturePage());
  }
  if (shot.isEmpty()) throw new Error("The experiment could not be drawn");
  return shot;
}

// The first of these that fits is used. A detailed picture loses size before it blurs.
const pictures = [[960, 90], [960, 75], [960, 60], [720, 75], [720, 55], [480, 60], [480, 40]];
async function capture(room) {
  const shot = await photograph(room);
  for (const [width, quality] of pictures) {
    const jpeg = (shot.getSize().width === width ? shot : shot.resize({ width, quality: "best" })).toJPEG(quality);
    if (Math.ceil(jpeg.length / 3) * 4 <= maxImage) return jpeg.toString("base64");
  }
  throw new Error("The picture of the experiment is too large");
}

/* Hands pictures to `add` with the time they were taken, so a busy computer makes the
   video less smooth but never faster or slower. The next picture is taken while the
   last one is still being added. Returns the length in milliseconds. */
const frameMs = 1000 / 24;
async function film(room, { add, stop, limitMs, progress }) {
  const { race } = room;
  let begin, adding;
  await photograph(room); // The first one after a window appears can be an old one.
  for (;;) {
    const taken = performance.now(), shot = await photograph(room);
    begin ??= taken;
    const time = Math.round(taken - begin);
    await race(adding);
    if (time >= limitMs) return limitMs;
    adding = add(shot, time);
    // A failure is reported by the next race(), not as an unhandled rejection.
    adding.catch(() => {});
    progress(time);
    if (stop.aborted) {
      await race(adding);
      return Math.min(limitMs, Math.round(performance.now() - begin));
    }
    await race(new Promise(done => setTimeout(done, Math.max(0, taken + frameMs - performance.now()))));
  }
}

function createArtifactWindows({ open = openIsolated, libraries = createLibraries() } = {}) {
  // Whatever goes wrong before `use` is done closes the window and says why.
  async function run({ project, signal, timeoutMs, window }, use, explain = message => message) {
    const room = await open({ kind: "experiment", window: { ...size, ...window }, signal, timeoutMs, reasons,
      // Sound starts only once a person has touched the page, so never in a hidden window.
      webPreferences: { autoplayPolicy: "document-user-activation-required" } });
    const { win, wc, race } = room;
    let log;
    try {
      const [loaded, math] = await race(Promise.all([Promise.all(project.libraries.map(libraries.load)), loadMath(project.files)]));
      room.serve(createSite(room.origin, project, loaded, math));
      await race(win.loadURL(room.origin));
      // Chromium can replace a sandboxed document with an error page before
      // will-navigate when its connection allowlist rejects the destination.
      wc.on("did-start-navigation", event => {
        // Stopping or destroying the frame inside this callback is unsafe.
        if (event.isMainFrame && !event.isSameDocument)
          setImmediate(() => room.end("The experiment tried to leave its page"));
      });
      await race(refuseFiles(wc.debugger));
      await race(wc.executeJavaScript(`(${protect})()`));
      log = watchConsole(room);
      const result = await race(wc.executeJavaScriptInIsolatedWorld(world, [{ code: `(${play})()` }]));
      if (typeof result?.text !== "string") throw new Error(result?.problem ?? "The experiment could not be read");
      return await use(room, log, result.text);
    } catch (error) {
      await room.close();
      throw new Error(explain(error.message, log));
    }
  }

  // Any error counts here, because the AI can still correct it.
  const preview = options => run({ ...options, window: { skipTaskbar: true, focusable: false } }, async (room, log, text) => {
    const image = await capture(room);
    if (log.failed()) throw new Error("The experiment reported errors");
    await room.close();
    const shown = text.replace(/[^\S\n]+/g, " ").replace(/\s*\n\s*/g, "\n").trim().slice(0, 1300);
    return { image, text: report("Visible text:\n" + (shown || "(none)"), log) };
  }, report);

  // The window belongs to the reader from here on. `closed` settles when it is gone.
  const show = ({ title, ...options }) => run({ ...options, window: { title: title + " · Nuguna", minWidth: 360, minHeight: 280,
    fullscreenable: false, icon } }, async (room, log) => {
    if (log.uncaught()) throw new Error("The experiment could not start");
    log.stop();
    room.wc.setBackgroundThrottling(true);
    room.win.show();
    room.ready();
    return { closed: room.closed };
  });
  // Shown so that the reader can operate it. Its size is the video's, and closing it
  // gives the video up. The time limit stays on until the window is gone.
  const record = ({ title, add, stop, limitMs, progress, ...options }) => run({ ...options, window: { title: title + " · Nuguna",
    resizable: false, maximizable: false, minimizable: false, fullscreenable: false, icon } }, async (room, log) => {
    if (log.uncaught()) throw new Error("The experiment could not start");
    log.stop();
    room.win.show();
    const length = await film(room, { add, stop, limitMs, progress });
    await room.close();
    return length;
  });
  return { preview, show, record };
}
module.exports = { createArtifactWindows };
