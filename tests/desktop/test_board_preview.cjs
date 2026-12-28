const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createPreviewPool } = require("../../electron/board-preview.cjs");

const BASE1 = "http://127.0.0.1:41001";
const BASE2 = "http://127.0.0.1:41002";

const tick = () => new Promise((resolve) => setImmediate(resolve));

async function until(check, limit = 200) {
  for (let i = 0; i < limit; i++) {
    if (check()) return;
    await tick();
  }
  throw new Error("condition was not reached");
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function shotStep(code) {
  const matches = [...code.matchAll(/"step":"([^"]+)"/g)];
  return matches.length ? matches[matches.length - 1][1] : "";
}

function makeImage(width, height, record) {
  return {
    getSize: () => ({ width, height }),
    resize(request) {
      if (record) record.resizes.push(request);
      return makeImage(request.width, height, record);
    },
    crop(rect) {
      if (record) record.crops.push(rect);
      return {
        toJPEG(quality) {
          if (record) record.qualities.push(quality);
          return Buffer.from("jpeg:" + rect.y + ":" + rect.height);
        },
      };
    },
  };
}

function harness(behavior = {}) {
  const created = [];
  const calls = [];
  class FakeBrowserWindow {
    constructor(options) {
      this.options = options;
      this.destroyed = false;
      this.destroyCount = 0;
      this.url = "";
      this.menu = "unset";
      this.contentSizes = [];
      this.openHandler = null;
      this.listeners = new Map();
      const win = this;
      this.webContents = {
        on(event, fn) {
          const set = win.listeners.get(event) || new Set();
          set.add(fn);
          win.listeners.set(event, set);
        },
        removeListener(event, fn) {
          const set = win.listeners.get(event);
          if (!set) return;
          set.delete(fn);
          if (!set.size) win.listeners.delete(event);
        },
        setWindowOpenHandler(fn) { win.openHandler = fn; },
        executeJavaScript(code, userGesture) {
          calls.push({ win, code, userGesture });
          if (behavior.execute) return behavior.execute(win, code, userGesture);
          if (code.startsWith("BoardRoom.check(")) return Promise.resolve({ title: "board", steps: [] });
          if (code.startsWith("BoardRoom.show(")) return Promise.resolve({ step: shotStep(code), height: 800, values: {} });
          if (code === "BoardRoom.settle()") return Promise.resolve();
          return Promise.reject(new Error("unexpected script: " + code));
        },
        capturePage() {
          if (behavior.capture) return behavior.capture(win);
          return Promise.resolve(makeImage(860, 800));
        },
      };
      created.push(this);
    }
    setMenu(menu) { this.menu = menu; }
    loadURL(url) {
      this.url = url;
      if (behavior.load) return behavior.load(this, url);
      return Promise.resolve();
    }
    setContentSize(width, height) { this.contentSizes.push([width, height]); }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; this.destroyCount += 1; }
    emit(event, ...args) {
      for (const fn of [...(this.listeners.get(event) || [])]) fn(...args);
    }
  }
  return { FakeBrowserWindow, created, calls };
}

test("check uses one isolated hidden window with the existing security options", async () => {
  const h = harness();
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const result = await pool.run(BASE1, { kind: "check", source: "title x" });
  assert.deepEqual(result, { title: "board", steps: [] });
  assert.equal(h.created.length, 1);
  const win = h.created[0];
  assert.equal(win.options.show, false);
  assert.equal(win.options.width, 860);
  assert.equal(win.options.height, 900);
  assert.equal(win.options.useContentSize, true);
  assert.equal(win.options.skipTaskbar, true);
  assert.equal(win.options.focusable, false);
  assert.deepEqual(win.options.webPreferences, {
    sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, partition: "board-room",
  });
  assert.equal(win.menu, null);
  assert.equal(win.url, BASE1 + "/board-room");
  assert.equal(win.openHandler().action, "deny");
  const nav = { prevented: false, preventDefault() { this.prevented = true; } };
  win.emit("will-navigate", nav);
  assert.equal(nav.prevented, true);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].userGesture, true);
  assert.match(h.calls[0].code, /^BoardRoom\.check\(/);
  pool.shut();
  assert.equal(win.destroyed, true);
  assert.equal(win.listeners.size, 0);
});

