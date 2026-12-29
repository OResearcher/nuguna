const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const SVG_NS = "http://www.w3.org/2000/svg";

function makeDom() {
  const elements = [];
  function createElement(tag, ns) {
    const attrs = new Map();
    const children = [];
    let textValue = "";
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      localName: String(tag).toLowerCase(),
      namespaceURI: ns || "http://www.w3.org/1999/xhtml",
      parentNode: null,
      childNodes: children,
      children,
      _attrs: attrs,
      get textContent() {
        if (children.length) return children.map((child) => child.textContent).join("");
        return textValue;
      },
      set textContent(value) {
        children.length = 0;
        textValue = value == null ? "" : String(value);
      },
      get innerHTML() {
        throw new Error("innerHTML must not be read");
      },
      set innerHTML(_) {
        throw new Error("innerHTML must not be used");
      },
      setAttribute(name, value) {
        attrs.set(String(name), String(value));
      },
      getAttribute(name) {
        return attrs.has(String(name)) ? attrs.get(String(name)) : null;
      },
      hasAttribute(name) {
        return attrs.has(String(name));
      },
      appendChild(child) {
        if (child.parentNode) {
          const siblings = child.parentNode.childNodes;
          const index = siblings.indexOf(child);
          if (index >= 0) siblings.splice(index, 1);
        }
        child.parentNode = node;
        children.push(child);
        return child;
      },
      removeChild(child) {
        const index = children.indexOf(child);
        if (index >= 0) {
          children.splice(index, 1);
          child.parentNode = null;
        }
        return child;
      },
      append(...items) {
        for (const item of items) if (item && typeof item === "object") node.appendChild(item);
      },
    };
    elements.push(node);
    return node;
  }
  return {
    elements,
    document: {
      createElement: (tag) => createElement(tag),
      createElementNS: (ns, tag) => createElement(tag, ns),
    },
  };
}

function walk(node, out = []) {
  for (const child of node.childNodes || []) {
    if (child.nodeType === 1) {
      out.push(child);
      walk(child, out);
    }
  }
  return out;
}
const all = (node, tag) => walk(node).filter((child) => child.localName === tag);
function one(node, tag) {
  const found = all(node, tag);
  assert.equal(found.length, 1, "expected one <" + tag + ">, found " + found.length);
  return found[0];
}
const classes = (node) => (node.getAttribute("class") || "").split(/\s+/).filter(Boolean);
const byClass = (node, cls) => walk(node).filter((child) => classes(child).includes(cls));
const textOf = (node) => node.textContent;

function loadModule() {
  const dom = makeDom();
  const context = vm.createContext({ document: dom.document });
  context.window = context;
  context.self = context;
  context.globalThis = context;
  vm.runInContext(read("easyread/web/js/study/board-result.js"), context);
  assert.equal(typeof context.StudyBoardResult.mount, "function");
  const host = dom.document.createElement("div");
  return { dom, api: context.StudyBoardResult, host };
}
function mounted(artifact, t) {
  const loaded = loadModule();
  const returned = loaded.api.mount(loaded.host, artifact, t || ((key) => key));
  return Object.assign(loaded, { returned });
}

