/* 문제집 모드의 그림: 모델이 준 JSON(계약서 1.4)을 화면 조각으로 바꾼다.
   svg 는 서버가 한 번 거른 글자이지만 여기서도 허용한 태그와 속성만 다시 만들어 넣는다.
   글과 수식은 PR.study.rich / PR.study.tex 만 쓴다. 모델 글을 innerHTML 로 바로 넣지 않는다.
   step 이 있는 조각（graph 의 item, svg 의 data-step, lines 의 줄）은 reveal(el, n)으로 n번째까지만 보인다. */
(function (PR) {
  "use strict";
  const S = () => PR.study;
  const esc = (s) => PR.esc(s);
  const ROLE = /^[abct]$/;
  const role = (r) => (ROLE.test(r) ? r : "");

  /* ---------- svg 거르기 ---------- */
  const TAGS = new Set("svg g path circle ellipse rect line polyline polygon text tspan defs title desc marker clippath mask lineargradient radialgradient stop pattern".split(" "));
  const TAG_RE = /<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^>"'])*>/y;
  const ATTR_RE = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  function cleanAttrs(raw) {
    const out = [];
    raw.replace(ATTR_RE, (m, name, a, b, c) => {
      const v = String(a != null ? a : b != null ? b : c != null ? c : "");
      if (/^on/i.test(name) || /href$/i.test(name) || /^(style|src|srcdoc)$/i.test(name)) return m;
      if (/javascript:|data:|expression\(|@import/i.test(v)) return m;
      if (/url\(/i.test(v) && !/^\s*url\(#[\w-]+\)\s*$/.test(v)) return m;
      out.push(" " + name + '="' + v.replace(/[<>"]/g, "") + '"');
      return m;
    });
    return out.join("");
  }
  function cleanSvg(src) {
    let s = String(src || "").replace(/<(script|foreignObject|style)\b[\s\S]*?<\/\1\s*>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
    let out = "", i = 0, depth = 0;
    while (i < s.length) {
      if (s[i] !== "<") { const j = s.indexOf("<", i); const end = j < 0 ? s.length : j; out += s.slice(i, end).replace(/>/g, "&gt;"); i = end; continue; }
      TAG_RE.lastIndex = i;
      const m = TAG_RE.exec(s);
      if (!m) { out += "&lt;"; i++; continue; }
      i += m[0].length;
      const parts = /^<(\/?)([a-zA-Z][\w:-]*)([\s\S]*?)(\/?)>$/.exec(m[0]);
      if (!parts || !TAGS.has(parts[2].toLowerCase())) continue;
      if (parts[1]) { if (depth > 0) { out += "</" + parts[2] + ">"; depth--; } continue; }
      if (!depth && parts[2].toLowerCase() !== "svg") continue;
      out += "<" + parts[2] + cleanAttrs(parts[3]) + (parts[4] ? "/" : "") + ">";
      if (!parts[4]) depth++;
    }
    while (depth-- > 0) out += "</svg>";
    return /^\s*<svg[\s>]/i.test(out) ? out.trim() : "";
  }

  /* ---------- graph: 원점은 왼쪽 아래, 값은 축의 단위 ---------- */
  const W = 940, H = 388, OX = 84, OY = 352, PW = 820, PH = 312;
  const num = (v) => String(+(+v).toFixed(1));
  function plot(f) {
    const xm = +(f.x && f.x.max) || 1, ym = +(f.y && f.y.max) || 1;
    return { X: (v) => OX + (v / xm) * PW, Y: (v) => OY - (v / ym) * PH, W, H };
  }
  const wrapStep = (it, inner) => (it.step > 0 ? '<g data-step="' + (+it.step | 0) + '">' + inner + "</g>" : inner);
  const label = (it, x, y, cls) => (it.label ? '<text class="h ' + cls + '" x="' + num(x) + '" y="' + num(y) + '">' + esc(it.label) + "</text>" : "");
  function graphSvg(f) {
    const { X, Y } = plot(f), xs = f.x || {}, ys = f.y || {};
    let g = '<path class="ln thin" d="M' + OX + " 24V" + OY + "H" + (OX + PW + 12) + '"/>';
    g += '<text class="s d" x="' + OX + '" y="' + (OY + 28) + '" text-anchor="middle">0</text>';
    (xs.ticks || []).forEach((t) => { g += '<path class="ln thin" d="M' + num(X(t)) + " " + OY + 'v7"/><text class="s d" x="' + num(X(t)) + '" y="' + (OY + 28) + '" text-anchor="middle">' + esc(t) + "</text>"; });
    (ys.ticks || []).forEach((t) => { g += '<path class="ln thin" d="M' + (OX - 7) + " " + num(Y(t)) + 'h7"/><text class="s d" x="' + (OX - 12) + '" y="' + num(Y(t) + 5) + '" text-anchor="end">' + esc(t) + "</text>"; });
    g += '<text class="s d" x="' + (OX + 12) + '" y="32">' + esc(ys.label || "") + '</text><text class="s d" x="' + (OX + PW) + '" y="' + (OY - 14) + '" text-anchor="end">' + esc(xs.label || "") + "</text>";
    (f.items || []).forEach((it) => {
      const r = role(it.role), sr = r ? " s" + r : "", fr = r ? "f" + r : "", at = it.at || [0, 0];
      let s = "";
      if (it.type === "curve") {
        const d = (it.points || []).map((p, k) => (k ? "L" : "M") + num(X(p[0])) + " " + num(Y(p[1]))).join("");
        s = '<path class="ln' + sr + '" d="' + d + '"/>' + label(it, X(at[0]), Y(at[1]), fr);
      } else if (it.type === "line") {
        const a = it.from || [0, 0], b = it.to || [0, 0];
        s = '<path class="ln' + (it.dash ? " dash" : "") + sr + '" d="M' + num(X(a[0])) + " " + num(Y(a[1])) + "L" + num(X(b[0])) + " " + num(Y(b[1])) + '"/>' + label(it, X(at[0]), Y(at[1]), fr);
      } else if (it.type === "point") {
        s = '<circle class="p' + (r || "i") + '" cx="' + num(X(at[0])) + '" cy="' + num(Y(at[1])) + '" r="7"/>' + label(it, X(at[0]) + 14, Y(at[1]) - 14, fr);
      } else if (it.type === "note") {
        s = '<text class="s ' + fr + '" x="' + num(X(at[0])) + '" y="' + num(Y(at[1])) + '">' + esc(it.text || "") + "</text>";
      }
      g += wrapStep(it, s);
    });
    return '<svg viewBox="0 0 ' + W + " " + H + '" aria-hidden="true">' + g + "</svg>";
  }

  /* ---------- table, lines, road ---------- */
  function tableHtml(f) {
    const rich = S().rich, right = f.right == null ? -1 : +f.right;
    const head = f.head && f.head.length ? "<thead><tr>" + f.head.map((h) => "<th>" + rich(h) + "</th>").join("") + "</tr></thead>" : "";
    const rows = (f.rows || []).map((r, i) => "<tr" + (i === right ? ' class="right"' : "") + ">" + r.map((c, k) => (k ? "<td>" : '<th scope="row">') + rich(c) + (k ? "</td>" : "</th>")).join("") + "</tr>").join("");
    return '<table class="st-picks">' + head + "<tbody>" + rows + "</tbody></table>";
  }
  function linesHtml(f) {
    return '<div class="st-lines">' + (f.lines || []).map((l) => {
      const a = l.step > 0 ? ' data-step="' + (+l.step | 0) + '"' : "";
      return "<span" + a + ">" + S().tex("\\displaystyle " + (l.tex || ""), false) + "</span><p" + a + ">" + S().rich(l.note || "") + "</p>";
    }).join("") + "</div>";
  }
  /* opts: {steps: 설명의 steps, goal: 정답 글자}. full 이면 걸음마다 식, 아니면 한 일과 필요한 것 */
  function roadHtml(f, opts) {
    const steps = (opts && opts.steps) || [], goal = (opts && opts.goal) || "";
    const li = steps.map((st, i) => {
      const what = f.full
        ? '<div class="what math">' + S().tex("\\displaystyle " + (st.full || ""), false) + "</div>"
        : '<div class="what">' + S().rich(st.plan) + (st.need ? "<small>" + esc(PR.t("需要：{x}", { x: st.need })) + "</small>" : "") + "</div>";
      return '<li><span class="no">' + (i + 1) + "</span><strong>" + esc(st.name) + "</strong>" + what +
        '<button type="button" class="st-quiet" data-st-scene="' + esc(st.scene || "") + '" aria-label="' + esc(PR.t("查看{name}的讲解", { name: st.name })) + '">' + esc(PR.t("看讲解")) + "</button></li>";
    }).join("");
    return '<ol class="st-road">' + li + (goal ? '<li class="end"><span class="st-goal">' + S().rich(goal) + "</span></li>" : "") + "</ol>";
  }

  /* 그림 하나 → 화면 조각의 글자 */
  function html(fig, opts) {
    if (!fig || typeof fig !== "object") return "";
    if (fig.kind === "svg") return cleanSvg(fig.svg);
    if (fig.kind === "graph") return graphSvg(fig);
    if (fig.kind === "table") return tableHtml(fig);
    if (fig.kind === "lines") return linesHtml(fig);
    if (fig.kind === "road") return roadHtml(fig, opts);
    return "";
  }
  function draw(fig, opts) {
    const h = html(fig, opts);
    if (!h) return null;
    const el = document.createElement("div");
    el.className = "st-fig-in";
    el.dataset.kind = fig.kind;
    if (fig.alt) { el.setAttribute("role", "img"); el.setAttribute("aria-label", fig.alt); }
    el.innerHTML = h;
    return el;
  }

  /* ---------- 조각 하나씩 보이기 ---------- */
  function reveal(el, n) {
    let max = 0;
    el.querySelectorAll("[data-step]").forEach((g) => {
      const k = +g.getAttribute("data-step") || 0;
      max = Math.max(max, k);
      g.classList.toggle("st-off", k > n);
      g.classList.toggle("st-new", k === n && n > 0);
    });
    return max;
  }
  const steps = (el) => reveal(el, 1e9);

  /* ---------- 책 쪽 그림에서 문제 상자만 잘라 내기（훑기·꺼내기가 같이 쓴다） ---------- */
  function clip(p) {
    const d = S().data || {}, pages = d.pages || [], pg = pages[p.page - 1];
    if (!pg || !pg.img) return "";
    const src = "/p/" + encodeURIComponent(S().pid) + "/" + pg.img + "?w=1400";
    let inv = 0;
    /* 책 글자가 가장자리에 붙지 않게 조금 넓힌다. 아래는 바로 밑의 풀이 표시가 보이지 않게 조금만 */
    const PAD = [0.012, 0.01, 0.012, 0.004];
    const cuts = (p.boxes || []).map((raw) => {
      const b = [Math.max(0, raw[0] - PAD[0]), Math.max(0, raw[1] - PAD[1]), Math.min(1, raw[2] + PAD[2]), Math.min(1, raw[3] + PAD[3])];
      const bw = Math.max(b[2] - b[0], 1e-3), bh = Math.max(b[3] - b[1], 1e-3), r = (pg.w * bw) / (pg.h * bh);
      inv += 1 / r;
      return '<div class="st-cut" style="aspect-ratio:' + r.toFixed(4) + '"><img alt="" src="' + esc(src) + '" style="width:' + (100 / bw).toFixed(3) + "%;height:" + (100 / bh).toFixed(3) + "%;left:" + (-(b[0] / bw) * 100).toFixed(3) + "%;top:" + (-(b[1] / bh) * 100).toFixed(3) + '%"></div>';
    }).join("");
    return cuts ? '<div class="st-clip" style="--r:' + (1 / inv).toFixed(4) + '">' + cuts + "</div>" : "";
  }

  PR.studyFigures = { draw, html, reveal, steps, clip, cleanSvg, plot };
})(window.PR);
