/* 그림 엔진. 해설의 svg 칸과 도구가 그린 그림을 같은 태그와 색으로 그린다.
   read 와 split 은 화면 없이도 돌아서 데스크톱의 도구 검증（electron/study-tools）도 쓴다. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.StudyPicture = make();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"];
  const NS = "http://www.w3.org/2000/svg";
  const TAGS = ["g", "path", "line", "rect", "circle", "ellipse", "polyline", "polygon", "text", "tspan"];
  const PARTS = ["arrow", "coil", "spring", "resistor", "capacitor", "battery", "tex"];
  const ATTRS = ["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "dx", "dy", "width", "height", "d", "points", "transform", "fill", "stroke", "opacity",
    "fill-opacity", "stroke-opacity", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "font-size", "font-weight", "text-anchor", "dominant-baseline", "turns", "size", "label", "ref"];
  const paintOf = (value) => (COLORS.includes(value) ? "var(--bd-" + value + ")" : ["none", "currentColor", "transparent"].includes(value) ? value
    : value === "ink" ? "var(--bd-ink)" : value === "soft" ? "var(--bd-soft)" : value === "paper" ? "var(--bd-paper)" : /^#[0-9a-fA-F]{3,8}$/.test(value) ? value : null);
  const num = (v, d) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : d);
  /* (x1,y1)→(x2,y2) 선 위에 놓이는 모양의 path. s 는 선을 따라, h 는 옆으로 */
  function along(a, draw) {
    const x1 = num(a.x1, 0), y1 = num(a.y1, 0), x2 = num(a.x2, 0), y2 = num(a.y2, 0), len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    return draw(len, (s, h) => (x1 + ux * s - uy * h).toFixed(2) + " " + (y1 + uy * s + ux * h).toFixed(2));
  }
  const PART_PATH = {
    arrow: (a) => along(a, (len, at) => { const k = Math.min(num(a.size, 13), len * 0.7); return "M" + at(0, 0) + "L" + at(len, 0) + "M" + at(len - k, -k * 0.5) + "L" + at(len, 0) + "L" + at(len - k, k * 0.5); }),
    coil: (a) => along(a, (len, at) => {
      const n = Math.max(2, Math.min(40, Math.round(num(a.turns, 6)))), size = num(a.size, 14), lead = Math.min(len * 0.12, 18), w = (len - lead * 2) / n;
      let d = "M" + at(0, 0) + "L" + at(lead, 0);
      for (let i = 0; i < n; i++) { const s = lead + i * w; d += "C" + at(s - w * 0.15, -size * 1.5) + " " + at(s + w * 1.15, -size * 1.5) + " " + at(s + w, 0); if (i < n - 1) d += "C" + at(s + w * 0.95, size * 0.5) + " " + at(s + w * 1.05, size * 0.5) + " " + at(s + w, 0); }
      return d + "L" + at(len, 0);
    }),
    spring: (a) => zigzag(a, 10), resistor: (a) => zigzag(a, 6),
    capacitor: (a) => along(a, (len, at) => { const s = num(a.size, 16), g = 5, m = len / 2; return "M" + at(0, 0) + "L" + at(m - g, 0) + "M" + at(m - g, -s) + "L" + at(m - g, s) + "M" + at(m + g, -s) + "L" + at(m + g, s) + "M" + at(m + g, 0) + "L" + at(len, 0); }),
    battery: (a) => along(a, (len, at) => { const s = num(a.size, 16), g = 5, m = len / 2; return "M" + at(0, 0) + "L" + at(m - g, 0) + "M" + at(m - g, -s * 0.55) + "L" + at(m - g, s * 0.55) + "M" + at(m + g, -s) + "L" + at(m + g, s) + "M" + at(m + g, 0) + "L" + at(len, 0); }),
  };
  function zigzag(a, usual) {
    return along(a, (len, at) => {
      const n = Math.max(2, Math.min(60, Math.round(num(a.turns, usual)))), size = num(a.size, 11), lead = Math.min(len * 0.14, 20), w = (len - lead * 2) / (n * 2);
      let d = "M" + at(0, 0) + "L" + at(lead, 0);
      for (let i = 0; i < n * 2; i++) d += "L" + at(lead + w * (i + 0.5), i % 2 ? size : -size);
      return d + "L" + at(len - lead, 0) + "L" + at(len, 0);
    });
  }
  function draw(cell, on, report) {
    const [w, h] = cell.size, updates = [];
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("class", "bd-svg");
    svg.style.maxWidth = w * 1.35 + "px";
    const parsed = new DOMParser().parseFromString('<svg xmlns="' + NS + '">\n' + cell.markup + "\n</svg>", "image/svg+xml"), bad = parsed.querySelector("parsererror");
    if (bad) {
      const m = /line (\d+)[^:]*: ([^\n]+)/.exec(bad.textContent) || [];
      const l = cell.lines[Math.max(0, Math.min(cell.lines.length - 1, (+m[1] || 2) - 2))];
      report(l ? l.n : cell.line, "The svg does not parse: " + (m[2] || "check the tags"));
      return { el: svg, updates };
    }
    const lineOf = (tag, nth) => { let seen = 0; for (const l of cell.lines) { const c = (l.text.match(new RegExp("<" + tag + "(?=[\\s/>])", "g")) || []).length; if (seen + c > nth) return l.n; seen += c; } return cell.line; };
    const count = {};
    (function copy(from, to) {
      from.childNodes.forEach((c) => {
        if (c.nodeType === 3) {
          if (!/^(text|tspan)$/.test(to.nodeName) || !c.nodeValue.trim()) return;
          const span = document.createTextNode(""), text = c.nodeValue.replace(/\s+/g, " ");
          to.append(span);
          const read = on.live(text), paint = (values) => { span.nodeValue = read(values); };
          paint({}); if (text.includes("{{")) updates.push(paint);
          return;
        }
        if (c.nodeType !== 1) return;
        const tag = c.nodeName, n = lineOf(tag, (count[tag] = (count[tag] || 0) + 1) - 1);
        if (!TAGS.includes(tag) && !PARTS.includes(tag)) return report(n, "<" + tag + "> is not allowed; use " + TAGS.concat(PARTS).join(", "));
        const part = PARTS.includes(tag), given = {}, lives = [];
        for (const at of c.attributes) {
          if (!ATTRS.includes(at.name)) { report(n, 'The attribute "' + at.name + '" is not allowed in svg'); continue; }
          if (at.name === "fill" || at.name === "stroke") {
            const paint = paintOf(at.value);
            if (paint) given[at.name] = paint; else report(n, at.name + '="' + at.value + '" is not a board colour; use ' + COLORS.join(", ") + ", ink, soft, paper or none");
            continue;
          }
          given[at.name] = at.value;
          if (at.value.includes("{{")) lives.push([at.name, on.live(at.value)]);
        }
        /* 좌표에 쓰는 값은 화면용으로 줄이지 않는다 */
        const exact = lives.map(([name]) => [name, on.exact(given[name])]);
        let el;
        if (tag === "tex") {
          el = document.createElementNS(NS, "foreignObject"); el.dataset.line = n; el.dataset.text = c.textContent.trim();
          const size = num(given["font-size"], 18), box = document.createElement("div");
          box.className = "bd-svgtex";
          box.style.fontSize = size + "px"; box.style.color = given.fill || "var(--bd-ink)";
          const up = on.tex(box, c.textContent.trim()); if (up) updates.push(up);
          Object.entries({ width: 400, height: size * 3 }).forEach(([k, v]) => el.setAttribute(k, v));
          el.append(box);
          const place = (vals) => {
            const a = Object.assign({}, given); exact.forEach(([k, read]) => { a[k] = read(vals); });
            const x = num(a.x, 0), anchor = a["text-anchor"] || "start";
            el.setAttribute("x", anchor === "middle" ? x - 200 : anchor === "end" ? x - 400 : x); el.setAttribute("y", num(a.y, 0) - size * 1.5);
            box.style.justifyContent = anchor === "middle" ? "center" : anchor === "end" ? "flex-end" : "flex-start";
          };
          place({}); if (exact.length) updates.push(place);
          to.append(el); return;
        }
        el = document.createElementNS(NS, part ? "path" : tag); el.dataset.line = n;
        const apply = (vals) => {
          const a = Object.assign({}, given); exact.forEach(([k, read]) => { a[k] = read(vals); });
          if (part) el.setAttribute("d", PART_PATH[tag](a));
          for (const [k, v] of Object.entries(a)) if (!part || !["x1", "y1", "x2", "y2", "turns", "size"].includes(k)) el.setAttribute(k, v);
        };
        if (part) { el.setAttribute("fill", "none"); el.setAttribute("stroke", "var(--bd-ink)"); }
        /* 색을 안 적은 도형: 선으로 그리는 것은 속을 비우고, 선 색도 없으면 먹색 */
        else if (/^(path|line|polyline|polygon|rect|circle|ellipse)$/.test(tag)) {
          const lined = /^(path|line|polyline)$/.test(tag), of = (k) => given[k] || (to.closest && to.closest("[" + k + "]") || { getAttribute: () => "" }).getAttribute(k);
          if (!of("fill") && (lined || of("stroke"))) el.setAttribute("fill", "none");
          if (lined && !of("stroke") && !of("fill")) el.setAttribute("stroke", "var(--bd-ink)");
        }
        apply({}); if (exact.length) updates.push(apply);
        to.append(el);
        if (!part) copy(c, el);
      });
    })(parsed.documentElement, svg);
    return { el: svg, updates };
  }

  /* ---------- 도구가 낸 그림: { title, width, height, svg } ----------
     무엇을 그렸는지는 따지지 않고 그릴 수 있는 글인지만 본다. 까닭은 AI 가 고칠 수 있게 줄 번호와 함께 말한다. */
  const LIMITS = { width: [100, 1600], height: [60, 1400], title: 80, bytes: 48 * 1024, shapes: 1500 };
  const NUMERIC = new Set(["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "dx", "dy", "width", "height", "opacity",
    "fill-opacity", "stroke-opacity", "stroke-width", "font-size", "turns", "size"]);
  const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
  const TOKEN = /<(\/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[A-Za-z][A-Za-z0-9-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|[^<]+/y;
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const plain = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const bytes = (text) => new TextEncoder().encode(text).length;

  function checkMarkup(svg) {
    let line = 1, shapes = 0;
    const open = [], fail = (why) => { throw new Error("Picture line " + line + ": " + why); };
    const clean = (text) => {
      if (text.includes("{{")) fail("{{ }} does not work here; print the number itself");
      if (/&(?!(?:amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-f]{1,6});)/i.test(text)) fail("write & as &amp;");
    };
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < svg.length) {
      const m = TOKEN.exec(svg);
      if (!m) fail("a tag is not written correctly; quote every attribute and close every tag");
      const [all, closing, tag, attributes, empty] = m;
      clean(all);
      if (tag && closing) {
        if (attributes || empty || open.pop() !== tag) fail("</" + tag + "> closes nothing");
      } else if (tag) {
        if (!TAGS.includes(tag) && !PARTS.includes(tag)) fail("<" + tag.slice(0, 20) + "> is not allowed; use " + TAGS.concat(PARTS).join(", "));
        if (tag !== "g" && ++shapes > LIMITS.shapes) fail("too many shapes; at most " + LIMITS.shapes);
        const seen = new Set();
        for (const [, name, double, single] of attributes.matchAll(/([A-Za-z][A-Za-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
          const value = (double ?? single).trim(), shown = value.slice(0, 20);
          if (!ATTRS.includes(name)) fail('the attribute "' + name.slice(0, 20) + '" is not allowed');
          if (seen.has(name)) fail('"' + name + '" is given twice');
          seen.add(name);
          if (NUMERIC.has(name) && !NUMBER.test(value)) fail(name + '="' + shown + '" is not a number');
          if (/^(?:d|points|transform)$/.test(name) && /nan|undefined|none|null|inf/i.test(value)) fail(name + " contains something that is not a number");
          if ((name === "fill" || name === "stroke") && !paintOf(value)) fail(name + '="' + shown + '" is not a picture colour; use ' + COLORS.join(", ") + ", ink, soft, paper or none");
        }
        if (!empty) open.push(tag);
      }
      line += all.split("\n").length - 1;
    }
    if (open.length) fail("<" + open.pop() + "> is not closed");
    if (!shapes) fail("nothing is drawn");
  }
  function read(value) {
    if (!plain(value) || !["title", "width", "height", "svg"].every((k) => own(value, k)) || Object.keys(value).length !== 4)
      throw new Error("picture needs exactly title, width, height and svg");
    const { width, height, svg } = value, title = typeof value.title === "string" ? value.title.trim() : "";
    if (!title || [...title].length > LIMITS.title || /[\u0000-\u001f\u007f]/.test(title)) throw new Error("picture needs a title of 1 to " + LIMITS.title + " characters");
    for (const [name, size] of [["width", width], ["height", height]])
      if (!Number.isInteger(size) || size < LIMITS[name][0] || size > LIMITS[name][1]) throw new Error("picture " + name + " must be a whole number from " + LIMITS[name].join(" to "));
    if (typeof svg !== "string") throw new Error("picture svg must be text");
    if (bytes(svg) > LIMITS.bytes) throw new Error("picture svg is longer than " + LIMITS.bytes / 1024 + " KiB");
    checkMarkup(svg);
    return { title, width, height, svg };
  }
  /* 도구의 답에서 그림을 떼어 낸다. 값은 값끼리 비교하고 다음 도구에도 값만 넘긴다. */
  function split(value) {
    if (!plain(value) || !own(value, "picture")) return { value, picture: null };
    const { picture, ...rest } = value;
    return { value: rest, picture: read(picture) };
  }

  /* 저장된 그림 하나를 제목과 함께 그린다. 줄 번호는 해설에서 그림을 넣은 줄이다. */
  function figure(picture, { line = 0, tex }, report = () => {}) {
    const lines = picture.svg.split("\n").map((text) => ({ n: line, text }));
    const { el, updates } = draw({ size: [picture.width, picture.height], markup: picture.svg, lines, line }, { live: (text) => () => text, exact: (text) => () => text, tex }, report);
    updates.forEach((update) => update({}));
    el.setAttribute("role", "img"); el.setAttribute("aria-label", picture.title);
    const box = document.createElement("figure"), name = document.createElement("figcaption");
    box.className = "bd-figure bd-drawn"; name.textContent = picture.title;
    el.style.maxWidth = Math.round(picture.width * 1.2) + "px";  // 작은 그림을 화면 너비까지 늘리면 글자만 커진다
    box.append(el, name);
    return { figure: box, lines };
  }
  return { COLORS, TAGS, PARTS, ATTRS, LIMITS, draw, figure, read, split };
});
