/* Shared board playback clock (board-clock.js): batching, timing, speeds, pause/resume, cleanup. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const source = fs.readFileSync(path.join(root, "easyread/web/js/study/board-clock.js"), "utf8");

function loadClock() {
  const ctx = vm.createContext({});
  ctx.window = ctx.self = ctx.globalThis = ctx;
  vm.runInContext(source, ctx);
  return ctx.StudyBoardClock;
}

const Clock = loadClock();

const defaultParams = () => new Map([
  ["loop", { name: "loop", min: 0, max: 10, step: 1, play: true, value: 0 }],
  ["ping", { name: "ping", min: 0, max: 10, step: 1, play: false, value: 0 }],
]);

function harness(settings = {}) {
  const params = settings.params || defaultParams();
  const values = settings.values || { loop: 0, ping: 0 };
  let time = 0;
  let nextId = 0;
  const frames = new Map();
  const canceled = [];
  const writes = [];
  const paints = [];

  const request = settings.request || ((callback) => {
    const id = ++nextId;
    frames.set(id, callback);
    return id;
  });
  const cancel = settings.cancel || ((id) => {
    canceled.push(id);
    frames.delete(id);
  });
  const read = settings.read || (() => Object.assign({}, values));
  const write = settings.write || ((patch, done) => {
    writes.push({ patch: Object.assign({}, patch), done });
    Object.assign(values, patch);
  });
  const paint = settings.paint || ((name) => { paints.push(name); });
  const now = settings.now || (() => time);

  const clock = Clock.create({ params, read, write, paint, request, cancel, now });
  const h = {
    clock, params, values, writes, paints, canceled, frames,
    get time() { return time; },
    get pending() { return frames.size; },
    setTime(value) { time = value; },
    frame(at) {
      if (typeof at === "number") time = at;
      for (const [id, callback] of [...frames]) {
        if (!frames.has(id)) continue;
        frames.delete(id);
        callback(time);
      }
    },
    advance(ms, step = 50) {
      let left = ms;
      while (left > 0) {
        const dt = Math.min(step, left);
        time += dt;
        h.frame(time);
        left -= dt;
      }
    },
  };
  return h;
}

const near = (actual, expected, eps = 1e-8) => {
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} is not within ${eps} of ${expected}`);
};

test("loads as a browser global without DOM and exports create", () => {
  const ctx = vm.createContext({});
  ctx.window = ctx.self = ctx.globalThis = ctx;
  assert.equal(typeof ctx.document, "undefined");
  vm.runInContext(source, ctx);
  assert.equal(typeof ctx.StudyBoardClock.create, "function");
  assert.equal(typeof require(path.join(root, "easyread/web/js/study/board-clock.js")).create, "function");

  const clock = ctx.StudyBoardClock.create();
  assert.deepEqual(Object.keys(clock).sort(), ["destroy", "has", "speed", "start", "stop"]);
  assert.equal(clock.has("x"), false);
  assert.equal(clock.speed(), 1);
  assert.doesNotThrow(() => clock.start("x"));
  assert.doesNotThrow(() => clock.stop());
  assert.doesNotThrow(() => clock.destroy());
  assert.doesNotThrow(() => clock.destroy());
});

test("writes all active parameters once per frame and paints only transitions", () => {
  const h = harness();
  h.clock.start("loop");
  h.clock.start("ping");
  assert.deepEqual(h.paints, ["loop", "ping"]);
  assert.equal(h.pending, 1, "active parameters share one animation frame");

  h.clock.start("loop");
  assert.deepEqual(h.paints, ["loop", "ping"], "starting an active parameter is not a transition");
  assert.equal(h.pending, 1);
  assert.equal(h.writes.length, 0);

  h.frame(50);
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].done, false);
  assert.deepEqual(Object.keys(h.writes[0].patch), ["loop", "ping"]);
  near(h.writes[0].patch.loop, 10 * 50 / 7000);
  near(h.writes[0].patch.ping, 10 * 50 / 7000);
  assert.deepEqual(h.paints, ["loop", "ping"], "drawing frames does not repaint controls");

  h.clock.stop(["loop"]);
  assert.equal(h.writes.length, 2);
  assert.equal(h.writes[1].done, true);
  assert.deepEqual(h.writes[1].patch, { loop: 0 });
  assert.deepEqual(h.paints, ["loop", "ping", "loop"]);
  assert.deepEqual(h.canceled, [], "the shared frame stays for the remaining parameter");
  assert.equal(h.pending, 1);
  assert.equal(h.clock.has("loop"), false);
  assert.equal(h.clock.has("ping"), true);

  h.frame(100);
  assert.equal(h.writes.length, 3);
  assert.deepEqual(Object.keys(h.writes[2].patch), ["ping"]);
  assert.equal(h.writes[2].done, false);

  const liveId = [...h.frames.keys()][0];
  h.clock.stop(["ping", "missing", "ping"]);
  assert.equal(h.writes.length, 4);
  assert.equal(h.writes[3].done, true);
  assert.deepEqual(Object.keys(h.writes[3].patch), ["ping"]);
  assert.deepEqual(h.canceled, [liveId]);
  assert.equal(h.pending, 0);
  assert.deepEqual(h.paints, ["loop", "ping", "loop", "ping"]);

  h.clock.stop(["missing"]);
  h.clock.stop([]);
  assert.equal(h.writes.length, 4);
  assert.equal(h.paints.length, 4);
});

test("play parameters sweep forward for 7s, hold for 0.9s, and wrap", () => {
  const h = harness();
  h.clock.start("loop");
  h.advance(3500);
  near(h.values.loop, 5);
  h.advance(3500);
  near(h.values.loop, 10);
  h.advance(450);
  assert.equal(h.values.loop, 10, "still holding at the maximum");
  h.advance(449, 1);
  near(h.values.loop, 10);
  h.advance(1, 1);
  near(h.values.loop, 0);

  const fromMax = harness({ values: { loop: 10, ping: 0 } });
  fromMax.clock.start("loop");
  fromMax.advance(50);
  near(fromMax.values.loop, 10 * 50 / 7000, 1e-8);

  const mid = harness({ values: { loop: 4, ping: 0 } });
  mid.clock.start("loop");
  mid.advance(700);
  near(mid.values.loop, 5);
});

test("ordinary parameters ping-pong over two 7s legs", () => {
  const h = harness();
  h.clock.start("ping");
  h.advance(3500);
  near(h.values.ping, 5);
  h.advance(3500);
  near(h.values.ping, 10);
  h.advance(3500);
  near(h.values.ping, 5);
  h.advance(50);
  near(h.values.ping, 10 * (1 - (10550 - 7000) / 7000), 1e-8);
  assert.ok(h.values.ping < 5, "the second leg moves downward");
  h.advance(3450);
  near(h.values.ping, 0, 1e-8);

  const mid = harness({ values: { loop: 0, ping: 3 } });
  mid.clock.start("ping");
  mid.advance(700);
  near(mid.values.ping, 4);
});

test("pause/resume keeps ping-pong direction but a manual value change starts fresh", () => {
  const down = harness();
  down.clock.start("ping");
  down.advance(10500);
  near(down.values.ping, 5);
  down.clock.stop(["ping"]);
  assert.equal(down.values.ping, 5);
  down.clock.start("ping");
  down.advance(350);
  near(down.values.ping, 4.5);
  assert.ok(down.values.ping < 5, "resuming while descending keeps descending");

  const up = harness();
  up.clock.start("ping");
  up.advance(1800);
  near(up.values.ping, 10 * 1800 / 7000);
  up.clock.stop(["ping"]);
  assert.equal(up.values.ping, 3, "stop snaps 18/7 to 3 with step 1");
  up.clock.start("ping");
  up.advance(700);
  near(up.values.ping, 4);
  assert.ok(up.values.ping > 3, "resuming while ascending keeps ascending");

  const moved = harness();
  moved.clock.start("ping");
  moved.advance(10500);
  moved.clock.stop(["ping"]);
  moved.values.ping = 2;
  moved.clock.start("ping");
  moved.advance(700);
  near(moved.values.ping, 3);
  assert.ok(moved.values.ping > 2, "a changed value discards the paused direction");
});

test("pause/resume during the play hold keeps the remainder of the hold", () => {
  const h = harness();
  h.clock.start("loop");
  h.advance(7450);
  near(h.values.loop, 10);
  h.clock.stop(["loop"]);
  h.clock.start("loop");
  h.advance(449, 1);
  near(h.values.loop, 10);
  h.advance(1, 1);
  near(h.values.loop, 0);
});

test("supports 0.25, 0.5, 1, and 2 speed rates for both modes", () => {
  for (const rate of [0.25, 0.5, 1, 2]) {
    const h = harness();
    assert.equal(h.clock.speed(rate), rate);
    assert.equal(h.clock.speed(), rate);
    h.clock.start("loop");
    h.clock.start("ping");
    h.advance(3500 / rate, 50);
    near(h.values.loop, 5);
    near(h.values.ping, 5);
  }
});

test("speed changes preserve current phase and do not jump or retrospectively scale time", () => {
  const h = harness();
  h.clock.start("loop");
  h.advance(3500);
  near(h.values.loop, 5);
  h.setTime(3550);
  assert.equal(h.clock.speed(2), 2);
  h.advance(100);
  near(h.values.loop, 5 + (50 + 200) / 7000 * 10);

  const direct = harness();
  direct.clock.start("loop");
  direct.advance(3500);
  near(direct.values.loop, 5);
  assert.equal(direct.clock.speed(0.5), 0.5);
  direct.advance(100);
  near(direct.values.loop, 5 + 50 / 7000 * 10);

  const before = direct.values.loop;
  assert.equal(direct.clock.speed(0.5), 0.5, "same speed is a no-op");
  assert.equal(direct.clock.speed(NaN), 0.5);
  assert.equal(direct.clock.speed(0), 0.5);
  assert.equal(direct.clock.speed(-1), 0.5);
  assert.equal(direct.clock.speed(3), 0.5);
  assert.equal(direct.clock.speed("2"), 0.5);
  direct.advance(50);
  assert.ok(direct.values.loop > before);
});

test("stop snaps values for every stopped parameter in one done write", () => {
  const params = new Map([
    ["loop", { name: "loop", min: 0, max: 10, step: 3, play: true, value: 5.1 }],
    ["ping", { name: "ping", min: 0, max: 1, step: 0.1, play: false, value: 0.30000000000000004 }],
  ]);
  const h = harness({ params, values: { loop: 5.1, ping: 0.30000000000000004 } });
  h.clock.start("loop");
  h.clock.start("ping");
  h.clock.stop();
  assert.equal(h.writes.length, 1);
  assert.deepEqual(h.writes[0], { patch: { loop: 6, ping: 0.3 }, done: true });
  assert.deepEqual(h.values, { loop: 6, ping: 0.3 });
  assert.deepEqual(h.paints, ["loop", "ping", "loop", "ping"]);
  assert.equal(h.pending, 0);

  h.clock.stop(["loop"]);
  assert.equal(h.writes.length, 1);
  assert.equal(h.paints.length, 4);
});

test("stop ignores non-array name lists and stop() stops all remaining", () => {
  const h = harness();
  h.clock.start("loop");
  h.clock.start("ping");
  for (const bad of ["loop", 7, { 0: "loop", length: 1 }, true]) {
    assert.doesNotThrow(() => h.clock.stop(bad));
  }
  assert.equal(h.writes.length, 0);
  assert.equal(h.pending, 1);
  assert.deepEqual([h.clock.has("loop"), h.clock.has("ping")], [true, true]);
  h.clock.stop(null);
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].done, true);
  assert.deepEqual(Object.keys(h.writes[0].patch).sort(), ["loop", "ping"]);
  assert.equal(h.pending, 0);
});

test("stale canceled callbacks cannot write or schedule after stop, restart, or destroy", () => {
  const params = new Map([["a", { name: "a", min: 0, max: 10, step: 1, play: true, value: 0 }]]);
  const values = { a: 0 };
  let time = 0;
  let nextId = 0;
  let pending = [];
  const canceled = [];
  const writes = [];
  const paints = [];
  const clock = Clock.create({
    params,
    read: () => Object.assign({}, values),
    write(patch, done) {
      writes.push({ patch: Object.assign({}, patch), done });
      Object.assign(values, patch);
    },
    paint: (name) => paints.push(name),
    request(callback) {
      const id = ++nextId;
      pending.push({ id, callback });
      return id;
    },
    cancel(id) {
      canceled.push(id);
      // Intentionally leave the callback queued to verify stale-frame protection.
    },
    now: () => time,
  });
  const fire = (at) => {
    time = at;
    const queued = pending;
    pending = [];
    for (const item of queued) item.callback(at);
  };

  clock.start("a");
  fire(50);
  assert.equal(writes.length, 1);
  near(values.a, 10 * 50 / 7000);

  clock.stop(["a"]);
  assert.deepEqual(canceled, [2]);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].done, true);
  const afterStop = values.a;

  clock.start("a");
  assert.equal(pending.length, 2, "the stale canceled callback is still present in this fake scheduler");
  fire(100);
  assert.equal(writes.length, 3, "only the current frame writes");
  assert.ok(values.a > afterStop);

  const beforeDestroyWrites = writes.length;
  const beforeDestroyPaints = paints.length;
  clock.destroy();
  assert.equal(canceled.length, 2);
  assert.equal(clock.has("a"), false);
  fire(500);
  assert.equal(writes.length, beforeDestroyWrites);
  assert.equal(pending.length, 0);
  clock.start("a");
  assert.equal(writes.length, beforeDestroyWrites);
  assert.equal(paints.length, beforeDestroyPaints);
  assert.equal(pending.length, 0);
});

test("destroy cancels the shared frame and removes all playback state", () => {
  const h = harness();
  h.clock.start("loop");
  h.clock.start("ping");
  const id = [...h.frames.keys()][0];
  h.clock.destroy();
  assert.deepEqual(h.canceled, [id]);
  assert.equal(h.pending, 0);
  assert.equal(h.clock.has("loop"), false);
  assert.equal(h.clock.has("ping"), false);
  assert.deepEqual(h.paints, ["loop", "ping"]);
  assert.equal(h.writes.length, 0);
  h.clock.destroy();
  assert.deepEqual(h.canceled, [id], "destroy is idempotent");
  h.clock.start("loop");
  assert.equal(h.pending, 0);
  assert.equal(h.clock.has("loop"), false);
});

test("long frame gaps advance only a bounded step without accumulating catch-up", () => {
  const h = harness();
  h.clock.start("loop");
  h.advance(50);
  near(h.values.loop, 10 * 50 / 7000);
  h.setTime(60000);
  h.frame(60000);
  near(h.values.loop, 10 * (50 + 250) / 7000);
  h.setTime(60050);
  h.frame(60050);
  near(h.values.loop, 10 * (50 + 250 + 50) / 7000);
});

test("guards malformed parameters, callbacks, names, and time values", () => {
  const params = new Map([
    ["zero", { min: 2, max: 2, step: 1, play: true }],
    ["nan", { min: NaN, max: 1, step: 1 }],
    ["infinite", { min: 0, max: Infinity, step: 1 }],
    ["reversed", { min: 5, max: 1, step: 1 }],
    ["missing", {}],
    ["good", { name: "good", min: 0, max: 10, step: 1, play: false, value: 4 }],
  ]);
  let requests = 0;
  let paints = 0;
  const bad = Clock.create({
    params,
    read: () => null,
    write: null,
    paint: () => { paints++; },
    request: () => { requests++; return 1; },
    cancel: null,
    now: () => NaN,
  });
  for (const name of ["zero", "nan", "infinite", "reversed", "missing", "absent", null, undefined]) {
    assert.doesNotThrow(() => bad.start(name));
    assert.equal(bad.has(name), false);
  }
  assert.equal(requests, 0);
  assert.equal(paints, 0);
  assert.equal(bad.speed(), 1);
  for (const rate of [0, -1, NaN, Infinity, "2", null, {}, 3, 1.5]) {
    assert.equal(bad.speed(rate), 1);
  }
  assert.doesNotThrow(() => bad.stop(["good", "absent"]));
  assert.doesNotThrow(() => bad.stop("good"));
  assert.doesNotThrow(() => bad.destroy());

  const noop = Clock.create({ params, read: () => ({ good: NaN }), now: () => NaN });
  assert.doesNotThrow(() => noop.start("good"));
  assert.equal(noop.has("good"), true);
  assert.doesNotThrow(() => noop.start("good"));
  assert.doesNotThrow(() => noop.speed(2));
  assert.equal(noop.speed(), 2);
  assert.doesNotThrow(() => noop.stop(["good"]));
  assert.equal(noop.has("good"), false);
  assert.doesNotThrow(() => noop.destroy());
});
