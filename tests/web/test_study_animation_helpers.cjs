/* 1.28 공통 도구와 모델의 순수 계산: CanvasKit, TimeControls, 포물선 운동, 푸리에 부분합 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const template = id => JSON.parse(fs.readFileSync(path.join(root, "easyread/web/study-templates", id + ".json"), "utf8"));
const projectile = template("projectile-motion");
const fourier = template("fourier-series");

function loadModels() {
  const ctx = vm.createContext({
    console: { warn() {}, log() {} },
    window: { devicePixelRatio: 1, addEventListener() {} }
  });
  vm.runInContext(projectile.files["canvas-kit.js"], ctx, { filename: "canvas-kit.js", timeout: 2000 });
  vm.runInContext(projectile.files["time-controls.js"], ctx, { filename: "time-controls.js", timeout: 2000 });
  vm.runInContext(projectile.files["model.js"], ctx, { filename: "projectile/model.js", timeout: 2000 });
  vm.runInContext(fourier.files["model.js"], ctx, { filename: "fourier/model.js", timeout: 2000 });
  const models = vm.runInContext("({ CanvasKit, TimeControls, ProjectileModel, FourierModel })", ctx);
  return { ...models, ctx };
}

const { CanvasKit, TimeControls, ProjectileModel, FourierModel, ctx } = loadModels();

function recorder() {
  const calls = [];
  const pen = {
    calls,
    globalAlpha: 1,
    save() { calls.push("save"); },
    restore() { calls.push("restore"); },
    beginPath() { calls.push("beginPath"); },
    closePath() { calls.push("closePath"); },
    moveTo(x, y) { calls.push(["moveTo", x, y]); },
    lineTo(x, y) { calls.push(["lineTo", x, y]); },
    stroke() { calls.push("stroke"); },
    fill() { calls.push("fill"); },
    arc(x, y, radius, start, end) { calls.push(["arc", x, y, radius, start, end]); },
    rect(x, y, width, height) { calls.push(["rect", x, y, width, height]); },
    clip() { calls.push("clip"); },
    setLineDash(dash) { calls.push(["dash", dash.slice()]); },
    fillText(text, x, y) { calls.push(["text", text, x, y]); },
    clearRect(x, y, width, height) { calls.push(["clearRect", x, y, width, height]); },
    setTransform(a, b, c, d, e, f) { calls.push(["transform", a, b, c, d, e, f]); }
  };
  return pen;
}

const near = (actual, expected, tolerance = 1e-9, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, (message || "") + " expected " + expected + ", got " + actual);

test("CanvasKit formatting, axis and plot mapping keep numbers and orientation honest", () => {
  assert.equal(CanvasKit.clamp(12, 0, 10), 10);
  assert.equal(CanvasKit.clamp(-3, 0, 10), 0);
  assert.equal(CanvasKit.clamp(NaN, 2, 9), 2);
  assert.equal(CanvasKit.fixed(10.2, 1), "10.2");
  assert.equal(CanvasKit.fixed(-0.078, 3), "−0.078");
  assert.equal(CanvasKit.fixed(0.021, 3, true), "+0.021");
  assert.equal(CanvasKit.fixed(-1e-9, 3, true), "0.000");
  assert.equal(CanvasKit.fixed(-12.34, 1), "−12.3");
  assert.equal(CanvasKit.fixed(2, 0, true), "+2");
  assert.equal(CanvasKit.fixed(4.05, 1), "4.1");
  assert.equal(CanvasKit.fixed(0.0005, 3, true), "+0.001");
  assert.equal(CanvasKit.decimals(5), 0);
  assert.equal(CanvasKit.decimals(2.5), 1);
  assert.equal(CanvasKit.decimals(0.1), 1);
  assert.equal(CanvasKit.decimals(0.05), 2);
  assert.equal(CanvasKit.decimals(0.25), 2);

  for (const [extent, parts] of [[43.2, 5], [1.2, 4], [0.44, 4], [120, 4], [0, 4], [-5, 4]]) {
    const axis = CanvasKit.axisScale(extent, parts);
    const wanted = extent > 0 ? extent : 1;
    assert.ok(axis.max > 0 && axis.step > 0);
    assert.ok(axis.max >= wanted - 1e-9);
    const ticks = axis.max / axis.step;
    assert.ok(Math.abs(ticks - Math.round(ticks)) < 1e-9, "nice step divides axis");
    assert.ok(axis.max - wanted < axis.step + 1e-9);
    const mantissa = axis.step / Math.pow(10, Math.floor(Math.log10(axis.step)));
    assert.ok([1, 2, 2.5, 5, 10].some(nice => Math.abs(mantissa - nice) < 1e-9), String(mantissa));
  }
  const nice = CanvasKit.axisScale(43.2, 5);
  assert.deepEqual([nice.max, nice.step], [50, 10]);

  const frame = CanvasKit.frame({ x: 40, y: 30, width: 200, height: 100 }, { xMin: 0, xMax: 50, yMin: 0, yMax: 20 });
  assert.deepEqual(Array.from(frame.point(0, 0)), [40, 130]);
  assert.deepEqual(Array.from(frame.point(50, 20)), [240, 30]);
  assert.deepEqual(Array.from(frame.point(25, 10)), [140, 80]);
  assert.equal(frame.sy(15) < frame.sy(5), true, "higher values are higher on screen");
});

test("CanvasKit drawing primitives draw only valid shapes and restore canvas state", () => {
  const pen = recorder();
  CanvasKit.line(pen, [[0, 0]], { color: "#123456" });
  assert.equal(pen.calls.length, 0);
  CanvasKit.line(pen, [[0, 0], [10, 5]], { color: "#123456", width: 3, dash: [2, 2] });
  assert.deepEqual(pen.calls, ["save", ["dash", [2, 2]], "beginPath", ["moveTo", 0, 0], ["lineTo", 10, 5], "stroke", "restore"]);
  assert.equal(pen.strokeStyle, "#123456");
  assert.equal(pen.lineWidth, 3);

  pen.calls.length = 0;
  CanvasKit.arrow(pen, [2, 3], [2.1, 3], { color: "#000" });
  assert.equal(pen.calls.length, 0, "too short arrow is skipped");
  CanvasKit.arrow(pen, [2, 3], [22, 13], { color: "#0b6457", width: 2, head: 8 });
  assert.equal(pen.calls.filter(call => call === "stroke").length, 1);
  assert.equal(pen.calls.filter(call => call === "fill").length, 1);
  assert.ok(pen.calls.some(call => Array.isArray(call) && call[0] === "moveTo" && call[1] === 22 && call[2] === 13));
  assert.ok(pen.calls.every(call => !Array.isArray(call) || call[0] === "dash" || call.slice(1).every(Number.isFinite)));

  pen.calls.length = 0;
  CanvasKit.circle(pen, 0, 0, 0, { fill: "#fff" });
  assert.equal(pen.calls.length, 0);
  CanvasKit.dot(pen, [5, 6], 4, { fill: "#f00", ring: "#fff", ringWidth: 2 });
  assert.equal(pen.calls.filter(call => call === "fill").length, 2);
  assert.equal(pen.calls.filter(call => Array.isArray(call) && call[0] === "arc").length, 2);
  assert.ok(pen.calls.some(call => Array.isArray(call) && call[0] === "arc" && call[3] === 6));

  pen.calls.length = 0;
  CanvasKit.label(pen, "높이 (m)", 12, 20, { color: "#111", font: CanvasKit.font(12, 600), align: "right", baseline: "middle" });
  assert.ok(pen.calls.some(call => Array.isArray(call) && call[0] === "text" && call[1] === "높이 (m)"));
  assert.match(pen.font, /^600 12px /);
  assert.equal(pen.textAlign, "right");
  assert.equal(pen.textBaseline, "middle");
});

test("CanvasKit.mount sizes the bitmap for pixel density capped at 2 and repaints on resize", () => {
  const pen = recorder();
  const canvas = {
    clientWidth: 300, clientHeight: 150, width: 0, height: 0,
    getContext: kind => kind === "2d" ? pen : null
  };
  ctx.window.devicePixelRatio = 3;
  const listeners = [];
  ctx.window.addEventListener = (type, fn) => { if (type === "resize") listeners.push(fn); };
  let draws = 0;
  const sizes = [];
  const view = CanvasKit.mount(canvas, (context, width, height) => { draws++; assert.equal(context, pen); sizes.push([width, height]); });
  assert.ok(view);
  assert.deepEqual([canvas.width, canvas.height], [600, 300], "devicePixelRatio capped at 2");
  assert.ok(pen.calls.some(call => Array.isArray(call) && call[0] === "transform" && call[1] === 2 && call[4] === 2));
  assert.equal(draws, 1);
  assert.deepEqual(sizes, [[300, 150]]);
  canvas.clientWidth = 320;
  listeners.forEach(fn => fn());
  assert.deepEqual([canvas.width, canvas.height], [640, 300]);
  assert.equal(draws, 2);
  assert.deepEqual(sizes, [[300, 150], [320, 150]]);
  assert.equal(CanvasKit.mount({ getContext: () => null }, () => {}), null);
  ctx.window.devicePixelRatio = 1;

  const palette = CanvasKit.palette(["paper", "ink", "unknown"]);
  assert.equal(palette.paper, "#fbfaf7");
  assert.equal(palette.ink, "#24211d");
  assert.equal(palette.unknown, "#000000");
});

test("TimeControls clock is frame-rate independent, capped, pausable, scrubbable and resettable", () => {
  const clock = TimeControls.createClock({ duration: 2, initialTime: 0.5, speed: 1, step: 0.1, loop: false });
  const reasons = [];
  const off = clock.subscribe((snapshot, reason) => reasons.push([reason, snapshot.time, snapshot.playing, snapshot.speed]));
  assert.equal(clock.snapshot().playing, false);
  clock.advance(1);
  assert.equal(clock.snapshot().time, 0.5, "paused clock does not advance");
  clock.play();
  clock.advance(0.5); // capped at maxDelta 0.1
  near(clock.snapshot().time, 0.6, 1e-12);
  clock.advance(0.05);
  near(clock.snapshot().time, 0.65, 1e-12);
  clock.setSpeed(2);
  clock.advance(0.1);
  near(clock.snapshot().time, 0.85, 1e-12);
  clock.advance(-5);
  clock.advance(NaN);
  near(clock.snapshot().time, 0.85, 1e-12);
  clock.pause();
  clock.advance(0.1);
  near(clock.snapshot().time, 0.85, 1e-12);
  const selected = clock.seek(1.5);
  assert.equal(selected.playing, false);
  near(selected.time, 1.5, 1e-12);
  near(selected.atEnd ? 2 : 1, 1, 1e-12);
  near(clock.step(1).time, 1.6, 1e-12);
  near(clock.step(-1).time, 1.5, 1e-12);
  assert.equal(clock.step(1).playing, false);
  near(clock.snapshot().time, 1.6, 1e-12);
  const shortened = clock.setDuration(1);
  assert.equal(shortened.playing, false);
  near(shortened.time, 1, 1e-12);
  assert.equal(shortened.atEnd, true);
  const replayed = clock.play();
  assert.equal(replayed.playing, true);
  near(replayed.time, 0, 1e-12, "play at end restarts from the beginning");
  clock.advance(0.1);
  near(clock.snapshot().time, 0.2, 1e-12, "speed 2 doubles elapsed time");
  clock.setReducedMotion(true);
  assert.equal(clock.snapshot().playing, false, "reduced motion pauses playback");
  assert.equal(clock.snapshot().reducedMotion, true);
  clock.setSpeed(0);
  near(clock.snapshot().speed, 2, 1e-12, "invalid speed is ignored");
  const reset = clock.reset();
  near(reset.time, 0.5, 1e-12);
  assert.equal(reset.speed, 1);
  assert.equal(reset.playing, false);
  const before = reasons.length;
  off();
  clock.pause();
  assert.equal(reasons.length, before, "unsubscribe stops notifications");
  assert.ok(reasons.some(row => row[0] === "play"));
  assert.ok(reasons.some(row => row[0] === "tick"));
  assert.ok(reasons.some(row => row[0] === "seek"));
  assert.ok(reasons.some(row => row[0] === "reset"));
  assert.ok(reasons.some(row => row[0] === "reduced-motion"));

  const ahead = clock.setDuration(5, { keepProgress: true });
  near(ahead.time, 0.5 / 1 * 5, 1e-12, "keepProgress scales with the new duration");

  const loop = TimeControls.createClock({ duration: 1, initialTime: 0.9, speed: 1, step: 0.2, loop: true });
  loop.play();
  near(loop.advance(0.1).time, 0, 1e-12, "loop wraps at duration");
  near(loop.advance(0.25).time, 0.1, 1e-12, "advance caps dt before wrapping");
  assert.equal(loop.snapshot().playing, true);
  near(loop.seek(0.95).time, 0.95, 1e-12);
  near(loop.step(1).time, 0.15, 1e-12, "step forward wraps in a loop");
  near(loop.seek(0.05).time, 0.05, 1e-12);
  near(loop.step(-1).time, 0.85, 1e-12, "step backward wraps in a loop");
  const clamped = TimeControls.createClock({ duration: 2, initialTime: 99, speed: -3 });
  assert.equal(clamped.snapshot().time, 2);
  assert.equal(clamped.snapshot().speed, 1);

  assert.equal(TimeControls.prefersReducedMotion(), false);
  ctx.window.matchMedia = () => ({ matches: true });
  assert.equal(TimeControls.prefersReducedMotion(), true);
  delete ctx.window.matchMedia;
});

test("ProjectileModel agrees with independent kinematics across the slider ranges", () => {
  const angles = [15, 30, 45, 60, 75];
  const speeds = [10, 18, 20, 24, 30];
  const gravities = [8, 9.8, 10, 12];
  for (const angle of angles) for (const velocity of speeds) for (const gravity of gravities) {
    const rad = angle * Math.PI / 180;
    const vx = velocity * Math.cos(rad), vy = velocity * Math.sin(rad);
    const T = 2 * velocity * Math.sin(rad) / gravity;
    const H = Math.pow(velocity * Math.sin(rad), 2) / (2 * gravity);
    const R = velocity * velocity * Math.sin(2 * rad) / gravity;
    const params = { angle, velocity, gravity };
    const summary = ProjectileModel.summary(params);
    near(summary.flightTime, T, 1e-11);
    near(summary.apexHeight, H, 1e-11);
    near(summary.range, R, 1e-10);
    near(summary.apexTime, vy / gravity, 1e-11);
    near(summary.vx, vx, 1e-11);
    near(summary.vy, vy, 1e-11);
    for (const fraction of [0, 0.1, 0.25, 0.5, 0.75, 1, 1.2, -0.2]) {
      const wantedTime = T * fraction;
      const t = Math.min(T, Math.max(0, wantedTime));
      const now = ProjectileModel.stateAt(wantedTime, params);
      near(now.time, t, 1e-12);
      near(now.x, vx * t, 1e-10);
      near(now.y, Math.max(0, vy * t - 0.5 * gravity * t * t), 1e-10);
      near(now.vx, vx, 1e-11, "horizontal speed is constant");
      near(now.vy, vy - gravity * t, 1e-11);
      near(now.speed, Math.hypot(vx, vy - gravity * t), 1e-11);
      if (fraction <= 0) near(now.y, 0, 1e-12);
      if (fraction >= 1) {
        near(now.y, 0, 1e-12, "lands at ground level");
        near(now.x, R, 1e-10);
        near(now.speed, velocity, 1e-11, "same launch and landing height means equal speed");
      }
      if (fraction === 0.5) {
        near(now.vy, 0, 1e-11, "vertical speed is zero at the apex");
        near(now.y, H, 1e-10);
        near(now.speed, Math.abs(vx), 1e-11);
        near(now.x, R / 2, 1e-10, "apex is halfway across the range");
      }
    }
  }
  const rangeAt = angle => ProjectileModel.summary({ angle, velocity: 20, gravity: 10 }).range;
  near(rangeAt(45), 40, 1e-10);
  assert.ok(rangeAt(45) >= rangeAt(30) && rangeAt(45) >= rangeAt(60) && rangeAt(45) >= rangeAt(15) && rangeAt(45) >= rangeAt(75));
  near(rangeAt(30), rangeAt(60), 1e-10, "complementary angles have the same range");
  near(rangeAt(15), rangeAt(75), 1e-10);
  near(rangeAt(30), rangeAt(45) * Math.sin(Math.PI / 3), 1e-10);
});

// 사각파의 sine 계수를 수치 적분으로 따로 구한다. 닫힌 공식 4/(π(2k-1))을 쓰지 않는다.
function simpson(fn, a, b, panels) {
  const n = panels + (panels % 2);
  const h = (b - a) / n;
  let total = fn(a) + fn(b);
  for (let i = 1; i < n; i++) total += fn(a + i * h) * (i % 2 ? 4 : 2);
  return total * h / 3;
}
function integratedCoefficient(odd) {
  const positive = simpson(x => Math.sin(odd * x), 0, Math.PI, 2048);
  const negative = simpson(x => Math.sin(odd * x), Math.PI, 2 * Math.PI, 2048);
  return (positive - negative) / Math.PI;
}
const integrated = new Map();
for (let n = 1; n <= 16; n++) integrated.set(n, integratedCoefficient(n));

test("FourierModel's closed forms match numerically integrated square-wave coefficients", () => {
  near(integrated.get(1), 4 / Math.PI, 1e-9);
  for (let n = 2; n <= 16; n++) {
    if (n % 2 === 0) near(integrated.get(n), 0, 1e-9, "even sine coefficients vanish");
    else near(integrated.get(n), 4 / (Math.PI * n), 1e-9);
  }
  assert.deepEqual(Array.from(FourierModel.terms(4), item => item.odd), [1, 3, 5, 7]);
  assert.deepEqual(Array.from(FourierModel.terms(8), item => item.odd), [1, 3, 5, 7, 9, 11, 13, 15]);
  assert.deepEqual(Array.from(FourierModel.terms(0), item => item.odd), [1]);
  assert.equal(FourierModel.terms(99).length, 16);
  FourierModel.terms(8).forEach(item => near(item.amplitude, integrated.get(item.odd), 1e-9));

  const angles = [0, 0.37, Math.PI / 8, Math.PI / 4, Math.PI / 2, 2.2, 3 * Math.PI / 4, Math.PI, 4.1, 3 * Math.PI / 2, 5.6, 2 * Math.PI];
  for (let count = 1; count <= 8; count++) {
    for (const theta of angles) {
      let expected = 0;
      for (let k = 1; k <= count; k++) {
        const odd = 2 * k - 1;
        expected += integrated.get(odd) * Math.sin(odd * theta);
      }
      near(FourierModel.partial(theta, count), expected, 1e-8, `count ${count} theta ${theta}`);
    }
  }
  const TAU = FourierModel.TAU;
  near(TAU, 2 * Math.PI, 1e-15);
  assert.equal(FourierModel.target(0), 0);
  assert.equal(FourierModel.target(Math.PI), 0);
  assert.equal(FourierModel.target(TAU), 0);
  assert.equal(FourierModel.target(Math.PI / 2), 1);
  assert.equal(FourierModel.target(Math.PI / 4), 1);
  assert.equal(FourierModel.target(3 * Math.PI / 2), -1);
  assert.equal(FourierModel.target(5 * Math.PI / 4), -1);
  for (const theta of [1e-9, 0.2, 1.1, 2.2, 3.3, 4.4, 5.5, TAU - 1e-9]) {
    near(FourierModel.target(TAU - theta), -FourierModel.target(theta), 1e-12);
    near(FourierModel.target(theta + TAU), FourierModel.target(theta), 1e-12);
  }
  for (const boundary of [0, Math.PI, TAU]) {
    near(FourierModel.partial(boundary, 8), 0, 1e-12);
    assert.equal(FourierModel.target(boundary), 0);
    near(FourierModel.difference(boundary, 8), 0, 1e-12);
  }
  for (const theta of [0.23, Math.PI / 4, Math.PI / 2, 2.1, 3 * Math.PI / 4]) {
    for (let count = 1; count <= 8; count++) {
      near(FourierModel.partial(TAU - theta, count), -FourierModel.partial(theta, count), 1e-11);
      near(FourierModel.partial(theta + TAU, count), FourierModel.partial(theta, count), 1e-11);
      near(FourierModel.difference(theta, count), FourierModel.partial(theta, count) - FourierModel.target(theta), 1e-12);
    }
  }
});

test("Fourier partial sums converge toward the square wave with bounded alternating error", () => {
  for (let count = 1; count <= 8; count++) {
    const value = FourierModel.partial(Math.PI / 2, count);
    const bound = 4 / (Math.PI * (2 * count + 1));
    assert.ok(Math.abs(value - 1) <= bound + 1e-12, `N=${count} error ${Math.abs(value - 1)} > ${bound}`);
    if (count > 1) assert.equal(Math.sign(value - 1), count % 2 === 0 ? -1 : 1, "alternating approach around 1");
  }
  const curve = FourierModel.curve(8, 240);
  assert.equal(curve.length, 241);
  assert.equal(curve[0].theta, 0);
  near(curve.at(-1).theta, FourierModel.TAU, 1e-12);
  assert.ok(curve.every(point => Number.isFinite(point.value) && point.value === FourierModel.partial(point.theta, 8)));
  assert.ok(Math.max(...curve.map(point => point.value)) > 1.1, "Gibbs overshoot remains visible");
  assert.ok(Math.min(...curve.map(point => point.value)) < -1.1);
  assert.equal(FourierModel.curve(4, 1).length, 3);
  assert.equal(FourierModel.curve(4).length, 241);
});

test("Fourier epicycle chain ends at the partial sum and its radius sum bounds the tip", () => {
  const angles = [0, 0.4, Math.PI / 2, 2.3, Math.PI, 4.7, 2 * Math.PI];
  for (let count = 1; count <= 8; count++) {
    for (const theta of angles) {
      const chain = FourierModel.chain(theta, count);
      assert.equal(chain.links.length, count);
      let x = 0, y = 0, radius = 0;
      chain.links.forEach((link, index) => {
        const odd = 2 * index + 1;
        assert.equal(link.odd, odd);
        near(link.amplitude, integrated.get(odd), 1e-9);
        near(link.from.x, x, 1e-12);
        near(link.from.y, y, 1e-12);
        near(link.to.x, x + link.amplitude * Math.cos(odd * theta), 1e-11);
        near(link.to.y, y + link.amplitude * Math.sin(odd * theta), 1e-11);
        x = link.to.x;
        y = link.to.y;
        radius += link.amplitude;
      });
      near(chain.tip.x, x, 1e-12);
      near(chain.tip.y, y, 1e-12);
      near(chain.tip.y, FourierModel.partial(theta, count), 1e-11, "tip height is the partial sum");
      near(FourierModel.radiusSum(count), radius, 1e-12);
      assert.ok(Math.hypot(chain.tip.x, chain.tip.y) <= radius + 1e-10);
    }
  }
});
