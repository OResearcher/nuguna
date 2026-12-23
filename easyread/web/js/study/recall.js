/* 꺼내기（now.mode === "recall"）: 오늘 꺼낼 문제를 하나씩. 풀이를 가리고 빈 종이에 써 본 다음 해설의 단계 이름을 하나씩 열어 맞춰 보고, O/△/X 를 남긴다.
   차례는 schedule.js 의 recall()이 정한다. 설명이 없는 문제는 거기서 이미 빠진다. 책 창은 답과 표시를 가린다（cover:true）. */
(function (PR) {
  "use strict";
  const S = () => PR.study;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
  const $ = (sel) => document.querySelector("#stLesson " + sel);
  const GRADES = [
    ["o", '<circle cx="14" cy="14" r="10"/>'],
    ["tri", '<path d="M14 4L25 23H3Z"/>'],
    ["x", '<path d="M5 5l18 18M23 5L5 23"/>'],
  ];
  const gradeText = (m) => (m === "o" ? t("步骤和公式都在白纸上写出来了") : m === "tri" ? t("答案出来了，但理由上卡住了") : t("想不起步骤或公式"));
  const gradeShort = (m) => (m === "o" ? t("写出来了") : m === "tri" ? t("理由卡住了") : t("想不起来"));
  const gradeName = (m) => (m === "o" ? "O" : m === "tri" ? "△" : "X");
  let rc = { ids: [], pos: 0, later: [], shown: new Set(), last: null, lesson: null, token: 0, lastMode: "", drawn: "" };

  function start() {
    const d = S().data || {}, r = PR.studySchedule.recall(d.problems || [], (d.state || {}).marks || {}, new Date());
    rc = Object.assign(rc, { ids: r.due.map((p) => p.id), later: r.later, pos: 0, shown: new Set(), last: null, lesson: null });
  }
  const steps = () => (rc.lesson && rc.lesson.steps) || [];
  const allShown = () => rc.shown.size >= steps().length;

  const countText = () => t("{n} / {total}", { n: Math.min(rc.pos + 1, rc.ids.length), total: rc.ids.length });
  function routeHtml() {
    const n = Math.min(rc.pos, rc.ids.length);
    return '<div class="st-route-top"><span class="st-step-name">' + esc(t("回想")) + '</span><span class="st-route-n" role="status">' + esc(countText()) + '</span><span class="st-route-end"></span></div><div class="st-track is-bar" aria-hidden="true"><i style="width:' + (rc.ids.length ? (n / rc.ids.length) * 100 : 0).toFixed(1) + '%"></i></div>';
  }
  function undoHtml() {
    return rc.last ? '<p class="st-undo"><span>' + esc(t("已记下 {m}", { m: gradeName(rc.last.mark) })) + '</span><button type="button" class="st-quiet" data-st-undo>' + esc(t("撤销刚才的标记")) + "</button></p>" : "";
  }
  function roadHtml() {
    const li = steps().map((s, k) => rc.shown.has(k)
      ? '<li><span class="no">' + (k + 1) + "</span><strong>" + S().rich(window.StudyBoard.plainTitle(s.title)) + '</strong><button type="button" class="st-quiet" data-st-look="' + esc(s.id) + '">' + esc(t("看这一步")) + "</button></li>"
      : '<li class="is-hidden"><span class="no">' + (k + 1) + "</span><strong>" + esc(t("第 {n} 步想的是什么？", { n: k + 1 })) + '</strong><button type="button" class="st-quiet" data-st-ans="' + k + '">' + esc(t("看答案")) + "</button></li>").join("");
    const end = allShown() ? '<span class="st-goal">' + S().rich(S().answerText(S().problem(rc.ids[rc.pos]))) + "</span>" : '<span class="st-goal blank">' + esc(t("答案是什么？")) + "</span>" + '<button type="button" class="st-quiet" data-st-all>' + esc(t("全部打开")) + "</button>";
    return '<ol class="st-road">' + li + '<li class="end">' + end + "</li></ol>";
  }
  function gradeHtml() {
    if (!allShown()) return "";
    return '<div class="st-grade" role="group" aria-label="' + esc(t("今天回想得怎么样")) + '">' + GRADES.map(([m, ic], k) => '<button type="button" data-st-grade="' + m + '" aria-label="' + esc(gradeName(m) + ": " + gradeText(m)) + '" title="' + esc(gradeText(m)) + '"><svg viewBox="0 0 28 28" aria-hidden="true">' + ic + "</svg><span>" + esc(gradeShort(m)) + '</span><kbd aria-hidden="true">' + (k + 1) + "</kbd></button>").join("") + "</div>";
  }
  function goHtml() {
    const k = steps().findIndex((s, i) => !rc.shown.has(i));
    return allShown() ? '<button type="button" class="st-btn" data-st-move="1">' + esc(t("下一题")) + svg('<path d="M9 5l7 7-7 7"/>') + "</button>"
      : '<button type="button" class="st-btn" data-st-ans="' + k + '">' + esc(t("看答案")) + "</button>";
  }
  function footHtml(p) {
    const arrow = (d, label, off) => '<button type="button" class="st-icon" data-st-move="' + d + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (off ? " disabled" : "") + ">" + svg(d < 0 ? '<path d="M15 5l-7 7 7 7"/>' : '<path d="M9 5l7 7-7 7"/>') + "</button>";
    return '<div class="st-foot"><div class="st-pn" role="group" aria-label="' + esc(t("题目移动")) + '">' + arrow(-1, t("上一题"), !rc.pos) +
      '<span class="st-pn-at">' + esc(t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) + " · " + countText()) + "</span>" + arrow(1, t("下一题"), rc.pos >= rc.ids.length - 1) + '</div><div class="st-go"></div></div>';
  }
  function paintSteps() { $(".st-road-box").innerHTML = roadHtml() + gradeHtml(); $(".st-go").innerHTML = goHtml(); }

  function paintDone() {
    $(".st-route").innerHTML = rc.ids.length ? routeHtml() : "";
    const d = S().data || {}, nx = PR.studySchedule.recall(d.problems || [], (d.state || {}).marks || {}, new Date()).later[0];
    const msg = rc.ids.length ? t("今天要回想的题都做完了") : t("今天没有要回想的题");
    const when = nx ? "<p>" + esc(t("下一道题在 {date}", { date: nx.next.toLocaleDateString(undefined, { month: "long", day: "numeric" }) })) + "</p>" : (rc.ids.length ? "" : "<p>" + esc(t("要先在“学懂”里生成讲解，才能回想")) + "</p>");
    $(".st-scene").innerHTML = '<div class="st-empty"><h1 class="st-title">' + esc(msg) + "</h1>" + when + '<button type="button" class="st-btn" data-st-mode="learn">' + esc(t("去学懂")) + "</button>" + undoHtml() + "</div>";
    $(".st-say").innerHTML = "";
    rc.drawn = "";
    S().spots({ problem: "", keys: [], cover: true, terms: [], spots: [] });
  }
  async function render() {
    if (rc.pos >= rc.ids.length) return paintDone();
    const id = rc.ids[rc.pos];
    if (S().now.problem !== id) return S().go({ problem: id });
    const token = ++rc.token, p = S().problem(id);
    if (!p) { rc.pos++; return render(); }
    let d = null;
    try { d = await S().lesson(id); } catch (e) { d = null; }
    if (token !== rc.token || S().now.mode !== "recall") return;
    rc.lesson = d && d.lesson;
    $(".st-route").innerHTML = routeHtml();
    $(".st-scene").innerHTML = '<p class="st-note is-band"><b>' + esc(t("拿出纸和笔")) + "</b> " + esc(t("先在纸上写，或者说出来，再按“看答案”。先按的话就不算回想了。")) + "</p>" + undoHtml() +
      '<div class="st-recall">' + (S().clip(p) || '<div class="st-clip st-textonly">' + S().rich(p.text || "") + "</div>") + '<div class="st-road-box"></div></div>';
    if (rc.drawn !== id) { rc.drawn = id; $(".st-scene").scrollTop = 0; }
    $(".st-say").innerHTML = footHtml(p);
    paintSteps();
    S().spots({ problem: id, keys: ["stem"], cover: true, terms: [], spots: [] });
  }

  function grade(mark) {
    const id = rc.ids[rc.pos]; if (!id || !allShown()) return;
    const op = S().op({ op: "mark", problem: id, mark });
    rc = Object.assign(rc, { last: { problem: id, at: op.at, mark }, pos: rc.pos + 1, shown: new Set(), lesson: null });
    render();
  }
  function undo() {
    const l = rc.last; if (!l) return;
    S().op({ op: "mark_del", problem: l.problem, at: l.at });
    if (rc.ids[rc.pos - 1] === l.problem) rc.pos--;
    rc = Object.assign(rc, { last: null, shown: new Set(), lesson: null });
    render();
  }
  /* 표시 없이 앞뒤 문제로. 마지막에서 더 가면 끝 화면 */
  function move(d) {
    const to = rc.pos + d; if (to < 0 || to > rc.ids.length) return;
    rc = Object.assign(rc, { pos: to, shown: new Set(), lesson: null });
    render();
  }
  function reveal(k) {
    const onMain = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".st-go"));
    rc.shown.add(k); paintSteps();
    const b = (onMain && $(".st-go [data-st-ans]")) || $("[data-st-ans]") || $("[data-st-grade]"); if (b) b.focus();
  }

  PR.studyRecall = { start, grade, undo, reveal, move, state: () => rc };
  PR.on("study-now", (now) => {
    const entering = rc.lastMode !== "recall" && now.mode === "recall";
    rc.lastMode = now.mode;
    if (now.mode !== "recall") return;
    if (entering) start();
    render();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("#stLesson button");
    if (!b || S().now.mode !== "recall") return;
    const d = b.dataset;
    if (d.stAns != null) reveal(+d.stAns); else if ("stAll" in d) { steps().forEach((_, k) => rc.shown.add(k)); reveal(0); } else if (d.stLook) S().go({ mode: "learn", problem: rc.ids[rc.pos], scene: d.stLook }); else if (d.stGrade) grade(d.stGrade); else if ("stUndo" in d) undo(); else if (d.stMove) move(+d.stMove);
  });
  document.addEventListener("keydown", (e) => {
    if (S().now.mode !== "recall" || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
    const g = GRADES[+e.key - 1]; if (g && allShown()) grade(g[0]);
  });
})(window.PR);
