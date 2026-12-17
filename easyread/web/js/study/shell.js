/* 문제집 모드의 화면 틀: 오른쪽 도크(#stDock)의 탭 "책 원본"(#stBook)·"AI에게 질문"(#stAsk).
   다른 화면 파일은 PR.studyShell.dock(탭) 만 부르고 "study-dock" 이벤트 { open, tab } 로 듣는다.
   dock("book" | "ask") 은 도크를 열고 그 탭을 보이며, dock(null) 은 도크를 닫는다.
   도크 열림은 기존 폭 규칙(body.st-book-on, --st-book-w)을 그대로 쓴다. */
(function (PR) {
  "use strict";
  const root = document.getElementById("stDock");
  if (!root) return;
  const TABS = ["book", "ask"], panel = { book: "stBook", ask: "stAsk" };
  let open = true, tab = "book", syncing = false;

  function paint() {
    document.body.classList.toggle("st-book-on", open);
    document.body.dataset.dock = open ? tab : "";
    TABS.forEach((k) => {
      const el = document.getElementById(panel[k]), btn = root.querySelector('[data-st-dock="' + k + '"]');
      if (el) el.hidden = !(open && tab === k);
      if (btn) { btn.setAttribute("aria-selected", String(tab === k)); btn.tabIndex = tab === k ? 0 : -1; }
    });
  }
  function dock(next) {
    const was = { open, tab };
    if (next == null || next === false) open = false;
    else { open = true; if (TABS.includes(next)) tab = next; }
    paint();
    /* 책 창(book.js)은 자기 열고 닫기에 맞춰 쪽 크기를 다시 잰다 */
    if (PR.studyBook && !syncing) { syncing = true; PR.studyBook.show(open); syncing = false; paint(); }
    if (was.open !== open || was.tab !== tab) PR.emit("study-dock", { open, tab });
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !root.contains(b)) return;
    if (b.dataset.stDock) dock(b.dataset.stDock);
    else if ("stDockClose" in b.dataset) dock(null);
  });
  /* book.js 의 자기 단추(접기·펼치기)로 바뀐 것도 따라간다 */
  PR.on("study-book", (on) => {
    if (syncing || on === open) return;
    open = !!on; if (on) tab = "book";
    paint(); PR.emit("study-dock", { open, tab });
  });

  PR.studyShell = { dock, state: () => ({ open, tab }) };
  paint();
})(window.PR);
