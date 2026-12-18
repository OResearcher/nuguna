const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(root, "easyread/web/js/study", f), "utf8");

function stub(extra) {
  const on = {};
  return Object.assign({
    on, attrs: {}, style: {}, classes: new Set(), innerHTML: "", textContent: "",
    addEventListener: (n, fn) => { on[n] = fn; }, setAttribute(k, v) { this.attrs[k] = v; },
  }, extra);
}
function element() {
  const parts = {};
  const el = stub({ className: "", dataset: {}, querySelectorAll: () => [] });
  el.classList = { add: (c) => el.classes.add(c) };
  el.querySelector = (sel) => parts[sel] || (parts[sel] = sel === "video" ? video() : sel === "iframe" ? stub({ contentWindow: frameWindow() }) : stub());
  return el;
}
function video() {
  return stub({
    paused: true, ended: false, currentTime: 0, duration: 4, playbackRate: 1, plays: 0, src: "",
    play() { this.paused = false; this.plays++; return Promise.resolve(); }, pause() { this.paused = true; },
  });
}
function frameWindow() { const got = []; return { got, postMessage: (m) => got.push(m) }; }

function load({ reduced = false } = {}) {
  const ctx = vm.createContext({});
  const listeners = {}, emitted = [], shown = [];
  ctx.window = ctx;
  ctx.addEventListener = (n, fn) => { listeners[n] = fn; };
  ctx.matchMedia = () => ({ matches: reduced });
  ctx.document = { createElement: element, documentElement: { dataset: { theme: "dark" } }, querySelectorAll: () => shown };
  ctx.PR = {
    esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    t: (s) => s,
    emit: (n, d) => emitted.push([n, d]),
    study: { media: (f) => "/media/" + f, rich: (s) => s, tex: (s) => s },
  };
  ["figures.js", "fig-video.js", "fig-diagram.js"].forEach((f) => vm.runInContext(read(f), ctx));
  return { F: ctx.PR.studyFigures, listeners, emitted, shown };
}

const MANIM = { kind: "manim", code: "x", alt: "설명", render: { state: "done", file: "all.mp4", sections: [{ file: "s1.mp4" }, { file: "s2.mp4" }, { file: "s3.mp4" }] } };
const loaded = (el) => { const v = el.querySelector("video"); if (v.onloadedmetadata) v.onloadedmetadata(); v.onloadedmetadata = null; return v; };

test("엔진 종류는 done 이 아니면 공통 틀: 상태와 만들기 단추", () => {
  const { F } = load();
  const opts = { problem: "p1", scene: "s1" };
  for (const kind of ["manim", "archify"]) {
    const none = F.draw({ kind }, opts);
    assert.equal(none.dataset.state, "none");
    assert.match(none.innerHTML, /data-st-render data-problem="p1" data-scene="s1">制作</);
    const busy = F.draw({ kind, render: { state: "queued" } }, opts);
    assert.match(busy.innerHTML, /制作中…/);
    assert.doesNotMatch(busy.innerHTML, /data-st-render/);
    const bad = F.draw({ kind, render: { state: "error", error: "<boom>\ntrace" } }, opts);
    assert.match(bad.innerHTML, /&lt;boom&gt;</);
    assert.doesNotMatch(bad.innerHTML, /trace/);
    assert.match(bad.innerHTML, /重新制作/);
    assert.equal(F.steps(bad), 0);
    assert.equal(F.reveal(bad, 1), 0);
  }
  assert.equal(F.draw({ kind: "nope" }, opts), null);
  assert.equal(F.html(MANIM), "");
});

test("새 종류를 표에 더하면 draw·steps·reveal 이 그것을 부른다", () => {
  const { F } = load();
  F.kinds.add("mine", { draw: () => ({ dataset: { kind: "mine" } }), steps: () => 7, reveal: (el, n) => n * 2 });
  const el = F.draw({ kind: "mine" });
  assert.equal(F.steps(el), 7);
  assert.equal(F.reveal(el, 3), 6);
});

test("동영상: 걸음마다 그 section, 앞으로 가면 재생하고 되돌아오면 끝 프레임", () => {
  const { F } = load();
  const el = F.draw(MANIM, {});
  const v = loaded(el);
  assert.equal(F.steps(el), 3);
  assert.equal(v.src, "/media/s1.mp4");
  assert.equal(v.plays, 0);
  F.reveal(el, 0);
  F.reveal(el, 1); loaded(el);
  assert.equal(v.plays, 1);
  F.reveal(el, 2); loaded(el);
  assert.equal(v.src, "/media/s2.mp4");
  assert.equal(v.plays, 2);
  F.reveal(el, 1); loaded(el);
  assert.equal(v.src, "/media/s1.mp4");
  assert.equal(v.currentTime, 4);
  assert.equal(v.plays, 2);
});

test("동영상: 뒤에서 들어오면 마지막 section 의 끝, 움직임 줄이기면 자동 재생 없음, section 이 없으면 전체 파일", () => {
  const { F } = load({ reduced: true });
  const back = F.draw(MANIM, {});
  F.reveal(back, 1e9);
  const v = loaded(back);
  assert.equal(v.src, "/media/s3.mp4");
  assert.equal(v.currentTime, 4);
  const el = F.draw(MANIM, {});
  F.reveal(el, 1); loaded(el);
  assert.equal(el.querySelector("video").plays, 0);
  const whole = F.draw({ kind: "manim", render: { state: "done", file: "all.mp4" } }, {});
  assert.equal(F.steps(whole), 1);
  assert.equal(whole.querySelector("video").src, "/media/all.mp4");
});

test("다이어그램: 그 iframe 에서 온 메시지만 받고, 걸음과 밝기를 보낸다", () => {
  const { F, listeners, emitted, shown } = load();
  const el = F.draw({ kind: "archify", render: { state: "done", file: "d.html" } }, {});
  shown.push(el);
  assert.match(el.innerHTML, /sandbox="allow-scripts" src="\/media\/d\.html"/);
  const frame = el.querySelector("iframe"), win = frame.contentWindow;
  F.reveal(el, 1e9);
  assert.equal(win.got.length, 0);
  listeners.message({ source: frameWindow(), data: { type: "nuguna-diagram", steps: 9, height: 500 } });
  assert.equal(F.steps(el), 0);
  assert.equal(emitted.length, 0);
  listeners.message({ source: win, data: { type: "nuguna-diagram", steps: 3, height: 500 } });
  assert.equal(F.steps(el), 3);
  assert.equal(frame.style.height, "500px");
  assert.deepEqual(JSON.parse(JSON.stringify(win.got)), [{ type: "nuguna-theme", dark: true }, { type: "nuguna-step", n: 3 }]);
  assert.equal(emitted[0][0], "study-fig");
  F.reveal(el, 1);
  assert.equal(win.got.at(-1).n, 1);
});
