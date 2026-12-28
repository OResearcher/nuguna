"use strict";
/* Hidden preview slots for board-room jobs.
   A check or a single-shot look uses one slot; a multi-shot look lazily opens
   a second slot. Shots from one batch may render concurrently in different
   slots (each slot serializes its own renders) and their results stay in the
   original shot order. Every slot is discarded on shutdown so late promises
   from an old job can never touch a newer one. */
const MAX_SLOTS = 2;
const TALL = 1500;
const FULL = 4500;

const literal = (value) => JSON.stringify(value).replace(/\u2028|\u2029/g, " ");

function createPreviewPool({ BrowserWindow, partition = "board-room" } = {}) {
  if (typeof BrowserWindow !== "function") throw new TypeError("BrowserWindow is required");
  const slots = [];
  let generation = 0;
  let currentUrl = "";
  let active = null;

  const gone = (win) => !win || (typeof win.isDestroyed === "function" && win.isDestroyed());

  function closeSlot(slot) {
    if (!slot || slot.destroyed) return;
    slot.destroyed = true;
    slot.closed = true;
    slot.loaded = "";
    if (!slot.detached) {
      slot.detached = true;
      const wc = slot.wc;
      if (wc && typeof wc.removeListener === "function") {
        if (slot.onNavigate) wc.removeListener("will-navigate", slot.onNavigate);
        if (slot.onGone) wc.removeListener("render-process-gone", slot.onGone);
      }
    }
    try {
      if (!gone(slot.win)) slot.win.destroy();
    } catch (_) {
      // The window may already be gone.
    }
  }

  function shut(reason) {
    generation += 1;
    currentUrl = "";
    const running = active;
    active = null;
    if (running) running.cancel(reason);
    const dead = slots.splice(0, slots.length);
    for (const slot of dead) closeSlot(slot);
  }

  function prune() {
    for (let i = slots.length - 1; i >= 0; i--) {
      const slot = slots[i];
      if (slot.closed || slot.destroyed || gone(slot.win)) {
        slots.splice(i, 1);
        closeSlot(slot);
      }
    }
  }

  function makeSlot() {
    const win = new BrowserWindow({
      show: false, width: 860, height: 900, useContentSize: true, skipTaskbar: true, focusable: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, partition },
    });
    const slot = {
      win, wc: win.webContents, loaded: "", generation, closed: false, destroyed: false,
      detached: false, chain: Promise.resolve(), onNavigate: null, onGone: null,
    };
    try {
      win.setMenu(null);
      slot.wc.setWindowOpenHandler(() => ({ action: "deny" }));
      slot.onNavigate = (event) => { if (event && typeof event.preventDefault === "function") event.preventDefault(); };
      slot.wc.on("will-navigate", slot.onNavigate);
      slot.onGone = () => {
        if (slot.closed || slot.destroyed || slot.generation !== generation) return;
        shut(new Error("the preview renderer stopped"));
      };
      slot.wc.on("render-process-gone", slot.onGone);
    } catch (error) {
      closeSlot(slot);
      throw error;
    }
    slots.push(slot);
    return slot;
  }

  function assertToken(token) {
    if (!token || !token.alive) throw new Error("the preview was cancelled");
  }

  function assertLive(slot, token) {
    assertToken(token);
    if (!slot || slot.closed || slot.destroyed || slot.generation !== generation || gone(slot.win)) {
      throw new Error("the preview window closed");
    }
  }

  function withSlot(slot, token, task) {
    const runTask = async () => {
      assertLive(slot, token);
      return await task();
    };
    const next = slot.chain.then(runTask, runTask);
    slot.chain = next.then(() => {}, () => {});
    return next;
  }

  async function loadSlot(slot, token, url) {
    if (slot.loaded === url) return;
    slot.loaded = "";
    await slot.win.loadURL(new URL("/board-room", url).href);
    assertLive(slot, token);
    slot.loaded = url;
  }

  async function ensureSlots(token, url, count) {
    assertToken(token);
    prune();
    while (slots.length < count) {
      assertToken(token);
      makeSlot();
    }
    const chosen = slots.slice(0, count);
    await Promise.all(chosen.map((slot) => withSlot(slot, token, () => loadSlot(slot, token, url))));
    return chosen;
  }

  async function runCheck(slot, token, work) {
    assertLive(slot, token);
    // A previous phone shot may have left the first window narrow.
    slot.win.setContentSize(860, 900);
    const result = await slot.wc.executeJavaScript(`BoardRoom.check(${literal(work)})`, true);
    assertLive(slot, token);
    return result;
  }

  async function captureShot(slot, token, work, shot) {
    assertLive(slot, token);
    const win = slot.win, wc = slot.wc;
    const width = shot.width || 860;
    win.setContentSize(width, 900);
    const got = await wc.executeJavaScript(`BoardRoom.show(${literal(work)}, ${literal(shot)})`, true);
    assertLive(slot, token);
    if (!got) throw new Error("no such step");
    const height = Math.min(FULL, Math.max(160, got.height));
    win.setContentSize(width, height);
    await wc.executeJavaScript("BoardRoom.settle()", true);
    assertLive(slot, token);
    let img = await wc.capturePage();
    assertLive(slot, token);
    if (img.getSize().width !== width) img = img.resize({ width, quality: "best" });
    const size = img.getSize(), n = Math.ceil(size.height / TALL), cut = Math.ceil(size.height / n), images = [];
    for (let i = 0; i < n; i++) images.push(img.crop({ x: 0, y: i * cut, width: size.width, height: Math.min(cut, size.height - i * cut) }).toJPEG(90).toString("base64"));
    return { ...got, images };
  }

  async function execute(url, work, token) {
    if (work.kind === "check") {
      const [slot] = await ensureSlots(token, url, 1);
      return await withSlot(slot, token, () => runCheck(slot, token, work));
    }
    const shots = Array.isArray(work.shots) ? work.shots : [];
    if (!shots.length) return { shots: [] };
    const chosen = await ensureSlots(token, url, Math.min(MAX_SLOTS, shots.length));
    const results = new Array(shots.length);
    let next = 0;
    const worker = async (slot) => {
      while (true) {
        assertToken(token);
        const index = next++;
        if (index >= shots.length) return;
        results[index] = await withSlot(slot, token, () => captureShot(slot, token, work, shots[index]));
      }
    };
    try {
      await Promise.all(chosen.map((slot) => worker(slot)));
    } catch (error) {
      token.alive = false;
      throw error;
    }
    return { shots: results };
  }

  function run(url, work) {
    if (active) return Promise.reject(new Error("a preview job is already running"));
    if (!url) return Promise.reject(new Error("no server yet"));
    if (!work || (work.kind !== "check" && work.kind !== "look")) return Promise.reject(new Error("unsupported preview job"));
    if (currentUrl && currentUrl !== url) shut();
    currentUrl = url;

    const token = { alive: true };
    let settled = false;
    let cancel;
    const cancelled = new Promise((_, reject) => {
      cancel = (error) => {
        if (settled) return;
        settled = true;
        token.alive = false;
        reject(error || new Error("the preview was closed"));
      };
    });
    active = { token, cancel };

    const body = execute(url, work, token);
    const raced = Promise.race([body, cancelled]);
    const finish = () => {
      settled = true;
      token.alive = false;
      if (active && active.token === token) active = null;
    };
    return raced.then(
      (result) => {
        finish();
        return result;
      },
      (error) => {
        const ownsSlots = active?.token === token;
        finish();
        if (ownsSlots) shut();
        throw error;
      },
    );
  }

  return { run, shut, url: () => currentUrl };
}

module.exports = { createPreviewPool, MAX_SLOTS };
