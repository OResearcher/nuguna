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

  /* ---------- graph: 값은 축의 단위. 원점은 왼쪽 아래이고, 0 보다 작은 값이 있으면（교류, 음수 근）축이 그만큼 안으로 들어온다 ---------- */
  const W = 980, H = 420, OX = 84, OY = 364, PW = 820, PH = 312;  // 축 이름은 선이 지나지 않는 판의 위와 아래 끝에
  const num = (v) => String(+(+v).toFixed(1));
  /* 축 하나의 [작은 끝, 큰 끝]. 그린 값은 모두 들어가고, 글자는 판의 여백（10%）을 넘을 때만 넓힌다 */
  function range(f, k) {
    let lo = 0, hi = +((k ? f.y : f.x) || {}).max || 1;
    const see = (p, text) => { const v = p && +p[k]; if (!isFinite(v)) return; lo = Math.min(lo, v); hi = Math.max(hi, text ? v / 1.1 : v); };
    (f.items || []).forEach((it) => {
      if (it.type === "curve") (it.points || []).forEach((p) => see(p));
      if (it.type === "line") { see(it.from); see(it.to); }
      if (it.at) see(it.at, it.type !== "point");
    });
    return [lo, hi];
  }
  function plot(f) {
    const [x0, x1] = range(f, 0), [y0, y1] = range(f, 1);
    return { X: (v) => OX + ((v - x0) / (x1 - x0)) * PW, Y: (v) => OY - ((v - y0) / (y1 - y0)) * PH, W, H, top: OY - PH, bottom: OY, below: y0 < 0, left: x0 < 0 };
  }
  const wrapStep = (it, inner) => (it.step > 0 ? '<g data-step="' + (+it.step | 0) + '">' + inner + "</g>" : inner);
  const label = (it, x, y, cls) => (it.label ? '<text class="h ' + cls + '" x="' + num(x) + '" y="' + num(y) + '">' + esc(it.label) + "</text>" : "");
  function graphSvg(f) {
    const { X, Y, below, left } = plot(f), xs = f.x || {}, ys = f.y || {}, zx = num(X(0)), zy = num(Y(0)), twins = {};
    let g = '<path class="ln thin" d="M' + zx + " 38V" + OY + '"/><path class="ln thin" d="M' + OX + " " + zy + "H" + (OX + PW + 12) + '"/>';
    g += '<text class="s d" x="' + zx + '" y="' + (OY + 28) + '" text-anchor="middle">0</text>';
    if (below) g += '<text class="s d" x="' + (OX - 12) + '" y="' + num(Y(0) + 5) + '" text-anchor="end">0</text>';
    const ticks = (list) => (list || []).filter((t) => +t !== 0);
    ticks(xs.ticks).forEach((t) => { g += '<path class="ln thin" d="M' + num(X(t)) + " " + zy + 'v7"/><text class="s d" x="' + num(X(t)) + '" y="' + (OY + 28) + '" text-anchor="middle">' + esc(t) + "</text>"; });
    ticks(ys.ticks).forEach((t) => { g += '<path class="ln thin" d="M' + (left ? num(X(0) - 7) : OX - 7) + " " + num(Y(t)) + 'h7"/><text class="s d" x="' + (OX - 12) + '" y="' + num(Y(t) + 5) + '" text-anchor="end">' + esc(t) + "</text>"; });
    g += '<text class="s d" x="12" y="20">' + esc(ys.label || "") + '</text><text class="s d" x="' + (OX + PW + 12) + '" y="' + (H - 4) + '" text-anchor="end">' + esc(xs.label || "") + "</text>";
    (f.items || []).forEach((it) => {
      const r = role(it.role), sr = r ? " s" + r : "", fr = r ? "f" + r : "", at = it.at || [0, 0];
      let s = "";
      if (it.type === "curve") {
        const d = (it.points || []).map((p, k) => (k ? "L" : "M") + num(X(p[0])) + " " + num(Y(p[1]))).join("");
        twins[r] = (twins[r] || 0) + 1;  // 같은 색의 둘째 곡선은 점선이라야 어느 것인지 안다
        s = '<path class="ln' + (twins[r] > 1 ? " dash" : "") + sr + '" d="' + d + '"/>' + (it.at ? label(it, X(at[0]), Y(at[1]), fr) : "");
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
        : '<div class="what">' + S().rich(st.plan) + (st.need ? "<small>" + S().rich(PR.t("需要：{x}", { x: st.need })) + "</small>" : "") + "</div>";
      return '<li><span class="no">' + (i + 1) + "</span><strong>" + S().rich(st.name) + "</strong>" + what +
        '<button type="button" class="st-quiet" data-st-scene="' + esc(st.scene || "") + '" aria-label="' + esc(PR.t("查看{name}的讲解", { name: S().plain(st.name) })) + '">' + esc(PR.t("看讲解")) + "</button></li>";
    }).join("");
    return '<ol class="st-road">' + li + (goal ? '<li class="end"><span class="st-goal">' + S().rich(goal) + "</span></li>" : "") + "</ol>";
  }

  /* ---------- 그림 엔진: 종류마다 { draw(fig, opts) → Element|null, steps(el) → n, reveal(el, n) } ----------
     made: true 인 종류（manim, archify）는 서버가 만든다. render 가 done 일 때만 그 종류의 draw 를 부르고,
     그 밖에는 여기의 공통 틀（만드는 중·오류·아직 없음）을 그린다. 그 종류는 busy() 로 "만드는 중" 글을 준다. */
  const table = new Map();
  const kinds = { add: (name, k) => { table.set(name, k); }, get: (name) => table.get(name) || null };

  /* 모든 종류의 감싸개: dataset.kind 로 reveal·steps 가 같은 종류를 다시 찾는다 */
  function wrap(fig) {
    const el = document.createElement("div");
    el.className = "st-fig-in";
    el.dataset.kind = fig.kind;
    return el;
  }

  /* 화면이 직접 그리는 종류: step 이 있는 조각을 n 번째까지 보인다 */
  function revealParts(el, n) {
    let max = 0;
    el.querySelectorAll("[data-step]").forEach((g) => {
      const k = +g.getAttribute("data-step") || 0;
      max = Math.max(max, k);
      g.classList.toggle("st-off", k > n);
      g.classList.toggle("st-new", k === n && n > 0);
    });
    return max;
  }
  const stepParts = (el) => revealParts(el, 1e9);
  /* 그림의 viewBox 비율을 칸 폭에 맞춘다. viewBox 가 없으면 예전의 고정 높이로 둔다 */
  function fit(el, h) {
    if (!el.style || !/^(svg|graph)$/.test(el.dataset.kind)) return;
    const m = /^\s*<svg\b[^>]*?\sviewBox\s*=\s*["']\s*([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([-\d.eE+]+)\s*["']/i.exec(h);
    const w = m ? +m[3] : 0, ht = m ? +m[4] : 0;
    if (!(w > 0 && ht > 0)) return;
    el.style.aspectRatio = num(w) + " / " + num(ht);
    el.style.setProperty("--st-ar", String(+(w / ht).toFixed(4)));
    el.className += " st-fit";
  }
  const drawn = (render) => ({
    html: render,
    draw(fig, opts) {
      const h = render(fig, opts);
      if (!h) return null;
      const el = wrap(fig);
      if (fig.alt) { el.setAttribute("role", "img"); el.setAttribute("aria-label", S().plain(fig.alt)); }
      el.innerHTML = h;
      fit(el, h);
      return el;
    },
    steps: stepParts, reveal: revealParts,
  });
  kinds.add("svg", drawn((f) => cleanSvg(f.svg)));
  kinds.add("graph", drawn(graphSvg));
  kinds.add("table", drawn(tableHtml));
  kinds.add("lines", drawn(linesHtml));
  kinds.add("road", drawn(roadHtml));
  /* 해설의 글이 먼저 나오고 그림은 하나씩 채워진다. 만드는 작업이 없으면（멈췄으면）이어서 그리는 단추 */
  kinds.add("wait", {
    draw(fig, opts) {
      const el = wrap(fig), o = opts || {}, live = S().jobFor && S().jobFor("lesson", o.problem);
      el.className += " st-made";
      el.innerHTML = '<div class="st-made-box">' + (live ? '<p role="status">' + esc(PR.t("正在画图…")) + '</p><span class="st-made-bar" aria-hidden="true"></span>'
        : "<p>" + esc(PR.t("图还没画完")) + '</p><button type="button" class="st-quiet" data-st-redraw>' + esc(PR.t("继续画图")) + "</button>") + "</div>";
      return el;
    },
    steps: () => 0, reveal: () => 0,
  });

  /* 아직 볼 것이 없는 상태. opts.problem 이 있어야 만들기 단추를 낸다 */
  /* ---------- 동영상을 만드는 중: 세 단계와 흐른 시간 ---------- */
  const stages = () => [["plan", PR.t("写脚本")], ["code", PR.t("画场景")], ["render", PR.t("生成视频")]];
  /* 개념 장면은 다른 문제에서 만들고 있을 수 있다: 개념 id 와 장면 부분이 같으면 같은 작업 */
  function renderJob(problem, scene, concept) {
    const jobs = (S() && S().data && S().data.jobs) || [];
    return jobs.find((j) => {
      if (j.kind !== "render" || (j.state !== "queued" && j.state !== "running")) return false;
      const key = String(j.key), part = key.slice(key.indexOf("/") + 1);
      return key === problem + "/" + scene || (!!concept && j.concept === concept && part === scene);
    }) || null;
  }
  function stagesHtml(job) {
    const all = stages(), at = all.findIndex((s) => s[0] === ((job && job.stage) || ""));
    const list = all.map((s, i) => "<li" + (i < at ? ' class="done"' : i === at ? ' aria-current="step"' : "") + ">" +
      (i < at ? '<span aria-hidden="true">✓ </span>' : "") + esc(s[1]) + "</li>").join('<li class="arrow" aria-hidden="true">→</li>');
    return '<ol class="st-stages" aria-label="' + esc(PR.t("制作阶段")) + '">' + list + "</ol>" +
      (job ? '<span class="st-clock" data-clock="' + esc(job.id) + '" data-bare>' + esc(S().jobStatus(job, null, true)) + "</span>" : "");
  }
  const jobSig = (job) => (job ? job.id + ":" + job.state + ":" + (job.stage || "") : "");
  function making(k, fig, opts) {
    const o = opts || {}, job = renderJob(o.problem, o.scene, o.concept);
    return '<div class="st-making"><p role="status">' + esc(k.busy()) + '</p><div class="st-making-now" data-problem="' + esc(o.problem || "") + '" data-scene="' + esc(o.scene || "") +
      '" data-concept="' + esc(o.concept || "") + '" data-sig="' + esc(jobSig(job)) + '">' + stagesHtml(job) + "</div>" +
      '<p class="st-made-alt">' + esc(PR.t("大约需要 5～7 分钟。可以先看下一个场景。")) + "</p></div>";
  }
  /* 작업이 바뀌면 카드 안만 고친다 */
  if (PR.on) PR.on("study-jobs", () => {
    document.querySelectorAll(".st-making-now").forEach((box) => {
      const d = box.dataset, job = renderJob(d.problem, d.scene, d.concept);
      if (jobSig(job) === d.sig) return;
      d.sig = jobSig(job);
      box.innerHTML = stagesHtml(job);
    });
  });

  function pending(k, fig, opts) {
    const el = wrap(fig), r = fig.render || {}, state = r.state === "queued" || r.state === "running" || r.state === "error" ? r.state : "none";
    el.className += " st-made";
    el.dataset.state = state;
    const make = (text) => (opts && opts.problem
      ? '<button type="button" class="st-quiet" data-st-render data-problem="' + esc(opts.problem) + '" data-scene="' + esc(opts.scene || "") + '">' + esc(text) + "</button>" : "");
    let inner;
    if (fig.kind === "manim" && (state === "queued" || state === "running")) {
      el.innerHTML = making(k, fig, opts);
      return el;
    }
    if (state === "queued" || state === "running") inner = '<p role="status">' + esc(k.busy()) + '</p><span class="st-made-bar" aria-hidden="true"></span>';
    else if (state === "error") inner = '<p class="st-err" role="alert">' + esc(String(r.error || "").split("\n")[0].slice(0, 160) || PR.t("出错了")) + "</p>" + make(PR.t("重新制作"));
    else inner = "<p>" + esc(PR.t("还没有制作")) + "</p>" + make(PR.t("制作"));
    el.innerHTML = '<div class="st-made-box">' + inner + (fig.alt ? '<p class="st-made-alt">' + S().rich(fig.alt) + "</p>" : "") + "</div>";
    return el;
  }
  const kindOf = (el) => (el && el.dataset && table.get(el.dataset.kind)) || null;
  const isPending = (el) => !!(el.dataset && el.dataset.state);

  /* 그림 하나 → 화면 조각의 글자（화면이 직접 그리는 종류만） */
  function html(fig, opts) {
    const k = fig && typeof fig === "object" ? table.get(fig.kind) : null;
    return k && k.html ? k.html(fig, opts) : "";
  }
  function draw(fig, opts) {
    const k = fig && typeof fig === "object" ? table.get(fig.kind) : null;
    if (!k) return null;
    if (k.made && !(fig.render && fig.render.state === "done" && fig.render.file)) return pending(k, fig, opts);
    return k.draw(fig, opts);
  }
  /* 그려서 상자에 붙이고, 글자를 다듬는다（fig-text.js: 수식과 바탕）. 자리를 재야 하는 일이라 붙인 뒤에 한다 */
  function place(box, fig, opts) {
    const el = draw(fig, opts);
    box.innerHTML = "";
    if (!el) return null;
    box.appendChild(el);
    if (PR.studyFigText) PR.studyFigText.settle(el);
    return el;
  }
  function reveal(el, n) {
    if (isPending(el)) return 0;
    const k = kindOf(el);
    return k ? k.reveal(el, n) : revealParts(el, n);
  }
  function steps(el) {
    if (isPending(el)) return 0;
    const k = kindOf(el);
    return k ? k.steps(el) : stepParts(el);
  }

  /* [만들기]·[다시 만들기] */
  async function onRender(e) {
    const b = e.target.closest && e.target.closest("[data-st-render]");
    if (!b) return;
    const problem = b.dataset.problem, scene = b.dataset.scene;
    b.disabled = true;
    try {
      const body = scene ? { problem, scene } : { problem };
      if ("fresh" in b.dataset) body.fresh = true;
      await S().api("render", body);
      await S().load();  // 새 작업을 받고 지켜본다
      await S().relesson(problem, /^concept\//.test(scene));
    } catch (err) {
      b.disabled = false;
      const p = document.createElement("p");
      p.className = "st-err"; p.setAttribute("role", "alert"); p.textContent = err.message;
      b.parentNode.appendChild(p);
    }
  }
  if (document.addEventListener) document.addEventListener("click", onRender);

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

  PR.studyFigures = { kinds, draw, place, html, reveal, steps, clip, cleanSvg, plot };
})(window.PR);
