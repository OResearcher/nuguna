/* 배우기（now.mode === "learn"）: 답을 먼저 보여 주고, 답까지 가는 길을 장면 하나씩 넘기며 배운다.
   그림은 figures.js, 글과 수식은 PR.study.rich/tex, 기록은 PR.study.op 만 쓴다. 다른 화면 파일은 부르지 않고 이벤트로만 만난다.
   장면 목록: 설명의 scenes 에서 use:"concept" 자리를 공통 개념의 장면（접었으면 short 하나）으로 바꿔 끼운다. */
(function (PR) {
  "use strict";
  const S = () => PR.study, F = () => PR.studyFigures;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
  const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>' };
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
  const $ = (sel) => document.querySelector("#stLesson " + sel);
  let cur = blank(""), seq = 0, lastMode = "";
  function blank(id) { return { id, state: "idle", lesson: null, concept: null, scenes: [], idx: 0, rev: 0, max: 0, back: false, shown: "", figEl: null }; }

  /* ---------- 장면 목록 ---------- */
  function expand(lesson, concept, folded) {
    const out = [];
    ((lesson && lesson.scenes) || []).forEach((sc) => {
      if (sc.use !== "concept") return out.push(sc);
      if (!concept) return;
      const list = folded && concept.short ? [concept.short] : concept.scenes || [];
      list.forEach((c) => out.push(Object.assign({}, c, { id: "concept/" + c.id, at: sc.at, fromConcept: true })));
    });
    return out;
  }
  const folded = (concept) => !!(concept && ((S().setting("fold", {}) || {})[concept.id]));
  const goalText = (g) => (g ? (g.no > 0 && !/^[\u2460-\u2473]/.test(g.text || "") ? (CIRC[g.no - 1] || g.no) + "\u00a0" : "") + (g.text || "") : "");
  const termsOf = (sc) => {
    const seen = new Set(), all = (cur.lesson.terms || []).concat(sc && sc.fromConcept && cur.concept ? cur.concept.terms || [] : []);
    return all.filter((x) => !seen.has(x.name) && seen.add(x.name));
  };
  const stepName = (at) => (at === "intro" ? t("答案和路线") : at === "end" ? t("总结") : at + " " + ((((cur.lesson.steps || [])[at - 1]) || {}).name || ""));
  function order() { return PR.studySchedule.order((S().data && S().data.problems) || [], S().setting("order", "concept")); }
  function neighbor(d) { const l = order(), i = l.findIndex((p) => p.id === cur.id); return l[i + d] || null; }
  const conceptCount = () => { const p = S().problem(cur.id), topic = (p && p.topic) || ""; return topic ? ((S().data && S().data.problems) || []).filter((x) => x.topic === topic).length : 0; };

  /* ---------- 길 ---------- */
  function routeHtml() {
    const groups = [];
    cur.scenes.forEach((sc, i) => {
      let g = groups[groups.length - 1];
      if (!g || g.at !== sc.at) groups.push((g = { at: sc.at, dots: [], concept: false }));
      g.dots.push(i); g.concept = g.concept || !!sc.fromConcept;
    });
    const stops = groups.map((g) => {
      const on = g.dots.includes(cur.idx);
      const fold = g.concept && cur.concept ? '<button type="button" class="st-txt" data-st-fold aria-expanded="' + !folded(cur.concept) + '">' +
        esc(folded(cur.concept) ? t("展开为 {n} 张", { n: (cur.concept.scenes || []).length }) : t("收起为 1 张")) + "</button>" : "";
      const dots = g.dots.map((i) => '<button type="button" data-st-go="' + esc(cur.scenes[i].id) + '" class="' + (i < cur.idx ? "past" : "") + '"' + (i === cur.idx ? ' aria-current="step"' : "") +
        ' aria-label="' + esc(cur.scenes[i].title) + '" title="' + esc(cur.scenes[i].title) + '"></button>').join("");
      return '<div class="st-stop' + (on ? " on" : "") + '" style="--n:' + g.dots.length + '"><span><em>' + esc(stepName(g.at)) + "</em>" + fold + '</span><div class="st-dots">' + dots + "</div></div>";
    }).join("");
    return stops + '<span class="st-goal" aria-label="' + esc(t("正确答案")) + '">' + S().rich(goalText(cur.lesson.goal)) + "</span>";
  }

  /* ---------- 장면 ---------- */
  /* 첫 장면 위에는 늘 답. AI 가 따로 푼 답이 다르면 확인 띠 */
  const answerHtml = (sc) => (sc.at === "intro" ? '<div class="st-answer"><span class="st-lead-label">' + esc(t("答案")) + '</span><span class="st-goal">' + S().rich(goalText(cur.lesson.goal)) + "</span></div>" : "");
  function bandHtml(sc) {
    const ck = cur.lesson.check || {};
    if (sc.at !== "intro" || ck.same !== false) return "";
    return '<div class="st-band" role="note"><b>' + esc(t("需要确认")) + "</b><span>" + S().rich(t("AI 另算的答案：{x}", { x: ck.mine || "" })) + "</span>" + (ck.note ? "<span>" + S().rich(ck.note) + "</span>" : "") + "</div>";
  }
  function sceneHtml(sc) {
    const terms = termsOf(sc);
    const chips = terms.map((x, i) => '<button type="button" class="st-chip' + (x.key ? " st-c" + x.key : "") + '" data-st-term="' + i + '" aria-expanded="false">' +
      (x.sym && x.sym.length <= 4 && !/[\uac00-\ud7a3]/.test(x.sym) ? "<i>" + S().tex(x.sym, false) + "</i>" : "") + "<b>" + esc(x.name) + "</b></button>").join("");
    const concept = sc.fromConcept && cur.concept
      ? '<p class="st-concept"><span class="st-link">' + esc(cur.concept.name) + "</span>" + (conceptCount() > 1 ? "<span>" + esc(t("用到这个概念的题 {n} 道", { n: conceptCount() })) + "</span>" : "") + "</p>" : "";
    const lead = answerHtml(sc) + concept;
    return (lead || chips ? '<div class="st-meta"><div class="st-lead">' + lead + "</div>" + (chips ? '<div class="st-terms">' + chips + "</div>" : "") + "</div>" : "") + bandHtml(sc) + (chips ? '<p class="st-term-note" hidden></p>' : "") +
      '<h1 class="st-title" aria-live="polite">' + esc(sc.title) + '</h1><div class="st-fig"></div><div class="st-strip"><div class="st-eq">' + (sc.eq ? S().tex(sc.eq, true) : "") + "</div></div>";
  }
  /* 검은 단추 글: 마지막 장면에서는 다음 문제로, 남은 문제가 없으면 꺼내기로 */
  const mainText = (last, hasNext) => (last ? (hasNext ? t("下一题") : t("去回想")) : t("下一步"));
  function sayHtml(sc) {
    const last = cur.idx >= cur.scenes.length - 1 && cur.rev >= cur.max, nextP = neighbor(1);
    const main = mainText(last, !!nextP);
    return '<div class="st-words"><div class="st-body">' + S().paras(sc.body) + '</div><div class="st-whys"></div></div>' +
      '<div class="st-foot"><div class="st-ask"><button type="button" class="st-quiet" data-st-why>' + esc(t("这里想问为什么")) + "</button>" +
      '<span class="st-askrow" hidden><input type="text" aria-label="' + esc(t("写下想问的")) + '" placeholder="' + esc(t("写下卡在哪里，也可以留空")) + '"><button type="button" class="st-quiet" data-st-send>' + esc(t("提问")) + "</button></span></div>" +
      '<div class="st-go"><span class="st-pn"><button type="button" class="st-quiet" data-st-prob="-1"' + (neighbor(-1) ? "" : " disabled") + ">‹ " + esc(t("上一题")) + '</button><button type="button" class="st-quiet" data-st-prob="1"' + (nextP ? "" : " disabled") + ">" + esc(t("下一题")) + " ›</button></span>" +
      '<button type="button" class="st-round st-glass" data-st-step="-1" aria-label="' + esc(t("上一步")) + '" title="' + esc(t("上一步")) + '"' +
      (cur.idx === 0 && cur.rev === 0 ? " disabled" : "") + ">" + svg(ICON.back) + '</button><button type="button" class="st-btn" data-st-step="1">' + esc(main) + svg(ICON.next) + "</button></div></div>";
  }
  function whysHtml() {
    const sc = cur.scenes[cur.idx], st = (S().data && S().data.state) || {}, ans = (S().data && S().data.answers) || {};
    return Object.entries(st.whys || {}).filter(([, w]) => w.problem === cur.id && w.scene === sc.id && !w.deleted).sort((a, b) => (a[1].at < b[1].at ? -1 : 1)).map(([id, w]) => {
      const job = (S().data.jobs || []).find((j) => j.kind === "why" && j.key === id), live = S().jobFor("why", id);
      let a;
      if (ans[id]) a = '<div class="st-a">' + S().rich(ans[id].text) + "</div>";
      else if (live) a = '<div class="st-a st-wait">' + esc(t("正在生成回答…")) + "</div>";
      else a = '<div class="st-a">' + (job && job.state === "error" ? esc(job.error || "") + " " : "") + '<button type="button" class="st-quiet" data-st-why-run="' + esc(id) + '">' + esc(job && job.state === "error" ? t("重试") : t("获取回答")) + "</button></div>";
      return '<div class="st-why"><p class="st-q">' + (w.text ? S().rich(w.text) : "<i>" + esc(t("（未写内容）")) + "</i>") + '</p><button type="button" class="st-quiet" data-st-why-del="' + esc(id) + '" aria-label="' + esc(t("删除这条提问")) + '">' + esc(t("删除")) + "</button>" + a + "</div>";
    }).join("");
  }
  function paintWhys() { const el = $(".st-whys"); if (el && cur.state === "ready") el.innerHTML = whysHtml(); }

  function paintFig() {
    const sc = cur.scenes[cur.idx], box = $(".st-fig");
    const el = sc.fig && F().draw(sc.fig, { steps: cur.lesson.steps, goal: goalText(cur.lesson.goal) });
    box.innerHTML = "";
    cur.max = 0; cur.figEl = el || null;
    if (el) { box.appendChild(el); cur.max = F().steps(el); F().reveal(el, cur.rev); }
  }
  function renderScene() {
    if (cur.state !== "ready") return;
    const now = S().now;
    let i = cur.scenes.findIndex((s) => s.id === now.scene);
    if (i < 0) {
      const alt = /^concept\//.test(now.scene || "") ? cur.scenes.find((s) => s.fromConcept) : null;
      return S().go({ scene: (alt || cur.scenes[0]).id });
    }
    const sc = cur.scenes[i], moved = cur.shown !== sc.id;
    cur.idx = i;
    if (moved) {
      cur.rev = cur.back ? 1e9 : 0; cur.shown = sc.id; $(".st-scene").innerHTML = sceneHtml(sc); paintFig();
      cur.rev = Math.min(cur.rev, cur.max); cur.back = false;
      if (cur.figEl) F().reveal(cur.figEl, cur.rev);
    }
    $(".st-route").innerHTML = routeHtml(); $(".st-say").innerHTML = sayHtml(sc); paintWhys();
    const sp = { problem: cur.id, keys: sc.spots || [], cover: false, terms: termsOf(sc), spots: cur.lesson.spots || [] };
    S().spots(sp);
    const seen = ((S().data.state || {}).seen || {})[cur.id] || 0;
    if (i === cur.scenes.length - 1 && seen < cur.scenes.length) S().op({ op: "seen", problem: cur.id, n: cur.scenes.length });
  }

  /* ---------- 설명이 없거나 만드는 중일 때 ---------- */
  function paintEmpty(msg) {
    const job = ((S().data && S().data.jobs) || []).find((j) => j.kind === "lesson" && j.key === cur.id), live = S().jobFor("lesson", cur.id);
    let h = '<div class="st-empty"><h1 class="st-title">' + esc(t("还没有讲解")) + "</h1>";
    if (live) h += '<p class="st-wait" role="status">' + esc(live.state === "queued" ? t("排队中…") : t("讲解生成中…")) + (live.model ? " · " + esc(live.model) : "") + '</p><button type="button" class="st-quiet" data-st-cancel="' + esc(live.id) + '">' + esc(t("取消")) + "</button>";
    else {
      if (job && job.state === "error") h += '<p class="st-err" role="alert">' + esc(t("生成失败：{e}", { e: job.error || "" })) + "</p>";
      else if (job && job.state === "cancelled") h += "<p>" + esc(t("已取消")) + "</p>";
      if (msg) h += '<p class="st-err" role="alert">' + esc(msg) + "</p>";
      h += '<button type="button" class="st-btn" data-st-make>' + esc(job && job.state === "error" ? t("重试") : t("生成讲解")) + "</button>";
    }
    $(".st-route").innerHTML = ""; $(".st-say").innerHTML = ""; $(".st-scene").innerHTML = h + "</div>";
    cur.state = "empty";
  }
  async function load(id, again) {
    const token = ++seq, keep = cur.back;
    cur = blank(id); cur.back = keep; cur.state = "loading";
    let d;
    try { d = await S().lesson(id, again); } catch (e) { if (token === seq) paintEmpty(e.message); return; }
    if (token !== seq) return;
    if (!d || !d.lesson) return paintEmpty();
    cur.lesson = d.lesson; cur.concept = d.concept || null;
    cur.scenes = expand(cur.lesson, cur.concept, folded(cur.concept)); cur.state = "ready";
    if (!cur.scenes.length) return paintEmpty();
    renderScene();
  }

  /* ---------- 이동 ---------- */
  function advance() {
    if (cur.state !== "ready") return;
    if (cur.rev < cur.max) { cur.rev++; F().reveal(cur.figEl, cur.rev); return refreshSay(); }
    if (cur.idx < cur.scenes.length - 1) return S().go({ scene: cur.scenes[cur.idx + 1].id });
    const n = neighbor(1);
    n ? S().go({ problem: n.id }) : S().go({ mode: "recall" });
  }
  function retreat() {
    if (cur.state !== "ready") return;
    if (cur.rev > 0) { cur.rev--; F().reveal(cur.figEl, cur.rev); return refreshSay(); }
    if (cur.idx > 0) { cur.back = true; S().go({ scene: cur.scenes[cur.idx - 1].id }); }
  }
  function refreshSay() { const on = document.activeElement && document.activeElement.dataset.stStep; $(".st-say").innerHTML = sayHtml(cur.scenes[cur.idx]); paintWhys(); if (on) refocus('[data-st-step="' + on + '"]'); }
  const refocus = (sel) => { const b = $(sel + ":not(:disabled)") || $(".st-go .st-btn"); if (b) b.focus(); };

  function sendWhy() {
    const input = $(".st-askrow input"), sc = cur.scenes[cur.idx], id = "w" + Date.now().toString(36);
    S().op({ op: "why", id, problem: cur.id, scene: sc.id, title: sc.title, text: (input.value || "").trim() });
    input.value = ""; $(".st-askrow").hidden = true; $("[data-st-why]").hidden = false;
    runWhy(id, true);
  }
  async function runWhy(id, saved) {
    if (saved) await S().flush();
    try { await S().run("why", { id }); } catch (e) { /* 실패하면 목록에 다시 받기 단추가 남는다 */ }
    paintWhys();
  }

  function onClick(e) {
    const b = e.target.closest("button"); if (!b || !b.closest("#stLesson") || S().now.mode !== "learn") return;
    const d = b.dataset;
    if (d.stGo) { S().go({ scene: d.stGo }); return refocus('.st-route [aria-current]'); }
    if (d.stStep) return d.stStep === "1" ? advance() : retreat();
    if (d.stScene) {
      const id = cur.scenes.some((s) => s.id === d.stScene) ? d.stScene : d.stScene === "concept" ? (cur.scenes.find((s) => s.fromConcept) || {}).id : "";
      if (id) S().go({ scene: id });
    } else if ("stFold" in d) {
      const c = cur.concept; S().set({ fold: Object.assign({}, S().setting("fold", {}), { [c.id]: !folded(c) }) }); refocus("[data-st-fold]");
    } else if (d.stProb) { const n = neighbor(+d.stProb); if (n) S().go({ problem: n.id }); }
    else if (d.stTerm != null) {
      const x = termsOf(cur.scenes[cur.idx])[+d.stTerm], note = $(".st-term-note"), open = b.getAttribute("aria-expanded") !== "true";
      document.querySelectorAll("#stLesson .st-chip").forEach((c) => c.setAttribute("aria-expanded", "false"));
      b.setAttribute("aria-expanded", String(open)); note.hidden = !open; note.innerHTML = open ? "<b>" + esc(x.name) + "</b> " + S().rich(x.note || "") : "";
    } else if ("stWhy" in d) { b.hidden = true; $(".st-askrow").hidden = false; $(".st-askrow input").focus(); }
    else if ("stSend" in d) sendWhy();
    else if (d.stWhyDel) { S().op({ op: "why_del", id: d.stWhyDel }); }
    else if (d.stWhyRun) runWhy(d.stWhyRun, false);
    else if ("stMake" in d) { S().run("lesson", { problems: [cur.id] }).then(() => paintEmpty()).catch((err) => paintEmpty(err.message)); }
    else if (d.stCancel) S().cancel(d.stCancel).then(paintEmpty);
  }
  function onKey(e) {
    if (S().now.mode !== "learn" || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) {
      if (e.key === "Enter" && e.target && e.target.closest && e.target.closest(".st-askrow")) { e.preventDefault(); sendWhy(); }
      return;
    }
    if (e.key === "ArrowRight") advance(); else if (e.key === "ArrowLeft") retreat();
  }

  /* ---------- 이벤트 ---------- */
  function onNow(now) {
    const entering = lastMode !== "learn" && now.mode === "learn";
    lastMode = now.mode;
    if (now.mode !== "learn") return;
    if (entering) { cur.shown = ""; if (cur.state === "empty") paintEmpty(); }
    const list = order();
    if (!now.problem || !S().problem(now.problem)) {
      if (list.length) return S().go({ problem: list[0].id });
      cur = blank(""); $(".st-route").innerHTML = ""; $(".st-say").innerHTML = "";
      $(".st-scene").innerHTML = '<div class="st-empty"><h1 class="st-title">' + esc(t("还没有题目")) + '</h1><button type="button" class="st-btn" data-st-find>' + esc(t("去找题")) + "</button></div>";
      return;
    }
    if (now.problem !== cur.id || cur.state === "idle") return void load(now.problem);
    if (cur.state === "ready") renderScene();
  }
  function onData() {
    if (S().now.mode !== "learn" || !cur.id) return;
    if (cur.state === "empty" && (S().problem(cur.id) || {}).lesson && !S().jobFor("lesson", cur.id)) return void load(cur.id, true);
    if (cur.state !== "ready") return;
    const scenes = expand(cur.lesson, cur.concept, folded(cur.concept));
    if (scenes.map((s) => s.id).join() !== cur.scenes.map((s) => s.id).join()) { cur.scenes = scenes; return renderScene(); }
    paintWhys();
  }
  function onJobs() {
    if (S().now.mode !== "learn") return;
    if (cur.state === "empty") paintEmpty(); else paintWhys();
  }
  function onPick(d) {
    if (S().now.mode !== "learn" || cur.state !== "ready" || !d) return;
    const sc = cur.scenes.find((s) => s.id === d.scene) || (/^concept\//.test(d.scene || "") ? cur.scenes.find((s) => s.fromConcept) : null);
    if (sc) S().go({ scene: sc.id });
  }

  const api = { expand, mainText, state: () => cur, advance, retreat, load };
  PR.studyLesson = api;
  PR.on("study-now", onNow); PR.on("study-data", onData); PR.on("study-jobs", onJobs); PR.on("study-pick", onPick);
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-st-find]")) S().go({ mode: "find" }); else onClick(e); });
    document.addEventListener("keydown", onKey);
  }
})(window.PR);
