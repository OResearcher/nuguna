/* 1.28 두 내장 애니메이션 예제: 기본 화면, 조작, 시간 제어, 동작 줄이기, 검증 actions, 캔버스 그리기 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const readTemplate = id => JSON.parse(fs.readFileSync(path.join(root, "easyread/web/study-templates", id + ".json"), "utf8"));

function declarations(block) {
  const out = {};
  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[match[1]] = match[2].trim();
  return out;
}
function parsePalettes(css) {
  const lightBlock = css.match(/:root\s*\{([^}]*)\}/)[1];
  const darkMedia = css.match(/@media \(prefers-color-scheme: dark\)\s*\{([\s\S]*?)\n\}/)[1];
  const darkBlock = darkMedia.match(/:root\s*\{([^}]*)\}/)[1];
  const light = declarations(lightBlock);
  return { light, dark: Object.assign({}, light, declarations(darkBlock)) };
}

function createMedia(matches) {
  let state = !!matches;
  const listeners = [];
  return {
    get matches() { return state; },
    addEventListener(type, fn) { if (type === "change") listeners.push(fn); },
    removeEventListener(type, fn) { const at = listeners.indexOf(fn); if (at >= 0) listeners.splice(at, 1); },
    set(value) {
      state = !!value;
      listeners.slice().forEach(fn => fn({ matches: state, media: "" }));
    }
  };
}

function createRaf() {
  let seq = 0, queue = [];
  return {
    request(fn) { const id = ++seq; queue.push({ id, fn }); return id; },
    cancel(id) { queue = queue.filter(item => item.id !== id); },
    pending() { return queue.length; },
    step(now) {
      assert.ok(queue.length > 0, "a frame should be scheduled");
      const item = queue.shift();
      item.fn(now);
    }
  };
}

function recorderPen() {
  const calls = [];
  const pen = {
    calls,
    globalAlpha: 1, lineWidth: 1, lineCap: "butt", lineJoin: "miter",
    font: "", textAlign: "start", textBaseline: "alphabetic",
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
    fillText(text, x, y) { calls.push(["text", String(text), x, y]); },
    clearRect(x, y, width, height) { calls.push(["clearRect", x, y, width, height]); },
    setTransform(a, b, c, d, e, f) { calls.push(["transform", a, b, c, d, e, f]); }
  };
  return pen;
}

function boot(id, options = {}) {
  const item = readTemplate(id);
  const html = item.files["index.html"];
  const warnings = [], errors = [], observers = [], windowListeners = [];
  const nodes = {};
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  for (const tagId of ids) {
    const match = html.match(new RegExp('<(\\w+)([^>]*?)\\sid="' + tagId + '"([^>]*)>', "s"));
    assert.ok(match, "tag for " + tagId);
    const tag = match[1].toLowerCase();
    const full = match[0];
    const attrs = {};
    for (const found of (match[2] + " " + match[3]).matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)) attrs[found[1]] = found[2];
    let value = attrs.value || "";
    if (tag === "select") {
      const inner = html.match(new RegExp('<select[^>]*\\sid="' + tagId + '"[^>]*>(.*?)</select>', "s"))[1];
      const optionsList = [...inner.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)];
      const selected = optionsList.find(option => /\sselected(?=[\s>])/.test(option[1])) || optionsList[0];
      value = selected ? (selected[1].match(/value="([^"]*)"/) || [, ""])[1] : "";
    }
    const node = {
      id: tagId, tag, value, textContent: "", min: attrs.min || "", max: attrs.max || "", step: attrs.step || "",
      hidden: /\shidden(?=[\s>])/.test(full), attrs, listeners: {},
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      removeEventListener(type, fn) {
        const list = this.listeners[type];
        if (!list) return;
        const at = list.indexOf(fn);
        if (at >= 0) list.splice(at, 1);
      },
      setAttribute(name, next) { this.attrs[name] = String(next); },
      getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; },
      dispatchEvent(type) { (this.listeners[type] || []).slice().forEach(fn => fn({ type, target: this, currentTarget: this })); }
    };
    nodes[tagId] = node;
  }

  const pen = recorderPen();
  const canvas = nodes.scene;
  if (options.canvas) {
    canvas.clientWidth = options.canvasWidth || 900;
    canvas.clientHeight = options.canvasHeight || 300;
    canvas.width = 0;
    canvas.height = 0;
    canvas.getContext = kind => kind === "2d" ? pen : null;
  }
  const palettes = parsePalettes(item.files["style.css"]);
  const holder = { current: options.dark ? palettes.dark : palettes.light };
  const reduceMedia = createMedia(!!options.reduced);
  const schemeMedia = createMedia(!!options.dark);
  const docListeners = {};
  const doc = {
    hidden: false,
    documentElement: {},
    getElementById: id => nodes[id] || null,
    addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      const list = docListeners[type];
      if (!list) return;
      const at = list.indexOf(fn);
      if (at >= 0) list.splice(at, 1);
    },
    dispatch(type) { (docListeners[type] || []).slice().forEach(fn => fn({ type })); }
  };
  const raf = createRaf();
  const context = vm.createContext({
    document: doc,
    getComputedStyle: () => ({ getPropertyValue: name => holder.current[name.slice(2)] || "" }),
    console: { warn: (...args) => warnings.push(args.join(" ")), error: (...args) => errors.push(args.join(" ")), log() {} },
    performance: { now: () => 0 },
    requestAnimationFrame: fn => raf.request(fn),
    cancelAnimationFrame: id => raf.cancel(id),
    window: {
      devicePixelRatio: options.dpr || 1,
      addEventListener(type, fn) { if (type === "resize") windowListeners.push(fn); },
      removeEventListener() {},
      matchMedia(query) {
        if (query === "(prefers-reduced-motion: reduce)") return reduceMedia;
        if (query === "(prefers-color-scheme: dark)") return schemeMedia;
        return createMedia(false);
      }
    }
  });
  if (options.observer) {
    context.ResizeObserver = function ResizeObserver(callback) {
      const entry = { callback, target: null, observe(target) { this.target = target; } };
      observers.push(entry);
      return entry;
    };
  }
  const scripts = Object.keys(item.files).filter(name => name.endsWith(".js") && name !== "main.js").sort().concat("main.js");
  for (const name of scripts) vm.runInContext(item.files[name], context, { filename: name, timeout: 2000 });

  function apply(action) {
    const node = nodes[action.id];
    assert.ok(node, "action id " + action.id);
    if (action.type === "click") {
      node.dispatchEvent("click");
      return;
    }
    node.value = action.value;
    node.dispatchEvent("input");
    node.dispatchEvent("change");
  }
  return {
    id, item, nodes, raf, doc, reduceMedia, schemeMedia, holders: holder, palettes, pen, warnings, errors,
    observers, windowListeners, context,
    apply,
    runActions(actions) { actions.forEach(apply); },
    set(idName, value) { apply({ type: "input", id: idName, value: String(value) }); },
    click(idName) { apply({ type: "click", id: idName }); }
  };
}

const near = (actual, expected, tolerance = 1e-9, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, (message || "") + " expected " + expected + ", got " + actual);
const numberFrom = (text) => {
  const match = String(text).replaceAll("−", "-").replace(/\s/g, "").match(/^([+-]?\d+(?:\.\d+)?)/);
  assert.ok(match, "number in " + JSON.stringify(text));
  return Number(match[1]);
};
const fmt = (value, digits, plus) => {
  const limit = 0.5 * Math.pow(10, -digits);
  if (Math.abs(value) < limit) return (0).toFixed(digits);
  return (value < 0 ? "−" : plus ? "+" : "") + Math.abs(value).toFixed(digits);
};

function projectileIndependent(angle, velocity, gravity, time) {
  const rad = angle * Math.PI / 180;
  const vx = velocity * Math.cos(rad), vy = velocity * Math.sin(rad);
  const flightTime = 2 * vy / gravity;
  const t = Math.min(Math.max(time, 0), flightTime);
  return {
    flightTime, apexHeight: vy * vy / (2 * gravity), range: vx * flightTime,
    x: vx * t, y: t >= flightTime - 1e-12 ? 0 : Math.max(0, vy * t - 0.5 * gravity * t * t),
    speed: Math.hypot(vx, vy - gravity * t)
  };
}
function fourierIndependent(theta, count) {
  let sum = 0;
  for (let k = 1; k <= count; k++) {
    const odd = 2 * k - 1;
    sum += 4 / (Math.PI * odd) * Math.sin(odd * theta);
  }
  return sum;
}
function squareTarget(theta) {
  const tau = 2 * Math.PI;
  const x = ((theta % tau) + tau) % tau;
  if (x < 1e-12 || Math.abs(x - Math.PI) < 1e-12) return 0;
  return x < Math.PI ? 1 : -1;
}
function assertProjectile(harness, angle, velocity, gravity, time, digits = 2) {
  const expected = projectileIndependent(angle, velocity, gravity, time);
  const tol = 0.5 * Math.pow(10, -digits) + 1e-9;
  near(numberFrom(harness.nodes.xValue.textContent), expected.x, tol + 0.005, "x");
  near(numberFrom(harness.nodes.yValue.textContent), expected.y, tol + 0.005, "y");
  near(numberFrom(harness.nodes.currentSpeed.textContent), expected.speed, tol + 0.005, "speed");
  near(numberFrom(harness.nodes.rangeValue.textContent), expected.range, 0.05 + 1e-9, "range");
  near(numberFrom(harness.nodes.apexHeight.textContent), expected.apexHeight, 0.05 + 1e-9, "apex");
  near(numberFrom(harness.nodes.flightTime.textContent), expected.flightTime, 0.005 + 1e-9, "flight time");
  assert.match(harness.nodes.xValue.textContent, /^[−\d.]+\s?m$/);
  assert.match(harness.nodes.currentSpeed.textContent, /^[−\d.]+\s?m\/s$/);
  assert.match(harness.nodes.flightTime.textContent, /^[−\d.]+\s?s$/);
}
function assertFourier(harness, time, count) {
  const progress = time / 4;
  const theta = progress * 2 * Math.PI;
  const value = fourierIndependent(theta, count);
  const target = squareTarget(theta);
  const diff = value - target;
  near(numberFrom(harness.nodes.sumValue.textContent), value, 0.0005 + 1e-9, "sum");
  near(numberFrom(harness.nodes.targetValue.textContent), target, 0.0005 + 1e-9, "target");
  near(numberFrom(harness.nodes.differenceValue.textContent), diff, 0.0005 + 1e-9, "difference");
  assert.equal(harness.nodes.sumValue.textContent, fmt(value, 3));
  assert.equal(harness.nodes.targetValue.textContent, fmt(target, 3, true));
  assert.equal(harness.nodes.differenceValue.textContent, fmt(diff, 3, true));
  assert.equal(harness.nodes.phaseValue.textContent, Math.round(progress * 360 + 1e-9) + "°");
}

test("projectile template's representative screen and action list match independent kinematics", () => {
  const harness = boot("projectile-motion");
  assert.equal(harness.nodes.scene.hidden, true);
  assert.equal(harness.nodes.noview.hidden, false);
  assert.deepEqual([harness.warnings, harness.errors], [[], []]);
  assert.equal(harness.nodes.timeValue.textContent, "1.00초");
  assert.equal(harness.nodes.xValue.textContent, "14.14 m");
  assert.equal(harness.nodes.yValue.textContent, "9.14 m");
  assert.equal(harness.nodes.currentSpeed.textContent, "14.74 m/s");
  assert.equal(harness.nodes.rangeValue.textContent, "40.0 m");
  assert.equal(harness.nodes.apexHeight.textContent, "10.0 m");
  assert.equal(harness.nodes.flightTime.textContent, "2.83 s");
  assert.equal(harness.nodes.angleValue.textContent, "45°");
  assert.equal(harness.nodes.velocityValue.textContent, "20 m/s");
  assert.equal(harness.nodes.gravityValue.textContent, "10 m/s²");
  assert.equal(harness.nodes.playText.textContent, "재생");
  assert.equal(harness.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(harness.nodes.status.textContent, "멈춤");
  assert.equal(harness.nodes.time.getAttribute("aria-valuetext"), "1.00초 / 2.83초");
  near(Number(harness.nodes.time.max), 2.83, 1e-9);
  assertProjectile(harness, 45, 20, 10, 1.0);
  assert.equal(harness.nodes.insight.textContent, "45°가 가장 멀리 가요.");
  assert.equal(harness.raf.pending(), 0, "nothing animates before the user asks");
  assert.match(harness.item.files["index.html"], /<option value="0\.25">0\.25×<\/option>/);
  assert.match(harness.item.files["index.html"], /<option value="2">2×<\/option>/);

  const checked = boot("projectile-motion");
  checked.runActions(checked.item.actions);
  assert.equal(checked.nodes.angleValue.textContent, "30°");
  assert.equal(checked.nodes.velocityValue.textContent, "18 m/s");
  assert.equal(checked.nodes.timeValue.textContent, "1.00초");
  assert.equal(checked.nodes.speed.value, "1");
  assert.equal(checked.nodes.playText.textContent, "재생");
  assertProjectile(checked, 30, 18, 10, 1.0);
  assert.equal(checked.nodes.rangeValue.textContent, "28.1 m");
  assert.equal(checked.nodes.flightTime.textContent, "1.80 s");
  assert.equal(checked.nodes.insight.textContent, "45°가 가장 멀리 가요. 지금은 그때 거리의 87%예요.");
  assert.deepEqual([checked.warnings, checked.errors], [[], []]);
});

test("projectile playback advances by elapsed time, honors speed and cap, stops at landing, and restarts", () => {
  const harness = boot("projectile-motion");
  harness.click("play");
  assert.equal(harness.nodes.playText.textContent, "일시 정지");
  assert.equal(harness.nodes.play.getAttribute("aria-pressed"), "true");
  assert.equal(harness.nodes.status.textContent, "재생 중");
  assert.equal(harness.raf.pending(), 1);
  harness.raf.step(500);
  assert.equal(harness.nodes.timeValue.textContent, "1.00초", "first frame only records the clock");
  harness.raf.step(1500); // 1 second real, capped at 0.1 seconds
  assert.equal(harness.nodes.timeValue.textContent, "1.10초");
  assert.equal(harness.nodes.time.getAttribute("aria-valuetext"), "1.10초 / 2.83초");
  assertProjectile(harness, 45, 20, 10, 1.1);
  harness.set("speed", "2");
  assert.equal(harness.nodes.speed.value, "2");
  harness.raf.step(1600);
  assert.equal(harness.nodes.timeValue.textContent, "1.30초");
  assertProjectile(harness, 45, 20, 10, 1.3);
  harness.click("play");
  assert.equal(harness.nodes.playText.textContent, "재생");
  assert.equal(harness.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(harness.nodes.status.textContent, "멈춤");
  harness.raf.step(1700); // consume the queued frame; already paused
  assert.equal(harness.nodes.timeValue.textContent, "1.30초");
  assert.equal(harness.raf.pending(), 0);

  harness.click("play");
  harness.raf.step(2000);
  harness.raf.step(2100);
  assert.equal(harness.nodes.timeValue.textContent, "1.50초", "2x playback adds 0.2s per 0.1s frame");
  harness.click("play");
  harness.raf.step(2200);
  harness.click("forward");
  assert.equal(harness.nodes.timeValue.textContent, "1.60초");
  harness.click("back");
  assert.equal(harness.nodes.timeValue.textContent, "1.50초");
  assert.equal(harness.raf.pending(), 0, "stepping pauses playback");
  harness.set("time", "0.5");
  assert.equal(harness.nodes.timeValue.textContent, "0.50초");
  assertProjectile(harness, 45, 20, 10, 0.5);
  assert.equal(harness.nodes.time.getAttribute("aria-valuetext"), "0.50초 / 2.83초");
  harness.set("time", "2.7");
  harness.click("forward");
  harness.click("forward");
  assert.equal(harness.nodes.timeValue.textContent, "2.83초");
  assert.equal(harness.nodes.xValue.textContent, "40.00 m");
  assert.equal(harness.nodes.yValue.textContent, "0.00 m");
  assert.equal(harness.nodes.currentSpeed.textContent, "20.00 m/s");
  assert.equal(harness.nodes.playText.textContent, "다시 재생");
  assert.match(harness.nodes.status.textContent, /도착/);
  harness.click("play");
  assert.equal(harness.nodes.timeValue.textContent, "0.00초");
  assert.equal(harness.nodes.xValue.textContent, "0.00 m");
  assert.equal(harness.nodes.yValue.textContent, "0.00 m");
  assert.equal(harness.nodes.currentSpeed.textContent, "20.00 m/s");
  assert.equal(harness.nodes.status.textContent, "재생 중");
  harness.raf.step(3000);
  assert.equal(harness.nodes.timeValue.textContent, "0.00초");
  harness.raf.step(3100);
  assert.equal(harness.nodes.timeValue.textContent, "0.20초");
  harness.click("play");
  harness.raf.step(3200);

  const ending = boot("projectile-motion");
  ending.set("time", "2.75");
  ending.set("speed", "1");
  ending.click("play");
  ending.raf.step(0);
  ending.raf.step(100);
  assert.equal(ending.nodes.timeValue.textContent, "2.83초");
  assert.equal(ending.nodes.playText.textContent, "다시 재생");
  assert.equal(ending.nodes.play.getAttribute("aria-pressed"), "false");
  assert.match(ending.nodes.status.textContent, /도착/);
  assert.equal(ending.raf.pending(), 0, "a finished non-looping clock schedules no more frames");
  assertProjectile(ending, 45, 20, 10, 99);

  const scrubbing = boot("projectile-motion");
  scrubbing.click("play");
  scrubbing.raf.step(0);
  scrubbing.set("time", "1.5");
  assert.equal(scrubbing.nodes.playText.textContent, "재생");
  assert.equal(scrubbing.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(scrubbing.nodes.status.textContent, "멈춤");
  scrubbing.raf.step(100);
  assert.equal(scrubbing.nodes.timeValue.textContent, "1.50초", "scrubbing pauses playback");
});

test("projectile conditions resize the time range, clamp a late flight, and reset restores defaults", () => {
  const harness = boot("projectile-motion");
  harness.set("angle", "15");
  harness.set("velocity", "10");
  harness.set("gravity", "12");
  const expected = projectileIndependent(15, 10, 12, 99);
  assert.equal(harness.nodes.timeValue.textContent, "0.43초");
  assert.equal(harness.nodes.xValue.textContent, "4.17 m");
  assert.equal(harness.nodes.yValue.textContent, "0.00 m");
  assert.equal(harness.nodes.currentSpeed.textContent, "10.00 m/s");
  assert.equal(harness.nodes.flightTime.textContent, "0.43 s");
  assert.equal(harness.nodes.rangeValue.textContent, "4.2 m");
  near(Number(harness.nodes.time.max), Math.ceil(expected.flightTime / 0.01 - 1e-9) * 0.01, 1e-9);
  assert.equal(harness.nodes.playText.textContent, "다시 재생");
  assert.match(harness.nodes.status.textContent, /도착/);

  const resetting = boot("projectile-motion");
  resetting.set("angle", "60");
  resetting.set("velocity", "24");
  resetting.set("gravity", "9");
  resetting.set("speed", "2");
  resetting.set("time", "1.4");
  resetting.click("play");
  resetting.raf.step(0);
  resetting.raf.step(100);
  resetting.click("reset");
  assert.deepEqual([resetting.nodes.angle.value, resetting.nodes.velocity.value, resetting.nodes.gravity.value], ["45", "20", "10"]);
  assert.equal(resetting.nodes.speed.value, "1");
  assert.equal(resetting.nodes.angleValue.textContent, "45°");
  assert.equal(resetting.nodes.velocityValue.textContent, "20 m/s");
  assert.equal(resetting.nodes.gravityValue.textContent, "10 m/s²");
  assert.equal(resetting.nodes.timeValue.textContent, "1.00초");
  assert.equal(resetting.nodes.playText.textContent, "재생");
  assert.equal(resetting.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(resetting.nodes.status.textContent, "처음 상태로 되돌렸어요.");
  near(Number(resetting.nodes.time.max), 2.83, 1e-9);
  assertProjectile(resetting, 45, 20, 10, 1.0);
  resetting.raf.step(200);
  assert.equal(resetting.nodes.timeValue.textContent, "1.00초");
});

test("projectile respects reduced motion and stops when the document is hidden", () => {
  const reduced = boot("projectile-motion", { reduced: true });
  assert.equal(reduced.nodes.play.getAttribute("aria-pressed"), "false");
  assert.match(reduced.nodes.status.textContent, /동작 줄이기/);
  assert.equal(reduced.raf.pending(), 0);
  reduced.click("play");
  assert.equal(reduced.nodes.status.textContent, "재생 중", "explicit play is still allowed");
  reduced.raf.step(0);
  reduced.raf.step(100);
  assert.equal(reduced.nodes.timeValue.textContent, "1.10초");
  reduced.click("play");
  reduced.raf.step(200);

  const changing = boot("projectile-motion");
  changing.click("play");
  changing.raf.step(0);
  changing.reduceMedia.set(true);
  assert.equal(changing.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(changing.nodes.playText.textContent, "재생");
  assert.match(changing.nodes.status.textContent, /동작 줄이기/);
  changing.raf.step(100);
  assert.equal(changing.nodes.timeValue.textContent, "1.00초");

  const hidden = boot("projectile-motion");
  hidden.click("play");
  hidden.raf.step(0);
  hidden.doc.hidden = true;
  hidden.doc.dispatch("visibilitychange");
  assert.equal(hidden.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(hidden.nodes.status.textContent, "멈춤");
  hidden.raf.step(100);
  assert.equal(hidden.nodes.timeValue.textContent, "1.00초");
});

test("fourier template's representative screen, action list and phase readouts match independent sums", () => {
  const harness = boot("fourier-series");
  assert.equal(harness.nodes.scene.hidden, true);
  assert.equal(harness.nodes.noview.hidden, false);
  assert.deepEqual([harness.warnings, harness.errors], [[], []]);
  assert.equal(harness.nodes.timeValue.textContent, "1.20초");
  assert.equal(harness.nodes.phaseValue.textContent, "108°");
  assert.equal(harness.nodes.phaseNote.textContent, "한 주기의 30%");
  assert.equal(harness.nodes.sumValue.textContent, "1.068");
  assert.equal(harness.nodes.targetValue.textContent, "+1.000");
  assert.equal(harness.nodes.differenceValue.textContent, "+0.068");
  assert.equal(harness.nodes.termsValue.textContent, "4개");
  assert.equal(harness.nodes.termList.textContent, "1, 3, 5, 7차 물결");
  assert.equal(harness.nodes.playText.textContent, "재생");
  assert.equal(harness.nodes.status.textContent, "멈춤");
  assert.equal(harness.nodes.time.getAttribute("aria-valuetext"), "1.20초 / 4.00초 · 108°");
  assertFourier(harness, 1.2, 4);
  assert.equal(harness.raf.pending(), 0);

  const checked = boot("fourier-series");
  checked.runActions(checked.item.actions);
  assert.equal(checked.nodes.termsValue.textContent, "5개");
  assert.equal(checked.nodes.termList.textContent, "1, 3, 5, 7, 9차 물결");
  assert.equal(checked.nodes.timeValue.textContent, "1.20초");
  assert.equal(checked.nodes.speed.value, "1");
  assert.equal(checked.nodes.playText.textContent, "재생");
  assert.equal(checked.nodes.status.textContent, "처음 상태로 되돌렸어요.");
  assertFourier(checked, 1.2, 5);
  assert.deepEqual([checked.warnings, checked.errors], [[], []]);

  const boundaries = boot("fourier-series");
  boundaries.set("time", "2");
  assert.equal(boundaries.nodes.phaseValue.textContent, "180°");
  assert.equal(boundaries.nodes.phaseNote.textContent, "½ 주기");
  assert.equal(boundaries.nodes.sumValue.textContent, "0.000");
  assert.equal(boundaries.nodes.targetValue.textContent, "0.000");
  assert.equal(boundaries.nodes.differenceValue.textContent, "0.000");
  assert.equal(boundaries.nodes.time.getAttribute("aria-valuetext"), "2.00초 / 4.00초 · 180°");
  boundaries.set("time", "3");
  assert.equal(boundaries.nodes.phaseValue.textContent, "270°");
  assert.equal(boundaries.nodes.phaseNote.textContent, "¾ 주기");
  assert.equal(boundaries.nodes.targetValue.textContent, "−1.000");
  assertFourier(boundaries, 3, 4);
  boundaries.set("time", "0");
  assert.equal(boundaries.nodes.phaseValue.textContent, "0°");
  assert.equal(boundaries.nodes.phaseNote.textContent, "시작");
  assert.equal(boundaries.nodes.sumValue.textContent, "0.000");
  assert.equal(boundaries.nodes.targetValue.textContent, "0.000");
  boundaries.set("time", "4");
  assert.equal(boundaries.nodes.phaseValue.textContent, "360°");
  assert.equal(boundaries.nodes.phaseNote.textContent, "한 주기");
  assert.equal(boundaries.nodes.sumValue.textContent, "0.000");
  assert.equal(boundaries.nodes.targetValue.textContent, "0.000");
  boundaries.set("terms", "1");
  assert.equal(boundaries.nodes.termsValue.textContent, "1개");
  assert.equal(boundaries.nodes.termList.textContent, "1차 물결");
  boundaries.set("time", "1.2");
  assertFourier(boundaries, 1.2, 1);
  boundaries.set("terms", "8");
  assert.equal(boundaries.nodes.termsValue.textContent, "8개");
  assert.equal(boundaries.nodes.termList.textContent, "1, 3, 5, 7, 9, 11, 13, 15차 물결");
  assertFourier(boundaries, 1.2, 8);
});

test("fourier playback loops with time progression, honors speed and step, and resets cleanly", () => {
  const looped = boot("fourier-series");
  looped.set("time", "3.95");
  looped.click("play");
  assert.equal(looped.nodes.status.textContent, "재생 중");
  looped.raf.step(0);
  looped.raf.step(100);
  assert.equal(looped.nodes.timeValue.textContent, "0.05초");
  assert.equal(looped.nodes.phaseValue.textContent, "5°");
  assert.equal(looped.nodes.phaseNote.textContent, "한 주기의 1%");
  assertFourier(looped, 0.05, 4);
  assert.equal(looped.nodes.play.getAttribute("aria-pressed"), "true");
  assert.equal(looped.raf.pending(), 1, "looping playback stays alive after wrapping");
  looped.click("play");
  looped.raf.step(200);

  const fast = boot("fourier-series");
  fast.set("speed", "2");
  fast.click("play");
  fast.raf.step(0);
  fast.raf.step(100);
  assert.equal(fast.nodes.timeValue.textContent, "1.40초");
  assert.equal(fast.nodes.phaseValue.textContent, "126°");
  assert.equal(fast.nodes.phaseNote.textContent, "한 주기의 35%");
  assertFourier(fast, 1.4, 4);
  fast.click("play");
  fast.raf.step(200);

  const stepping = boot("fourier-series");
  stepping.click("forward");
  assert.equal(stepping.nodes.timeValue.textContent, "1.30초");
  assert.equal(stepping.nodes.phaseValue.textContent, "117°");
  assert.equal(stepping.nodes.phaseNote.textContent, "한 주기의 33%");
  assertFourier(stepping, 1.3, 4);
  stepping.click("back");
  assert.equal(stepping.nodes.timeValue.textContent, "1.20초");
  stepping.set("time", "0.05");
  stepping.click("back");
  assert.equal(stepping.nodes.timeValue.textContent, "3.95초", "backward step wraps around the loop");
  assertFourier(stepping, 3.95, 4);

  const resetting = boot("fourier-series");
  resetting.set("terms", "7");
  resetting.set("time", "2.5");
  resetting.set("speed", "2");
  resetting.click("play");
  resetting.raf.step(0);
  resetting.click("reset");
  assert.equal(resetting.nodes.terms.value, "4");
  assert.equal(resetting.nodes.termsValue.textContent, "4개");
  assert.equal(resetting.nodes.termList.textContent, "1, 3, 5, 7차 물결");
  assert.equal(resetting.nodes.timeValue.textContent, "1.20초");
  assert.equal(resetting.nodes.speed.value, "1");
  assert.equal(resetting.nodes.playText.textContent, "재생");
  assert.equal(resetting.nodes.play.getAttribute("aria-pressed"), "false");
  assert.equal(resetting.nodes.status.textContent, "처음 상태로 되돌렸어요.");
  assertFourier(resetting, 1.2, 4);
  resetting.raf.step(100);
  assert.equal(resetting.nodes.timeValue.textContent, "1.20초");

  const reduced = boot("fourier-series", { reduced: true });
  assert.match(reduced.nodes.status.textContent, /동작 줄이기/);
  assert.equal(reduced.nodes.play.getAttribute("aria-pressed"), "false");
  reduced.click("play");
  reduced.raf.step(0);
  reduced.raf.step(100);
  assert.equal(reduced.nodes.timeValue.textContent, "1.30초", "explicit playback still works under reduced motion");
  reduced.click("play");
  reduced.raf.step(200);
});

test("both canvases redraw on scrub, resize, and color-scheme change through a 2D context", () => {
  for (const id of ["projectile-motion", "fourier-series"]) {
    const harness = boot(id, { canvas: true, canvasWidth: 900, canvasHeight: 300, dpr: 3, observer: true });
    const { nodes, pen } = harness;
    assert.equal(nodes.scene.hidden, false);
    assert.equal(nodes.noview.hidden, true);
    assert.deepEqual([nodes.scene.width, nodes.scene.height], [1800, 600], "pixel ratio is capped at 2");
    assert.ok(pen.calls.some(call => Array.isArray(call) && call[0] === "transform" && call[4] === 2));
    assert.ok(pen.calls.some(call => Array.isArray(call) && call[0] === "text" &&
      ["높이 (m)", "원 높이를 모두 더하면", "그 높이를 물결로 그리면"].includes(call[1])));
    assert.equal(harness.observers.length, 1);
    assert.equal(harness.observers[0].target, nodes.scene);
    assert.equal(harness.warnings.length, 0);
    assert.equal(harness.errors.length, 0);

    const before = pen.calls.length;
    if (id === "projectile-motion") {
      harness.set("angle", "15");
      harness.set("velocity", "10");
      harness.set("gravity", "12");
      harness.set("time", "0");
      harness.set("angle", "75");
      harness.set("velocity", "30");
      harness.set("gravity", "8");
      harness.set("time", "2.83");
    } else {
      harness.set("terms", "8");
      harness.set("time", "2");
      harness.set("terms", "1");
      harness.set("time", "3.9");
    }
    assert.ok(pen.calls.length > before + 50, "parameter and scrub changes repaint the canvas");

    const beforeResize = pen.calls.length;
    nodes.scene.clientWidth = 360;
    nodes.scene.clientHeight = 240;
    harness.observers[0].callback();
    assert.deepEqual([nodes.scene.width, nodes.scene.height], [720, 480]);
    assert.ok(pen.calls.length > beforeResize + 50);

    const beforeTheme = pen.calls.length;
    harness.holders.current = harness.palettes.dark;
    harness.schemeMedia.set(true);
    assert.ok(pen.calls.length > beforeTheme + 50, "dark color-scheme change repaints");
    assert.deepEqual([harness.warnings, harness.errors], [[], []]);
  }
});
