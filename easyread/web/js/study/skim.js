/* 훑기（now.mode === "skim"）: 풀지 않고 문제와 답만 하나씩 여러 번 본다.
   책 쪽 그림에서 문제 상자만 잘라 보여 주고（figures.js 의 clip）, 바로 아래에 답을 둔다. 넘기면 seen 이 하나 는다. */
(function (PR) {
  "use strict";
  const S = () => PR.study;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
  const $ = (sel) => document.querySelector("#stLesson " + sel);
  const list = () => PR.studySchedule.order((S().data && S().data.problems) || [], S().setting("order", "concept"));
  const answerText = (a) => (a.no > 0 && !/^[\u2460-\u2473]/.test(a.text || "") ? (CIRC[a.no - 1] || a.no) + "\u00a0" : "") + (a.text || "");

  /* 문제 그림이 없으면（쪽 그림이 아직 없을 때）글로 보여 준다 */
  function problemHtml(p) {
    const img = PR.studyFigures.clip(p);
    if (img) return img;
    return '<div class="st-clip st-textonly">' + S().rich(p.no + ". " + (p.text || "")) + (p.choices || []).map((c, i) => "<p>" + (CIRC[i] || i + 1) + " " + S().rich(c) + "</p>").join("") + "</div>";
  }
  function answerHtml(p) {
    const a = p.answer || {};
    if (!a.from) {
      return '<div class="st-answerbar st-unknown"><span class="st-goal blank">' + esc(t("答案未知")) + '</span><button type="button" class="st-quiet" data-st-fixans="' + esc(p.id) + '">' + esc(t("去补上答案")) + "</button></div>";
    }
    return '<div class="st-answerbar"><span class="st-goal">' + S().rich(answerText(a)) + "</span>" + (a.from === "user" || a.from === "ai" ? '<span class="st-from">' + esc(a.from === "user" ? t("已由你填入") : t("由 AI 解出")) + "</span>" : "") + "</div>";
  }

  function render() {
    const now = S().now, all = list();
    const root = $(".st-scene");
    if (!all.length) {
      $(".st-route").innerHTML = ""; $(".st-say").innerHTML = "";
      root.innerHTML = '<div class="st-empty"><h1 class="st-title">' + esc(t("还没有题目")) + '</h1><button type="button" class="st-btn" data-st-find>' + esc(t("去找题")) + "</button></div>";
      return;
    }
    let i = all.findIndex((p) => p.id === now.problem);
    if (i < 0) return S().go({ problem: all[0].id });
    const p = all[i];
    $(".st-route").innerHTML = '<span class="st-count" role="status">' + esc(t("{n} / {total}", { n: i + 1, total: all.length })) + '</span><span class="st-bar" aria-hidden="true"><i style="width:' + (((i + 1) / all.length) * 100).toFixed(1) + '%"></i></span>';
    root.innerHTML = '<h1 class="st-title">' + esc(t("现在不用解题，只要记住答案")) + '</h1><div class="st-skim"><div class="st-unit">' + problemHtml(p) + answerHtml(p) + "</div></div>";
    const last = i === all.length - 1;
    $(".st-say").innerHTML = '<div class="st-words"><div class="st-body"><p>' + esc(t("题和答案交替看，只要记住“这样的题答案是这个”。可以多翻几遍。")) + "</p><p>" + esc(t("为什么是这个答案，到“学懂”里再看。")) + '</p></div></div><div class="st-foot">' + (PR.studyAsk ? '<div class="st-ask">' + PR.studyAsk.button(p.id) + "</div>" : "") + '<div class="st-go">' +
      '<button type="button" class="st-round st-glass" data-st-skim="-1" aria-label="' + esc(t("上一步")) + '" title="' + esc(t("上一步")) + '"' + (i ? "" : " disabled") + ">" + svg('<path d="M15 5l-7 7 7 7"/>') + "</button>" +
      '<button type="button" class="st-btn" data-st-skim="1">' + esc(last ? t("去学懂") : t("下一题")) + svg('<path d="M9 5l7 7-7 7"/>') + "</button></div></div>";
    S().spots({ problem: p.id, keys: ["stem", "answer"], cover: false, terms: [], spots: [] });
  }

  function step(d) {
    const all = list(), i = all.findIndex((p) => p.id === S().now.problem);
    if (i < 0) return;
    if (d > 0) {
      const seen = ((S().data.state || {}).seen || {})[all[i].id] || 0;
      S().op({ op: "seen", problem: all[i].id, n: seen + 1 });
      if (i === all.length - 1) return S().go({ mode: "learn", problem: all[0].id });
    }
    const to = all[i + d];
    if (to) { S().go({ problem: to.id }); const b = $('[data-st-skim="' + d + '"]:not(:disabled)') || $(".st-go .st-btn"); if (b) b.focus(); }
  }

  PR.studySkim = { render, step };
  PR.on("study-now", (now) => { if (now.mode === "skim") render(); });
  PR.on("study-data", () => { if (S().now.mode === "skim" && !$(".st-skim")) render(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("#stLesson button");
    if (!b || S().now.mode !== "skim") return;
    if (b.dataset.stSkim) step(+b.dataset.stSkim);
    else if (b.dataset.saOpen) PR.studyAsk.open({ problem: b.dataset.saOpen, from: b });
    else if (b.dataset.stFixans) S().go({ mode: "find", problem: b.dataset.stFixans });
  });
  document.addEventListener("keydown", (e) => {
    if (S().now.mode !== "skim" || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
    if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1);
  });
})(window.PR);