test("table renders an accessible caption, column headers, and every value as native DOM text", () => {
  const { host, returned } = mounted({
    id: "t1",
    kind: "table",
    title: "Measured values",
    columns: ["step", "value", "note"],
    rows: [
      ["one", 1.25, "first"],
      ["two", 2, "<b>literal</b>"],
    ],
  });
  const section = one(host, "section");
  assert.equal(section, returned);
  assert.equal(section.getAttribute("class"), "br");
  assert.equal(section.getAttribute("data-kind"), "table");
  assert.equal(section.getAttribute("data-result-id"), "t1");
  assert.equal(textOf(one(host, "h2")), "Measured values");

  const table = one(host, "table");
  assert.equal(textOf(one(table, "caption")), "Measured values");
  const headers = all(table, "th");
  assert.deepEqual(headers.map(textOf), ["step", "value", "note"]);
  assert.ok(headers.every((header) => header.getAttribute("scope") === "col"));
  assert.ok(classes(headers[1]).includes("is-num"));
  assert.ok(!classes(headers[0]).includes("is-num"));

  const trs = all(one(table, "tbody"), "tr");
  assert.equal(trs.length, 2);
  assert.deepEqual(all(trs[0], "td").map(textOf), ["one", "1.25", "first"]);
  assert.deepEqual(all(trs[1], "td").map(textOf), ["two", "2", "<b>literal</b>"]);

  const scroll = byClass(host, "br-scroll")[0];
  assert.ok(scroll);
  assert.equal(scroll.getAttribute("role"), "region");
  assert.equal(scroll.getAttribute("tabindex"), "0");
  assert.equal(scroll.getAttribute("aria-label"), "Measured values");
});

test("artifact strings never become executable markup or attributes", () => {
  const source = read("easyread/web/js/study/board-result.js");
  for (const forbidden of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function"]) {
    assert.ok(!source.includes(forbidden), "renderer source must not use " + forbidden);
  }
  const payload = '<img src=x onerror="boom()"><script>boom()</script>';
  const { host, dom } = mounted({
    id: '"><svg onload=boom()>',
    kind: "table",
    title: payload,
    columns: [payload, "safe", '<a href="javascript:boom()">x</a>'],
    rows: [
      [payload, "1", "$&"],
      [null, undefined, 0],
    ],
  });
  assert.equal(textOf(one(host, "h2")), payload);
  const headers = all(one(host, "table"), "th");
  assert.equal(textOf(headers[0]), payload);
  assert.equal(textOf(headers[1]), "safe");
  assert.equal(textOf(headers[2]), '<a href="javascript:boom()">x</a>');
  const cells = all(one(host, "table"), "td");
  assert.deepEqual(cells.map(textOf), [payload, "1", "$&", "", "", "0"]);

  const allowedTags = new Set(["section", "header", "h2", "span", "div", "table", "caption", "thead", "tbody", "tr", "th", "td"]);
  for (const tag of new Set(dom.elements.map((node) => node.localName))) {
    assert.ok(allowedTags.has(tag), "unexpected element <" + tag + ">");
  }
  for (const node of walk(host)) {
    for (const [name] of node._attrs) {
      assert.ok(!/^on/i.test(name), "event-handler attribute is forbidden: " + name);
      assert.ok(!/^(href|src|xlink:href)$/i.test(name), "resource attribute is forbidden: " + name);
    }
  }
  assert.equal(all(host, "img").length, 0);
  assert.equal(all(host, "script").length, 0);
});

