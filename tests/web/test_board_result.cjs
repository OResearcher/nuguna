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
  assert.equal(textOf(cells[0]), payload);
  assert.equal(textOf(cells[3]), "1");
  assert.equal(textOf(cells[4]), "$&");
  assert.equal(textOf(cells[5]), "0");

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

test("degenerate and extreme series stay finite and render a point marker when needed", () => {
  for (const rows of [[[2, 5]], [[0, 5], [1, 5], [2, 5]], [[-1e6, -2], [1e6, 2]]]) {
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
  const single = mounted({ id: "one", kind: "series", title: "One", columns: ["x", "y"], rows: [[2, 5]] });
  assert.equal(all(single.host, "circle").length, 1);
  const ticks = all(one(single.host, "svg"), "text").map(textOf);
  assert.ok(ticks.includes("2"));
  assert.ok(ticks.includes("5"));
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
