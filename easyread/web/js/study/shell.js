/* 문제집 모드의 화면 틀: 위 막대의 "질문"·"원본" 단추, 오른쪽 도크(#stDock)의 탭 "책 원본"(#stBook)·"AI에게 질문"(#stAsk), 폭 조절.
   다른 화면 파일은 PR.studyShell.dock(탭) 만 부르고 "study-dock" 이벤트 { open, tab } 로 듣는다.
   dock("book" | "ask") 은 도크를 열고 그 탭을 보이며, dock(null) 은 도크를 닫는다.
   책이 보이는지가 바뀌면 "study-book"(true|false) 도 알린다. 도크 열림은 폭 규칙(body.st-book-on, --st-book-w)을 쓴다. */
(function (PR) {
  "use strict";
  const root = document.getElementById("stDock");
  if (!root) return;
  const TABS = ["book", "ask"], panel = { book: "stBook", ask: "stAsk" }, opener = { book: "stBookBtn", ask: "stAskBtn" };
  const KEY = "easyread-study-dock", KEY_W = "easyread-study-book-w", MIN_W = 25, MAX_W = 70;
  const $ = (id) => document.getElementById(id);
  /* 좁은 창에서는 도크가 가운데 칸을 덮는다: 닫힌 채 시작하고, 열림은 기억하지 않는다 */
  const over = window.matchMedia("(max-width: 1099px)");
  let open = !over.matches && (PR.ls.get(KEY, null) || {}).open !== false, tab = "book", mode = "";

  const bookOn = () => open && tab === "book";
  function paint() {
    document.body.classList.toggle("st-book-on", open);
    document.body.dataset.dock = open ? tab : "";
    TABS.forEach((k) => {
      const el = $(panel[k]), btn = root.querySelector('[data-st-dock="' + k + '"]'), top = $(opener[k]);
      if (el) el.hidden = !(open && tab === k);
      if (btn) { btn.setAttribute("aria-selected", String(tab === k)); btn.tabIndex = tab === k ? 0 : -1; }
      if (top) top.setAttribute("aria-pressed", String(open && tab === k));
    });
  }
  function dock(next) {
    const was = { open, tab }, book = bookOn(), inside = root.contains(document.activeElement);
    if (next == null || next === false) open = false;
    else { open = true; if (TABS.includes(next)) tab = next; }
    paint();
    if (was.open === open && was.tab === tab) return;
    if (was.open !== open && !over.matches) PR.ls.set(KEY, { open });
    if (!open && inside) { const b = $(opener[was.tab]); if (b) b.focus(); }
    if (book !== bookOn()) PR.emit("study-book", bookOn());
    PR.emit("study-dock", { open, tab });
  }
  const toggle = (k) => dock(open && tab === k ? null : k);

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b)) return;
    if (b.dataset.stDock) dock(b.dataset.stDock);
    else if ("stDockClose" in b.dataset) dock(null);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && over.matches && !e.defaultPrevented) { e.preventDefault(); return dock(null); }
    const b = e.target.closest('[role="tab"]');
    if (!b) return;
    const i = TABS.indexOf(b.dataset.stDock), to = { ArrowLeft: i + TABS.length - 1, ArrowRight: i + 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const k = TABS[to % TABS.length];
    dock(k);
    root.querySelector('[data-st-dock="' + k + '"]').focus();
  });
  TABS.forEach((k) => { const b = $(opener[k]); if (b) b.addEventListener("click", () => toggle(k)); });

  /* ---------- 질문 수 ---------- */
  function badge() {
    const S = PR.study, data = S && S.data, id = S && S.now.mode !== "find" ? S.now.problem : "";
    const n = id && data && data.state && PR.studyAsk ? PR.studyAsk.badge(data.state, id) : 0;
    const ask = $(opener.ask), mark = root.querySelector('[data-st-dock="ask"] .st-badge');
    if (ask) ask.hidden = !id;
    [ask && ask.querySelector(".st-badge"), mark].forEach((el) => { if (el) { el.textContent = n || ""; el.hidden = !n; } });
  }
  PR.on("study-data", badge);
  PR.on("study-jobs", badge);
  PR.on("study-now", (now) => {
    badge();
    /* 문제 찾기는 책이 있어야 한다. 덮는 창에서는 찾기 화면이 가려지므로 열지 않는다 */
    if (now.mode === "find" && mode !== "find" && !over.matches) dock("book");
    mode = now.mode;
  });

  /* ---------- 폭 ---------- */
  const grip = $("stGrip");
  function width(v, save) {
    const w = Math.min(MAX_W, Math.max(MIN_W, Math.round(v * 10) / 10));
    document.documentElement.style.setProperty("--st-book-w", w + "%");
    grip.setAttribute("aria-valuenow", String(Math.round(w)));
    if (save) PR.ls.set(KEY_W, w);
  }
  if (grip) {
    grip.setAttribute("aria-valuemin", String(MIN_W));
    grip.setAttribute("aria-valuemax", String(MAX_W));
    width(Number(PR.ls.get(KEY_W, 0)) || 44);
    const at = (x) => ((window.innerWidth - x) / window.innerWidth) * 100;
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); document.body.classList.add("st-drag");
      const move = (m) => width(at(m.clientX));
      const stop = (u) => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", stop); grip.removeEventListener("pointercancel", stop); document.body.classList.remove("st-drag"); width(at(u.clientX), true); };
      grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", stop); grip.addEventListener("pointercancel", stop);
    });
    grip.addEventListener("keydown", (e) => {
      const now = Number(grip.getAttribute("aria-valuenow")) || 44, step = { ArrowLeft: 2, ArrowRight: -2, Home: MAX_W - now, End: MIN_W - now }[e.key];
      if (step === undefined) return;
      e.preventDefault(); width(now + step, true);
    });
  }

  PR.studyShell = { dock, toggle, state: () => ({ open, tab }) };
  paint();
})(window.PR);