test("single-shot look preserves sizing, settle, resizing and tall-image splitting", async () => {
  const record = { resizes: [], crops: [], qualities: [] };
  const h = harness({
    execute(_win, code) {
      if (code.startsWith("BoardRoom.show(")) return Promise.resolve({ step: "s1", height: 3400, values: { a: 1 } });
      if (code === "BoardRoom.settle()") return Promise.resolve();
      return Promise.reject(new Error("unexpected script: " + code));
    },
    capture: () => Promise.resolve(makeImage(400, 3400, record)),
  });
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const result = await pool.run(BASE1, {
    kind: "look", source: "x", shots: [{ step: "s1", width: 420, values: { a: 1 } }],
  });
  assert.equal(h.created.length, 1);
  assert.deepEqual(h.created[0].contentSizes, [[420, 900], [420, 3400]]);
  assert.deepEqual(record.resizes, [{ width: 420, quality: "best" }]);
  assert.deepEqual(record.qualities, [90, 90, 90]);
  assert.deepEqual(record.crops, [
    { x: 0, y: 0, width: 420, height: 1134 },
    { x: 0, y: 1134, width: 420, height: 1134 },
    { x: 0, y: 2268, width: 420, height: 1132 },
  ]);
  assert.equal(result.shots.length, 1);
  assert.equal(result.shots[0].height, 3400);
  assert.deepEqual(result.shots[0].values, { a: 1 });
  assert.equal(result.shots[0].images.length, 3);
  assert.equal(Buffer.from(result.shots[0].images[0], "base64").toString(), "jpeg:0:1134");
  assert.equal(h.calls.filter((call) => call.code === "BoardRoom.settle()").length, 1);
  assert.match(h.calls[0].code, /BoardRoom\.show\(/);
  assert.ok(h.calls[0].code.includes('"step":"s1"'));
  pool.shut();
});

test("multi-shot look uses at most two slots, renders out of order into ordered results, and reuses slots", async () => {
  const gates = new Map(["s0", "s1", "s2", "s3"].map((step) => [step, deferred()]));
  const started = [];
  let active = 0, maxActive = 0, maxPerWindow = 0, overlap = false;
  const h = harness({
    execute(win, code) {
      if (code.startsWith("BoardRoom.check(")) return Promise.resolve({ title: "ok" });
      if (code === "BoardRoom.settle()") return Promise.resolve();
      if (code.startsWith("BoardRoom.show(")) {
        const step = shotStep(code);
        started.push(step);
        active += 1;
        maxActive = Math.max(maxActive, active);
        win.renders = (win.renders || 0) + 1;
        maxPerWindow = Math.max(maxPerWindow, win.renders);
        if (win.renders > 1) overlap = true;
        return gates.get(step).promise.then(
          (height) => ({ step, height, values: {} }),
          (error) => { active -= 1; win.renders -= 1; throw error; },
        );
      }
      return Promise.reject(new Error("unexpected script: " + code));
    },
    capture(win) {
      active -= 1;
      win.renders -= 1;
      return Promise.resolve(makeImage(860, 500));
    },
  });
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const work = {
    kind: "look", source: "title",
    shots: ["s0", "s1", "s2", "s3"].map((step) => ({ step, width: 860 })),
  };
  const running = pool.run(BASE1, work);
  await until(() => started.length === 2);
  assert.equal(started.includes("s0"), true);
  assert.equal(started.includes("s1"), true);
  assert.equal(h.created.length, 2);
  assert.equal(maxActive, 2);
  gates.get("s1").resolve(510);
  await until(() => started.includes("s2"));
  gates.get("s0").resolve(400);
  await until(() => started.includes("s3"));
  gates.get("s3").resolve(530);
  gates.get("s2").resolve(520);
  const result = await running;
  assert.deepEqual(result.shots.map((shot) => shot.step), ["s0", "s1", "s2", "s3"]);
  assert.deepEqual(result.shots.map((shot) => shot.height), [400, 510, 520, 530]);
  assert.equal(result.shots.every((shot) => shot.images.length === 1), true);
  assert.equal(maxActive, 2);
  assert.equal(maxPerWindow, 1);
  assert.equal(overlap, false);
  assert.equal(h.created.length, 2);

  const reused = await pool.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "s0", width: 860 }, { step: "s1", width: 860 }],
  });
  assert.deepEqual(reused.shots.map((shot) => shot.height), [400, 510]);
  assert.equal(h.created.length, 2);

  const showCalls = () => h.calls.filter((call) => call.code.startsWith("BoardRoom.show("));
  const beforeSingle = showCalls().length;
  const single = await pool.run(BASE1, { kind: "look", source: "title", shots: [{ step: "s2", width: 860 }] });
  assert.equal(single.shots.length, 1);
  assert.equal(h.created.length, 2);
  const singleCalls = showCalls().slice(beforeSingle);
  assert.equal(singleCalls.length, 1);
  assert.equal(singleCalls[0].win, h.created[0]);

  const check = await pool.run(BASE1, { kind: "check", source: "title" });
  assert.deepEqual(check, { title: "ok" });
  assert.equal(h.created.length, 2);
  assert.equal(h.calls.filter((call) => call.code.startsWith("BoardRoom.check(")).length, 1);
  pool.shut();
  assert.equal(h.created.every((win) => win.destroyed), true);
});

