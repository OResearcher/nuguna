/* 문제집 모드: 원본 쪽은 논문 모드의 PDF 창（reader/pageview.js）을 그대로 쓴다. 이 파일은 study-now·study-spots 를
   PDF 창의 따라가기·짚기·덮개·쪽 고르기로 잇는다. PR.studyBook = { show(on), isOpen() } 도 여기서 준다. 담당: W2.
   - 지금 문제 쪽을 따라간다. 직접 스크롤하면 잠시 멈추고, 다른 문제로 가면 다시 따라간다.
   - 꺼내기（cover）에서는 답 줄을 종이색으로 덮고 짚은 표시를 모두 숨긴다.
   - 문제 찾기（find）에서는 쪽마다 쪽 번호와 "이 쪽 고르기"를 띄운다. 고른 쪽은 PR.studyFinder 가 가진다. */
(function (PR) {
  "use strict";
  const pct = (b) => "left:" + b[0] * 100 + "%;top:" + b[1] * 100 + "%;width:" + (b[2] - b[0]) * 100 + "%;height:" + (b[3] - b[1]) * 100 + "%";

  /* 화면 없이도 돌려 볼 수 있는 판단들 */
  const util = {
    /* 지금 문제의 쪽에 그릴 것. cover 면 그 쪽의 답 덮개만 */
    marks(p, detail, problems, t) {
      if (detail.cover) {
        return problems.filter((q) => q.page === p.page && q.answer && q.answer.box)
          .map((q) => ({ cover: true, box: q.answer.box.map((v, k) => v + (k < 2 ? -0.004 : 0.004)) }));
      }
      const keys = detail.keys || [], spots = detail.spots || [];
      const hit = (key) => spots.find((s) => s.key === key);
      const mark = (box, key, label, scene, cls) => ({ box, key, label, scene, cls: "k-" + (key || "x") + (keys.includes(key) ? " on" : "") + cls });
      const out = (p.boxes || []).map((b) => mark(b, "stem", t("题目"), hit("stem") && hit("stem").scene, " stem"));
      if (keys.includes("answer") && p.answer && p.answer.box) out.push(mark(p.answer.box, "answer", t("书上的答案"), hit("answer") && hit("answer").scene, " ans"));
      spots.filter((s) => s.key !== "stem" && s.key !== "answer" && s.box).forEach((s) => out.push(mark(s.box, s.key,
        (detail.terms || []).map((x) => x.key === s.key ? x.name : "").join("") || t("这里的讲解"), s.scene || "", "")));
      return out;
    },
    /* 따라갈 상자: 지금 장면의 짚은 곳, 없으면 문제 */
    frame(p, detail) {
      const keys = detail && detail.problem === p.id ? detail.keys || [] : [];
      let boxes = [];
      keys.forEach((k) => {
        if (k === "stem") boxes = boxes.concat(p.boxes || []);
        else if (k === "answer") { if (p.answer && p.answer.box) boxes.push(p.answer.box); }
        else boxes = boxes.concat((detail.spots || []).filter((s) => s.key === k && s.box).map((s) => s.box));
      });
      return boxes.length ? boxes : p.boxes || [];
    },
    tagText(n, job, found, t) {
      return t("第 {n} 页", { n }) + (job ? " · " + t("正在找题") : found ? " · " + t("{n} 道题", { n: found.count }) : "");
    },
  };
  PR.studyPagesUtil = util;
  if (PR.mode !== "study") return;

  const S = PR.study, t = PR.t, esc = PR.esc;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const input = PR.$(".pv-follow input");
  let detail = null, paused = false, lastProblem = null, lastPage = 0, open = PR.dockVisible("pages");

  PR.studyBook = {
    show: (on) => on ? PR.openSide("pages") : PR.closeDockTab("pages"),
    isOpen: () => PR.dockVisible("pages"),
  };

  const following = () => S.now.mode !== "find" && input.checked && !paused;
  function center(smooth) {
    const p = S.now.mode === "find" ? null : S.problem(S.now.problem);
    PR.pageview.center(p ? p.page : S.now.page, p ? util.frame(p, detail) : [], smooth && !calm);
  }
  function follow(smooth) {
    if (PR.dockVisible("pages") && S.data && (following() || S.now.mode === "find")) center(smooth);
  }
  /* PDF 창의 PR.syncPage 가 문제집 모드에서 부르는 것. 처음 여는데 그림이 하나도 없으면 따라가지 않아도 지금 쪽을 띄운다 */
  PR.studyFollow = () => {
    if (following() || S.now.mode === "find") follow(false);
    else if (S.data && !PR.$(".pv-scroll img[src]")) center(false);
  };

  function markHtml(m) {
    if (m.cover) return '<span class="pv-cover" style="' + pct(m.box) + '"></span>';
    const at = ' class="pv-m ' + esc(m.cls) + '" style="' + pct(m.box) + '"';
    return m.scene === undefined ? "<span" + at + "></span>"
      : '<button type="button"' + at + ' data-key="' + esc(m.key) + '" data-scene="' + esc(m.scene) + '" aria-label="' + esc(m.label) + '" title="' + esc(m.label) + '"></button>';
  }
  function tags() {
    PR.pageview.clearTags();
    if (!S.data || S.now.mode !== "find") return;
    const found = S.data.scanned || {}, picked = PR.studyFinder && PR.studyFinder.picked ? PR.studyFinder.picked() : [];
    (S.data.pages || []).forEach(({ n }) => {
      const on = picked.includes(n);
      PR.pageview.tag(n, '<div class="pv-tagrow' + (on ? " picked" : "") + '"><span class="pv-tn">' + esc(util.tagText(n, S.jobFor("scan", n), found[n], t)) + "</span>" +
        '<button type="button" class="pv-pick" data-pick="' + n + '" aria-pressed="' + on + '" aria-label="' + esc(t("选第 {n} 页", { n })) + '">' +
        (on ? PR.icon("check", "sm") : "") + "<span>" + esc(on ? t("选好了") : t("选这一页")) + "</span></button></div>");
    });
  }
  function marks() {
    PR.pageview.clearMarks();
    const p = S.now.mode !== "find" && detail && S.problem(detail.problem);
    if (p) PR.pageview.marks(p.page, util.marks(p, detail, S.data.problems || [], t).map(markHtml).join(""));
  }
  const draw = () => { marks(); tags(); };

  PR.$(".pv-scroll").addEventListener("click", (e) => {
    const pick = e.target.closest("[data-pick]");
    if (pick) { if (PR.studyFinder && PR.studyFinder.toggle) PR.studyFinder.toggle(+pick.dataset.pick); return; }
    const b = e.target.closest("[data-key]");
    if (b) S.pick({ key: b.dataset.key, scene: b.dataset.scene });
  });
  PR.pageview.onScrollByUser(() => { paused = true; });
  input.addEventListener("change", () => {
    paused = false;
    S.set({ follow: input.checked });
    follow(true);
  });

  PR.on("study-data", () => { input.checked = S.setting("follow", true) !== false; draw(); });
  PR.on("study-jobs", tags);
  PR.on("study-picked", tags);
  PR.on("study-now", (now) => {
    if (now.problem !== lastProblem || now.page !== lastPage) paused = false;
    if (detail && detail.problem !== now.problem) detail = null;
    lastProblem = now.problem; lastPage = now.page;
    draw();
    follow(true);
  });
  PR.on("study-spots", (d) => { detail = d; marks(); follow(true); });
  PR.on("reader-dock", ({ shown }) => {
    const next = shown.includes("pages");
    if (next === open) return;
    open = next;
    if (open) { paused = false; draw(); PR.studyFollow(); }
    PR.emit("study-book", open);
  });
})(window.PR);
