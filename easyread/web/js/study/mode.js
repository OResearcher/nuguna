/* 문제집 모드의 틀: 논문 모드의 위 막대·오른쪽 도크·왼쪽 서랍 위에서 문제집을 띄운다. 담당: W1.
   - main.js 의 boot() 가 논문 자료를 받은 뒤 PR.mode === "study" 이면 PR.studyMode.boot() 를 부르고 논문 본문은 그리지 않는다.
   - 위 막대: 가운데 #stModes（문제·훑기·배우기·꺼내기）, 오른쪽 #stEngine（모델）, .bar-section（지금 문제 자리）. */
(function (PR) {
  "use strict";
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
    const list = d.problems || [], i = S.now.mode === "find" ? -1 : list.findIndex((p) => p.id === S.now.problem);
    sub.textContent = i < 0 ? t("{n} 道题", { n: list.length }) : t("第 {page} 页 {no} 题 · {i} / {n}", { page: list[i].page, no: list[i].no, i: i + 1, n: list.length });
  }
  PR.on("study-data", head);
  PR.on("study-now", (now) => {
    document.querySelectorAll("#stModes [data-st-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.stMode === now.mode)));
    head();
  });

  PR.studyMode = {
    boot() {
      bar();
      for (const act of ["dock", "drawer", "notes", "chat"]) {
        const b = PR.$('[data-act="' + act + '"]');
        if (b) b.disabled = false;
      }
      PR.syncDockFeatures?.();
      S.start();
    },
  };
})(window.PR);
