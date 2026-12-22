/* 문제집 모드: "AI에게 질문"은 논문 모드의 채팅（reader/chat.js）을 그대로 쓴다. 이 파일은 지금 보는 문제·단계·슬라이더 값을
   채팅의 맥락으로 건네고, 채팅에서 고친 해설을 화면에 바로 보여 주고, 답 아래에 [보기]·[되돌리기]를 단다. */
(function (PR) {
  "use strict";
  if (PR.mode !== "study") return;
  const S = PR.study, t = (s, v) => PR.t(s, v), esc = (s) => PR.esc(s);
  const WITH_PROBLEM = ["skim", "learn", "recall"];

  PR.chatContext = function () {
    const now = S.now || {};
    const p = WITH_PROBLEM.includes(now.mode) && now.problem ? S.problem(now.problem) : null;
    if (!p) return null;
    const pos = now.mode === "learn" && PR.studyLessonPos ? PR.studyLessonPos(p.id) : null, study = { problem: p.id };
    if (pos) {
      study.step = pos.step;
      if (pos.values) study.values = pos.values;
      if (pos.picked) study.picked = pos.picked.slice(0, 200);
    }
    return { study, label: t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) + (pos ? " · " + pos.title + " · " + pos.at : "") };
  };
  PR.chatIntro = () => ({
    title: t("看着题目提问"),
    text: t("现在看的题目和步骤会一起发给 AI。不懂哪一步、为什么，直接问。也可以让它改讲解。"),
    asks: [t("这一步为什么是这样？"), t("这一步用更简单的例子再画一遍"), t("为什么答案是这个？")],
  });

  const refresh = () => PR.chatRefresh?.();
  ["study-data", "study-now", "study-scene"].forEach((ev) => PR.on(ev, refresh));
  PR.on("chat-study-open", (to) => {
    if (S.problem(to.problem)) S.go({ mode: "learn", problem: to.problem, scene: to.step || to.scene || "" });
  });

  /* ---------- 채팅에서 고친 해설: 곧바로 화면에 ---------- */
  async function show(e) {
    await S.refresh(e.problem);
    const to = e.show || (e.steps || [])[0] || "";
    if (S.now.problem === e.problem && S.now.mode === "learn") { if (to && S.now.scene !== to) S.go({ scene: to }); PR.studyLesson.flash(e.steps || []); }
  }
  PR.on("study-edited", (e) => { show(e).catch(() => {}); });

  /* 답 하나에서 여러 번 고쳤어도 한 줄: 되돌리면 그 답이 고치기 전으로 간다 */
  const undone = new Map();  // turn → 되돌린 뒤의 판
  const foot = (m) => {
    const edits = m.study_edits || [], last = edits[edits.length - 1];
    if (!last) return "";
    const n = new Set(edits.flatMap((e) => e.steps || [])).size, back = undone.has(m.study_turn), data = ' data-turn="' + esc(m.study_turn) + '" data-problem="' + esc(last.problem) + '"';
    const btn = (act, label, more) => '<button type="button" class="btn sm quiet" data-foot="' + act + '"' + data + (more || "") + ">" + esc(label) + "</button>";
    return '<div class="ch-foot"><div class="ch-edit-foot"><span class="ch-edit-done">' + PR.icon("check", "sm") + esc(back ? t("已撤销修改") : n ? t("讲解已修改 · {n} 步", { n }) : t("讲解已修改")) + "</span>" +
      (back ? "" : btn("show", t("查看"), ' data-step="' + esc(last.show || (last.steps || [])[0] || "") + '"')) +
      (back ? btn("back", t("恢复修改"), ' data-version="' + last.version + '"') : btn("back", t("撤销"), ' data-undo data-version="' + (edits[0].version - 1) + '"')) + "</div></div>";
  };
  const messages = new Map();
  PR.chatFoot = (m) => { if (!m.study_turn) return ""; messages.set(m.study_turn, m); return foot(m); };
  document.addEventListener("click", async (e) => {
    const b = e.target.closest && e.target.closest("[data-foot]");
    if (!b) return;
    const d = b.dataset, row = b.closest(".ch-foot");
    if (d.foot === "show") return S.go({ mode: "learn", problem: d.problem, scene: d.step });
    b.disabled = true;
    try {
      const r = await S.backLesson(d.problem, +d.version);
      if ("undo" in d) undone.set(d.turn, r.lesson.version); else undone.delete(d.turn);
      if (row) row.outerHTML = foot(messages.get(d.turn));
    } catch (err) { b.disabled = false; PR.toast(esc(err.message)); }
  });

  /* 옛 채팅에 남은 고치기 제안（지금은 쓰지 않는 방식） */
  if (PR.chatBlocks) PR.chatBlocks.add("nuguna-edit", { render: () => '<p class="ch-edit-note">' + esc(t("以前对旧讲解的修改建议")) + "</p>" });
})(window.PR);