test("a failed shot rejects the batch and shuts both slots, ignoring sibling completion", async () => {
  const gates = new Map([["s0", deferred()], ["s1", deferred()]]);
  const h = harness({
    execute(_win, code) {
      if (code === "BoardRoom.settle()") return Promise.resolve();
      if (code.startsWith("BoardRoom.show(")) return gates.get(shotStep(code)).promise;
      return Promise.reject(new Error("unexpected script: " + code));
    },
    capture: () => Promise.resolve(makeImage(860, 500)),
  });
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const running = pool.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "s0", width: 860 }, { step: "s1", width: 860 }],
  });
  await until(() => h.calls.filter((call) => call.code.startsWith("BoardRoom.show(")).length === 2);
  assert.equal(h.created.length, 2);
  gates.get("s0").reject(new Error("boom"));
  await assert.rejects(running, /boom/);
  assert.equal(h.created.length, 2);
  assert.equal(h.created.every((win) => win.destroyed), true);
  gates.get("s1").resolve({ step: "s1", height: 300, values: {} });
  await tick();
  await tick();
  assert.equal(h.calls.filter((call) => call.code.startsWith("BoardRoom.show(")).length, 2);
  assert.equal(h.created.every((win) => win.destroyed), true);
});

test("renderer failure rejects the active batch, shuts both slots and leaves stale jobs harmless", async () => {
  const gates = new Map([["old0", deferred()], ["old1", deferred()]]);
  const h = harness({
    execute(_win, code) {
      if (code === "BoardRoom.settle()") return Promise.resolve();
      if (code.startsWith("BoardRoom.show(")) {
        const step = shotStep(code);
        if (gates.has(step)) return gates.get(step).promise;
        return Promise.resolve({ step, height: 500, values: {} });
      }
      return Promise.reject(new Error("unexpected script: " + code));
    },
    capture: () => Promise.resolve(makeImage(860, 500)),
  });
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const running = pool.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "old0", width: 860 }, { step: "old1", width: 860 }],
  });
  await until(() => h.calls.filter((call) => call.code.startsWith("BoardRoom.show(")).length === 2);
  assert.equal(h.created.length, 2);
  h.created[1].emit("render-process-gone", {}, { reason: "crashed", exitCode: 1 });
  await assert.rejects(running, /the preview renderer stopped/);
  assert.equal(h.created.length, 2);
  assert.equal(h.created.every((win) => win.destroyed), true);
  gates.get("old0").resolve({ step: "old0", height: 300, values: {} });
  gates.get("old1").resolve({ step: "old1", height: 300, values: {} });
  await tick();
  await tick();

  const fresh = await pool.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "new0", width: 860 }, { step: "new1", width: 860 }],
  });
  assert.deepEqual(fresh.shots.map((shot) => shot.step), ["new0", "new1"]);
  assert.equal(h.created.length, 4);
  assert.equal(h.created.slice(2).every((win) => !win.destroyed), true);
  assert.equal(h.created[2].url, BASE1 + "/board-room");
  assert.equal(h.created[3].url, BASE1 + "/board-room");
  pool.shut();
});

