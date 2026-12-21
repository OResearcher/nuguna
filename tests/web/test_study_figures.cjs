const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const source = fs.readFileSync(path.join(root, "easyread/web/js/study/figures.js"), "utf8");

/* 브라우저 없이 쓰는 아주 작은 DOM: step 조각만 찾아 준다 */
function node(step) {
  const cls = new Set(), attrs = { "data-step": String(step) };
  return { cls, getAttribute: (k) => (k in attrs ? attrs[k] : null), classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) } };
}
function element() {
  return {
    className: "", dataset: {}, attrs: {}, html: "", nodes: null,
    style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    get innerHTML() { return this.html; }, set innerHTML(v) { this.html = v; this.nodes = null; },
    querySelectorAll(sel) {
      if (sel !== "[data-step]") return [];
      if (!this.nodes) this.nodes = [...this.html.matchAll(/<[a-zA-Z]+[^>]*\sdata-step="(\d+)"/g)].map((m) => node(m[1]));
      return this.nodes;
    },
  };
}
function load(data, jobFor) {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  ctx.document = { createElement: element };
  ctx.PR = {
    esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    t: (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s),
    study: { pid: "doc 1", data: data || null, rich: (s) => "<r>" + s + "</r>", plain: (s) => String(s || "").replace(/[$]/g, ""), tex: (s) => "<k>" + s + "</k>" },
  };
  if (jobFor) ctx.PR.study.jobFor = jobFor;
  vm.runInContext(source, ctx);
  return ctx.PR.studyFigures;
}
const loadWithJob = () => ({ F: load(null, (kind, key) => (kind === "lesson" && key === "p1" ? { id: "j1" } : null)) });

const SAFE = '<svg viewBox="0 0 940 388"><g data-step="1"><path class="ln sa" d="M0 0L10 10"/></g><g data-step="2"><text class="h fb" x="4" y="9">R</text></g></svg>';
const GRAPH = {
  kind: "graph", alt: "그래프", x: { label: "시간", max: 16, ticks: [4, 8] }, y: { label: "전류", max: 0.5, ticks: [0.2] },
  items: [
    { type: "curve", points: [[0, 0], [8, 0.35]], role: "", label: "실제", at: [6, 0.3] },
    { type: "line", from: [0, 0], to: [4, 0.4], role: "a", dash: true, label: "오르막", at: [1, 0.2], step: 1 },
    { type: "point", at: [4, 0.4], role: "t", label: "여기", step: 2 },
    { type: "note", at: [5, 0.1], text: "메모", role: "b" },
  ],
};

test("다섯 가지 그림이 모두 요소를 만든다", () => {
  const F = load();
  const kinds = {
    svg: [{ kind: "svg", svg: SAFE, alt: "회로" }, "<svg"],
    graph: [GRAPH, "<svg"],
    table: [{ kind: "table", head: null, rows: [["① a", "1", "x"], ["② b", "2", "y"]], right: 1 }, '<tr class="right">'],
    lines: [{ kind: "lines", lines: [{ tex: "a=b", note: "n" }] }, "st-lines"],
    road: [{ kind: "road" }, "st-road"],
  };
  for (const [kind, [fig, mark]] of Object.entries(kinds)) {
    const el = F.draw(fig, { steps: [{ name: "값 읽기", plan: "읽어요", need: "m", full: "x", scene: "read" }], goal: "② 4" });
    assert.ok(el, kind);
    assert.equal(el.dataset.kind, kind);
    assert.ok(el.innerHTML.includes(mark), kind + ": " + el.innerHTML.slice(0, 80));
  }
  assert.equal(F.draw({ kind: "nope" }), null);
  assert.equal(F.draw(null), null);
  assert.equal(F.draw({ kind: "svg", svg: "<p>not svg</p>" }), null);
});

