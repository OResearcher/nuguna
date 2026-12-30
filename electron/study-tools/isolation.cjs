"use strict";
// Opens one offline window for code this app did not write. Programs and
// experiments share it, so a restriction added here covers both.
const { randomUUID } = require("node:crypto");

// Electron keeps an in-memory session until the app quits, so a finished one is
// used again. One that could not be locked or emptied stays busy for good.
const rooms = new WeakMap();

// Every request is refused, localhost included, unless the current site answers it.
function lockSession(ses) {
  const room = { ses, site: null, busy: false };
  ses.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDevicePermissionHandler(() => false);
  ses.on("will-download", event => event.preventDefault());
  ses.enableNetworkEmulation({ offline: true });
  ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !room.site?.allows(details) }));
  ses.protocol.handle("https", async request => await room.site?.respond(request) ?? Response.error());
  // What those layers do not see would need a proxy that is not there.
  room.locked = ses.setProxy({ proxyRules: "127.0.0.1:1", proxyBypassRules: "<-loopback>" });
  rooms.set(ses, room);
  return room;
}

function takeRoom(electron, kind) {
  for (let i = 1; ; i++) {
    const ses = electron.session.fromPartition(kind + "-" + i, { cache: false });
    const room = rooms.get(ses) ?? lockSession(ses);
    if (room.busy) continue;
    room.busy = true;
    return room;
  }
}

// The page may not leave, open, embed, move or rename its window.
function lockWindow(win) {
  const wc = win.webContents, refuse = event => event.preventDefault();
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");
  for (const name of ["will-navigate", "will-frame-navigate", "will-attach-webview", "content-bounds-updated"]) wc.on(name, refuse);
  win.on("page-title-updated", refuse);
}

/* Nothing loads until serve(site), where a site is { allows(details), respond(request) }.
   Wait for the page through race(). It fails with one of the reasons once the caller
   cancels, time runs out, the renderer stops or the window closes, and the window is
   gone by then. ready() lifts the time limit. closed settles after such an end. */
async function openIsolated({ kind, window, webPreferences, signal, timeoutMs, reasons }, electron = require("electron")) {
  signal.throwIfAborted();
  const room = takeRoom(electron, kind);
  await room.locked;
  let win;
  try {
    signal.throwIfAborted();
    win = new electron.BrowserWindow({ ...window, show: false,
      webPreferences: { ...webPreferences, session: room.ses, sandbox: true, contextIsolation: true, nodeIntegration: false,
        nodeIntegrationInWorker: false, backgroundThrottling: false, devTools: false, spellcheck: false, disableDialogs: true } });
    lockWindow(win);
  } catch (error) {
    win?.destroy();
    room.busy = false;
    throw error;
  }
  const wc = win.webContents;
  let fail, closing;
  const interrupted = new Promise((_, reject) => { fail = reject; });
  const end = reason => { fail(new Error(reason)); close(); };
  const cancel = () => end(reasons.cancelled), gone = () => end(reasons.closed);
  const timer = setTimeout(() => end(reasons.late), timeoutMs);

  async function shut() {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    win.removeListener("closed", gone);
    // Before anything is awaited: an app that quits must not find this window open.
    if (!win.isDestroyed()) win.destroy();
    // The session goes on refusing requests while the renderer shuts down.
    room.site = null;
    await room.ses.clearStorageData();
    room.busy = false;
  }
  function close() {
    return closing ??= shut().catch(() => {});
  }

  signal.addEventListener("abort", cancel, { once: true });
  win.once("closed", gone);
  // Closing never asks the page, which could refuse or not answer.
  win.on("close", event => { event.preventDefault(); gone(); });
  wc.once("render-process-gone", () => end(reasons.gone));
  return {
    win, wc, end, close, origin: "https://" + randomUUID() + ".invalid/",
    closed: interrupted.catch(close),
    race: task => Promise.race([task, interrupted]),
    ready: () => clearTimeout(timer),
    serve(site) { room.site = site; }
  };
}
module.exports = { openIsolated };
