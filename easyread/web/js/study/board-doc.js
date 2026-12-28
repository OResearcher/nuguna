/* 보드 원고（해설 하나의 글）를 읽어 단계와 칸으로 나눈다. 그리지는 않는다（board.js）.
   식과 이름의 뜻은 그래프 엔진（vendor/study-plot.js, StudyPlot）에 맡겨, 글·수식·그래프가 같은 값을 쓴다.
   문법은 easyread/study/board/cards/*.md 가 AI 에게 알려 준다. 바꾸면 거기도 바꾼다.
   오류 글은 AI 가 읽고 고치는 것이라 영어 한 줄이다. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make;
  else root.StudyBoardDoc = make(root.StudyPlot, root.StudyBoardSymbols, root.StudyBoardPieces);
})(typeof self !== "undefined" ? self : this, function (Plot, Symbols, Pieces) {
  "use strict";
  const CELLS = ["plot", "plot3d", "eq", "text", "note", "ask", "goal", "svg", "table", "result", "photo", "code", "row", "symbols"];
  const BLOCK_ONLY = ["plot", "plot3d", "svg", "table", "code", "row", "symbols"];
  const COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"];
  /* 색을 적지 않은 슬라이더에 차례로 준다 */
  const AUTO = ["orange", "blue", "green", "purple", "teal", "pink", "red", "yellow"];
  const MAX_STEPS = 24, MAX_CHARS = 60000;

  const indentOf = (line) => /^[ \t]*/.exec(line)[0].replace(/\t/g, "  ").length;
  const isBlank = (line) => !line.trim();
  const isComment = (line) => /^\s*#(?!#)/.test(line);
  const wordOf = (line) => (/^\s*([a-z][a-z0-9]*)(?=\s|$)/.exec(line) || [])[1] || "";

  /* ---------- 값과 식 ---------- */
  /* defs: [{n, text}] → 이름이 정의된 자리. 그래프·글·조건이 모두 이것으로 계산한다 */
  function envOf(defs) {
    const doc = Plot.parsePlot(defs.map((d) => d.text).join("\n"));
    const at = (line) => (defs[line - 1] || {}).n || 0;
    const errors = doc.errors.map((e) => ({ line: at(e.line), message: e.message }));
    const params = [], colors = {};
    let auto = 0;
    const number = (expr) => { try { return Plot.toJs(expr, [], Plot.scopeOf(doc)).evaluate(); } catch (e) { return NaN; } };
    for (const st of doc.statements) {
      if (st.type !== "parameter" && st.type !== "function") {
        errors.push({ line: at(st.line), message: "Only values (a = 1) and functions (f(t) = …) can stand here; put drawings inside a plot cell" });
        continue;
      }
      if (st.attributes.color) colors[st.name] = st.attributes.color;
      if (st.type !== "parameter" || !st.range) continue;
      const min = number(st.range.min), max = number(st.range.max), value = number(st.value);
      if (!(max > min) || !Number.isFinite(value)) { errors.push({ line: at(st.line), message: `The range of ${st.name} does not work` }); continue; }
      if (value < min || value > max) errors.push({ line: at(st.line), message: `${st.name} = ${value} is outside its own range [${min}, ${max}]` });
      if (!colors[st.name]) colors[st.name] = AUTO[auto++ % AUTO.length];
      const given = st.step ? number(st.step) : NaN;
      params.push({ name: st.name, min, max, value, step: given > 0 ? given : niceStep(min, max), label: (st.attributes.label || "").replace(new RegExp("^" + st.name + "\\s*[:=]\\s*"), ""), play: !!st.attributes.play, line: at(st.line) });
    }
    return { doc, errors, params, colors, defs, names: doc.statements.filter((s) => s.name).map((s) => ({ name: s.name, line: at(s.line) })) };
  }
  function niceStep(min, max) {
    const raw = (max - min) / 100, p = Math.pow(10, Math.floor(Math.log10(raw)));
    return Number(((raw / p < 1.5 ? 1 : raw / p < 3.5 ? 2 : raw / p < 7.5 ? 5 : 10) * p).toPrecision(1));
  }
  /* "a > 1 and |p - 2| <= 0.1" → 값들을 받아 참·거짓 */
  function condition(source, doc) {
    const any = source.split(/\bor\b/).map((part) => part.split(/\band\b/).map((one) => {
      const bits = one.split(/(<=|>=|!=|==|=|<|>)/);
      if (bits.length < 3) throw new Error(`"${one.trim()}" is not a comparison, e.g. abs(p - 2) < 0.1`);
      const sides = bits.filter((_, i) => i % 2 === 0).map((s) => Plot.liveValue(s, doc)), ops = bits.filter((_, i) => i % 2);
      return (values) => ops.every((op, i) => {
        const a = sides[i](values), b = sides[i + 1](values);
        if (op === "<") return a < b;
        if (op === ">") return a > b;
        if (op === "<=") return a <= b + 1e-9;
        if (op === ">=") return a >= b - 1e-9;
        const same = Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
        return op === "!=" ? !same : same;
      });
    }));
    return (values) => any.some((all) => all.every((test) => test(values)));
  }
  /* "p = 2.5, q = 1" → {p: 2.5, q: 1} */
  function settings(source, env) {
    const out = {};
    for (const part of source.split(",")) {
      const m = /^\s*([A-Za-z]\w*)\s*=\s*(.+?)\s*$/.exec(part);
      if (!m) throw new Error(`Write name = value here, not "${part.trim()}"`);
      const p = env.params.find((x) => x.name === m[1]);
      if (!p) throw new Error(`"${m[1]}" has no slider; give it a range like ${m[1]} = 1 in [0, 5]`);
      const v = Plot.liveValue(m[2], env.doc)();
      if (!(v >= p.min && v <= p.max)) throw new Error(`${m[1]} = ${m[2]} is outside its range [${p.min}, ${p.max}]`);
      out[m[1]] = v;
    }
    return out;
  }

  /* ---------- 칸 ---------- */
  const splitBar = (text) => {  // $…$ 와 @{…} 안의 | 는 글자다
    const out = [""];
    let math = false, deep = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === "$") math = !math;
      if (ch === "{" && (deep || text[i - 1] === "@")) deep++; else if (ch === "}" && deep) deep--;
      if (ch === "|" && !math && !deep) out.push(""); else out[out.length - 1] += ch;
    }
    return out.map((s) => s.trim());
  };
  function readAsk(cell, fail) {
    const choices = [];
    const add = (text, n) => {
      const right = /^\*/.test(text), [label, why] = text.replace(/^[*-]\s*/, "").split(/\s+=>\s+/);
      if (label) choices.push({ text: label.trim(), right, why: (why || "").trim(), n });
    };
    const [question, ...inline] = splitBar(cell.arg);
    inline.forEach((c) => add(c, cell.line));
    cell.lines.forEach((l) => { if (!isBlank(l.text)) add(l.text.trim(), l.n); });
    if (!question) fail(cell.line, "ask needs a question");
    if (choices.length < 2) fail(cell.line, "ask needs at least two choices: ask Question? | *right | wrong");
    else if (choices.filter((c) => c.right).length !== 1) fail(cell.line, "Mark exactly one choice of ask with *");
    return Object.assign(cell, { question, choices });
  }
  function readGoal(cell, env, fail) {
    const out = Object.assign(cell, { text: cell.arg, done: null, right: null, wrong: [], praise: "" });
    for (const l of cell.lines) {
      const m = /^\s*(done|right|wrong)\s+(.+)$/.exec(l.text);
      if (isBlank(l.text)) continue;
      if (!m) { fail(l.n, "Inside goal write done, right or wrong lines"); continue; }
      const [body, note] = splitBar(m[2].replace(/\|([^|]*)\|(?=\s*(?:<|>|=))/g, "abs($1)"));
      try {
        if (m[1] === "done") { out.done = condition(body, env.doc); out.doneSource = body; out.doneLine = l.n; out.praise = note || ""; }
        else if (m[1] === "right") { out.right = settings(body, env); out.rightLine = l.n; }
        else out.wrong.push({ set: settings(body, env), note: note || "", n: l.n });
      } catch (e) { fail(l.n, e.message); }
    }
    if (!out.text) fail(cell.line, "goal needs a sentence that says what to do");
    if (!out.done && !cell.lines.some((l) => /^\s*done\b/.test(l.text))) fail(cell.line, "goal needs a done line, e.g. done abs(p - 2.5) < 0.1");
    if (!out.right && !cell.lines.some((l) => /^\s*right\b/.test(l.text))) fail(cell.line, "goal needs a right line with the answer, e.g. right p = 2.5");
    /* 앱이 해 본다: 답을 넣으면 되고, 처음 값과 틀린 생각으로는 안 돼야 한다 */
    if (out.done) {
      const start = Object.fromEntries(env.params.map((p) => [p.name, p.value]));
      if (out.done(start)) fail(out.doneLine, "The goal is already met by the starting values, so there is nothing to do");
      if (out.right && !out.done(Object.assign({}, start, out.right))) fail(out.rightLine, "The right values do not meet the done condition");
      for (const w of out.wrong) if (out.done(Object.assign({}, start, w.set))) fail(w.n, "These wrong values meet the done condition, so the mistake would be praised");
    }
    return out;
  }
  function readTable(cell, fail) {
    const rows = cell.lines.filter((l) => !isBlank(l.text)).map((l) => {
      const on = /^\s*\*\s/.test(l.text);
      return { n: l.n, on, cells: splitBar(l.text.trim().replace(/^\*\s+/, "")) };
    });
    if (!rows.length) fail(cell.line, "table needs rows: one line per row, cells separated by |");
    const width = rows.length ? rows[0].cells.length : 0;
    rows.forEach((r) => { if (r.cells.length !== width) fail(r.n, `This row has ${r.cells.length} cells but the first row has ${width}`); });
    return Object.assign(cell, { rows });
  }

  /* 들여쓴 줄 묶음 → 칸 목록. base 는 칸이 시작하는 들여쓰기 */
  function readCells(lines, ctx) {
    const cells = [], defs = [];
    let i = 0;
    while (i < lines.length) {
      const { n, text } = lines[i];
      if (isBlank(text) || isComment(text)) { i++; continue; }
      const word = wordOf(text), indent = indentOf(text);
      if (/^\s*---+\s*$/.test(text)) { cells.push({ kind: "break", line: n }); i++; continue; }
      let j = i + 1;
      while (j < lines.length && (isBlank(lines[j].text) || indentOf(lines[j].text) > indent)) j++;
      /* "text = 1" 같은 줄은 칸이 아니라 정의다 */
      if (!CELLS.includes(word) || /^\s*[a-z0-9]+\s*=/.test(text)) {
        defs.push({ n, text: text.trim() });
        for (let k = i + 1; k < j; k++) if (!isBlank(lines[k].text) && !isComment(lines[k].text)) ctx.fail(lines[k].n, "This line is indented but belongs to no cell");
        i = j; continue;
      }
      let body = lines.slice(i + 1, j);
      while (body.length && isBlank(body[body.length - 1].text)) body = body.slice(0, -1);
      const least = Math.min(...body.filter((l) => !isBlank(l.text)).map((l) => indentOf(l.text)));
      body = body.map((l) => ({ n: l.n, text: isBlank(l.text) ? "" : l.text.replace(/\t/g, "  ").slice(least) }));
      const arg = text.trim().slice(word.length).trim();
      if (BLOCK_ONLY.includes(word) && !body.length) ctx.fail(n, `${word} is empty; indent its lines below it`);
      cells.push({ kind: word, line: n, arg, lines: body });
      i = j;
    }
    return { cells, defs };
  }

  const plotDocs = new WeakMap();
  function readCell(cell, env, ctx) {
    const fail = ctx.fail;
    if (cell.kind === "symbols") { fail(cell.line, "symbols stands above the first step or directly in a step, not inside a row"); return cell; }
    if (cell.kind === "row") {
      const inner = readCells(cell.lines, ctx);
      inner.defs.forEach((d) => fail(d.n, "A row holds cells only (plot, text, …); define values above it"));
      const widths = cell.arg ? cell.arg.split(/\s+/).map(Number) : [];
      if (widths.some((w) => !(w > 0)) || (widths.length && widths.length !== inner.cells.length)) fail(cell.line, `row widths must be ${inner.cells.length} numbers, e.g. row 2 1`);
      if (inner.cells.length > 3) fail(cell.line, "A row holds at most three cells");
      return Object.assign(cell, { widths, cells: inner.cells.filter((c) => c.kind !== "break").map((c) => (c.kind === "row" ? (fail(c.line, "A row cannot hold another row"), c) : readCell(c, env, ctx))) });
    }
    if (cell.kind === "plot" || cell.kind === "plot3d") {
      const height = cell.arg ? Number(cell.arg) : 0;
      if (cell.arg && !(height >= 120 && height <= 900)) fail(cell.line, `${cell.kind} takes a height from 120 to 900, not "${cell.arg}"`);
      cell.height = height || 0;
      cell.source = env.defs.map((d) => d.text).concat(cell.lines.map((l) => l.text)).join("\n");
      cell.defines = env.defs.length;
      const doc = Plot.parsePlot(cell.source);
      plotDocs.set(cell, doc);
      doc.errors.filter((e) => e.line > cell.defines).forEach((e) => fail(cell.lines[e.line - 1 - cell.defines].n, e.message));
      const drawn = doc.statements.filter((s) => s.line > cell.defines);
      drawn.forEach((s) => {
        const n = cell.lines[s.line - 1 - cell.defines].n;
        if (s.type === "parameter" && s.range) fail(n, "Sliders belong to the step, not to one plot: move this line above the cells");
        for (const text of [s.attributes.label, s.text]) if (text) try { Plot.liveText(text, doc); } catch (e) { fail(n, e.message); }
      });
      if (cell.lines.length && !doc.errors.length && !drawn.some((s) => !["parameter", "view"].includes(s.type))) fail(cell.line, "This plot draws nothing");
      if (cell.kind === "plot3d" && drawn.length && doc.dimension !== 3) fail(cell.line, "Nothing here uses z; use plot for a 2D graph");
      cell.dimension = doc.dimension;
      return cell;
    }
    if (cell.kind === "ask") readAsk(cell, fail);
    else if (cell.kind === "goal") readGoal(cell, env, fail);
    else if (cell.kind === "table") readTable(cell, fail);
    else if (cell.kind === "result") {
      const id = cell.arg, item = ctx.results?.[id];
      if (cell.lines.length || !/^[a-f0-9]{64}$/.test(id)) fail(cell.line, "Use the exact result line from program, without an indented body");
      else if (item?.id !== id || !["table", "series"].includes(item.kind)) fail(cell.line, "Unknown calculation result. Use a result from this board or session.");
      else if (++ctx.resultCount > 8) fail(cell.line, "Split the results across steps (at most 8 per step)");
      else cell.result = item;
    }
    else if (cell.kind === "eq") {
      const cut = cell.lines.findIndex((l) => /^pieces\s*$/.test(l.text)), below = cut < 0 ? [] : cell.lines.slice(cut + 1).filter((l) => !isBlank(l.text) && !isComment(l.text));
      const rows = [{ n: cell.line, text: cell.arg }].concat(cut < 0 ? cell.lines : cell.lines.slice(0, cut)).filter((l) => !isBlank(l.text));
      below.filter((l) => !indentOf(l.text)).forEach((l) => fail(l.n, "Indent the lines under pieces; pieces comes after the equations"));
      cell.rows = rows.map((l) => { const [tex, note] = splitNote(l.text); return { n: l.n, tex, note }; });
      if (!rows.length) fail(cell.line, "eq needs TeX after it or on indented lines below it");
      else if (cut >= 0) cell.pieces = Pieces.read(below.map((l) => ({ n: l.n, cells: splitBar(l.text.trim()) })), cell.rows, (tex) => texRefs(tex, env), fail);
    } else if (cell.kind === "text" || cell.kind === "note") {
      cell.paras = paragraphs([{ n: cell.line, text: cell.arg }].concat(cell.lines));
      if (!cell.paras.length) fail(cell.line, `${cell.kind} is empty`);
    } else if (cell.kind === "svg") {
      const m = /^(\d+)\s+(\d+)$/.exec(cell.arg);
      if (!m) fail(cell.line, "svg needs its size: svg 600 300");
      cell.size = m ? [+m[1], +m[2]] : [600, 300];
      cell.markup = cell.lines.map((l) => l.text).join("\n");
    } else if (cell.kind === "code") {
      const height = Number(cell.arg || 320);
      if (!(height >= 80 && height <= 900)) fail(cell.line, "code takes a height from 80 to 900");
      cell.height = height || 320;
      cell.html = cell.lines.map((l) => l.text).join("\n");
    } else if (cell.kind === "photo") {
      const [box, caption] = splitBar(cell.arg);
      const nums = box ? box.split(/\s+/).map(Number) : [];
      if (nums.length && (nums.length !== 4 || nums.some((v) => !(v >= 0 && v <= 1000)) || nums[2] <= nums[0] || nums[3] <= nums[1])) fail(cell.line, "photo takes four numbers from 0 to 1000 (x0 y0 x1 y1 inside the problem picture) or nothing");
      Object.assign(cell, { box: nums.length === 4 ? nums : null, caption: caption || "" });
    }
    live(cell).forEach(({ n, text }) => holes(text, env, (m) => fail(n, m)));
    return cell;
  }
  /* 식 옆의 쉬운 말은 " // " 뒤에 쓴다（| 는 식에서 쓴다） */
  function splitNote(text) {
    const at = text.indexOf(" // ");
    return at < 0 ? [text.trim(), ""] : [text.slice(0, at).trim(), text.slice(at + 4).trim()];
  }
  function paragraphs(lines) {
    const out = [];
    let now = null;
    for (const l of lines) {
      const text = l.text.trim();
      if (!text) { now = null; continue; }
      const item = /^[-•]\s+(.*)$/.exec(text);
      if (item) { out.push(now = { list: true, n: l.n, text: item[1] }); continue; }
      if (now && !(now.list && !/^\s/.test(l.text))) now.text += "\n" + text;
      else out.push(now = { list: false, n: l.n, text });
    }
    return out;
  }
  /* 칸 안에서 {{식}} 과 @{이름} 을 쓸 수 있는 글들 */
  function live(cell) {
    if (cell.paras) return cell.paras;
    if (cell.rows && cell.kind === "eq") {
      const { list, sentence } = cell.pieces || { list: [] };
      return cell.rows.flatMap((r) => [{ n: r.n, text: r.tex }, { n: r.n, text: r.note }]).concat(list.map((p) => ({ n: p.n, text: p.meaning })), sentence ? [sentence] : []);
    }
    if (cell.rows) return cell.rows.flatMap((r) => r.cells.map((text) => ({ n: r.n, text })));
    if (cell.kind === "ask") return [{ n: cell.line, text: cell.question || "" }].concat((cell.choices || []).flatMap((c) => [{ n: c.n, text: c.text }, { n: c.n, text: c.why }]));
    if (cell.kind === "goal") return [{ n: cell.line, text: cell.text || "" }, { n: cell.line, text: cell.praise || "" }].concat((cell.wrong || []).map((w) => ({ n: w.n, text: w.note })));
    if (cell.kind === "svg") return cell.lines;
    if (cell.kind === "photo") return [{ n: cell.line, text: cell.caption }];
    return [];
  }
  const REF = /@\{\s*([A-Za-z][A-Za-z0-9_]*)\s*(?:\|((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*))?\}/g;
  const colorOf = (name, env) => (COLORS.includes(name) ? name : env.colors[name] || "");
  /* 수식 안의 @{이름} → 색 묶음 */
  const texRefs = (tex, env) => tex.replace(REF, (_, name, shown) => {
    const color = colorOf(name, env);
    return "\\htmlClass{bd-ref bd-n-" + name + (color ? " bd-c-" + color : "") + "}{" + (shown || Symbols.nameTex(name)) + "}";
  });
  function holes(text, env, fail) {
    if (!text) return;
    try { Plot.liveText(text, env.doc); } catch (e) { fail(e.message + " in {{ }}"); }
    for (const m of text.matchAll(REF)) {
      if (COLORS.includes(m[1]) ? !m[2] : !env.names.some((x) => x.name === m[1])) {
        fail(COLORS.includes(m[1]) ? `@{${m[1]}} colours nothing; write @{${m[1]}|the words}` : `@{${m[1]}} names no value or function defined for this step`);
      }
    }
    if (/@\{/.test(text.replace(REF, ""))) fail("Write @{name} or @{name|words}");
  }

  /* ---------- 원고 전체 ---------- */
  function parse(source, results) {
    const errors = [], fail = (line, message) => errors.push({ line, message });
    const text = String(source || "").replace(/\r\n?/g, "\n");
    if (text.length > MAX_CHARS) fail(1, `The board is too long (${text.length} characters, at most ${MAX_CHARS})`);
    const lines = text.split("\n").map((t, i) => ({ n: i + 1, text: t.replace(/\s+$/, "") }));
    const cut = lines.findIndex((l) => /^===/.test(l.text)), headEnd = cut < 0 ? lines.length : cut;
    let title = "";
    const top = [], symbolLines = [];
    let inSymbols = false;
    for (const l of lines.slice(0, headEnd)) {
      if (isBlank(l.text) || isComment(l.text)) continue;
      if (inSymbols && indentOf(l.text)) { symbolLines.push(l); continue; }
      inSymbols = /^symbols$/.test(l.text);
      if (inSymbols) continue;
      const m = /^title\s+(.+)$/.exec(l.text);
      if (m) title = m[1].trim(); else top.push({ n: l.n, text: l.text.trim() });
    }
    if (!title) fail(1, "The board needs a first line: title What the learner will understand");
    if (cut < 0) fail(1, "No steps yet; a step starts with === id Its title");
    const base = envOf(top), steps = [], seen = new Set();
    base.errors.forEach((e) => fail(e.line, e.message));
    const meanings = readSymbols(symbolLines, base, new Map(), fail), missing = [];
    let i = headEnd;
    while (i < lines.length) {
      let j = i + 1;
      while (j < lines.length && !/^===/.test(lines[j].text)) j++;
      const head = /^===\s*([a-z][a-z0-9-]{0,39})(?:\s+(.*?))?\s*=*$/.exec(lines[i].text), n = lines[i].n;
      if (!head) { fail(n, "Start a step with === id Its title (id: small letters, digits, -)"); i = j; continue; }
      if (seen.has(head[1])) fail(n, `Two steps are called ${head[1]}`);
      seen.add(head[1]);
      if (!head[2]) fail(n, "This step has no title");
      const ctx = { fail, results, resultCount: 0 }, raw = readCells(lines.slice(i + 1, j), ctx);
      raw.defs.forEach((d) => {
        const name = (/^([A-Za-z]\w*)\s*(?:=|\()/.exec(d.text) || [])[1], old = name && base.names.find((x) => x.name === name);
        if (old) fail(d.n, `${name} is already defined for the whole board on line ${old.line}; so this step cannot change it. Move it from the top into the steps that use it, or use another name here`);
      });
      const own = raw.defs.filter((d) => !base.names.some((x) => new RegExp("^" + x.name + "\\s*(=|\\()").test(d.text)));
      const env = own.length ? envOf(top.concat(own)) : base;
      if (env !== base) env.errors.filter((e) => own.some((d) => d.n === e.line)).forEach((e) => fail(e.line, unknown(e.message)));
      const known = new Map(), parts = [[]];
      env.params.forEach((p) => { const one = saysMore(p) && Symbols.letters(Symbols.nameTex(p.name))[0]; if (one) known.set(one.key, { key: one.key, tex: Symbols.nameTex(p.name), meaning: p.label, unit: "", n: p.line }); });
      meanings.forEach((s, key) => known.set(key, s));
      raw.cells = raw.cells.filter((c) => c.kind !== "symbols" || (readSymbols(c.lines, env, known, fail), false));
      raw.cells.forEach((c) => { if (c.kind === "break") parts.push([]); else parts[parts.length - 1].push(readCell(c, env, ctx)); });
      const step = { id: head[1], title: head[2] || "", line: n, end: lines[j - 1].n, env: Object.assign({}, env, { symbols: known }), own: own.map((d) => d.text), parts: parts.filter((p) => p.length) };
      if (!step.parts.length) fail(n, "This step is empty");
      step.uses = usedParams(step);
      const cells = cellsOf(step);
      step.resultIds = [...new Set(cells.filter(c => c.result).map(c => c.result.id))];
      const eqs = cells.filter((c) => c.kind === "eq" && c.rows), seenAs = eqs.map((c) => ({ rows: c.rows.map((r) => ({ n: r.n, tex: texRefs(r.tex, env) })) }));
      missing.push(...Symbols.assign(seenAs, known));
      eqs.forEach((c, k) => { c.legend = seenAs[k].legend; });
      step.symbols = eqs.flatMap((c) => c.legend.map((s) => [s.tex, s.meaning, s.unit].join(" | ")));
      steps.push(step); i = j;
    }
    if (steps.length > MAX_STEPS) fail(steps[MAX_STEPS].line, `At most ${MAX_STEPS} steps`);
    errors.sort((a, b) => a.line - b.line);
    return { title, steps, errors, env: base, source: text, unclear: unexplained(missing).concat(numbered(steps), unread(steps)).sort((a, b) => a.line - b.line) };
  }
  /* unclear: 그려지기는 하지만 배우는 사람이 헷갈릴 것들. 오류와 따로 둔다: 이미 만든 해설은 그대로 보이고, 새로 쓸 때만 꼭 고치게 한다（session.py） */
  /* 단계마다 번호를 붙인 이름（L2, L3, L5）은 화면에 L₂, L₃, L₅ 라는 다른 글자로 보인다. R1 과 R2 가 한 단계에 함께 있으면 정말 다른 것이다 */
  function numbered(steps) {
    const seen = new Map();
    for (const step of steps) {
      const parts = step.env.names.map(({ name }) => /^([A-Za-z]+?)(\d*)$/.exec(name)).filter(Boolean);
      for (const p of step.env.params) {
        const [, base, digits] = /^([A-Za-z]+?)(\d*)$/.exec(p.name) || [];
        if (!base || p.line < step.line || parts.filter((m) => m[1] === base).length > 1) continue;
        seen.set(base, (seen.get(base) || []).concat({ name: p.name, digits, line: p.line }));
      }
    }
    return [...seen].flatMap(([base, list]) => {
      const names = [...new Set(list.map((x) => x.name))];
      return names.length < 2 ? [] : list.filter((x) => x.digits).map((x) => ({ line: x.line, message: `${x.name} is drawn as a new letter, so one thing gets a different name in each step (${names.join(", ")}). Call it ${base} in every step; each step may define its own ${base}` }));
    });
  }
  /* 글자 하나나 수 하나뿐인 조각 */
  function lone(tex) {
    const found = Symbols.letters(tex);
    const rest = (found.length ? tex.slice(0, found[0].start) + tex.slice(found[0].end) : tex.replace(/[\d.]/g, "")).replace(/\\htmlClass\s*\{[^{}]*\}/g, "").replace(/\\[,;:! ]|[{}\s]/g, "");
    return found.length < 2 && !rest;
  }
  /* 글자가 든 식이 있는데 어느 것도 덩어리로 나눠 읽어 주지 않은 해설. making: 새로 만들 때만 말한다（옛 해설을 조금 고칠 때마다 조르지 않게）*/
  function unread(steps) {
    const eqs = steps.flatMap((step) => cellsOf(step).filter((c) => c.kind === "eq" && c.rows).map((c) => ({ c, env: step.env }))), split = eqs.filter(({ c }) => c.pieces && c.pieces.list.length);
    if (split.length && split.every(({ c, env }) => c.pieces.list.every((p) => lone(texRefs(c.rows[p.row].tex, env).slice(p.start, p.end))))) {
      return [{ line: split[0].c.line, making: true, once: true, message: "Every piece here is a single letter or number, which symbols already explains. Look for a place where several letters together mean something new; it often shows in the equation before it was simplified (the distance gone (x_2 - x_1) over the time taken (t_2 - t_1), not d over t). Write that equation with its pieces and draw them" }];
    }
    if (split.length) return split.filter(({ c }) => !c.pieces.sentence).map(({ c }) => ({ line: c.line, making: true, message: "These pieces never come together: add a last line whole | the whole equation read as one plain sentence" }));
    const key = eqs.find(({ c, env }) => c.rows.some((r) => {
      const tex = texRefs(r.tex, env);
      return /=/.test(tex) && /\\d?frac|\\sqrt|\\times|[+\-^]/.test(tex.replace(/\\htmlClass\{[^{}]*\}/g, "")) && new Set(Symbols.letters(tex).map((x) => x.key)).size > 2;
    }));
    return key ? [{ line: key.c.line, making: true, message: "No equation is read in pieces yet. Find the key equation of this problem, put pieces under it where it first appears (two or three parts that mean something, then whole), and draw each piece in its own colour in a picture beside it" }] : [];
  }
  /* 뜻을 적지 않은 글자 */
  function unexplained(missing) {
    const byLine = new Map();
    missing.forEach((m) => byLine.set(m.n, (byLine.get(m.n) || []).concat(m.key)));
    return [...byLine].map(([line, keys]) => ({ line, message: `Nobody told the learner what ${keys.join(", ")} ${keys.length > 1 ? "mean" : "means"}. Add ${keys.length > 1 ? "them" : "it"} to the symbols block above the first step (X_L | what it is, in plain words | unit). Units and words belong in \\mathrm{…} or \\text{…}` }));
  }
  function readSymbols(rows, env, into, fail) {
    const list = rows.filter((l) => !isBlank(l.text) && !isComment(l.text)).map((l) => ({ n: l.n, cells: splitBar(l.text.trim()) }));
    list.forEach((r) => { if (r.cells.length > 3) fail(r.n, "A symbols line has three parts: letter | meaning | unit"); holes(r.cells[1], env, (m) => fail(r.n, m)); });
    return Symbols.read(list, into, fail);
  }
  /* 칸 이름을 잘못 쓴 줄은 정의로 읽힌다: 무엇을 쓸 수 있는지 같이 말한다 */
  /* "L(H)" 처럼 제 이름뿐인 이름표는 뜻이 아니다 */
  const saysMore = (p) => { const words = p.label.replace(/\([^)]*\)/g, "").trim(); return !!words && words !== p.name && words !== p.name.replace(/\d+$/, ""); };
  const unknown = (message) => (/^(Unknown name|Expected|Nothing to plot|Unexpected|Only values)/.test(message) ? message + `. A cell line starts with one of: ${CELLS.join(", ")}` : message);
  const cellsOf = (step) => step.parts.flat().flatMap((c) => (c.kind === "row" ? c.cells || [] : [c]));

  /* 이 단계의 글을 훑어 쓰인 이름을 찾는 도우미. 그래프 칸은 Plot 이 읽은 식을 따로 훑는다 */
  function paramResolver(step) {
    const defs = new Map();
    step.env.defs.forEach((d) => { const m = /^([A-Za-z]\w*)\s*(?:=|\()(.*)$/.exec(d.text); if (m) defs.set(m[1], m[2]); });
    const names = [...defs.keys()].sort((a, b) => b.length - a.length), used = new Set();
    const visit = (text) => names.forEach((name) => {
      if (!used.has(name) && new RegExp("(^|[^A-Za-z_])" + name + "(?![A-Za-z0-9_])").test(text)) { used.add(name); visit(defs.get(name)); }
    });
    return { used, visit };
  }
  function scanCellParams(cell, visit) {
    if (cell.kind === "plot" || cell.kind === "plot3d" || cell.kind === "svg" || cell.kind === "code") visit(cell.lines.map((l) => l.text).join("\n"));
    else if (cell.kind === "goal") visit(cell.lines.map((l) => l.text.split("|")[0]).join("\n"));
    else live(cell).forEach(({ text }) => (text || "").replace(/\{\{([^{}]+)\}\}/g, (_, e) => visit(e)));
  }
  function usedParams(step) {
    const finder = paramResolver(step);
    cellsOf(step).forEach((c) => {
      if (c.kind === "plot" || c.kind === "plot3d") plotParams(step, c).forEach((name) => finder.used.add(name));
      else scanCellParams(c, finder.visit);
    });
    return step.env.params.filter((p) => finder.used.has(p.name)).map((p) => p.name);
  }

  /* 그래프 칸의 식을 훑어 이 슬라이더들만 다시 그리면 된다고 알려 준다.
     Plot.parsePlot 이 만든 식을 쓰므로 붙여 쓴 곱셈(ab)도 이름으로 풀려 있고, 함수·파생 값·지역 식을 모두 거슬러 간다.
     그림자가 진 이름이나 잘못된 원고는 넘겨짚지 않고 슬라이더를 더 넣는 쪽으로 둔다. */
  const plotParamCache = new WeakMap();
  function paramsFor(step, cell) {
    if (!step || !cell) return [];
    if (cell.kind === "row") {
      const used = new Set();
      (cell.cells || []).forEach((c) => paramsFor(step, c).forEach((name) => used.add(name)));
      return step.env.params.filter((p) => used.has(p.name)).map((p) => p.name);
    }
    if (cell.kind === "plot" || cell.kind === "plot3d") return plotParams(step, cell).slice();
    const finder = paramResolver(step);
    scanCellParams(cell, finder.visit);
    return step.env.params.filter((p) => finder.used.has(p.name)).map((p) => p.name);
  }
  function plotParams(step, cell) {
    const cached = plotParamCache.get(cell);
    if (cached && cached.step === step) return cached.names;
    const env = step.env, all = () => env.params.map((p) => p.name);
    let names = all();
    try {
      const doc = plotDocs.get(cell) || (cell && cell.source != null ? Plot.parsePlot(cell.source) : null);
      if (doc && !doc.errors.length) {
        const definitions = new Map(), sliders = new Set(env.params.map((p) => p.name));
        doc.statements.forEach((st) => {
          if (st.type !== "parameter" && st.type !== "function") return;
          if (!definitions.has(st.name)) definitions.set(st.name, []);
          definitions.get(st.name).push(st);
        });
        const defSource = doc.statements.filter((st) => st.type === "parameter" || st.type === "function").map((st) => st.source).join("\n");
        const defLines = defSource ? defSource.split("\n").length : 0;
        const liveCache = new Map(), used = new Set(), seen = new Set(), state = { uncertain: false };
        const ref = (name) => {
          if (sliders.has(name)) used.add(name);
          const defs = definitions.get(name);
          if (defs) defs.forEach((st) => resolveDef(st));
        };
        const collectExpr = (node) => {
          if (!node || typeof node !== "object") return;
          if (node.kind === "number") return;
          if (node.kind === "name") { ref(node.name); return; }
          if (node.kind === "call") { (node.args || []).forEach(collectExpr); ref(node.name); return; }
          if (node.kind === "unary" || node.kind === "abs") { collectExpr(node.arg); return; }
          if (node.kind === "binary") { collectExpr(node.left); collectExpr(node.right); return; }
          if (node.kind === "bind") { (node.args || []).forEach(collectExpr); collectExpr(node.body); return; }
          state.uncertain = true;
        };
        const walk = (value) => {
          if (!value || typeof value !== "object") return;
          if (Array.isArray(value)) { value.forEach(walk); return; }
          if (typeof value.kind === "string") { collectExpr(value); return; }
          Object.values(value).forEach(walk);
        };
        const collectLive = (text) => {
          if (!text || !text.includes("{{")) return;
          for (const m of text.matchAll(/\{\{([^{}]+)\}\}/g)) {
            const inner = /^(.*?)(?::\s*(\d))?\s*$/.exec(m[1]) || [m[1], m[1]];
            const expr = inner[1];
            let ast = liveCache.get(expr);
            if (ast === undefined) {
              ast = null;
              try {
                const parsed = Plot.parsePlot((defSource ? defSource + "\n" : "") + "y = (" + expr + ")");
                const line = defLines + 1, st = parsed.statements.find((s) => s.line === line && s.type === "explicit");
                if (st && st.body && !parsed.errors.some((e) => e.line === line)) ast = st.body;
              } catch (e) { ast = null; }
              liveCache.set(expr, ast);
            }
            if (!ast) { state.uncertain = true; return; }
            collectExpr(ast);
          }
        };
        const collectLiveFields = (st) => {
          if (st.attributes && typeof st.attributes.label === "string") collectLive(st.attributes.label);
          if (st.type === "label" && typeof st.text === "string") collectLive(st.text);
          if (st.type === "view" && st.names) Object.values(st.names).forEach((text) => { if (typeof text === "string") collectLive(text); });
        };
        function resolveDef(st) {
          if (seen.has(st)) return;
          seen.add(st);
          if (st.type === "parameter") walk(st.value);
          else if (st.type === "function") { walk(st.body); walk(st.domains); }
        }
        const defines = Number.isFinite(cell.defines) ? cell.defines : 0;
        doc.statements.forEach((st) => {
          if (st.line <= defines || st.type === "parameter") return;
          if (st.type === "function") {
            if (doc.dimension === 2 && st.plotted && !(st.attributes && st.attributes.hidden)) {
              resolveDef(st);
              collectLiveFields(st);
            }
            return;
          }
          walk(st);
          collectLiveFields(st);
        });
        if (!state.uncertain) names = env.params.filter((p) => used.has(p.name)).map((p) => p.name);
      }
    } catch (e) { names = all(); }
    plotParamCache.set(cell, { step, names });
    return names;
  }

  // A partial answer is valid only under the assumptions used to author it.
  // Preserve unrelated user choices. Restore defaults if the goal no longer holds.
  function goalTarget(cell, values, defaults) {
    if (!cell.done || !cell.right) return null;
    if (cell.done({ ...values, ...cell.right })) return cell.right;
    const target = { ...defaults, ...cell.right };
    return cell.done(target) ? target : null;
  }

  return { parse, condition, plotOf: cell => plotDocs.get(cell), paramsFor, goalTarget, holes: REF, colorOf, texRefs, COLORS, CELLS, cellsOf, MAX_STEPS };
});