test("shutdown cancels an active batch and late completions cannot touch the next job", async () => {
  const gates = new Map([["old0", deferred()], ["old1", deferred()]]);
  const h = harness({
    execute(_win, code) {
      if (code === "BoardRoom.settle()") return Promise.resolve();
      if (code.startsWith("BoardRoom.show(")) return gates.get(shotStep(code)).promise;
      if (code.startsWith("BoardRoom.check(")) return Promise.resolve({ title: "ok" });
      return Promise.reject(new Error("unexpected script: " + code));
    },
    capture: () => Promise.resolve(makeImage(860, 500)),
  });
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const running = pool.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "old0", width: 860 }, { step: "old1", width: 860 }],
  });
  await until(() => h.calls.filter((call) => call.code.startsWith("BoardRoom.show(")).length === 2);
  assert.equal(h.created.length, 2);
  pool.shut();
  await assert.rejects(running, /the preview was closed/);
  assert.equal(h.created.length, 2);
  assert.equal(h.created.every((win) => win.destroyed), true);
  assert.equal(pool.url(), "");
  gates.get("old0").resolve({ step: "old0", height: 300, values: {} });
  gates.get("old1").resolve({ step: "old1", height: 300, values: {} });
  await tick();
  await tick();

  const fresh = await pool.run(BASE2, { kind: "check", source: "title" });
  assert.deepEqual(fresh, { title: "ok" });
  assert.equal(h.created.length, 3);
  assert.equal(h.created[2].url, BASE2 + "/board-room");
  assert.equal(h.created[2].destroyed, false);
  assert.equal(pool.url(), BASE2);
  pool.shut();
});

test("an immediate restart after cancellation cannot lose its new windows", async () => {
  const h = harness();
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  const old = pool.run(BASE1, { kind: "check", source: "old" });
  pool.shut();
  const next = pool.run(BASE2, { kind: "look", shots: [{ step: "phone", width: 420 }] });
  await assert.rejects(old, /closed|cancelled/);
  assert.equal((await next).shots.length, 1);
  await pool.run(BASE2, { kind: "check", source: "title" });
  const current = h.created.at(-1);
  assert.equal(current.destroyed, false);
  assert.deepEqual(current.contentSizes.at(-1), [860, 900]);
  pool.shut();
});

test("changing the server url shuts both old slots and a second concurrent batch is rejected", async () => {
  const h = harness();
  const pool = createPreviewPool({ BrowserWindow: h.FakeBrowserWindow });
  await pool.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "a", width: 860 }, { step: "b", width: 860 }],
  });
  assert.equal(h.created.length, 2);
  const old = h.created.slice();
  const changed = await pool.run(BASE2, { kind: "look", source: "title", shots: [{ step: "c", width: 860 }] });
  assert.equal(old.every((win) => win.destroyed), true);
  assert.equal(changed.shots.length, 1);
  assert.equal(h.created.length, 3);
  assert.equal(h.created[2].url, BASE2 + "/board-room");
  assert.equal(pool.url(), BASE2);
  pool.shut();
  assert.equal(h.created[2].destroyed, true);

  const gate = deferred();
  const blocked = harness({
    execute(_win, code) {
      if (code === "BoardRoom.settle()") return Promise.resolve();
      if (code.startsWith("BoardRoom.show(")) return gate.promise;
      return Promise.reject(new Error("unexpected script: " + code));
    },
    capture: () => Promise.resolve(makeImage(860, 500)),
  });
  const second = createPreviewPool({ BrowserWindow: blocked.FakeBrowserWindow });
  const running = second.run(BASE1, {
    kind: "look", source: "title",
    shots: [{ step: "a", width: 860 }, { step: "b", width: 860 }],
  });
  await until(() => blocked.calls.filter((call) => call.code.startsWith("BoardRoom.show(")).length === 2);
  await assert.rejects(second.run(BASE1, { kind: "check", source: "title" }), /already running/);
  assert.equal(blocked.created.length, 2);
  gate.resolve({ step: "a", height: 300, values: {} });
  const done = await running;
  assert.equal(done.shots.length, 2);
  second.shut();
});
