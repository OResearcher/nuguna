/* 보드의 한 단계를 그린다: 그래프·수식·글·그림·질문·해 보기. 원고는 board-doc.js 가 읽고, 값은 여기 한 곳에만 있다.
   슬라이더를 움직이거나 그래프의 점을 끌면 그 값을 쓰는 모든 칸이 함께 바뀐다.
   배우기 화면（lesson.js）과 AI 가 보는 숨은 창（board-room.js）이 같은 이 파일로 그린다. */
(function (root) {
  "use strict";
  const Doc = root.StudyBoardDoc, Plot = root.StudyPlot, Symbols = root.StudyBoardSymbols, Pieces = root.StudyBoardPieces;
  const t = (s, v) => root.PR.t(s, v), esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const node = (tag, cls, html) => { const el = document.createElement(tag); if (cls) el.className = cls; if (html != null) el.innerHTML = html; return el; };
  const icon = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
  const ICON = { play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/>', right: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', wrong: '<path d="M6 6l12 12M18 6L6 18"/>' };

  /* ---------- 글과 수식 ---------- */
  const { nameTex } = Symbols, { colorOf, texRefs } = Doc;
  const unitWords = (unit) => t("单位 {unit}", { unit });
  const trust = (ctx) => ctx.command === "\\htmlClass" && /^bd-[\w -]+$/.test(ctx.class);
  const katexHtml = (tex, display) => {
    try { return root.katex.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: "ignore", trust }); } catch (e) { return "<code>" + esc(tex) + "</code>"; }
  };
  /* 수식 속 값: 단위처럼 바로 선 숫자로. 음수는 괄호 없이 붙인다 */
  const texNumber = (text) => text.replace("−", "-").replace("∞", "\\infty ").replace(/×10\^(-?\d+)/, "\\times 10^{$1}");
  /* 글 한 덩어리를 el 에 그린다. {{식}} 이 있으면 값이 바뀔 때마다 부를 함수를 돌려준다 */
  function writeTex(el, tex, display, env, pieces) {
    const fixed = !tex.includes("{{"), plain = pieces ? Pieces.wrap(texRefs(tex, env), pieces) : texRefs(tex, env);
    /* 뜻이 있는 글자는 누를 수 있게 감싼다. 감싸서 깨지는 식이면 그대로 그린다 */
    let marked = env.symbols ? Symbols.mark(plain, env.symbols) : plain;
    if (marked !== plain && katexHtml(marked.replace(/\{\{[^{}]+\}\}/g, "1")).includes("katex-error")) marked = plain;
    const live = Plot.liveText(marked, env.doc);
    let last = null;
    const paint = (values) => {
      const now = fixed ? live() : live(values);
      if (now !== last) { last = now; el.innerHTML = katexHtml(fixed ? now : now.replace(/−|∞|×10\^-?\d+/g, texNumber), display); }
    };
    paint({});
    return fixed ? null : paint;
  }
  /* 계산이 "7 −" 에서 끊기지 않게: 줄은 = 앞에서만 나뉜다 */
  const keepSums = (text) => text.replace(/(\S) ([−+×÷]) (?=\S)/g, "$1\u00a0$2\u00a0").replace(/ = (?=\S)/g, " =\u00a0");
  function writeRich(el, text, env) {
    const updates = [];
    el.textContent = "";
    /* 굵은 글씨를 먼저 가른다: 수식에서 먼저 가르면 **$x$** 의 짝이 끊겨 별표가 그대로 보인다 */
    const bold = String(text || "").split(/\*\*((?:\$[^$]+\$|\{\{[^{}]+\}\}|\{[^{}]+\}|[^*${}])+)\*\*/g);
    if (bold.length > 1) {
      bold.forEach((part, i) => {
        if (!part) return;
        const box = document.createElement(i % 2 ? "b" : "span");
        el.append(box);
        const up = writeRich(box, part, env);
        if (up) updates.push(up);
        if (i % 2 === 0) box.replaceWith(...box.childNodes);
      });
      return updates.length ? (values) => updates.forEach((up) => up(values)) : null;
    }
    String(text || "").split(/(\$[^$]+\$)/g).forEach((piece, i) => {
      if (!piece) return;
      const span = document.createElement("span");
      el.append(span);
      if (i % 2) { const up = writeTex(span, piece.slice(1, -1), false, env); if (up) updates.push(up); return; }
      const lives = [];
      span.innerHTML = esc(keepSums(piece))
        .replace(/\{\{([^{}]+)\}\}/g, (all) => { lives.push(all.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")); return '<span class="bd-live"></span>'; })
        .replace(Doc.holes, (_, name, shown) => {
          const color = colorOf(name, env);
          return '<b class="bd-ref bd-n-' + name + (color ? " bd-c-" + color : "") + '">' + (shown || katexHtml(nameTex(name))) + "</b>";
        })
        .replace(/\n/g, "<br>");
      span.querySelectorAll(".bd-live").forEach((spot, k) => {
        const live = Plot.liveText(lives[k], env.doc);
        updates.push((values) => { const now = live(values); if (spot.textContent !== now) spot.textContent = now; });
      });
      span.replaceWith(...span.childNodes);
    });
    return updates.length ? (values) => updates.forEach((up) => up(values)) : null;
  }

  /* ---------- 그림（svg）: 정한 태그와 속성만. 코일·화살표 같은 모양은 좌표만 받고 여기서 그린다 ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const TAGS = ["g", "path", "line", "rect", "circle", "ellipse", "polyline", "polygon", "text", "tspan"];
  const PARTS = ["arrow", "coil", "spring", "resistor", "capacitor", "battery", "tex"];
  const ATTRS = ["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "dx", "dy", "width", "height", "d", "points", "transform", "fill", "stroke", "opacity",
    "fill-opacity", "stroke-opacity", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "font-size", "font-weight", "text-anchor", "dominant-baseline", "turns", "size", "label", "ref"];
  const paintOf = (value) => (Doc.COLORS.includes(value) ? "var(--bd-" + value + ")" : ["none", "currentColor", "transparent"].includes(value) ? value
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
  function drawSvg(cell, env, report) {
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
          const read = Plot.liveText(text, env.doc), paint = (values) => { span.nodeValue = read(values); };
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
            if (paint) given[at.name] = paint; else report(n, at.name + '="' + at.value + '" is not a board colour; use ' + Doc.COLORS.join(", ") + ", ink, soft, paper or none");
            continue;
          }
          given[at.name] = at.value;
          if (at.value.includes("{{")) lives.push([at.name, Plot.liveText(at.value, env.doc)]);
        }
        /* 좌표에 쓰는 값은 화면용으로 줄이지 않는다 */
        const exact = lives.map(([name]) => [name, exactText(given[name], env)]);
        let el;
        if (tag === "tex") {
          el = document.createElementNS(NS, "foreignObject"); el.dataset.line = n; el.dataset.text = c.textContent.trim();
          const size = num(given["font-size"], 18), box = node("div", "bd-svgtex");
          box.style.fontSize = size + "px"; box.style.color = given.fill || "var(--bd-ink)";
          const up = writeTex(box, c.textContent.trim(), false, env); if (up) updates.push(up);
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
  function exactText(text, env) {
    const parts = text.split(/\{\{([^{}]+)\}\}/g).map((p, i) => (i % 2 ? Plot.liveValue(p.replace(/:\s*\d\s*$/, ""), env.doc) : p));
    return (values) => parts.map((p) => (typeof p === "string" ? p : +p(values).toFixed(3))).join("");
  }

  /* ---------- 직접 쓴 코드: 바깥과 이어지지 않은 상자 안에서만 돈다 ---------- */
  const FRAME_HEAD = '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:">';
  const FRAME_API = "(()=>{const subs=[];const b=window.board={values:{},theme:{},onValues(f){subs.push(f);f(b.values)},set(name,value){parent.postMessage({board:'set',name,value:+value},'*')}};" +
    "addEventListener('message',e=>{const d=e.data||{};if(d.board!=='values')return;b.values=d.values;if(d.theme){b.theme=d.theme;for(const k in d.theme)document.documentElement.style.setProperty('--'+k,d.theme[k])}subs.forEach(f=>f(b.values))});" +
    "addEventListener('error',e=>parent.postMessage({board:'error',message:String(e.message),line:e.lineno},'*'));addEventListener('load',()=>parent.postMessage({board:'ready'},'*'))})();";
  function drawCode(cell, ctx) {
    const frame = node("iframe", "bd-code");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.title = ctx.step.title;
    frame.style.height = cell.height + "px";
    let ready = false, tell;
    const loaded = new Promise((done) => { tell = done; setTimeout(done, 3000); });
    const theme = () => { const s = getComputedStyle(ctx.el); return Object.fromEntries(Doc.COLORS.concat("ink", "soft", "paper").map((c) => [c, s.getPropertyValue("--bd-" + c).trim()])); };
    const send = (full) => { if (ready) frame.contentWindow.postMessage({ board: "values", values: ctx.all(), theme: full ? theme() : null }, "*"); };
    const hear = (e) => {
      if (e.source !== frame.contentWindow) return;
      const d = e.data || {};
      if (d.board === "ready") { ready = true; send(true); setTimeout(tell, 60); }
      else if (d.board === "error") ctx.report(cell.line, "The code failed: " + d.message);
      else if (d.board === "set") ctx.set({ [d.name]: d.value }, true);
    };
    root.addEventListener("message", hear);
    /* 안쪽 스타일이 먼저, 쓴 것이 나중이라 덮어쓸 수 있다 */
    frame.srcdoc = FRAME_HEAD + "<style>html,body{margin:0;height:100%;color:var(--ink);background:transparent;font:16px/1.5 'Wanted Sans',Pretendard,system-ui,sans-serif}canvas,svg{display:block;max-width:100%}</style><script>" + FRAME_API + "</" + "script>" + cell.html;
    return { el: frame, update: () => send(false), theme: () => send(true), wait: loaded, destroy: () => root.removeEventListener("message", hear) };
  }

  /* ---------- 한 단계 ---------- */
  /* opts: values（지금 값）, open（몇 묶음까지 펼쳤나）, answers（고른 답）, photo(box)→요소, onValues, onOpen, onAnswer, quiet（움직이지 않음） */
  function mount(host, step, opts) {
    opts = opts || {};
    const env = step.env, el = node("div", "bd"), problems = [], updates = [], plots = [], codes = [], goals = [];
    const params = new Map(env.params.map((p) => [p.name, p])), values = Object.fromEntries(env.params.map((p) => [p.name, p.value]));
    const first = Object.assign({}, values);
    Object.entries(opts.values || {}).forEach(([k, v]) => { if (params.has(k) && Number.isFinite(v)) values[k] = clamp(params.get(k), v); });
    const report = (line, message) => { if (!problems.some((p) => p.line === line && p.message === message)) problems.push({ line, message }); };
    const all = () => { const out = {}; env.names.forEach(({ name }) => { if (!(name in out)) try { out[name] = Plot.liveValue(name, env.doc)(values); } catch (e) { /* 함수 */ } }); return out; };
    const sliders = Object.fromEntries(step.uses.map((n) => [n, params.get(n)]).map(([n, p]) => [n, { min: p.min, max: p.max, step: p.step }]));
    const live = (up) => { if (up) updates.push(up); };
    const ctx = { step, el, all, report, set(patch, done) { stop(Object.keys(patch)); set(patch, done); } };
    let simulation, dead = false, frame = 0, glideFrame = 0;
    const clock = step.uses.find(n => params.get(n).play);
    const playing = root.StudyBoardClock.create({
      params, read: () => values, write: (patch, done) => set(patch, done, true), paint: paintPlay,
    });
    const tools = opts.quiet ? null : root.StudyPractice?.controls({ first, values, step, live, t, Plot,
      stop, presets: () => simulation?.presets() || [], ask: opts.askComparison });

    function clamp(p, v) { return Math.min(p.max, Math.max(p.min, v)); }
    const snap = (p, v) => Number(clamp(p, p.min + Math.round((v - p.min) / p.step) * p.step).toPrecision(12));
    function refresh() { if (frame) cancelAnimationFrame(frame); frame = 0; if (!dead) { updates.forEach((up) => up(values)); } }
    /* 값이 여러 번 바뀌어도 한 장면에 한 번만 다시 그린다. now 면 바로 */
    function set(next, done, now) {
      let changed = false;
      for (const [k, v] of Object.entries(next || {})) if (params.has(k) && Number.isFinite(v) && values[k] !== clamp(params.get(k), v)) { values[k] = clamp(params.get(k), v); changed = true; }
      if (changed) { if (now) { refresh(); } else if (!frame) frame = requestAnimationFrame(refresh); }
      if (changed || done) goals.forEach((g) => g.check(!!done));
      if ((changed || done) && opts.onValues) opts.onValues(Object.assign({}, values), !!done);
    }

    /* 그림에서 color 만 남기고 나머지 색을 흐린다. 그 색이 없는 그림은 그대로 둔다. 빈 값이면 모두 제 색 */
    const pictures = [];
    function spotlight(color) {
      const own = getComputedStyle(el), colors = Doc.COLORS.map((c) => ["--bd-" + c, own.getPropertyValue("--bd-" + c).trim(), c]);
      pictures.forEach(({ box, cell, redraw }) => {
        const on = !!color && cell.lines.some((l) => new RegExp("\\b" + color + "\\b").test(l.text));
        if (!on && !box.classList.contains("is-spot")) return;
        box.classList.toggle("is-spot", on);
        colors.forEach(([name, value, c]) => { if (on && c !== color) box.style.setProperty(name, "color-mix(in srgb, " + value + " 18%, var(--bd-paper))"); else box.style.removeProperty(name); });
        if (redraw) redraw();
      });
    }

    const paras = (cell, cls) => {
      const box = node("div", cls);
      box.setAttribute("data-st-text", "");
      let ul = null;
      cell.paras.forEach((p) => {
        if (p.list) { if (!ul) box.append(ul = node("ul")); const li = node("li"); ul.append(li); live(writeRich(li, p.text, env)); } else { ul = null; const q = node("p"); box.append(q); live(writeRich(q, p.text, env)); }
      });
      return box;
    };
    const DRAW = {
      text: (cell) => paras(cell, "bd-text"),
      note: (cell) => paras(cell, "bd-note"),
      eq(cell) {
        const box = node("div", "bd-eq" + (cell.rows.length > 1 ? " is-list" : ""));
        const { list, sentence } = cell.pieces || { list: [] };
        cell.rows.forEach((r, i) => {
          const row = node("div", "bd-eq-row"), tex = node("div", "bd-eq-tex");
          row.append(tex); box.append(row);
          live(writeTex(tex, r.tex, true, env, list.filter((p) => p.row === i)));
          if (tex.querySelector(".katex-error")) report(r.n, "This TeX does not work: " + (tex.querySelector(".katex-error").title || "").replace(/^ParseError: KaTeX parse error: /, "").slice(0, 160));
          if (r.note) { const note = node("div", "bd-eq-note"); note.setAttribute("data-st-text", ""); row.append(note); live(writeRich(note, r.note, env)); }
        });
        const said = Pieces.list(list, sentence, (el, text) => live(writeRich(el, text, env)));
        if (cell.legend && cell.legend.length) said.push(Symbols.legend(cell.legend, t("字母的意思"), { unit: unitWords, write: (el, text) => live(writeRich(el, text, env)), tex: (el, tex) => live(writeTex(el, tex, false, env)) }));
        if (said.length) { const under = node("div", "bd-legend"); under.setAttribute("data-st-text", ""); under.append(...said); box.append(under); }
        return box;
      },
      plot(cell, inRow) {
        const box = node("div", "bd-plot" + (cell.dimension === 3 ? " is-3d" : ""));
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", cell.dimension === 3 ? t("三维图，可以拖动旋转") : t("图，可以拖动和缩放"));
        /* 원고의 줄은 요소가 화면에 붙은 뒤에 그린다: 폭을 알아야 한다 */
        later.push(() => {
          const used = Doc.paramsFor(step, cell);
          // Scene retains its input until the next draw. Write only to the inactive buffer.
          let front = { ...values }, back = { ...values };
          const plot = Plot.mountPlot(box, { source: cell.source, defines: cell.defines, values: front, height: cell.height || (inRow ? 300 : 360), sliders, onPull: (v, done) => { stop(Object.keys(v)); set(v, done); } });
          plots.push({ plot, cell });
          tools?.plot(box, cell);
          pictures.push({ box, cell, redraw: () => plot.resize() });
          if (used.length) live(() => {
            if (!used.some(n => front[n] !== values[n])) return;
            Object.assign(back, values);
            plot.setValues(back);
            const previous = front; front = back; back = previous;
          });
        });
        return box;
      },
      svg(cell) {
        const { el: svg, updates: ups } = drawSvg(cell, env, report);
        ups.forEach(live); ups.forEach((up) => up(values));
        const box = node("div", "bd-figure"); box.append(svg);
        pictures.push({ box, cell });
        return box;
      },
      result(cell) {
        if (!cell.result) return node("p", "bd-missing", esc(t("数据格式有误")));
        const box = node("div");
        root.StudyBoardResult.mount(box, cell.result, t);
        return box;
      },
      table(cell) {
        const box = node("div", "bd-table"), table = node("table");
        box.setAttribute("data-st-text", "");
        cell.rows.forEach((r, i) => {
          const tr = node("tr", r.on ? "is-on" : "");
          r.cells.forEach((c) => { const td = node(i ? "td" : "th"); if (!i) td.scope = "col"; tr.append(td); live(writeRich(td, c, env)); });
          table.append(tr);
        });
        box.append(table);
        return box;
      },
      photo(cell) {
        const box = node("figure", "bd-photo"), img = opts.photo && opts.photo(cell.box);
        if (img) box.append(img); else box.append(node("p", "bd-missing", esc(t("这里显示原书的题目图"))));
        if (cell.caption) { const cap = node("figcaption"); box.append(cap); live(writeRich(cap, cell.caption, env)); }
        return box;
      },
      code(cell) {
        const box = node("div", "bd-codebox"), made = drawCode(cell, ctx);
        codes.push(made); live(made.update); box.append(made.el);
        return box;
      },
      ask: drawAsk, goal: drawGoal,
      row(cell) {
        const box = node("div", "bd-row is-" + cell.cells.length);
        if (cell.widths.length) box.style.setProperty("--cols", cell.widths.map((w) => "minmax(0," + w + "fr)").join(" "));
        cell.cells.forEach((c) => box.append(draw(c, true)));
        return box;
      },
    };
    DRAW.plot3d = DRAW.plot;
    const later = [];
    function draw(cell, inRow) {
      let made;
      try { made = DRAW[cell.kind](cell, inRow); } catch (e) { report(cell.line, String(e.message || e)); made = node("div"); }
      made.classList.add("bd-cell"); made.dataset.line = cell.line;
      return made;
    }

    /* ---------- 묻기: 먼저 짐작하고, 고르면 까닭을 말한다 ---------- */
    function drawAsk(cell) {
      const box = node("div", "bd-ask"), q = node("p", "bd-ask-q"), list = node("div", "bd-ask-list"), why = node("p", "bd-ask-why");
      const id = "bd-q-" + step.id + "-" + cell.line;
      q.id = id; q.setAttribute("data-st-text", ""); list.setAttribute("role", "group"); list.setAttribute("aria-labelledby", id);
      why.setAttribute("role", "status"); why.hidden = true;
      live(writeRich(q, cell.question, env));
      const pick = (k, quiet) => {
        const c = cell.choices[k];
        [...list.children].forEach((b, i) => {
          b.setAttribute("aria-pressed", String(i === k));
          b.classList.remove("is-wrong", "is-right");
          if (i === k) b.classList.add(c.right ? "is-right" : "is-wrong");
          if (c.right && cell.choices[i].right) b.classList.add("is-right");
        });
        const line = c.why || (c.right ? t("对，就是这样。") : t("不是这个。看看下面的图，再想一想。"));
        why.hidden = false; why.className = "bd-ask-why " + (c.right ? "is-right" : "is-wrong");
        writeRich(why, line, env);
        if (!quiet) { if (opts.onAnswer) opts.onAnswer(cell.line, k, c.right); if (open < step.parts.length) reveal(open + 1); }
      };
      cell.choices.forEach((c, k) => {
        const b = node("button", "bd-choice"); b.type = "button"; b.setAttribute("aria-pressed", "false");
        const mark = node("span", "bd-choice-mark", icon(c.right ? ICON.right : ICON.wrong)), words = node("span");
        b.append(mark, words); live(writeRich(words, c.text, env));
        b.addEventListener("click", () => pick(k));
        list.append(b);
      });
      const unsure = node("button", "bd-link", esc(t("还不确定")));
      unsure.type = "button";
      unsure.addEventListener("click", () => {
        why.className = "bd-ask-why"; why.hidden = false;
        why.textContent = t("先看看下面的变化，再选一次。");
        if (open < step.parts.length) reveal(open + 1);
      });
      box.append(q, list, unsure, why);
      const old = (opts.answers || {})[cell.line];
      if (old != null && cell.choices[old]) pick(old, true);
      return box;
    }

    /* ---------- 해 보기: 값을 움직여 목표를 맞춘다 ---------- */
    function drawGoal(cell) {
      const box = node("div", "bd-goal"), text = node("p", "bd-goal-text"), foot = node("div", "bd-goal-foot"), say = node("p", "bd-goal-say"), show = node("button", "bd-link");
      text.setAttribute("data-st-text", ""); say.setAttribute("role", "status");
      show.type = "button"; show.textContent = t("看答案");
      live(writeRich(text, cell.text, env));
      foot.append(say, show); box.append(text, foot);
      let was = null, shown = false;
      const near = () => cell.wrong.find((w) => Object.entries(w.set).every(([k, v]) => { const p = params.get(k); return Math.abs(values[k] - v) <= Math.max(p.step * 1.01, (p.max - p.min) * 0.05); }));
      const tell = (kind, words) => { const key = kind + words; if (was === key) return; was = key; box.className = "bd-goal bd-cell" + (kind ? " is-" + kind : ""); writeRich(say, words, env); };
      const check = (done) => {
        if (cell.done?.(values)) {
          tell("done", shown ? t("这就是答案的位置。再自己动一动看看。") : cell.praise || t("做到了！"));
          if (!shown && opts.onAnswer) opts.onAnswer(cell.line, 1, true);
          if (open < step.parts.length) reveal(open + 1);
          return;
        }
        if (!done) { if (box.classList.contains("is-done")) tell("", t("还没到")); return; }
        if (!shown && cell.done && cell.right && !cell.done({ ...values, ...cell.right })) {
          tell("wrong", t("其他数值改变了，先恢复初始值再试。"));
          return;
        }
        const w = near();
        tell(w && w.note ? "wrong" : "", (w && w.note) || t("还没到"));
      };
      tell("", t("拖动滑块或图上的大圆点"));
      show.addEventListener("click", () => {
        const target = Doc.goalTarget(cell, values, first);
        if (target) { shown = true; glide(target); }
      });
      goals.push({ cell, check, show: () => show.click() });
      return box;
    }
    /* 값을 정답까지 부드럽게 옮긴다: 어디서 어디로 가는지 보이게 */
    function glide(to) {
      stop();
      if (opts.quiet || still()) return set(to, true, true);
      const from = Object.assign({}, values), start = performance.now();
      const tick = (now) => {
        if (dead) return;
        const k = Math.min(1, (now - start) / 900), e = 1 - Math.pow(1 - k, 3);
        set(Object.fromEntries(Object.entries(to).map(([n, v]) => [n, from[n] + (v - from[n]) * e])), k === 1);
        glideFrame = k < 1 ? requestAnimationFrame(tick) : 0;
      };
      glideFrame = requestAnimationFrame(tick);
    }

    /* ---------- 슬라이더 ---------- */
    const rows = new Map();
    function sliderBar() {
      if (!step.uses.length) return null;
      const bar = node("div", "bd-sliders");
      step.uses.forEach((name) => {
        const p = params.get(name), row = node("div", "bd-slider bd-ref bd-n-" + name + " bd-c-" + env.colors[name]), id = "bd-s-" + step.id + "-" + name;
        const label = node("label", "bd-slider-name", katexHtml(nameTex(name)) + (p.label ? "<span>" + esc(p.label) + "</span>" : "")), input = node("input"), out = node("output", "bd-slider-value"), play = node("button", "bd-slider-play");
        label.htmlFor = input.id = id; out.htmlFor = id;
        Object.assign(input, { type: "range", min: p.min, max: p.max, step: "any" });
        play.type = "button";
        input.addEventListener("input", () => {
          const next = snap(p, input.valueAsNumber);
          stop([name]);
          set({ [name]: next });
        });
        input.addEventListener("change", () => set({}, true));
        input.addEventListener("keydown", (e) => {
          const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
          if (!d) return;
          e.preventDefault(); e.stopPropagation(); stop([name]); set({ [name]: snap(p, values[name] + d * p.step) }, true);
        });
        play.addEventListener("click", () => (playing.has(name) ? stop([name]) : start(name)));
        row.append(label, input, out, play);
        bar.append(row);
        let displayed;
        const paint = () => {
          if (displayed === values[name]) return;
          displayed = values[name];
          input.value = values[name]; out.textContent = Plot.formatValue(values[name]);
          input.style.setProperty("--fill", ((values[name] - p.min) / (p.max - p.min)) * 100 + "%");
          input.setAttribute("aria-valuetext", out.textContent);
        };
        rows.set(name, { play }); live(paint); paint(); paintPlay(name);
        if (name === clock && !opts.quiet) { play.hidden = true; row.classList.add("is-timeline"); }
      });
      if (clock && !opts.quiet) {
        simulation = root.StudyBoardSimulation.mount({ params, names: step.uses, values, first, set, stop, start,
          clock: playing, storage: opts.simulation, t });
        bar.append(simulation.el);
      } else {
        const reset = node("button", "bd-link bd-reset", icon(ICON.reset) + esc(t("恢复初始值")));
        reset.type = "button"; reset.addEventListener("click", () => { stop(); set(first, true); });
        bar.append(reset); live(() => { reset.hidden = step.uses.every((n) => values[n] === first[n]); });
      }
      tools?.changes(bar);
      return bar;
    }
    function paintPlay(name) {
      const b = rows.get(name).play, on = playing.has(name), text = on ? t("暂停") : t("自动播放");
      b.innerHTML = icon(on ? ICON.pause : ICON.play); b.title = text; b.setAttribute("aria-label", text + " " + name);
      if (name === clock) simulation?.paint();
    }
    /* 시계처럼 흐르는 값（play）은 처음부터 끝까지 되풀이하고, 나머지는 오갔다 한다 */
    function start(name) {
      cancelAnimationFrame(glideFrame); glideFrame = 0;
      playing.start(name);
    }
    function stop(names) {
      cancelAnimationFrame(glideFrame); glideFrame = 0;
      playing.stop(names);
    }

    /* ---------- 펼치기 ---------- */
    let open = 0;
    const partEls = step.parts.map(() => null);
    function reveal(n) {
      const to = Math.max(1, Math.min(step.parts.length, n));
      for (let k = open; k < to; k++) {
        const part = partEls[k] = node("div", "bd-part" + (open && !opts.quiet ? " is-new" : ""));
        el.insertBefore(part, bar);
        step.parts[k].forEach((c) => part.append(draw(c, false)));
        later.splice(0).forEach((fn) => fn());
      }
      const grew = to > open && open > 0;
      open = Math.max(open, to); refresh();
      if (grew && opts.onOpen) opts.onOpen(open, partEls[open - 1]);
    }
    const bar = sliderBar() || node("div", "bd-sliders is-empty");
    el.append(bar); host.append(el);
    reveal(opts.open || 1);
    /* 이름에 손을 대면 같은 이름이 모두 밝아진다: 식의 a 와 그래프의 a 와 슬라이더가 한 가지임을 보인다 */
    const lit = (e) => {
      const ref = e.type === "pointerover" && e.target.closest && e.target.closest(".bd-ref"), name = ref && (/bd-n-(\S+)/.exec(ref.getAttribute("class")) || [])[1];
      el.querySelectorAll(".is-lit").forEach((x) => x.classList.remove("is-lit"));
      if (name) el.querySelectorAll(".bd-n-" + name).forEach((x) => x.classList.add("is-lit"));
    };
    el.addEventListener("pointerover", lit); el.addEventListener("pointerleave", lit);
    if (env.symbols && env.symbols.size) Symbols.tips(el, env.symbols, { unit: unitWords, write: (box, text) => { const up = writeRich(box, text, env); if (up) up(values); } });
    Pieces.focus(el, spotlight);
    const pauseHidden = () => { if (document.hidden) stop(); };
    if (!opts.quiet) document.addEventListener("visibilitychange", pauseHidden);
    if (simulation && !still() && !document.hidden && !Object.hasOwn(opts.values || {}, clock)) start(clock);

    const mine = (cell, line) => (line > cell.defines ? cell.lines[line - 1 - cell.defines].n : cell.line);
    return {
      el, step, values: () => Object.assign({}, values), set: (v, done) => { stop(); set(v, done !== false, true); },
      open: () => open, more: () => step.parts.length - open, reveal, goals, stop: () => stop(),
      resize: () => { plots.forEach(({ plot }) => plot.resize()); codes.forEach((c) => c.theme()); },
      /* 다 그려질 때까지 기다린 뒤, 안 되는 줄들 */
      async problems() {
        await Promise.all(codes.map((c) => c.wait));
        const seen = problems.slice();
        plots.forEach(({ plot, cell }) => plot.problems().forEach((p) => seen.push({ line: mine(cell, p.line), message: p.message, empty: !!p.empty })));
        return seen;
      },
      flush: () => { refresh(); plots.forEach(({ plot }) => plot.flush()); },
      destroy() {
        dead = true;
        document.removeEventListener("visibilitychange", pauseHidden);
        playing.destroy(); simulation?.destroy(); tools?.destroy();
        cancelAnimationFrame(glideFrame); cancelAnimationFrame(frame);
        plots.forEach(({ plot }) => plot.destroy()); codes.forEach(c => c.destroy()); el.remove();
      },
    };
  }

  if (Plot && root.katex) Plot.setLabelMath((text) => text.split(/(\$[^$]+\$)/g).map((p, i) => (i % 2 ? katexHtml(p.slice(1, -1), false) : esc(p.replace(/\$/g, "")))).join(""));
  root.StudyBoard = { parse: Doc.parse, mount, nameTex, plainTitle: (s) => String(s || "").replace(/\*\*|\$/g, "").replace(Doc.holes, (_, n, shown) => shown || n) };
})(typeof self !== "undefined" ? self : this);
