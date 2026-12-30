/* 해설 속 실험（board-artifact.js）: 보는 것만으로는 아무것도 돌지 않고, 누를 때 한 번만 데스크톱에 넘긴다 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const read = (p) => fs.readFileSync(path.resolve(__dirname, "../..", p), "utf8");
const ID = "a".repeat(64);
const item = (more) => ({ id: ID, kind: "artifact", version: 1, title: "회전 자기장", description: "B상과 C상을 바꾸면 반대로 돌아요.",
  files: { "main.js": "globalThis.ran = true" }, libraries: [], image: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD", ...more });

/* innerHTML 로 글을 넣으면 바로 드러나는 작은 DOM */
function makeDom() {
  class El {
    constructor(tag) { this.localName = tag; this.attrs = {}; this.children = []; this.parentNode = null; this.on = {}; this.dataset = {}; this.text = ""; this.style = { setProperty() {} };
      const names = () => (this.attrs.class || "").split(/\s+/).filter(Boolean);
      this.classList = { add: (...c) => { this.attrs.class = [...new Set(names().concat(c))].join(" "); }, remove: (c) => { this.attrs.class = names().filter((x) => x !== c).join(" "); }, contains: (c) => names().includes(c) }; }
    get className() { return this.attrs.class || ""; } set className(v) { this.attrs.class = v; }
    get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = v; }
    get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join("") : this.text; }
    set textContent(v) { this.children = []; this.text = String(v); }
    set innerHTML(v) { if (!/^(\s*|<svg viewBox[\s\S]*)$/.test(v)) this.raw = v; this.children = []; this.text = v; }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
    append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
    insertBefore(n) { this.append(n); }
    replaceWith(n) { const all = this.parentNode.children; n.parentNode = this.parentNode; all[all.indexOf(this)] = n; }
    remove() {} querySelector() { return null; } querySelectorAll() { return []; }
    addEventListener(k, f) { (this.on[k] ||= []).push(f); }
    fire(k) { (this.on[k] || []).forEach((f) => f({ type: k })); }
  }
  return { hidden: false, createElement: (tag) => new El(tag), createElementNS: (_, tag) => new El(tag), addEventListener() {}, removeEventListener() {} };
}
const walk = (n) => n.children.flatMap((c) => [c, ...walk(c)]);
const tag = (n, name) => walk(n).filter((c) => c.localName === name);
const status = (n) => walk(n).find((c) => c.attrs.role === "status");
const flush = () => new Promise((ok) => setImmediate(ok));
const t = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);

function load(studyTools, files = []) {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance, document: makeDom(), cancelAnimationFrame() {}, requestAnimationFrame: () => 0, PR: { t } });
  ctx.window = ctx.self = ctx.globalThis = ctx;
  if (studyTools) ctx.easyreadDesktop = { studyTools };
  for (const file of [...files, "js/study/board-artifact.js"]) vm.runInContext(read("easyread/web/" + file), ctx);
  const show = (data, opts) => { const host = ctx.document.createElement("div"); return { host, card: ctx.StudyBoardArtifact.mount(host, data, t, opts) }; };
  return { ctx, show };
}

test("보기만 해서는 실험을 열지 않고, 대표 화면과 설명을 글로만 그린다", async () => {
  const calls = [], { ctx, show } = load(async (x) => { calls.push(x); return { ok: true }; });
  const evil = '<img src=x onerror="boom()">', { host } = show(item({ title: evil, description: evil }));
  await flush();
  assert.equal(calls.length, 0);
  assert.equal(ctx.ran, undefined);
  assert.equal(tag(host, "h2")[0].textContent, evil);
  assert.equal(tag(host, "figcaption")[0].textContent, evil);
  const [img] = tag(host, "img");
  assert.equal(img.src, "data:image/jpeg;base64," + item().image);
  assert.equal(img.alt, "实验画面：" + evil);
  assert.ok(!walk(host).some((n) => n.raw || ["iframe", "script"].includes(n.localName)));
  const source = read("easyread/web/js/study/board-artifact.js");
  for (const word of ["innerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function", "srcdoc", "iframe"]) assert.ok(!source.includes(word), word);
});

