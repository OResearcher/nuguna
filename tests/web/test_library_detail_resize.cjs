const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const code = readFileSync(path.join(__dirname, "../../easyread/web/js/library/detail-resize.js"), "utf8");
const key = "nuguna-library-detail-width";

function setup({ width = 1440, left = 248, stored } = {}) {
  const writes = [];
  const styles = new Map(), params = new Map(), classes = new Set(), listeners = new Map();
  const windows = {};
  let captured = null, observed, closeFocused = false;
  const doc = { activeElement: null };
  const close = { focus() { closeFocused = true; } };
  const shell = {
    clientWidth: width,
    classList: { add: value => classes.add(value), remove: value => classes.delete(value) },
    style: { setProperty: (k, v) => styles.set(k, v), getPropertyValue: k => styles.get(k) }
  };
  const main = { offsetLeft: left }, rail = {};
  const grip = {
    setAttribute: (k, v) => params.set(k, v),
    addEventListener: (k, v) => listeners.set(k, v),
    focus() { doc.activeElement = grip; },
    setPointerCapture(id) { captured = id; },
    hasPointerCapture(id) { return captured === id; },
    releasePointerCapture() { captured = null; }
  };
  const nodes = { ".lib": shell, ".main": main, ".ng-library-rail": rail, "#libraryDetailGrip": grip, "#detail .detail-close": close };
  vm.runInNewContext(code, {
    window: { PR: { $: id => nodes[id], ls: { get: (name, fallback) => name === key && stored !== undefined ? stored : fallback, set: (name, v) => writes.push([name, v]) } } },
    document: doc,
    matchMedia(query) {
      const media = query.includes("min-width") ? "wide" : "compact";
      return windows[media] = { matches: media === "wide" ? width >= 1101 : width <= 640, addEventListener(type, fn) { this.change = fn; } };
    },
    ResizeObserver: class { constructor(fn) { observed = fn; } observe() {} }
  });
  function moveTo(w, offset) {
    shell.clientWidth = w; main.offsetLeft = offset;
    for (const [which, match] of [["wide", w >= 1101], ["compact", w <= 640]]) {
      if (windows[which].matches !== match) { windows[which].matches = match; windows[which].change(); }
    }
    observed();
  }
  function fire(name, data = {}) {
    const e = { button: 0, pointerId: 1, clientX: 1084, prevented: false, preventDefault() { this.prevented = true; }, ...data };
    listeners.get(name)(e);
    return e.prevented;
  }
  return { width: () => styles.get("--detail-w"), aria: name => params.get(name), fire, moveTo, writes, classes, closeFocused: () => closeFocused };
}

test("leftward drag expands the inspector and stores its width only at release", () => {
  const a = setup();
  assert.equal(a.width(), "356px");
  assert.equal(a.fire("pointerdown"), true);
  a.fire("pointermove", { pointerId: 8, clientX: 800 });
  assert.equal(a.width(), "356px");
  a.fire("pointermove", { clientX: 900 });
  assert.equal(a.width(), "540px");
  assert.equal(a.aria("aria-valuenow"), "540");
  assert.deepEqual(a.writes, []);
  a.fire("pointerup", { clientX: 900 });
  assert.deepEqual(a.writes, [[key, 540]]);
  assert.equal(a.classes.has("ng-detail-resizing"), false);
  assert.equal(setup({ stored: 540 }).width(), "540px");
});

test("keyboard direction, limits and reset follow the window splitter", () => {
  const a = setup();
  assert.equal(a.fire("keydown", { key: "ArrowLeft" }), true);
  assert.equal(a.width(), "372px");
  a.fire("keydown", { key: "ArrowRight", shiftKey: true });
  assert.equal(a.width(), "324px");
  a.fire("keydown", { key: "Home" });
  assert.equal(a.width(), "320px");
  a.fire("keydown", { key: "End" });
  assert.equal(a.width(), "680px");
  a.fire("keydown", { key: "Enter" });
  assert.equal(a.width(), "356px");
  assert.deepEqual(a.writes.at(-1), [key, 356]);
  assert.equal(a.fire("keydown", { key: "ArrowLeft", ctrlKey: true }), false);
});

test("smaller windows and a larger left rail clamp without forgetting the preference", () => {
  const a = setup({ stored: 660 });
  a.moveTo(1105, 418);
  assert.equal(a.aria("aria-valuemax"), "327");
  assert.equal(a.width(), "327px");
  a.moveTo(720, 0);
  assert.equal(a.width(), "648px");
  a.moveTo(1440, 248);
  assert.equal(a.width(), "660px");
  assert.deepEqual(a.writes, []);
});

test("cancel, capture loss and entering phone layout restore rather than save a partial drag", () => {
  const a = setup({ stored: 430 });
  for (const reason of ["pointercancel", "lostpointercapture"]) {
    a.fire("pointerdown");
    a.fire("pointermove", { clientX: 950 });
    a.fire(reason);
    assert.equal(a.width(), "430px");
  }
  a.fire("pointerdown");
  a.fire("pointermove", { clientX: 908 });
  a.moveTo(390, 0);
  assert.equal(a.closeFocused(), true);
  assert.equal(a.fire("pointerdown"), false);
  a.moveTo(1440, 248);
  assert.equal(a.width(), "430px");
  assert.deepEqual(a.writes, []);
  a.fire("dblclick");
  assert.deepEqual(a.writes, [[key, 356]]);
});
