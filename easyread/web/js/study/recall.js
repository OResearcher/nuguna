/* 꺼내기（now.mode === "recall"）: 오늘 꺼낼 문제를 하나씩. 풀이를 가리고 빈 종이에 써 본 다음 걸음마다 맞춰 보고, O/△/X 를 남긴다.
   차례는 schedule.js 의 recall()이 정한다. 설명이 없는 문제는 거기서 이미 빠진다. 책 창은 답과 표시를 가린다（cover:true）. */
(function (PR) {
  "use strict";
  const S = () => PR.study, F = () => PR.studyFigures;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
  const $ = (sel) => document.querySelector("#stLesson " + sel);
  const GRADES = [
    ["o", '<circle cx="14" cy="14" r="10"/>'],
    ["tri", '<path d="M14 4L25 23H3Z"/>'],
    ["x", '<path d="M5 5l18 18M23 5L5 23"/>'],
  ];
  const gradeText = (m) => (m === "o" ? t("步骤和公式都在白纸上写出来了") : m === "tri" ? t("答案出来了，但理由上卡住了") : t("想不起步骤或公式"));
  const gradeName = (m) => (m === "o" ? "O" : m === "tri" ? "△" : "X");
  let rc = { ids: [], pos: 0, later: [], shown: new Set(), last: null, lesson: null, token: 0, lastMode: "" };

  function start() {
    const d = S().data || {}, r = PR.studySchedule.recall(d.problems || [], (d.state || {}).marks || {}, new Date());
    rc = Object.assign(rc, { ids: r.due.map((p) => p.id), later: r.later, pos: 0, shown: new Set(), last: null, lesson: null });
  }
  const steps = () => (rc.lesson && rc.lesson.steps) || [];
  const allShown = () => rc.shown.size >= steps().length;
  const goalText = (g) => (g ? (g.no > 0 && !/^[\u2460-\u2473]/.test(g.text || "") ? (CIRC[g.no - 1] || g.no) + "\u00a0" : "") + (g.text || "") : "");

  function routeHtml() {
    const n = Math.min(rc.pos, rc.ids.length);
    return '<span class="st-count" role="status">' + esc(t("{n} / {total}", { n: Math.min(n + 1, rc.ids.length), total: rc.ids.length })) + '</span><span class="st-bar" aria-hidden="true"><i style="width:' + (rc.ids.length ? (n / rc.ids.length) * 100 : 0).toFixed(1) + '%"></i></span>';
  }
  function undoHtml() {
    return rc.last ? '<p class="st-undo"><span>' + esc(t("已记下 {m}", { m: gradeName(rc.last.mark) })) + '</span><button type="button" class="st-quiet" data-st-undo>' + esc(t("撤销刚才的标记")) + "</button></p>" : "";
  }
  function roadHtml() {
    const li = steps().map((s, k) => '<li><span class="no">' + (k + 1) + "</span><strong>" + esc(s.name) + '</strong><div class="what">' + S().rich(s.ask || "") +
      (rc.shown.has(k) ? '<div class="a">' + S().rich(s.answer || "") + "</div>" : "") + "</div>" +
      (rc.shown.has(k) ? "<span></span>" : '<button type="button" class="st-act" data-st-ans="' + k + '">' + esc(t("看答案")) + "</button>") + "</li>").join("");
    const end = allShown() ? '<span class="st-goal">' + S().rich(goalText(rc.lesson && rc.lesson.goal)) + "</span>" : '<span class="st-goal blank">' + esc(t("答案是什么？")) + "</span>";
    return '<ol class="st-road">' + li + '<li class="end">' + end + "</li></ol>";
  }
  function goHtml() {
    if (!allShown()) {
      const k = steps().findIndex((s, i) => !rc.shown.has(i));
      return '<button type="button" class="st-btn" data-st-ans="' + k + '">' + esc(t("看答案")) + "</button>";
    }
    return '<div class="st-grade" role="group" aria-label="' + esc(t("今天回想得怎么样")) + '">' + GRADES.map(([m, ic], k) => '<button type="button" data-st-grade="' + m + '" aria-label="' + esc(gradeName(m) + ": " + gradeText(m)) + '"><svg viewBox="0 0 28 28" aria-hidden="true">' + ic + "</svg><span>" + esc(gradeText(m)) + '</span><kbd aria-hidden="true">' + (k + 1) + "</kbd></button>").join("") + "</div>";
  }
  function paintSteps() { $(".st-road-box").innerHTML = roadHtml(); $(".st-go").innerHTML = goHtml(); }

  function paintDone() {
    $(".st-route").innerHTML = routeHtml();
    const d = S().data || {}, nx = PR.studySchedule.recall(d.problems || [], (d.state || {}).marks || {}, new Date()).later[0];
    const msg = rc.ids.length ? t("今天要回想的题都做完了") : t("今天没有要回想的题");
    const when = nx ? "<p>" + esc(t("下一道题在 {date}", { date: nx.next.toLocaleDateString(undefined, { month: "long", day: "numeric" }) })) + "</p>" : (rc.ids.length ? "" : "<p>" + esc(t("要先在“学懂”里生成讲解，才能回想")) + "</p>");
    $(".st-scene").innerHTML = '<div class="st-empty"><h1 class="st-title">' + esc(msg) + "</h1>" + when + '<button type="button" class="st-btn" data-st-mode="learn">' + esc(t("去学懂")) + "</button></div>";
    $(".st-say").innerHTML = '<div class="st-words">' + undoHtml() + '</div><div class="st-foot"><div class="st-go"></div></div>';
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
    $(".st-scene").innerHTML = '<h1 class="st-title">' + esc(t("拿出纸和笔")) + '</h1><div class="st-skim st-recall">' + (F().clip(p) || '<div class="st-clip st-textonly">' + S().rich(p.text || "") + "</div>") + '<div class="st-road-box"></div></div>';
    $(".st-say").innerHTML = '<div class="st-words"><div class="st-body"><p>' + esc(t("先在纸上写，或者说出来，再按“看答案”。先按的话就不算回想了。")) + "</p></div>" + undoHtml() + '</div><div class="st-foot">' + (PR.studyAsk ? '<div class="st-ask">' + PR.studyAsk.button(id) + "</div>" : "") + '<div class="st-go"></div></div>';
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
  function reveal(k) {
    const onMain = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".st-go"));
    rc.shown.add(k); paintSteps();
    const b = (onMain && $(".st-go [data-st-ans]")) || $("[data-st-ans]") || $("[data-st-grade]"); if (b) b.focus();
  }

  PR.studyRecall = { start, grade, undo, reveal, state: () => rc };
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
    if (d.stAns != null) reveal(+d.stAns); else if (d.stGrade) grade(d.stGrade); else if ("stUndo" in d) undo(); else if (d.saOpen) PR.studyAsk.open({ problem: d.saOpen, from: b });
  });
  document.addEventListener("keydown", (e) => {
    if (S().now.mode !== "recall" || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
    const g = GRADES[+e.key - 1]; if (g && allShown()) grade(g[0]);
  });
})(window.PR);