test("누르면 계약대로 한 번만 부르고, 여는 동안 다시 그려도 창을 또 열지 않는다", async () => {
  const calls = []; let done;
  const { show } = load((x) => { calls.push(x); return new Promise((ok) => { done = ok; }); });
  const data = item(), a = show(data).host, [button] = tag(a, "button");
  assert.equal(button.type, "button");
  assert.equal(button.attrs["aria-describedby"], tag(a, "h2")[0].id);
  button.fire("click"); button.fire("click"); await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, "openArtifact");
  assert.equal(calls[0].artifact, data);
  assert.equal(button.attrs["aria-disabled"], "true");
  assert.equal(button.attrs["aria-busy"], "true");
  assert.equal(button.disabled, undefined, "포커스를 잃지 않는다");
  assert.equal(button.textContent, "正在打开实验…");
  const b = show(data).host, [again] = tag(b, "button");
  assert.equal(again.attrs["aria-disabled"], "true");
  again.fire("click"); await flush();
  assert.equal(calls.length, 1);
  done({ ok: true }); await flush();
  for (const [host, el] of [[a, button], [b, again]]) {
    assert.equal(el.attrs["aria-disabled"], undefined);
    assert.equal(el.textContent, "打开实验");
    assert.equal(status(host).textContent, "实验已在新窗口打开。");
  }
  button.fire("click"); await flush();
  assert.equal(calls.length, 2, "닫은 뒤 다시 열 수 있다");
});

test("실패하면 까닭을 읽어 주고 다시 누를 수 있다. IPC 의 오류 글은 보이지 않는다", async () => {
  const answers = [async () => ({ ok: false, text: "<b>실행이\n꺼져 있어요</b>" }), async () => { throw new Error("Error invoking remote method"); }, async () => null,
    async () => ({ ok: false, text: "x".repeat(5000) }), async () => ({ ok: false, text: "Language disabled" }),
    async () => ({ ok: false, text: "Program capacity reached. Try again later." }), async () => ({ ok: true })];
  const { show } = load(() => answers.shift()()), { host } = show(item()), [button] = tag(host, "button"), said = [];
  while (answers.length) { button.fire("click"); await flush(); said.push(status(host).textContent); assert.equal(button.attrs["aria-disabled"], undefined);
    assert.equal(status(host).attrs.class, answers.length ? "br-issue ba-error" : "br-sr"); }
  assert.deepEqual(said.slice(0, 4), Array(4).fill("没能打开实验。请重试或让 AI 检查实验。"));
  assert.equal(said[4], "打开实验需要在代码权限中允许 JavaScript。");
  assert.equal(said[5], "请先关闭一个实验窗口，再试一次。");
  assert.equal(said[6], "实验已在新窗口打开。");
});

test("데스크톱이 아니면 단추 없이 그림과 설명, 여는 곳만 알린다", () => {
  const { host } = load().show(item());
  assert.equal(tag(host, "button").length, 0);
  assert.equal(tag(host, "img").length, 1);
  assert.match(host.textContent, /B상과 C상.*可以在桌面应用中打开这个实验。/s);
});

test("손상된 실험은 열 수 없고, 깨진 그림은 설명을 남긴다", () => {
  const { show } = load(async () => ({ ok: true }));
  for (const bad of [null, item({ version: 2 }), item({ title: " " }), item({ description: 1 }), item({ files: null }), item({ libraries: null }), item({ image: "" }),
    item({ image: "iVBORw0KGgoA" }), item({ image: '/9j/" onerror="x' }), item({ image: "/9j/" + "A".repeat(131072) })]) {
    const said = [], { host, card } = show(bad, { report: (m) => said.push(m) });
    assert.equal(card, null);
    assert.equal(tag(host, "button").length + tag(host, "img").length, 0);
    assert.equal(host.textContent, "无法显示这个实验。");
    assert.equal(said.length, 1);
  }
  const said = [], { host } = show(item(), { report: (m) => said.push(m) });
  tag(host, "img")[0].fire("error");
  assert.equal(tag(host, "img").length, 0);
  assert.match(host.textContent, /无法显示实验画面。B상과 C상/);
  assert.equal(said.length, 1);
});

