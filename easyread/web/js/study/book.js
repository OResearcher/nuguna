/* 문제집 모드: 책 원본 창（#stBook）. 책 쪽을 세로로 이어 보여 주고, 설명하는 곳을 따라가며 짚어 준다.
   - study-now 의 page 를 따라간다. 직접 스크롤하면 잠시 멈추고, 다른 문제로 가면 다시 따라간다.
   - study-spots 로 짚을 곳을 받는다. 짚은 곳을 누르면 study-pick（PR.study.pick）.
   - 꺼내기（cover）에서는 답 줄을 종이색으로 덮고 짚은 표시를 모두 숨긴다. */
(function (PR) {
  "use strict";
  const root = document.getElementById("stBook");
  if (!root) return;
  const S = PR.study, esc = PR.esc, t = PR.t;
  const KEY = "easyread-study-book-w", MIN_W = 25, MAX_W = 70, TOP = 64;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let zoom = 1, cur = 0, detail = null, paused = false, lastProblem = null, lastPage = 0, built = false, tick = 0;

  root.innerHTML = '<div class="sb"><div class="sb-grip" role="separator" aria-orientation="vertical" tabindex="0" aria-label="' + t("调整原书的宽度") + '" aria-valuemin="' + MIN_W + '" aria-valuemax="' + MAX_W + '"></div>' +
    '<div class="sb-stage"><div class="sb-view" tabindex="0" aria-label="' + t("书页图片") + '"><div class="sb-pages"></div></div>' +
    '<div class="sb-top"><div class="sb-bar st-glass" role="group" aria-label="' + t("原书的查看方式") + '">' +
    '<button type="button" class="sb-follow" data-sb="follow" aria-pressed="true" title="' + t("讲解翻到哪里，原书就跟到哪里") + '">' + PR.icon("check", "sm") + "<span>" + t("跟着讲解") + "</span></button>" +
    '<button type="button" data-sb="out" aria-label="' + t("缩小") + '" title="' + t("缩小") + '"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10"/></svg></button>' +
    '<button type="button" data-sb="in" aria-label="' + t("放大") + '" title="' + t("放大") + '"><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10h10M10 5v10"/></svg></button>' +
    '<button type="button" class="sb-fit" data-sb="fit" title="' + t("恢复到刚好放进宽度") + '">100%</button></div>' +
    '<button type="button" class="sb-round st-glass" data-sb="close" aria-label="' + t("收起原书") + '" title="' + t("收起原书") + '">' + PR.icon("panel") + "</button></div></div></div>";
  const $ = (s) => root.querySelector(s);
  const view = $(".sb-view"), box = $(".sb-pages"), grip = $(".sb-grip"), followBtn = $(".sb-follow"), fitBtn = $(".sb-fit");
  const openBtn = document.getElementById("stBookOpen");
  if (openBtn) openBtn.innerHTML = PR.icon("panel");

  const pages = () => (S.data && S.data.pages) || [];
  const pageEl = (n) => box.querySelector('.sb-page[data-n="' + n + '"]');
  const followOn = () => S.setting("follow", true) !== false && !paused;
  const pct = (b) => "left:" + b[0] * 100 + "%;top:" + b[1] * 100 + "%;width:" + (b[2] - b[0]) * 100 + "%;height:" + (b[3] - b[1]) * 100 + "%";

  /* ---------- 쪽 자리와 그림 ---------- */
  function build() {
    if (!pages().length) return;
    built = true;
    box.innerHTML = pages().map((p) => '<div class="sb-page" data-n="' + p.n + '" style="aspect-ratio:' + p.w + " / " + p.h + '"><img alt="' + esc(t("第 {n} 页", { n: p.n })) + '" decoding="async"><div class="sb-marks"></div></div>').join("");
    size();
  }
  function size() {
    box.style.setProperty("--sb-w", Math.max(160, Math.round((view.clientWidth - 24) * zoom)) + "px");
    fitBtn.textContent = Math.round(zoom * 100) + "%";
  }
  /* 지금 쪽 ±2 에만 그림을 넣는다 */
  function load() {
    const list = pages(), i = list.findIndex((p) => p.n === cur);
    list.forEach((p, k) => {
      const img = box.children[k] && box.children[k].firstChild;
      if (!img) return;
      const want = i >= 0 && Math.abs(k - i) <= 2;
      if (want && !img.getAttribute("src")) img.src = "/p/" + encodeURIComponent(S.pid) + "/" + p.img + "?w=1000";
      else if (!want && img.getAttribute("src")) img.removeAttribute("src");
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
    const b = e.target.closest("[data-key]");
    if (b) S.pick({ key: b.dataset.key, scene: b.dataset.scene });
  });

  /* ---------- 따라가기 ---------- */
  /* 짚은 곳（없으면 문제）가 도구 사이 가운데에 오게 한다. 너무 크면 위쪽부터 */
  function center(smooth) {
    const p = S.problem(S.now.problem), page = p ? p.page : S.now.page, el = pageEl(page);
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
    const k = el.offsetHeight, room = view.clientHeight - TOP - 12;
    let top = el.offsetTop - 12, left = 0;
    if (boxes.length) {
      const y0 = Math.min(...boxes.map((b) => b[1])), y1 = Math.max(...boxes.map((b) => b[3]));
      top = (y1 - y0) * k > room ? el.offsetTop + y0 * k - TOP - 8 : el.offsetTop + ((y0 + y1) / 2) * k - TOP - room / 2;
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
  const user = () => { if (!paused) { paused = true; bar(); } };
  ["wheel", "touchmove"].forEach((n) => view.addEventListener(n, user, { passive: true }));
  view.addEventListener("keydown", (e) => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) user(); });
  /* 손으로 넘기다 보면 가운데에 온 쪽이 바뀐다. 그 쪽 둘레의 그림을 불러온다 */
  view.addEventListener("scroll", () => {
    cancelAnimationFrame(tick);
    tick = requestAnimationFrame(() => {
      const mid = view.scrollTop + view.clientHeight / 2, el = [...box.children].find((c) => c.offsetTop + c.offsetHeight > mid);
      if (el && +el.dataset.n !== cur) { cur = +el.dataset.n; load(); }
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
    const next = act === "fit" ? 1 : zoom * (act === "in" ? 1.15 : 1 / 1.15);
    const ratio = (view.scrollTop + view.clientHeight / 2) / Math.max(1, view.scrollHeight);
    zoom = Math.min(2.5, Math.max(0.8, Math.round(next * 100) / 100));
    size();
    if (followOn()) center(false); else view.scrollTop = ratio * view.scrollHeight - view.clientHeight / 2;
  });
  if (openBtn) openBtn.addEventListener("click", () => show(true));
  new ResizeObserver(() => { if (built && view.clientWidth) { size(); if (followOn()) center(false); } }).observe(view);

  /* ---------- 열고 닫기, 폭 ---------- */
  function show(on, quiet) {
    document.body.classList.toggle("st-book-on", on);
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
  PR.on("study-data", () => { if (!built) build(); bar(); load(); marks(); });
  PR.on("study-now", (now) => {
    if (now.problem !== lastProblem || now.page !== lastPage) paused = false;
    if (detail && detail.problem !== now.problem) { detail = null; marks(); }
    lastProblem = now.problem; lastPage = now.page;
    if (!built) build();
    bar();
    if (!cur) cur = now.page;
    if (followOn()) center(true); else load();
  });
  PR.on("study-spots", (d) => { detail = d; marks(); if (followOn()) center(true); });
  show(true, true);
})(window.PR);