test("road: 걸음 하나에 점 하나, 끝에는 정답, full 이면 식", () => {
  const F = load();
  const steps = [{ name: "A", plan: "p1", need: "n1", full: "f1", scene: "read" }, { name: "B", plan: "p2", need: "", full: "f2", scene: "concept" }];
  const plain = F.html({ kind: "road" }, { steps, goal: "② 4" });
  assert.equal((plain.match(/class="no"/g) || []).length, 2);
  assert.ok(plain.includes("p1") && plain.includes("② 4") && plain.includes('data-st-scene="concept"'));
  const full = F.html({ kind: "road", full: true }, { steps, goal: "② 4" });
  assert.ok(full.includes("f1") && full.includes("f2") && !full.includes("p1"));
});

test("svg 에서 script, on*, foreignObject, href 가 지워진다", () => {
  const F = load();
  const dirty = '<svg viewBox="0 0 10 10" onload="x()" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
    '<script>alert(1)</script><foreignObject><div onclick="x()">hi</div></foreignObject>' +
    '<a href="javascript:alert(1)"><path class="ln" d="M0 0L5 5" onclick="x()" xlink:href="http://e.x/a"/></a>' +
    '<image href="http://e.x/i.png"/><use href="#a"/><style>@import url(http://e.x/c.css)</style><g data-step="1"><circle class="pa" cx="1" cy="1" r="1" style="fill:red"/></g>' +
    '<text fill="url(http://e.x/p)">t</text></svg>';
  const out = F.cleanSvg(dirty);
  for (const bad of ["script", "foreignObject", "onload", "onclick", "href", "javascript", "<image", "<use", "<style", "@import", "http://e.x", "style="]) {
    assert.ok(!out.toLowerCase().includes(bad.toLowerCase()), bad + " 가 남았다: " + out);
  }
  assert.ok(out.startsWith("<svg"));
  assert.ok(out.includes('viewBox="0 0 10 10"') && out.includes('class="ln"') && out.includes('data-step="1"') && out.includes("<circle"));
  assert.equal(F.draw({ kind: "svg", svg: dirty }).innerHTML, out);
});

test("graph: 원점은 왼쪽 아래, 값이 크면 위와 오른쪽", () => {
  const F = load();
  const { X, Y } = F.plot(GRAPH);
  assert.equal(X(0), 84);
  assert.equal(Y(0), 364);
  assert.ok(Y(0.5) < Y(0.2) && Y(0.2) < Y(0), "y 는 위로 갈수록 화면 좌표가 작아진다");
  assert.ok(X(16) > X(8) && X(8) > X(0));
  assert.equal(Y(0.5), 364 - 312);
  const html = F.html(GRAPH);
  const cx = +(X(4)).toFixed(1), cy = +(Y(0.4)).toFixed(1);
  assert.ok(html.includes('cx="' + cx + '"') && html.includes('cy="' + cy + '"'), "점이 계산한 자리에 찍힌다");
  assert.ok(html.includes("ln dash sa"));
  assert.ok(html.includes('class="pt"') && html.includes("ft") && html.includes("fb"), "role 색 class");
});

test("graph: 0 보다 작은 값이나 축보다 큰 값도 판 안에 그리고, 같은 색의 둘째 곡선은 점선", () => {
  const F = load();
  const wave = (d) => [0, 1, 2, 3, 4].map((x) => [x, [0, 1, 0, -1.3, 0][x] * d]);
  const g = { kind: "graph", x: { max: 4, ticks: [0, 4] }, y: { max: 1.2, ticks: [0, 1] },
    items: [{ type: "curve", points: wave(1), label: "전압", at: [1, 1.1] }, { type: "curve", points: wave(2) }, { type: "note", at: [-1, -2.8], text: "반대쪽" }] };
  const { X, Y } = F.plot(g), html = F.html(g);
  for (const [x, y] of [...wave(1), ...wave(2), [-1, -2.8]]) assert.ok(X(x) >= 84 && X(x) <= 904 && Y(y) >= 52 && Y(y) <= 364, x + "," + y);
  assert.ok(Y(0) < 364 && X(0) > 84, "0 의 자리가 안으로 들어온다");
  assert.ok(Math.abs(+/M84 ([\d.]+)H916/.exec(html)[1] - Y(0)) < 0.1, "가로축은 0 의 높이에");
  assert.equal((html.match(/>0</g) || []).length, 2);
  assert.equal((html.match(/class="ln"/g) || []).length, 1);
  assert.equal((html.match(/class="ln dash"/g) || []).length, 1);
});

