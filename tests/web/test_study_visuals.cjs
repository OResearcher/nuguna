const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(root, "easyread/web/js/study", f), "utf8");

function stub(extra) {
  const on = {};
  const self = Object.assign({
    on, attrs: {}, style: {}, classes: new Set(), dataset: {}, innerHTML: "", textContent: "", hidden: false,
    addEventListener: (n, fn) => { (on[n] = on[n] || []).push(fn); },
    setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    focus() {},
  }, extra);
  self.classList = { add: (c) => self.classes.add(c), remove: (c) => self.classes.delete(c) };
  self.fire = (n, e) => (on[n] || []).forEach((fn) => fn(e || {}));
  return self;
}
function element() {
  const parts = {};
  const part = (sel) => parts[sel] || (parts[sel] = sel === "video" ? video() : sel === "iframe" ? stub({ contentWindow: frameWindow() }) : stub());
  const marks = [0, 1, 2].map((i) => part('mark' + i));
  marks.forEach((m, i) => { m.dataset.v = "chapter"; m.dataset.i = String(i); });
  const fills = [0, 1, 2].map((i) => part("fill" + i));
  return stub({ className: "", querySelector: part, querySelectorAll: (sel) => (sel === ".st-film-track i" ? fills : sel === '[data-v="chapter"]' ? marks : []) });
}
function video() {
  return stub({
    paused: true, ended: false, currentTime: 0, duration: 30, playbackRate: 1, plays: 0, loads: 0,
    play() { this.paused = false; this.plays++; this.fire("play"); return Promise.resolve(); },
    pause() { this.paused = true; this.fire("pause"); },
    load() { this.loads++; this.currentTime = 0; this.ended = false; },
  });
}
function frameWindow() { const got = []; return { got, postMessage: (m) => got.push(m) }; }

function load({ reduced = false } = {}) {
  const ctx = vm.createContext({});
  const listeners = {}, emitted = [], shown = [];
  ctx.window = ctx;
  ctx.setTimeout = setTimeout; ctx.clearTimeout = clearTimeout;
  ctx.addEventListener = (n, fn) => { listeners[n] = fn; };
  ctx.matchMedia = () => ({ matches: reduced });
  ctx.document = { createElement: element, documentElement: { dataset: { theme: "dark" } }, querySelectorAll: () => shown };
  const data = { jobs: [] };
  ctx.getComputedStyle = () => ({ getPropertyValue: (k) => ({ "--st-a": " #ffb066", "--st-t": "#8ac0ff", "--st-rule": "#555" }[k] || "") });
  ctx.PR = {
    studyFigText: { mathCss: async () => ".katex{}" },
    esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    t: (s) => s,
    emit: (n, d) => emitted.push([n, d]),
    study: { media: (f) => "/media/" + f, rich: (s) => String(s).replace(/\$([^$]+)\$/g, "<math>$1</math>"), plain: (s) => String(s || ""), tex: (s) => s, data, jobStatus: () => "1 分" },
  };
  ["figures.js", "fig-video.js", "fig-diagram.js"].forEach((f) => vm.runInContext(read(f), ctx));
  return { F: ctx.PR.studyFigures, listeners, emitted, shown, data };
}

const MANIM = { kind: "manim", code: "x", alt: "설명", render: { state: "done", file: "all.mp4", poster: "p.jpg", dur: 30,
  sections: [{ name: "가", at: 0, dur: 10 }, { name: "나", at: 10, dur: 12 }, { name: "다", at: 22, dur: 8 }],
  cues: [{ at: 0, text: "첫 자막" }, { at: 10, text: "둘째 자막" }] } };
