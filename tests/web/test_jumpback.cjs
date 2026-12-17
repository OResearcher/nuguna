const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "../../easyread/web/js/reader/jumpback.js"), "utf8");

// A long paper with blocks at fixed positions and a browser-like session history.
function reader({ localFile = false } = {}) {
  const tops = { a: 1000, b: 9000, c: 17000, d: 25000 };
  const listeners = {}, elements = {}, jumps = [];
  const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e));
  const el = (tag, attrs = {}) => ({
    tag, ...attrs, children: [], hidden: false, setAttribute() {},
    append(...nodes) { this.children.push(...nodes); },
  });
  for (const id of Object.keys(tops)) {
    elements["b-" + id] = {
      id: "b-" + id, isConnected: true, classList: { add() {}, remove() {} }, offsetWidth: 0,
      getBoundingClientRect: () => ({ top: tops[id] - context.scrollY, bottom: tops[id] - context.scrollY + 100 }),
    };
  }
  const entries = [{ state: null, hash: "" }];
  let at = 0;
  const location = { get hash() { return entries[at].hash; }, href: "http://localhost/read/p" };
  const history = {
    get state() { return entries[at].state; },
    pushState(state) {
      if (localFile) throw new Error("SecurityError");
      const entry = { state, hash: location.hash };
      entries.splice(++at, Infinity, entry);
    },
    go(n) {
      if (!entries[at + n]) return;
      at += n;
      fire("popstate", { state: entries[at].state });
    },
    back() { this.go(-1); }, forward() { this.go(1); },
  };
  const PR = {
    blockById: {}, t: s => s, esc: s => s, icon: () => "", el, debounce: fn => fn,
    readingBlock: () => Object.keys(tops).reduce((best, id) =>
      Math.abs(tops[id] - context.scrollY) < Math.abs(tops[best] - context.scrollY) ? id : best),
    centerOn(target, instant, savedTop) { context.scrollY = tops[target.id.slice(2)] - (savedTop ?? 0); jumps.push(target.id); },
    jumpTo(domId, opts = {}) {
      if (!opts.noBack) PR.rememberSpot(elements[domId]);
      context.scrollY = tops[domId.slice(2)];
      if (!localFile) entries[at].hash = "#" + domId;
    },
  };
  const body = el("body");
  body.appendChild = node => body.children.push(node);
  const window = { PR, addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, scrollTo({ top }) { context.scrollY = top; } };
  const context = {
    window, history, location, innerHeight: 800, scrollY: tops.a, matchMedia: () => ({ matches: false }),
    document: { body, getElementById: id => elements[id] || null, addEventListener() {} },
  };
  vm.runInNewContext(source, context);
  const group = () => body.children[0];
  return {
    PR, history, jumps,
    get at() { return PR.readingBlock(); },
    get shown() { return !!group() && !group().hidden; },
    get steps() { return Number(/<em>(\d+)<\/em>/.exec(group().children[0].innerHTML)?.[1] || 1); },
    jump(id) { PR.jumpTo("b-" + id); },
    scrollTo(id) { context.scrollY = tops[id]; fire("scroll"); },
    click() { group().children[0].onclick(); },
  };
}

test("back and forward replay each jump in order", () => {
  const r = reader();
  r.jump("b"); r.jump("c");
  r.history.back(); assert.equal(r.at, "b");
  r.history.back(); assert.equal(r.at, "a");
  assert.equal(r.shown, false);
  r.history.forward(); assert.equal(r.at, "b");
  r.history.forward(); assert.equal(r.at, "c");
  assert.equal(r.steps, 2);
  r.history.go(-2); assert.equal(r.at, "a");
});

for (const localFile of [false, true]) {
  const where = localFile ? " in an offline export" : "";
  test("scrolling back by hand keeps the button for older return points" + where, () => {
    const r = reader({ localFile });
    r.jump("b"); r.jump("c");
    r.scrollTo("b");
    assert.equal(r.shown, true);
    assert.equal(r.steps, 1);
    r.click();
    assert.equal(r.at, "a");
    assert.equal(r.shown, false);
  });

  test("the button hides once every return point has been revisited, and a new jump brings it back" + where, () => {
    const r = reader({ localFile });
    r.jump("b"); r.jump("c");
    r.scrollTo("b"); r.scrollTo("a");
    assert.equal(r.shown, false);
    r.jump("d");
    assert.equal(r.shown, true);
    r.click();
    assert.equal(r.at, "a");
  });
}

test("the browser's back button stays in step after scrolling back by hand", () => {
  const r = reader();
  r.jump("b"); r.jump("c");
  r.scrollTo("b");
  r.history.back(); assert.equal(r.at, "b");
  assert.equal(r.shown, true);
  r.history.back(); assert.equal(r.at, "a");
  r.history.forward(); r.history.forward(); assert.equal(r.at, "c");
});

test("return points restored from another paper keep their forward target", () => {
  const r = reader();
  r.jump("b");
  const saved = JSON.parse(JSON.stringify(r.PR.snapshotJumpBack()));
  assert.equal(saved[0].targetId, "b-b");
  r.PR.restoreJumpBack(saved);
  r.history.back();
  assert.equal(r.at, "a");
});
