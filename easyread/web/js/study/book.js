/* 문제집 모드: 책 원본 창（#stBook）. 책 쪽을 세로로 이어 보여 주고, 설명하는 곳을 따라가며 짚어 준다.
   - study-now 의 page 를 따라간다. 직접 스크롤하면 잠시 멈추고, 다른 문제로 가면 다시 따라간다.
   - study-spots 로 짚을 곳을 받는다. 짚은 곳을 누르면 study-pick（PR.study.pick）.
   - 꺼내기（cover）에서는 답 줄을 종이색으로 덮고 짚은 표시를 모두 숨긴다.
   - 문제 찾기（find）에서는 쪽마다 쪽 번호와 "이 쪽 고르기"를 띄운다. 고른 쪽은 PR.studyFinder 가 가진다.
   - 쪽 넘기기, 확대（50–300%, 25%씩, Ctrl+휠）, 그림 해상도, "PDF" 열기는 논문 읽기의 원문 페이지 창（reader/pageview.js）과 맞춘다. */
(function (PR) {
  "use strict";
  /* 화면 없이도 돌려 볼 수 있는 판단들 */
  const util = {
    /* n 쪽에서 from~k 쪽 떨어진 앞뒤 쪽. 1..total 안에서, 가까운 순 */
    neighbors(n, total, k, from = 1) {
      const out = [];
      for (let d = from; d <= k; d++) [n + d, n - d].forEach((x) => { if (x >= 1 && x <= total) out.push(x); });
      return out;
    },
    isLatest: (token, latest) => token === latest,
    /* 논문 원문 페이지 창과 같은 규칙: 보이는 폭에 맞는 그림（1000 은 서버가 미리 만들어 둔다） */
    srcOf: (base, need) => need <= 1000 ? base + "?w=1000" : need <= 1600 ? base + "?w=1600" : base,
  };
  PR.studyBookUtil = util;
  const root = document.getElementById("stBook");
  if (!root) return;
  const S = PR.study, esc = PR.esc, t = PR.t;
  const KEY = "easyread-study-book-w", MIN_W = 25, MAX_W = 70, NARROW = 460, ZMIN = 0.5, ZMAX = 3, ZSTEP = 0.25;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let zoom = 1, cur = 0, detail = null, paused = false, lastProblem = null, lastPage = 0, built = false, tick = 0, topH = 64, seq = 0;

  root.innerHTML = '<div class="sb"><div class="sb-grip" role="separator" aria-orientation="vertical" tabindex="0" aria-label="' + t("调整原书的宽度") + '" aria-valuemin="' + MIN_W + '" aria-valuemax="' + MAX_W + '"></div>' +
    '<div class="sb-stage"><div class="sb-view" tabindex="0" aria-label="' + t("书页图片") + '"><div class="sb-pages"></div></div>' +
    '<div class="sb-top"><div class="sb-tools"><div class="sb-bar st-glass" role="group" aria-label="' + t("原书的查看方式") + '">' +
    '<button type="button" class="sb-follow" data-sb="follow" aria-pressed="true" aria-label="' + t("跟着讲解") + '" title="' + t("讲解翻到哪里，原书就跟到哪里") + '">' + PR.icon("check", "sm") + "<span>" + t("跟着讲解") + "</span></button>" +
    '<button type="button" data-sb="out" aria-label="' + t("缩小 PDF") + '" title="' + t("缩小 PDF") + '"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10"/></svg></button>' +
    '<button type="button" class="sb-fit" data-sb="fit" title="' + t("恢复适合宽度") + '">100%</button>' +
    '<button type="button" data-sb="in" aria-label="' + t("放大 PDF") + '" title="' + t("放大 PDF") + '"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10M10 5v10"/></svg></button></div>' +
    '<div class="sb-bar st-glass" role="group" aria-label="' + t("书页") + '">' +
    '<button type="button" data-sb="prev" aria-label="' + t("上一页") + '" title="' + t("上一页") + '"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5l-5 5 5 5"/></svg></button>' +
    '<span class="sb-label"></span>' +
    '<button type="button" data-sb="next" aria-label="' + t("下一页") + '" title="' + t("下一页") + '"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5l5 5-5 5"/></svg></button>' +
    '<a class="sb-pdf" data-sb="pdf" target="_blank" rel="noopener" title="' + t("用 PDF 打开这一页") + '">PDF</a></div></div>' +
    '<button type="button" class="sb-round st-glass" data-sb="close" aria-label="' + t("收起原书") + '" title="' + t("收起原书") + '">' + PR.icon("panel") + "</button></div></div></div>";
  const $ = (s) => root.querySelector(s);
  const view = $(".sb-view"), box = $(".sb-pages"), grip = $(".sb-grip"), followBtn = $(".sb-follow"), fitBtn = $(".sb-fit"), label = $(".sb-label"), pdfLink = $(".sb-pdf");
  const openBtn = document.getElementById("stBookOpen");
  if (openBtn) openBtn.innerHTML = PR.icon("panel");

  const pages = () => (S.data && S.data.pages) || [];
  const pageEl = (n) => box.querySelector('.sb-page[data-n="' + n + '"]');
  const followOn = () => S.now.mode !== "find" && S.setting("follow", true) !== false && !paused;  // 문제 찾기에는 따라갈 설명이 없다
  const pct = (b) => "left:" + b[0] * 100 + "%;top:" + b[1] * 100 + "%;width:" + (b[2] - b[0]) * 100 + "%;height:" + (b[3] - b[1]) * 100 + "%";

  /* ---------- 쪽 자리와 그림 ---------- */
  function build() {
    if (!pages().length) return;
    built = true;
    box.innerHTML = pages().map((p) => '<div class="sb-page" data-n="' + p.n + '" style="aspect-ratio:' + p.w + " / " + p.h + '"><div class="sb-tags"><div class="sb-tag"><span class="sb-tn"></span><button type="button" class="sb-pick" data-pick="' + p.n + '" aria-pressed="false" aria-label="' + esc(t("选第 {n} 页", { n: p.n })) + '"></button></div></div><img alt="' + esc(t("第 {n} 页", { n: p.n })) + '" decoding="async"><div class="sb-marks"></div></div>').join("");
    size(); tags();
  }
  let pageW = 0;
  function size() {
    pageW = Math.max(160, Math.round((view.clientWidth - 24) * zoom));
    box.style.setProperty("--sb-w", pageW + "px");
    fitBtn.textContent = Math.round(zoom * 100) + "%";
    $('[data-sb="out"]').disabled = zoom <= ZMIN; $('[data-sb="in"]').disabled = zoom >= ZMAX;
  }
  const srcOf = (p) => util.srcOf("/p/" + encodeURIComponent(S.pid) + "/" + p.img, pageW * (devicePixelRatio || 1));

  /* ---------- 그림 받기: 교체는 다 풀린 뒤에, 둘레 쪽은 한가할 때 미리 ---------- */
  const seen = new Set(), queue = [];  // seen: 이미 넣었거나 받은 주소
  let active = 0, wait = 0, idle = 0, preKey = "";
  function fetchImg(src) {
    const im = new Image(), loaded = new Promise((ok, fail) => { im.onload = ok; im.onerror = fail; });
    im.src = src;
    return im.decode ? im.decode().catch(() => loaded) : loaded;
  }
  /* 새 그림이 준비될 때까지 지금 그림을 둔다. 그 사이 다시 바뀌었으면 버린다 */
  function put(img, src) {
    if (img.sbWant === src) return;
    img.sbWant = src;
    const token = img.sbToken = ++seq;
    if (!src) return img.removeAttribute("src");
    const shown = img.getAttribute("src");
    if (shown === src) return;
    if (!shown) { seen.add(src); img.src = src; return; }
    fetchImg(src).then(() => {
      if (!util.isLatest(token, img.sbToken)) return;
      seen.add(src); img.src = src;
    }, () => { if (util.isLatest(token, img.sbToken)) img.sbWant = ""; });
  }
  function pump() {
    while (active < 2 && queue.length) {
      const src = queue.shift();
      if (seen.has(src)) continue;
      seen.add(src); active++;
      fetchImg(src).catch(() => seen.delete(src)).then(() => { active--; pump(); });
    }
  }
  function prefetch() {
    const list = pages(), i = list.findIndex((p) => p.n === cur);
    if (i < 0 || !view.clientWidth) return;
    queue.length = 0;
    util.neighbors(i + 1, list.length, 4, 3)  /* load() 가 넣는 ±2 의 바깥 */
     .forEach((k) => queue.push(srcOf(list[k - 1])));
    pump();
  }
  /* 스크롤이 멈춘 뒤, 한가할 때 */
  function settle() {
    clearTimeout(wait);
    if (idle) { cancelIdleCallback(idle); idle = 0; }
    wait = setTimeout(() => {
      if (window.requestIdleCallback) idle = requestIdleCallback(() => { idle = 0; prefetch(); }, { timeout: 500 });
      else wait = setTimeout(prefetch, 200);
    }, 150);
  }
  function pageBar() {
    const list = pages(), i = list.findIndex((p) => p.n === cur);
    label.textContent = t("第 {p} / {n} 页", { p: cur || 1, n: list.length });
    pdfLink.href = "/p/" + encodeURIComponent(S.pid) + "/source.pdf#page=" + (cur || 1);
    $('[data-sb="prev"]').disabled = i <= 0; $('[data-sb="next"]').disabled = i < 0 || i >= list.length - 1;
  }
  /* 지금 쪽 ±2 에만 그림을 넣는다 */
  function load() {
    const list = pages(), i = list.findIndex((p) => p.n === cur);
    list.forEach((p, k) => {
      const img = box.children[k] && box.children[k].querySelector("img");
      if (!img) return;
      put(img, i >= 0 && Math.abs(k - i) <= 2 ? srcOf(p) : "");
    });
    pageBar();
    PR.emit("study-book-page", cur);
    if (preKey !== cur + ":" + pageW) { preKey = cur + ":" + pageW; queue.length = 0; settle(); }
  }

  /* ---------- 문제 찾기: 쪽 번호, 찾은 문제 수, 고르기 ---------- */
  function tags() {
    if (!built) return;
    const sc = (S.data && S.data.scanned) || {}, picked = PR.studyFinder && PR.studyFinder.picked ? PR.studyFinder.picked() : [];
    box.querySelectorAll(".sb-page").forEach((el) => {
      const n = +el.dataset.n, on = picked.includes(n), job = S.jobFor("scan", n), b = el.querySelector(".sb-pick");
      el.classList.toggle("picked", on);
      el.querySelector(".sb-tn").textContent = t("第 {n} 页", { n }) + (job ? " · " + t("正在找题") : sc[n] ? " · " + t("{n} 道题", { n: sc[n].count }) : "");
      b.setAttribute("aria-pressed", String(on));
      b.innerHTML = (on ? PR.icon("check", "sm") : "") + "<span>" + esc(on ? t("选好了") : t("选这一页")) + "</span>";
    });
  }

  /* ---------- 짚기 ---------- */
  function marks() {
    box.querySelectorAll(".sb-marks:not(:empty)").forEach((m) => { m.innerHTML = ""; });
    const p = detail && S.problem(detail.problem);
    if (!p) return;
    const host = pageEl(p.page) && pageEl(p.page).querySelector(".sb-marks");
    if (!host) return;
    if (detail.cover) {
      host.innerHTML = ((S.data && S.data.problems) || []).filter((q) => q.page === p.page && q.answer && q.answer.box)
        .map((q) => '<span class="sb-cover" style="' + pct(q.answer.box.map((v, k) => v + (k < 2 ? -0.004 : 0.004))) + '"></span>').join("");
      return;
    }
    const keys = detail.keys || [], spots = detail.spots || [];
    const mark = (b, key, label, scene, extra) => {
      const on = keys.includes(key), cls = "sb-m k-" + (key || "x") + (on ? " on" : "") + (extra || "");
      return scene !== undefined
        ? '<button type="button" class="' + cls + '" style="' + pct(b) + '" data-key="' + esc(key) + '" data-scene="' + esc(scene) + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"></button>'
        : '<span class="' + cls + '" style="' + pct(b) + '"></span>';
    };
    const hit = (key) => spots.find((s) => s.key === key);
    let html = (p.boxes || []).map((b) => mark(b, "stem", t("题目"), hit("stem") ? hit("stem").scene : undefined, " stem")).join("");
    if (keys.includes("answer") && p.answer && p.answer.box) html += mark(p.answer.box, "answer", t("书上的答案"), hit("answer") ? hit("answer").scene : undefined, " ans");
    html += spots.filter((s) => s.key !== "stem" && s.key !== "answer" && s.box)
      .map((s) => mark(s.box, s.key, (detail.terms || []).map((x) => x.key === s.key ? x.name : "").join("") || t("这里的讲解"), s.scene || "")).join("");
    host.innerHTML = html;
  }
  box.addEventListener("click", (e) => {
    const pk = e.target.closest("[data-pick]");
    if (pk) { if (PR.studyFinder && PR.studyFinder.toggle) PR.studyFinder.toggle(+pk.dataset.pick); return; }
    const b = e.target.closest("[data-key]");
    if (b) S.pick({ key: b.dataset.key, scene: b.dataset.scene });
  });

  /* ---------- 따라가기 ---------- */
  /* 짚은 곳（없으면 문제）가 도구 사이 가운데에 오게 한다. 너무 크면 위쪽부터 */
  function center(smooth) {
    const p = S.now.mode === "find" ? null : S.problem(S.now.problem), page = p ? p.page : S.now.page, el = pageEl(page);
    if (!el || !view.clientHeight) return;
    let boxes = [];
    if (p) {
      const keys = detail && detail.problem === p.id ? detail.keys || [] : [];
      keys.forEach((k) => {
        if (k === "stem") boxes = boxes.concat(p.boxes || []);
        else if (k === "answer") { if (p.answer && p.answer.box) boxes.push(p.answer.box); }
        else boxes = boxes.concat((detail.spots || []).filter((s) => s.key === k && s.box).map((s) => s.box));
      });
      if (!boxes.length) boxes = p.boxes || [];
    }
    const k = el.offsetHeight, room = view.clientHeight - topH - 12;
    let top = el.offsetTop - (p ? 12 : topH + 8), left = 0;
    if (boxes.length) {
      const y0 = Math.min(...boxes.map((b) => b[1])), y1 = Math.max(...boxes.map((b) => b[3]));
      top = (y1 - y0) * k > room ? el.offsetTop + y0 * k - topH - 8 : el.offsetTop + ((y0 + y1) / 2) * k - topH - room / 2;
      left = el.offsetLeft + ((Math.min(...boxes.map((b) => b[0])) + Math.max(...boxes.map((b) => b[2]))) / 2) * el.offsetWidth - view.clientWidth / 2;
    }
    const near = Math.abs(pages().findIndex((x) => x.n === page) - pages().findIndex((x) => x.n === cur)) <= 1;
    cur = page;
    view.scrollTo({ top: Math.max(0, top), left: Math.max(0, left), behavior: smooth && near && !calm ? "smooth" : "instant" });
    load();
  }
  function bar() {
    const on = followOn();
    followBtn.setAttribute("aria-pressed", String(on));
    followBtn.dataset.paused = String(!on && S.setting("follow", true) !== false);
  }
  /* 직접 스크롤하면 따라가기를 잠시 멈춘다 */
  const user = (e) => { if (e && (e.ctrlKey || e.metaKey)) return; if (!paused) { paused = true; bar(); } };
  ["wheel", "touchmove"].forEach((n) => view.addEventListener(n, user, { passive: true }));
  view.addEventListener("keydown", (e) => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) user(); });
  /* 가운데에 보이는 쪽과 그 쪽 안의 위치(0–1). 폭이나 확대가 바뀌어 쪽 높이가 달라져도 같은 곳을 보게 한다 */
  let anchor = null;
  function keep() {
    const el = pageEl(cur);
    if (el && el.offsetHeight) anchor = { n: cur, f: (view.scrollTop + view.clientHeight / 2 - el.offsetTop) / el.offsetHeight };
  }
  function restore() {
    const el = anchor && pageEl(anchor.n);
    if (el) view.scrollTop = Math.max(0, el.offsetTop + anchor.f * el.offsetHeight - view.clientHeight / 2);
  }
  /* 손으로 넘기다 보면 가운데에 온 쪽이 바뀐다. 그 쪽 둘레의 그림을 불러온다 */
  view.addEventListener("scroll", () => {
    settle();
    cancelAnimationFrame(tick);
    tick = requestAnimationFrame(() => {
      const mid = view.scrollTop + view.clientHeight / 2, el = [...box.children].find((c) => c.offsetTop + c.offsetHeight > mid);
      if (el && +el.dataset.n !== cur) { cur = +el.dataset.n; load(); }
      keep();
    });
  }, { passive: true });

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sb]");
    if (!b) return;
    const act = b.dataset.sb;
    if (act === "close") return show(false);
    if (act === "follow") {
      if (followOn()) return S.set({ follow: false });
      paused = false; bar();
      if (S.setting("follow", true) === false) S.set({ follow: true });
      return center(true);
    }
    if (act === "pdf") return;  // 링크가 그대로 연다
    if (act === "prev" || act === "next") {
      const list = pages(), to = list[list.findIndex((p) => p.n === cur) + (act === "next" ? 1 : -1)];
      if (to) { user(); goPage(to.n); }
      return;
    }
    zoomTo(act === "fit" ? 1 : zoom + (act === "in" ? ZSTEP : -ZSTEP));
  });
  function zoomTo(v) {
    const next = Math.max(ZMIN, Math.min(ZMAX, Math.round(v / ZSTEP) * ZSTEP));
    if (next === zoom) return;
    keep();
    zoom = next;
    size();
    if (followOn()) center(false); else restore();
    load();
  }
  /* 논문 원문 페이지 창처럼 Ctrl（⌘）+휠로 확대 */
  view.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoomTo(zoom + (e.deltaY < 0 ? ZSTEP : -ZSTEP));
  }, { passive: false });
  function goPage(n) {
    const el = pageEl(n);
    if (!el) return;
    cur = n;
    view.scrollTo({ top: Math.max(0, el.offsetTop - topH - 8), behavior: calm ? "instant" : "smooth" });
    load();
  }
  if (openBtn) openBtn.addEventListener("click", () => show(true));
  /* 좁으면 "따라가기" 글을 숨긴다. 막대가 두 줄이 되면 그 높이만큼 쪽을 내린다 */
  const sb = $(".sb"), topBar = $(".sb-top");
  function fitBar() {
    if (!view.clientWidth) return;
    sb.classList.toggle("sb-narrow", view.clientWidth < NARROW);
    topH = topBar.offsetHeight + 20;
    sb.style.setProperty("--sb-top", topH + "px");
  }
  const watch = new ResizeObserver(() => { fitBar(); if (built && view.clientWidth) { size(); if (followOn()) center(false); else { restore(); load(); } } });
  watch.observe(view); watch.observe(topBar);

  /* ---------- 열고 닫기, 폭 ---------- */
  function show(on, quiet) {
    document.body.classList.toggle("st-book-on", on);
    PR.emit("study-book", on);
    root.inert = !on; root.setAttribute("aria-hidden", String(!on));
    if (openBtn) openBtn.hidden = on;
    if (on) { size(); center(false); if (!quiet) $('[data-sb="close"]').focus(); } else if (openBtn && !quiet) openBtn.focus();
  }
  function width(v, save) {
    const w = Math.min(MAX_W, Math.max(MIN_W, Math.round(v * 10) / 10));
    document.documentElement.style.setProperty("--st-book-w", w + "%");
    grip.setAttribute("aria-valuenow", String(Math.round(w)));
    if (save) PR.ls.set(KEY, w);
    return w;
  }
  const saved = Number(PR.ls.get(KEY, 0));
  width(saved || 44);
  grip.addEventListener("pointerdown", (e) => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add("sb-drag");
    const move = (m) => width(((innerWidth - m.clientX) / innerWidth) * 100);
    const stop = (u) => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", stop); grip.removeEventListener("pointercancel", stop); document.body.classList.remove("sb-drag"); width(((innerWidth - u.clientX) / innerWidth) * 100, true); };
    grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", stop); grip.addEventListener("pointercancel", stop);
  });
  grip.addEventListener("keydown", (e) => {
    const now = Number(grip.getAttribute("aria-valuenow")) || 44, step = { ArrowLeft: 2, ArrowRight: -2, Home: MAX_W - now, End: MIN_W - now }[e.key];
    if (step === undefined) return;
    e.preventDefault(); width(now + step, true);
  });

  /* ---------- 이벤트 ---------- */
  PR.on("study-data", () => { if (!built) build(); bar(); load(); marks(); tags(); });
  PR.on("study-jobs", tags);
  PR.on("study-picked", tags);
  PR.on("study-now", (now) => {
    if (now.problem !== lastProblem || now.page !== lastPage) paused = false;
    if (detail && detail.problem !== now.problem) { detail = null; marks(); }
    lastProblem = now.problem; lastPage = now.page;
    if (!built) build();
    bar();
    if (!cur) cur = now.page;
    if (followOn() || now.mode === "find") center(true); else load();
  });
  PR.on("study-spots", (d) => { detail = d; marks(); if (followOn()) center(true); });
  PR.studyBook = { show: (on) => show(on), isOpen: () => document.body.classList.contains("st-book-on"), hasImage: (src) => seen.has(src) };
  show(true, true);
})(window.PR);