const OLD = { kind: "manim", code: "x", render: { state: "done", file: "old.mp4", sections: [{ name: "가", file: "s1.mp4", dur: 4 }, { name: "나", file: "s2.mp4", dur: 6 }, { name: "다", file: "s3.mp4", dur: 2 }] } };
const press = (el, data) => el.fire("click", { target: { closest: () => ({ dataset: data }) } });
function key(el, k, target) {
  const e = { key: k, target, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
  el.querySelector(".st-film").fire("keydown", e);
  return e;
}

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

test("동영상: 걸음은 하나. 들어올 때는 재생하지 않고, [다음]에 재생, 되돌리면 poster", () => {
  const { F } = load();
  const el = F.draw(MANIM, {});
  const v = el.querySelector("video");
  assert.match(el.innerHTML, /poster="\/media\/p\.jpg" src="\/media\/all\.mp4"/);
  assert.match(el.innerHTML, /3 章|\{n\} 章/);
  assert.equal(F.steps(el), 1);
  F.reveal(el, 0);
  assert.equal(v.plays, 0);
  assert.equal(F.reveal(el, 1), 1);
  assert.equal(v.plays, 1);
  F.reveal(el, 0);
  assert.equal(v.paused, true);
  assert.equal(v.loads, 1);
  const back = F.draw(MANIM, {});
  F.reveal(back, 1e9); F.reveal(back, 1);
  assert.equal(back.querySelector("video").plays, 0);
});

test("동영상: 직접 재생하면 걸음이 없어져 [다음]이 넘어가고, 장·자막·스페이스·←/→", () => {
  const { F, emitted } = load();
  const el = F.draw(MANIM, {});
  F.reveal(el, 0);
  const v = el.querySelector("video"), cue = el.querySelector(".st-film-cue p"), range = el.querySelector("input");
  assert.equal(cue.innerHTML, "");
  press(el, { v: "chapter", i: "1" });
  assert.equal(v.currentTime, 10);
  assert.equal(v.plays, 1);
  assert.equal(cue.innerHTML, "둘째 자막");
  assert.equal(el.querySelector("mark1").attrs["aria-current"], "true");
  assert.equal(el.querySelector("fill0").style.width, "100%");
  assert.equal(emitted[0][0], "study-fig");
  assert.equal(emitted[0][1].steps, 0);
  assert.equal(F.steps(el), 0);
  F.reveal(el, 0);
  assert.equal(v.paused, false);
  assert.equal(key(el, " ", v).stopped, true);
  assert.equal(v.paused, true);
  const right = key(el, "ArrowRight", range);
  assert.equal(right.stopped && right.prevented, true);
  assert.equal(v.currentTime, 15);
  assert.equal(key(el, "ArrowRight", v).stopped, false);
});

test("예전 동영상: at 은 dur 를 더해 구하고 자막 줄이 없다", () => {
  const { F } = load();
  const el = F.draw(OLD, {});
  assert.match(el.innerHTML, /src="\/media\/old\.mp4"/);
  assert.doesNotMatch(el.innerHTML, /st-film-cue|poster=/);
  const v = el.querySelector("video");
  press(el, { v: "chapter", i: "1" });
  assert.equal(v.currentTime, 4);
});

test("남은 문제: 시각이 있는 것만 단추로, 누르면 그 자리로", () => {
  const { F } = load();
  assert.doesNotMatch(F.draw({ ...MANIM, render: { ...MANIM.render, issues: [{ check: "tree", what: "x" }] } }, {}).innerHTML, /st-film-spots/);
  const el = F.draw({ ...MANIM, render: { ...MANIM.render, issues: [{ check: "layout", what: "비밀", at: 25 }, { check: "layout", what: "y", at: 12.5 }, { check: "layout", what: "z", at: 12.7 }, { check: "pace", what: "p", at: 40 }] } }, {});
  assert.match(el.innerHTML, /data-at="12\.7"[^>]*>0:12<\/button><button[^>]*data-at="25"[^>]*>0:25</);
  assert.doesNotMatch(el.innerHTML, /비밀/);
  press(el, { v: "spot", at: "25" });
  assert.equal(el.querySelector("video").currentTime, 25);
});

test("새로 만들기: 문제가 있을 때만, 확인 단추는 fresh 로 render", () => {
  const { F } = load();
  assert.doesNotMatch(F.draw(MANIM, {}).innerHTML, /data-fresh/);
  assert.match(F.draw(MANIM, { problem: "p1", scene: "concept/film" }).innerHTML, /data-st-render data-fresh data-problem="p1" data-scene="concept\/film"/);
});

test("만드는 중: 세 단계, 개념 영상은 다른 문제의 작업도 같은 것", () => {
  const { F, data } = load();
  data.jobs = [{ id: "j7", kind: "render", state: "running", stage: "code", key: "p9/concept/film", concept: "c1" }];
  const html = F.draw({ kind: "manim", render: { state: "running" } }, { problem: "p1", scene: "concept/film", concept: "c1" }).innerHTML;
  assert.match(html, /class="done"><span aria-hidden="true">✓ <\/span>写脚本/);
  assert.match(html, /aria-current="step">画场景/);
  assert.match(html, /data-clock="j7" data-bare/);
  assert.doesNotMatch(F.draw({ kind: "manim", render: { state: "queued" } }, { problem: "p1", scene: "s1" }).innerHTML, /data-clock|aria-current/);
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
  assert.deepEqual(JSON.parse(JSON.stringify(win.got)), [{ type: "nuguna-theme", dark: true, colors: { a: "#ffb066", t: "#8ac0ff", line: "#555" } }, { type: "nuguna-step", n: 3 }]);
  assert.equal(emitted[0][0], "study-fig");
  listeners.message({ source: win, data: { type: "nuguna-diagram", steps: 3, height: 500, fresh: true } });
  assert.deepEqual(win.got.slice(2).map((m) => m.type), ["nuguna-theme", "nuguna-step"]);
  assert.equal(emitted.length, 1);
  F.reveal(el, 1);
  assert.equal(win.got.at(-1).n, 1);
});

test("다이어그램 속 수식: 원문을 받아 KaTeX 로 그린 것과 글꼴을 한 번 보낸다", async () => {
  const { F, listeners, shown } = load();
  const el = F.draw({ kind: "archify", render: { state: "done", file: "d.html" } }, {});
  shown.push(el);
  const win = el.querySelector("iframe").contentWindow;
  const say = () => listeners.message({ source: win, data: { type: "nuguna-diagram", steps: 1, height: 300, math: ["최댓값 $M$", 7, "$" + "x".repeat(500) + "$"] } });
  say(); say();
  await new Promise((ok) => setTimeout(ok, 0));
  const sent = win.got.filter((m) => m.type === "nuguna-math");
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ type: "nuguna-math", css: ".katex{}", html: { "최댓값 $M$": "최댓값 <math>M</math>" } }]);
});