test("원고의 result 줄에서 읽히고, 배우기에서는 열리지만 숨은 보드 검사에서는 눌러도 열리지 않는다", async () => {
  const calls = [], { ctx } = load(async (x) => { calls.push(x); return { ok: true }; },
    ["vendor/study-plot.js", ...["symbols", "pieces", "dependencies", "doc"].map((n) => `js/study/board-${n}.js`)]);
  ctx.StudyBoardClock = { create: () => ({ has: () => false, stop() {}, start() {}, destroy() {} }) };
  ctx.StudyPicture = {};
  vm.runInContext(read("easyread/web/js/study/board.js"), ctx);
  const doc = ctx.StudyBoard.parse(`title 제목\n\n=== a 첫 단계\nrow\n  result ${ID}`, { [ID]: item() });
  assert.equal(doc.errors.length, 0, JSON.stringify(doc.errors));
  assert.deepEqual([...doc.steps[0].resultIds], [ID]);
  for (const quiet of [true, false]) {
    const host = ctx.document.createElement("div"), board = ctx.StudyBoard.mount(host, doc.steps[0], { quiet });
    assert.deepEqual(Array.from(await board.problems(), (p) => p.message), []);
    assert.equal(tag(host, "img").length, 1);
    const [button] = tag(host, "button").filter((b) => b.attrs.class === "ba-open");
    button.fire("click"); await flush();
    assert.equal(calls.length, quiet ? 0 : 1);
  }
  const broken = ctx.StudyBoard.parse(`title 제목\n\n=== a 첫 단계\nresult ${ID}`, { [ID]: item({ image: "" }) });
  const found = await ctx.StudyBoard.mount(ctx.document.createElement("div"), broken.steps[0], { quiet: true }).problems();
  assert.equal(found[0].line, 4);
});

test("제작 기록은 작업 공간에서 한 일을 이름으로 적는다", () => {
  const ctx = vm.createContext({ PR: { t, on() {} } });
  ctx.window = ctx;
  vm.runInContext(read("easyread/web/js/study/record.js"), ctx);
  const label = (action) => ctx.PR.studyRecord.doing({ do: "workspace", action }, []).text;
  const actions = ["list", "read", "write", "remove", "reset", "load", "packages", "preview", "publish"], names = actions.map(label);
  assert.equal(new Set(names).size, actions.length);
  assert.ok(!names.includes(label("other")));
  assert.equal(label("preview"), "预览实验");
  assert.equal(label(undefined), "使用工作区");
});

test("배우기와 숨은 검사 화면이 같은 파일을 board.js 보다 먼저 싣는다", () => {
  for (const page of ["reader.html", "board-room.html"]) {
    const html = read("easyread/web/" + page), at = (name) => html.indexOf(name);
    assert.ok(at("board-artifact.css") > at("board-result.css") && at("board-result.css") > 0, page);
    assert.ok(at("board-artifact.js") > 0 && at("board-artifact.js") < at("study/board.js"), page);
  }
});

test("단추·글의 명암비는 밝은 화면과 어두운 화면에서 4.5 이상, 움직임 줄이기와 강제 색을 따른다", () => {
  const css = read("easyread/web/css/nuguna-foundation.css"), study = read("easyread/web/css/study-tokens.css");
  const block = (text, dark) => (dark ? /:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/ : /:root \{([\s\S]*?)\n\}/).exec(text)[1];
  const rgb = (hex) => (hex.length === 4 ? [...hex.slice(1)].map((c) => c + c) : hex.slice(1).match(/../g)).map((c) => parseInt(c, 16));
  const light = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const dark of [false, true]) {
    const token = (name) => rgb(new RegExp("--" + name + ":\\s*(#[0-9a-fA-F]{3,6})\\b").exec(block(name.startsWith("st-") ? study : css, dark))[1]);
    const text = token("ng-text"), paper = token("ng-panel"), inset = text.map((v, i) => v * (dark ? 0.06 : 0.04) + paper[i] * (dark ? 0.94 : 0.96));
    const pairs = { button: [token("ng-accent"), token("ng-accent-soft")], hover: [token("ng-on-accent"), token("ng-accent")], busy: [token("ng-muted"), inset],
      caption: [text, paper], hint: [token("ng-muted"), paper], error: [token("st-warn"), token("st-warn-bg")] };
    for (const [name, [a, b]] of Object.entries(pairs)) { const r = ratio(a, b); console.log((dark ? "dark " : "light ") + name + " " + r.toFixed(2)); assert.ok(r >= 4.5, name + " " + r); }
    assert.ok(ratio(token("ng-focus"), paper) >= 3);
  }
  const own = read("easyread/web/css/board-artifact.css");
  assert.match(own, /prefers-reduced-motion: reduce/);
  assert.match(own, /forced-colors: active/);
  assert.doesNotMatch(own, /url\(/);
});