test("graph: 오른쪽 끝 점의 이름표가 viewBox 밖으로 나가지 않는다", () => {
  const F = load();
  const g = { kind: "graph", x: { max: 10, ticks: [] }, y: { max: 10, ticks: [] }, items: [{ type: "point", at: [10, 5], label: "40" }] };
  const { X, W } = F.plot(g);
  assert.ok(+/<text[^>]*x="([\d.]+)"[^>]*>40</.exec(F.html(g))[1] + 40 <= W, "x=max 점의 이름표(약 40 단위 폭)가 W 안에 든다");
  assert.ok(X(10) + 14 + 40 <= W);
  assert.ok(F.draw(g).style.aspectRatio === W + " / 420");
});

test("wait: 그리는 중이면 알림과 막대, 멈췄으면 이어서 그리는 단추", () => {
  const F = load();
  assert.ok(F.draw({ kind: "wait" }, { problem: "p1" }).innerHTML.includes("data-st-redraw"));
  const { F: G } = loadWithJob();
  const el = G.draw({ kind: "wait" }, { problem: "p1" }), html = el.innerHTML;
  assert.ok(html.includes('role="status"') && html.includes("正在画图…") && !html.includes("data-st-redraw"));
  assert.equal(G.steps(el), 0);
});

test("svg: viewBox 비율이 그림 상자의 aspectRatio 가 된다", () => {
  const F = load();
  const el = F.draw({ kind: "svg", svg: SAFE });
  assert.equal(el.style.aspectRatio, "940 / 388");
  assert.ok(el.className.includes("st-fit"));
  const none = F.draw({ kind: "svg", svg: "<svg><g/></svg>" });
  assert.equal(none.style.aspectRatio, undefined, "viewBox 가 없으면 고정 높이로 둔다");
  assert.ok(!none.className.includes("st-fit"));
  assert.equal(F.draw({ kind: "svg", svg: '<svg viewBox="0 0 0 5"><g/></svg>' }).style.aspectRatio, undefined);
});

test("step 이 있는 조각은 reveal(el, n)으로 n번째까지만 보인다", () => {
  const F = load();
  const el = F.draw(GRAPH);
  assert.equal(F.steps(el), 2);
  assert.equal(F.reveal(el, 0), 2);
  assert.deepEqual(el.querySelectorAll("[data-step]").map((g) => g.classList.contains("st-off")), [true, true]);
  F.reveal(el, 1);
  assert.deepEqual(el.querySelectorAll("[data-step]").map((g) => g.classList.contains("st-off")), [false, true]);
  F.reveal(el, 2);
  assert.deepEqual(el.querySelectorAll("[data-step]").map((g) => g.classList.contains("st-off")), [false, false]);
  const svg = F.draw({ kind: "svg", svg: SAFE });
  assert.equal(F.steps(svg), 2);
});

test("clip: 문제 상자만 잘라 내고 상자가 둘이면 위아래로 잇는다", () => {
  const F = load({ pages: [{ n: 1, w: 1000, h: 1400, img: "pages/p1.webp" }] });
  const one = F.clip({ page: 1, boxes: [[0.1, 0.1, 0.6, 0.3]] });
  assert.ok(one.includes("/p/doc%201/pages/p1.webp?w=1400"));
  // 상자를 좌우 0.012, 위 0.01, 아래 0.004 넓혀 자른다: [0.088, 0.09, 0.612, 0.304]
  assert.ok(one.includes("aspect-ratio:1.7490"), one);
  assert.ok(one.includes("width:190.840%") && one.includes("left:-16.794%") && one.includes("top:-42.056%"));
  const two = F.clip({ page: 1, boxes: [[0.1, 0.1, 0.6, 0.3], [0.1, 0.5, 0.6, 0.7]] });
  assert.equal((two.match(/class="st-cut"/g) || []).length, 2);
  assert.ok(two.includes("--r:0.8745"), two);
  assert.equal(F.clip({ page: 9, boxes: [[0, 0, 1, 1]] }), "");
});