test("series renders an SVG polyline with axes, ranges, legend, and the exact data table", () => {
  const rows = [[0, 0], [1, 4], [2, 1], [3, 9]];
  const { host } = mounted({
    id: "s1",
    kind: "series",
    title: "Signal",
    columns: ["time", "level"],
    rows,
  });
  assert.equal(one(host, "section").getAttribute("data-kind"), "series");
  const chart = one(host, "svg");
  assert.equal(chart.namespaceURI, SVG_NS);
  assert.equal(chart.getAttribute("role"), "img");
  assert.equal(chart.getAttribute("viewBox"), "0 0 480 260");
  const label = chart.getAttribute("aria-label");
  assert.match(label, /Signal/);
  assert.match(label, /time \[0, 3\]/);
  assert.match(label, /level \[0, 9\]/);
  assert.equal(textOf(one(chart, "title")), "Signal");
  assert.match(textOf(one(chart, "desc")), /time \[0, 3\]/);

  const polyline = one(chart, "polyline");
  const points = polyline.getAttribute("points").trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
  assert.equal(points.length, rows.length);
  assert.ok(points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
  for (let i = 1; i < points.length; i++) assert.ok(points[i][0] > points[i - 1][0], "x increases left to right");
  assert.ok(points[1][1] < points[0][1], "higher y maps upward");
  assert.ok(points[3][1] < points[2][1], "higher y maps upward");
  assert.equal(all(chart, "line").filter((line) => classes(line).includes("br-axis-line")).length, 2);

  const tickText = all(chart, "text").map(textOf);
  for (const value of ["0", "1.5", "3", "4.5", "9"]) {
    assert.ok(tickText.includes(value), "missing range label " + value + " in " + tickText.join(","));
  }
  assert.deepEqual(byClass(host, "br-axis-col").map(textOf), ["time", "level"]);

  const table = one(host, "table");
  assert.deepEqual(all(table, "th").map(textOf), ["time", "level"]);
  assert.deepEqual(all(table, "td").map(textOf), ["0", "0", "1", "4", "2", "1", "3", "9"]);
});

test("invalid series do not draw a chart, show a translated notice, and keep the table", () => {
  const cases = [
    { columns: ["x"], rows: [[1, 2]] },
    { columns: ["x", "y"], rows: [[2, 5]] },
    { columns: ["x", "y"], rows: [[0, 1], [1, Infinity]] },
    { columns: ["x", "y"], rows: [[0, 1], [1, NaN]] },
    { columns: ["x", "y"], rows: [[0, 1], [0, 2]] },
    { columns: ["x", "y"], rows: [[2, 1], [1, 2]] },
    { columns: ["x", "y"], rows: [["0", "1"], ["1", "2"]] },
    { columns: ["x", "y"], rows: [] },
    { columns: ["x", "y"], rows: [[0]] },
  ];
  for (const item of cases) {
    const calls = [];
    const t = (key) => {
      calls.push(key);
      return "T(" + key + ")";
    };
    const { host } = mounted({ id: "bad", kind: "series", title: "Bad", columns: item.columns, rows: item.rows }, t);
    assert.equal(all(host, "svg").length, 0);
    assert.equal(all(host, "polyline").length, 0);
    const notices = byClass(host, "br-issue");
    assert.equal(notices.length, 1);
    assert.equal(textOf(notices[0]), "T(数据格式有误)");
    assert.equal(notices[0].getAttribute("role"), "note");
    assert.deepEqual(calls, ["数据格式有误"]);
    assert.equal(all(host, "table").length, 1);
  }
});

test("mount tolerates missing artifacts and unknown kinds with a safe notice", () => {
  const { api, host } = loadModule();
  assert.doesNotThrow(() => api.mount(host, null));
  assert.equal(all(host, "table").length, 0);
  assert.equal(byClass(host, "br-issue")[0].textContent, "数据格式有误");

  const unknown = mounted({ id: "u", kind: "other", title: "Unknown" });
  assert.equal(unknown.returned.getAttribute("data-kind"), "unknown");
  assert.equal(all(unknown.host, "table").length, 0);
  assert.equal(byClass(unknown.host, "br-issue")[0].textContent, "数据格式有误");
});

test("constant and extreme series stay finite", () => {
  for (const rows of [[[0, 5], [1, 5], [2, 5]], [[-1e6, -2], [1e6, 2]]]) {
    const { host } = mounted({ id: "edge", kind: "series", title: "Edge", columns: ["x", "y"], rows });
    const chart = one(host, "svg");
    const polyline = one(chart, "polyline");
    const points = polyline.getAttribute("points");
    assert.ok(!/NaN|Infinity/.test(points), points);
    assert.equal(points.trim().split(/\s+/).length, rows.length);
    assert.ok(!/NaN|Infinity/.test(chart.getAttribute("aria-label")));
    for (const textNode of all(chart, "text")) assert.ok(!/NaN|Infinity/.test(textOf(textNode)));
    assert.equal(all(host, "table").length, 1);
  }
});

test("500 rows by 8 columns stay fully available inside the compact scroll region", () => {
  const columns = ["t", "a", "b", "c", "d", "e", "f", "g"];
  const rows = Array.from({ length: 500 }, (_, r) => [r, r * 2, "text " + r, r / 10, -r, "<b>" + r + "</b>", r * r, "row " + r]);
  const { host } = mounted({ id: "wide", kind: "table", title: "Large table", columns, rows });
  const table = one(host, "table");
  const headers = all(one(table, "thead"), "th");
  assert.equal(headers.length, 8);
  assert.ok(classes(headers[0]).includes("is-num"));
  assert.ok(classes(headers[1]).includes("is-num"));
  assert.ok(!classes(headers[2]).includes("is-num"));
  assert.ok(!classes(headers[7]).includes("is-num"));

  const trs = all(one(table, "tbody"), "tr");
  assert.equal(trs.length, 500);
  const cells = all(table, "td");
  assert.equal(cells.length, 4000);
  assert.equal(textOf(cells[499 * 8 + 2]), "text 499");
  assert.equal(textOf(cells[499 * 8 + 3]), "49.9");
  assert.equal(textOf(cells[499 * 8 + 5]), "<b>499</b>");
  assert.equal(textOf(cells[499 * 8 + 7]), "row 499");

  const scroll = byClass(host, "br-scroll")[0];
  assert.equal(scroll.getAttribute("role"), "region");
  assert.equal(scroll.getAttribute("tabindex"), "0");
  assert.equal(scroll.getAttribute("aria-label"), "Large table");
  assert.equal(byClass(host, "br-count")[0].textContent, "500 × 8");
});

test("a long series draws every point and still exposes all table values", () => {
  const rows = Array.from({ length: 500 }, (_, i) => [i, i % 11]);
  const { host } = mounted({ id: "long", kind: "series", title: "Long series", columns: ["x", "y"], rows });
  const points = one(one(host, "svg"), "polyline").getAttribute("points").trim().split(/\s+/);
  assert.equal(points.length, 500);
  const table = one(host, "table");
  assert.equal(all(one(table, "tbody"), "tr").length, 500);
  assert.equal(all(table, "td").length, 1000);
  assert.equal(textOf(all(table, "td").at(-1)), "4");
});

test("mount replaces previous content instead of appending a second result", () => {
  const { api, host } = loadModule();
  api.mount(host, { id: "a", kind: "table", title: "A", columns: ["x"], rows: [[1]] });
  api.mount(host, { id: "b", kind: "table", title: "B", columns: ["y"], rows: [[2]] });
  assert.equal(all(host, "section").length, 1);
  assert.equal(all(host, "table").length, 1);
  assert.equal(textOf(one(host, "h2")), "B");
});

test("stylesheet keeps compact scrolling, sticky headers, narrow rules, and shared theme tokens", () => {
  const css = read("easyread/web/css/board-result.css");
  assert.match(css, /\.br-scroll\s*\{[^}]*overflow:\s*auto/s);
  assert.match(css, /\.br-scroll\s*\{[^}]*max-height:/s);
  assert.match(css, /\.br-table thead th\s*\{[^}]*position:\s*sticky/s);
  assert.match(css, /@media\s*\(max-width:\s*600px\)/);
  assert.match(css, /:root\[data-theme="dark"\]\s+\.br\s*\{/);
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/);
  assert.match(css, /var\(--st-ink/);
  assert.match(css, /var\(--ng-text/);
  assert.match(css, /var\(--ng-system/);
});

function charted(spec, width) {
  const loaded = loadModule();
  if (width != null) {
    // The chart measures its own root, so every new element answers with the container's width.
    const create = loaded.dom.document.createElement;
    loaded.dom.document.createElement = (tag) => Object.assign(create(tag), { clientWidth: width });
  }
  const returned = loaded.api.chart(loaded.host, Object.assign({ title: "T", columns: ["x", "y"] }, spec));
  return Object.assign(loaded, { returned });
}
const num = (node, name) => Number(node.getAttribute(name));
const viewWidth = (svg) => Number(svg.getAttribute("viewBox").split(" ")[2]);
function assertInside(host) {
  const svg = one(host, "svg");
  const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
  for (const node of walk(svg)) {
    for (const [name, value] of node._attrs) assert.ok(!/NaN|Infinity|undefined/.test(value), name + "=" + value);
    for (const name of ["x", "x1", "x2", "cx"]) if (node.hasAttribute(name)) assert.ok(num(node, name) >= 0 && num(node, name) <= w, name);
    for (const name of ["y", "y1", "y2", "cy"]) if (node.hasAttribute(name)) assert.ok(num(node, name) >= 0 && num(node, name) <= h, name);
  }
}

test("chart draws only a line, without a card title or a table", () => {
  const { host, returned } = charted({ kind: "line", title: "Signal", columns: ["time", "level"], rows: [[0, 0], [1, 4], [3, 9]] });
  assert.equal(host.childNodes[0], returned);
  assert.deepEqual(classes(returned), ["br", "br-bare"]);
  assert.equal(returned.getAttribute("data-kind"), "line");
  for (const tag of ["table", "h2", "section"]) assert.equal(all(host, tag).length, 0);
  const svg = one(host, "svg");
  assert.equal(svg.getAttribute("role"), "img");
  assert.equal(svg.getAttribute("aria-label"), "Signal; time [0, 3]; level [0, 9]");
  assert.equal(one(svg, "polyline").getAttribute("points").split(" ").length, 3);
  assert.deepEqual(byClass(host, "br-axis-col").map(textOf), ["time", "level"]);
  assertInside(host);
  assert.equal(all(charted({ kind: "line", rows: [[2, 5]] }).host, "circle").length, 1, "a single point is still visible");
});

test("scatter keeps every point in any order, including repeated x", () => {
  const rows = [[3, 1], [1, 2], [1, -4], [2, 0]];
  const { host } = charted({ kind: "scatter", rows });
  const dots = all(host, "circle");
  assert.equal(dots.length, 4);
  assert.ok(num(dots[0], "cx") > num(dots[3], "cx") && num(dots[3], "cx") > num(dots[1], "cx"));
  assert.equal(num(dots[1], "cx"), num(dots[2], "cx"));
  assert.ok(num(dots[1], "cy") < num(dots[2], "cy"));
  assert.equal(textOf(one(dots[2], "title")), "1, -4");
  assert.equal(all(host, "polyline").length, 0);
  assertInside(host);
});

test("bars grow from a marked zero, up and down, with text or number labels", () => {
  const { host } = charted({ kind: "bar", rows: [["가", 4], ["나", -2], ["다", 0], [2024, 0.0000001]] });
  const bars = byClass(host, "br-bar");
  assert.equal(bars.length, 4);
  const [up, down, none, tiny] = bars;
  const zero = num(up, "y") + num(up, "height");
  assert.ok(Math.abs(num(down, "y") - zero) < 0.02);
  assert.ok(Math.abs(num(up, "height") - 2 * num(down, "height")) < 0.05);
  assert.equal(num(none, "height"), 0);
  assert.equal(num(tiny, "height"), 1);
  assert.ok(byClass(host, "br-axis-line").some((line) => Math.abs(num(line, "y1") - zero) < 0.02 && line.getAttribute("y1") === line.getAttribute("y2")));
  assert.deepEqual(byClass(host, "br-tick-y").map(textOf).sort(), ["-2", "0", "4"]);
  assert.deepEqual(byClass(host, "br-tick-x").map(textOf), ["가", "나", "다", "2024"]);
  assert.equal(one(host, "svg").getAttribute("aria-label"), "T; x (4); y [-2, 4]");
  assertInside(host);

  // All-positive and all-negative bars still start at zero, not at the smallest value.
  for (const sign of [1, -1]) {
    const heights = byClass(charted({ kind: "bar", rows: [["a", 100 * sign], ["b", 50 * sign]] }).host, "br-bar").map((bar) => num(bar, "height"));
    assert.ok(Math.abs(heights[0] - 2 * heights[1]) < 0.05);
  }
  // An end that would sit on top of zero is left out.
  assert.deepEqual(byClass(charted({ kind: "bar", rows: [["a", 100], ["b", -1]] }).host, "br-tick-y").map(textOf).sort(), ["0", "100"]);
  assertInside(charted({ kind: "bar", rows: [["a", 0], ["b", 0]] }).host);
});

test("chart refuses rows it cannot draw as given and leaves the host empty", () => {
  const good = { kind: "scatter", rows: [[0, 1], [1, 2]] };
  assert.ok(charted(good).returned);
  assert.ok(charted({ kind: "bar", rows: Array.from({ length: 512 }, (_, i) => ["r" + i, i]) }).returned);
  const bad = [{ kind: "pie" }, { kind: undefined }, { kind: "series" }, { columns: ["x"] }, { columns: ["x", 2] }, { columns: null },
    { rows: [] }, { rows: null }, { rows: [[1]] }, { rows: [[1, 2, 3]] }, { rows: [[1, null]] }, { rows: [[1, "2"]] }, { rows: [["a", 2]] },
    { rows: [[1, Infinity]] }, { rows: [[NaN, 1]] }, { kind: "line", rows: [[1, 1], [0, 2]] }, { kind: "line", rows: [[1, 1], [1, 2]] },
    { kind: "bar", rows: [[null, 1]] }, { kind: "bar", rows: [["a", NaN]] }, { rows: Array.from({ length: 513 }, (_, i) => [i, i]) }];
  for (const patch of bad) {
    const { api, host } = loadModule();
    api.mount(host, { id: "old", kind: "table", title: "Old", columns: ["x"], rows: [[1]] });
    assert.equal(api.chart(host, Object.assign({ title: "T", columns: ["x", "y"] }, good, patch)), null, JSON.stringify(patch).slice(0, 80));
    assert.equal(host.childNodes.length, 0);
  }
  const { api, host } = loadModule();
  assert.equal(api.chart(host, null), null);
  assert.equal(api.chart(null, good), null);
});

test("constant, extreme and nearly equal values stay finite, inside, and told apart", () => {
  const max = Number.MAX_VALUE, min = Number.MIN_VALUE;
  const sets = [[[0, 5], [1, 5]], [[-max, -max], [0, 0], [max, max]], [[0, 0], [min, min]], [[1e-300, 1e300], [2e-300, -1e300]], [[-0, -0], [1, 1]]];
  for (const kind of ["line", "scatter", "bar"]) for (const rows of sets) for (const width of [100, 480, 3000])
    assertInside(charted({ kind, rows }, width).host);
  assertInside(charted({ kind: "scatter", rows: [[1, 1], [1, 1]] }).host);
  const close = charted({ kind: "line", rows: [[0, 100000.1], [1, 100000.4]] });
  const texts = byClass(close.host, "br-tick-y").map(textOf);
  assert.equal(new Set(texts).size, 3, texts.join(","));
});

test("chart text keeps its size in narrow containers and long labels are shortened in place", () => {
  const long = "아주아주 긴 이름 ".repeat(40) + "\n<b>끝</b>";
  for (const [width, view] of [[0, 480], [180, 240], [320, 320], [640, 640], [2000, 720]])
    assert.equal(viewWidth(one(charted({ kind: "line", rows: [[0, 1], [1, 2]] }, width).host, "svg")), view);
  for (const width of [240, 320, 720]) for (const n of [1, 3, 12, 60, 512]) {
    const { host } = charted({ kind: "bar", title: long, columns: [long, "y"], rows: Array.from({ length: n }, (_, i) => [i + long, i - 2]) }, width);
    assertInside(host);
    const labels = byClass(host, "br-tick-x");
    assert.ok(labels.length >= 1 && labels.length <= width / 48);
    let edge = -Infinity;
    for (const label of labels) {
      const half = [...textOf(label)].reduce((sum, c) => sum + (c.codePointAt(0) > 0x2e7f ? 13 : 7.5), 0) / 2;
      assert.ok(num(label, "x") - half >= Math.max(0, edge) - 0.01, "labels overlap at " + width + "/" + n);
      edge = num(label, "x") + half;
      assert.ok(edge <= width + 0.01, "label leaves the chart at " + width + "/" + n);
    }
    assert.ok([...textOf(byClass(host, "br-axis-col")[0])].length <= 80);
    assert.ok(textOf(one(byClass(host, "br-bar")[0], "title")).startsWith("0아주아주 긴 이름"));
  }
});

test("chart redraws when its container really changes width, and stops watching once removed", () => {
  const dom = makeDom();
  let width = 0, resized, stopped = 0;
  const create = dom.document.createElement;
  dom.document.createElement = (tag) => Object.defineProperty(create(tag), "clientWidth", { get: () => width });
  const context = vm.createContext({ document: dom.document, ResizeObserver: class {
    constructor(fn) { resized = fn; }
    observe() {}
    disconnect() { stopped++; }
  } });
  context.window = context;
  vm.runInContext(read("easyread/web/js/study/board-result.js"), context);
  const host = dom.document.createElement("div");
  context.StudyBoardResult.chart(host, { kind: "line", title: "T", columns: ["x", "y"], rows: [[0, 1], [1, 2]] });
  const seen = () => viewWidth(one(host, "svg"));
  assert.equal(seen(), 480);
  for (const [next, expected] of [[320, 320], [337, 320], [0, 320], [600, 600]]) {
    width = next;
    resized();
    assert.equal(seen(), expected);
  }
  host.textContent = "";
  host.appendChild(create("p"));
  const root = context.StudyBoardResult.chart(host, { kind: "line", title: "T", columns: ["x", "y"], rows: [[0, 1], [1, 2]] });
  host.removeChild(root);
  resized();
  assert.equal(stopped, 1);

  const next = context.StudyBoardResult.chart(host, { kind: "line", title: "T", columns: ["x", "y"], rows: [[0, 1], [1, 2]] });
  next.destroy();
  next.destroy();
  assert.equal(stopped, 2);
  assert.doesNotThrow(() => charted({ kind: "scatter", rows: [[0, 1]] }).returned.destroy(), "also without ResizeObserver");
});

test("labels that only differ at the end keep their end", () => {
  const names = (rows) => byClass(charted({ kind: "bar", rows }, 250).host, "br-tick-x").map(textOf);
  const items = names(Array.from({ length: 14 }, (_, i) => ["항목 번호 " + i, i]));
  assert.equal(new Set(items).size, items.length, items.join("|"));
  assert.ok(items.every((name) => name.startsWith("…")));
  assert.deepEqual(names([["과학 탐구 영역 선택 과목", 1], ["국어", 2], ["수학", 3]]).slice(1), ["국어", "수학"]);
  assert.ok(names([["과학 탐구 영역 선택 과목", 1], ["국어", 2], ["수학", 3]])[0].startsWith("과학"));
});

test("chart text from a tool is never markup or an attribute that loads something", () => {
  const payload = '<img src=x onerror="boom()">';
  const { host, dom } = charted({ kind: "bar", title: payload, columns: [payload, payload], rows: [[payload, 1]] });
  assert.equal(textOf(one(one(host, "svg"), "desc")).includes(payload), true);
  for (const node of dom.elements) {
    assert.ok(["div", "span", "svg", "title", "desc", "g", "rect", "line", "text"].includes(node.localName), node.localName);
    for (const [name] of node._attrs) assert.ok(!/^on|^(href|src|xlink:href|style)$/i.test(name), name);
  }
});
