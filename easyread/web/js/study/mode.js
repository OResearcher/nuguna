/* 문제집 모드의 틀: 논문 모드의 위 막대·오른쪽 도크·왼쪽 서랍 위에서 문제집을 띄운다. 담당: W1.
   - main.js 의 boot() 가 논문 자료를 받은 뒤 PR.mode === "study" 이면 PR.studyMode.boot() 를 부르고 논문 본문은 그리지 않는다.
   - 위 막대: 가운데 #stModes（문제·훑기·배우기·꺼내기）, 오른쪽 #stEngine（모델）, .bar-section（지금 문제 자리）. */
(function (PR) {
  "use strict";
  /* [읽기|문제집] 전환은 논문 모드에도 있다. main.js 의 boot() 가 논문 자료를 받은 뒤 그린다.
     웹 기사와 정적 내보내기에는 문제집이 없으므로 비워 둔다（빈 칸은 CSS 가 숨긴다） */
  const MODE_LINKS = [["paper", "/read/", () => PR.t("阅读")], ["study", "/study/", () => PR.t("习题集")]];
  function switchLinks(pid, mode, source, store) {
    if (source === "web" || store === "static") return [];
    return MODE_LINKS.map(([m, path, label]) => ({ href: path + encodeURIComponent(pid), label: label(), current: m === mode }));
  }
  PR.modeSwitchLinks = switchLinks;
  PR.renderModeSwitch = function () {
    const box = document.getElementById("ngModeSwitch");
    if (!box) return;
    box.innerHTML = switchLinks(PR.pid, PR.mode, PR.state.paper?.meta?.source_type, PR.store.mode)
      .map((l) => '<a href="' + PR.esc(l.href) + '"' + (l.current ? ' aria-current="page"' : "") + ">" + PR.esc(l.label) + "</a>").join("");
  };
  if (PR.mode !== "study") return;
  const S = PR.study, t = PR.t;
  const MODES = [["find", PR.t("题目"), PR.t("选题和找题")], ["skim", PR.t("过一遍"), PR.t("只看题和答案，看几遍混个眼熟")], ["learn", PR.t("学懂"), PR.t("弄懂走到答案的每一步和理由")], ["recall", PR.t("回想"), PR.t("遮住讲解，在白纸上自己写出来")]];

  function bar() {
    const seg = document.getElementById("stModes");
    if (seg) seg.innerHTML = MODES.map(([m, label, tip]) => '<button type="button" data-st-mode="' + m + '" aria-pressed="false" title="' + PR.esc(tip) + '">' + PR.esc(label) + "</button>").join("");
  }
  /* 막대 제목 옆 한 줄: 문제 모드는 문제 수, 다른 모드는 지금 문제의 자리 */
  function head() {
    const d = S.data, sub = document.querySelector("#bar .bar-section");
    if (!d || !sub) return;
    const list = PR.studySchedule.order(d.problems || [], S.setting("order", "concept")), i = S.now.mode === "find" ? -1 : list.findIndex((p) => p.id === S.now.problem);
    sub.textContent = i < 0 ? t("{n} 道题", { n: list.length }) : t("第 {page} 页 {no} 题 · {i} / {n}", { page: list[i].page, no: list[i].no, i: i + 1, n: list.length });
  }

  /* ---------- 서랍 = 문제 목록 ---------- */
  /* 쪽 순서로 묶는다. 쪽 안에서는 받은 순서 그대로 */
  function byPage(problems) {
    const pages = new Map();
    for (const p of problems || []) {
      if (!pages.has(p.page)) pages.set(p.page, []);
      pages.get(p.page).push(p);
    }
    return [...pages].sort((a, b) => a[0] - b[0]).map(([page, items]) => ({ page, items }));
  }
  const firstLine = (text) => {
    let line = String(text || "").trim().split("\n")[0].slice(0, 120);
    if ((line.match(/\$/g) || []).length % 2) line = line.slice(0, line.lastIndexOf("$"));  // 잘린 수식은 뺀다
    return line;
  };
  function drawerHtml() {
    const groups = byPage(S.data && S.data.problems);
    if (!groups.length) return '<p class="hint">' + PR.esc(t("{n} 道题", { n: 0 })) + "</p>";
    return '<nav class="toc outline">' + groups.map(({ page, items }) =>
      '<div class="group">' + PR.esc(t("第 {page} 页", { page })) + "</div>" + items.map((p) =>
        '<a href="#" class="l2" data-problem="' + PR.esc(p.id) + '"' + (p.id === S.now.problem ? ' aria-current="location"' : "") + ">" +
        '<span class="n">' + PR.esc(t("{no} 题", { no: p.no })) + "</span>" +
        '<span class="outline-title">' + S.rich(firstLine(p.text)) + "</span>" +
        (p.lesson ? '<i class="st-has-lesson" role="img" aria-label="' + PR.esc(t("有讲解")) + '" title="' + PR.esc(t("有讲解")) + '"></i>' : "") + "</a>").join("")).join("") + "</nav>";
  }
  function renderDrawer() {
    const box = PR.$(".drawer-body"), title = PR.$(".ng-outline-head h2");
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset.problem : "";
    if (title) title.textContent = t("题目");
    box.className = "drawer-body study-toc";
    box.innerHTML = drawerHtml();
    if (focused) [...box.querySelectorAll("[data-problem]")].find((a) => a.dataset.problem === focused)?.focus({ preventScroll: true });
  }
  const redrawDrawer = () => { if (document.body.classList.contains("drawer-open")) renderDrawer(); };

  PR.on("study-data", () => { head(); redrawDrawer(); });
  PR.on("study-now", (now) => {
    document.querySelectorAll("#stModes [data-st-mode]").forEach((b) => {
      b.classList.toggle("on", b.dataset.stMode === now.mode);
      b.setAttribute("aria-pressed", String(b.dataset.stMode === now.mode));
    });
    head();
    redrawDrawer();
  });
  document.getElementById("drawer")?.addEventListener("click", (e) => {
    const a = e.target.closest("[data-problem]");
    if (!a) return;
    e.preventDefault();
    S.go({ problem: a.dataset.problem, mode: S.now.mode === "find" ? "learn" : S.now.mode });
    if (matchMedia("(max-width: 760px)").matches) PR.toggleDrawer(false);
  });
  /* 논문 본문 검색（find.js）은 문제집에 없다. Ctrl+F 는 브라우저 찾기에 맡긴다 */
  window.addEventListener?.("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") e.stopPropagation();
  }, true);

  PR.studyMode = {
    util: { byPage, firstLine },
    renderDrawer,
    boot() {
      bar();
      for (const act of ["dock", "drawer", "notes", "chat"]) {
        const b = PR.$('[data-act="' + act + '"]');
        if (b) b.disabled = false;
      }
      PR.syncDockFeatures?.();
      /* 도크 상태는 저장하지 않는다. 넓은 화면은 PDF 를 열고 시작한다 */
      if (matchMedia("(min-width: 1100px)").matches) PR.openSide?.("pages");
      S.start();
    },
  };
})(window.PR);
