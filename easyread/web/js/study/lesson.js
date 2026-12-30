/* 배우기（now.mode === "learn"）: 해설 보드를 한 단계씩 넘기며 본다. 그리는 일은 board.js（StudyBoard）, 여기는 자리·값·만드는 중의 모습을 맡는다.
   ⋯ 메뉴（다시 만들기·이전 해설·지우기）는 lesson-menu.js. 다른 화면 파일은 부르지 않고 PR.study 와 이벤트로만 만난다. */
(function (PR) {
  "use strict";
  const S = () => PR.study, B = () => window.StudyBoard;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9l6 6 6-6"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>' };
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
  const $ = (sel) => document.querySelector("#stLesson " + sel);
  const PEEK = 4000;  // 만드는 중인 원고를 다시 보는 간격

  /* state: idle · loading · empty（해설 없음） · making（해설 없이 만드는 중. 원고가 있으면 doc） · ready */
  let cur = blank(""), seq = 0, lastMode = "", peekTimer = 0;
  const kept = new Map();  // Keep navigation state within the same version of a step.
  function blank(id) { return { id, state: "idle", lesson: null, doc: null, steps: [], idx: 0, photo: null, board: null, shown: "", menu: false, follow: true, peek: false }; }

  /* ---------- 자리 ---------- */
  const title = (step) => B().plainTitle(step.title);
  const rich = (text) => S().rich(String(text || "").replace(/@\{(?:[^|}]+\|)?([^}]*)\}/g, "$1"));
  const order = () => S().ordered();
  const showProblem = problem => S().spots({ problem, keys: ["stem"], cover: !S().showAnswers, keepStem: true, terms: [], spots: [] });
  function neighbor(d) { const l = order(), i = l.findIndex((p) => p.id === cur.id); return l[i + d] || null; }
  const live = () => S().jobFor("lesson", cur.id);
  const anchorOf = (step) => PR.studyAnchor.encode({ problem: cur.id, scene: step.id });
  function keepOf(step, draft) {
    const key = cur.id + "/" + step.id, version = draft ? null : cur.lesson?.version;
    if (!kept.has(key) || kept.get(key).version !== version)
      kept.set(key, { version, values: {}, open: 1, answers: {} });
    return kept.get(key);
  }

  /* ---------- 위: 단계 이름, 몇 번째, 정답, ⋯, 단계마다 한 칸 ---------- */
  function routeHtml() {
    const now = cur.steps[cur.idx], p = S().problem(cur.id), goal = S().answerText(p);
    const track = cur.steps.map((s, i) => '<button type="button" data-st-go="' + esc(s.id) + '" class="' + (i < cur.idx ? "past" : "") + '"' + (i === cur.idx ? ' aria-current="step"' : "") +
      ' aria-label="' + esc(title(s)) + '" title="' + esc(title(s)) + '"></button>').join("");
    const rows = cur.steps.map((s, i) => '<div class="st-steps-row"><button type="button" class="st-steps-go" data-st-jump="' + esc(s.id) + '"' + (i === cur.idx ? ' aria-current="step"' : "") +
      "><b>" + (i + 1) + ". " + rich(s.title) + "</b></button></div>").join("");
    return '<div class="st-route-top"><button type="button" class="st-step-name" data-st-steps aria-haspopup="true" aria-expanded="' + cur.menu + '"><span>' + rich(now.title) + "</span>" + svg(ICON.down) + "</button>" +
      '<span class="st-route-n">' + (cur.idx + 1) + " / " + cur.steps.length + "</span>" +
      '<span class="st-route-end">' + (goal ? '<button type="button" class="st-answer-toggle" data-st-answers aria-pressed="' + !!S().showAnswers + '" title="' + esc(S().showAnswers ? t("隐藏答案") : t("显示答案")) + '">' +
        (S().showAnswers ? '<span class="st-goal-label">' + esc(t("正确答案")) + '</span><span class="st-goal">' + S().rich(goal) + "</span>" : esc(t("显示答案"))) + '</button>' : "") +
      (cur.state === "ready" ? '<button type="button" class="st-icon" data-st-more aria-haspopup="true" aria-expanded="false" aria-label="' + esc(t("讲解的更多操作")) + '" title="' + esc(t("讲解的更多操作")) + '">' + svg(ICON.more) + "</button>" : "") + "</span></div>" +
      '<div class="st-track"><span class="st-track-g" style="--n:1">' + track + "</span></div>" +
      '<div class="st-steps st-glass"' + (cur.menu ? "" : " hidden") + ">" + rows + "</div>";
  }
  function paintRoute() {
    const box = $(".st-route"), menu = box.querySelector(".st-more-pop");  // ⋯ 메뉴가 열려 있으면 그대로 둔다
    box.innerHTML = cur.steps.length ? routeHtml() : "";
    if (menu && cur.state === "ready") box.append(menu);
  }
  function closeMenu(focus) {
    if (!cur.menu) return;
    cur.menu = false; paintRoute();
    if (focus) refocus(".st-step-name");
  }

  /* ---------- 가운데: 보드 한 단계 ---------- */
  function drop() { if (cur.board) { cur.board.destroy(); cur.board = null; } cur.shown = ""; }
  const sourceOf = (step) => cur.doc.source.split("\n").slice(step.line - 1, step.end).join("\n");
  /* 같은 단계를 다시 그릴 까닭이 있는지: 그 단계의 글이나 모두가 쓰는 정의가 바뀌었나 */
  const timed = step => step.env.params.some(p => p.play && step.uses.includes(p.name));
  const sigOf = step => JSON.stringify([step.id, sourceOf(step), step.env.defs, step.env.params,
    cur.state === "ready" && !cur.peek, timed(step) || step.resultIds?.length ? cur.lesson?.version : null]);

  function barHtml() {
    const job = live();
    if (cur.state === "ready" && !job) return "";
    if (!job) return "";
    const making = cur.state === "making";
    return '<div class="st-making" role="status"><span class="st-making-dot" aria-hidden="true"></span><span class="st-making-t">' + esc(making ? t("正在制作这个讲解") : cur.peek ? t("这是正在制作的新讲解") : t("正在制作新的讲解")) +
      '</span><span class="st-clock" data-clock="' + esc(job.id) + '" data-bare>' + esc(S().jobStatus(job, null, true)) + "</span>" +
      '<button type="button" class="st-quiet" data-st-record="' + esc(cur.id) + '">' + esc(t("制作记录")) + "</button>" +
      (making ? "" : '<button type="button" class="st-quiet" data-st-peek>' + esc(cur.peek ? t("看现在的讲解") : t("看制作过程")) + "</button>") +
      '<button type="button" class="st-quiet" data-st-cancel="' + esc(job.id) + '">' + esc(t("取消")) + "</button></div>";
  }
  function paintBar() {
    const scene = $(".st-scene"), old = scene.querySelector(".st-making"), html = barHtml();
    if (!html) { if (old) old.remove(); return; }
    if (old && old.dataset.html === html) return;
    const box = document.createElement("div");
    box.innerHTML = html;
    const el = box.firstChild; el.dataset.html = html;
    if (old) old.replaceWith(el); else scene.prepend(el);
    S().tick();
  }
  const hints = [
    { label: () => t("给我提示"), draft: () => t("请只给我下一步的提示，不要透露答案。") },
    { label: () => t("简单一点"), draft: () => t("请用生活中的例子，更简单地解释这一步。") },
    { label: () => t("符号和单位"), draft: () => t("请逐个解释这一步的符号、单位和它们在图中的位置。") },
    { label: () => t("为什么这样算？"), draft: () => t("请解释这一步为什么用这个公式，并把中间的计算写出来。") },
    { label: () => t("哪里想错了？"), draft: () => t("请根据我的选择和图中的数值，帮我找出容易混淆的地方。") },
  ];
  function helpHtml() {
    if (!PR.chatAsk || !PR.canChat?.()) return "";
    return '<div class="st-help"><button class="st-quiet" data-guide="0">' + esc(hints[0].label()) +
      '</button><details><summary>' + esc(t("还不太明白")) + '</summary><div>' +
      hints.slice(1).map((hint, i) => '<button class="st-quiet" data-guide="' + (i+1) + '">' + esc(hint.label()) + '</button>').join("") +
      '</div></details></div>';
  }
  function renderStep() {
    const now = S().now, scene = $(".st-scene");
    let i = cur.steps.findIndex((s) => s.id === now.scene);
    if (i < 0) {
      if (cur.state === "ready" && !cur.peek) return S().go({ scene: cur.steps[0].id });
      i = Math.min(cur.idx, cur.steps.length - 1);
    }
    const step = cur.steps[i], sig = sigOf(step), moved = cur.shown !== sig, same = cur.board && cur.board.step.id === step.id, top = scene.scrollTop;
    cur.idx = i;
    if (moved) {
      const draft = cur.state !== "ready" || cur.peek, keep = keepOf(step, draft);
      drop();
      scene.innerHTML = '<h1 class="st-title" data-st-text aria-live="polite">' + rich(step.title) + '</h1><div class="st-board"></div>' + helpHtml();
      if (!draft) scene.setAttribute("data-st-anchor", anchorOf(step)); else scene.removeAttribute("data-st-anchor");
      cur.board = B().mount($(".st-board"), step, {
        onArtifact: draft ? null : PR.studyShare?.controls(cur.id, cur.saved),
        simulation: !draft && timed(step) ? S().simulation(cur.id, cur.lesson?.version, step.id) : null,
        askComparison: !draft && PR.chatAsk && PR.canChat?.()
          ? draft => PR.chatAsk({ draft, refs: [], study: cur.id, answerStyle: "easy" }) : null,
        values: keep.values, open: draft ? 99 : keep.open, answers: keep.answers, photo: (box) => window.StudyClip.image(cur.photo, box),
        onValues: (values) => { keep.values = values; cur.touched = true; },
        onOpen: (n, el) => { keep.open = n; paintFoot(); if (el) show(el); },
        onAnswer: (line, choice, right) => { keep.answers[line] = choice; keep.picked = cur.picked = { step: step.id, line, choice, right }; },
      });
      cur.shown = sig;
      cur.touched = Object.keys(keep.values).length > 0;
      cur.picked = keep.picked || null;
      scene.scrollTop = same ? top : 0;
      if (!draft) PR.emit("study-scene", { anchor: anchorOf(step) });
    }
    paintBar(); paintRoute(); paintFoot();
    showProblem(cur.id);
    const seen = ((S().data.state || {}).seen || {})[cur.id] || 0;
    if (cur.state === "ready" && !cur.peek && i === cur.steps.length - 1 && seen < cur.steps.length) S().op({ op: "seen", problem: cur.id, n: cur.steps.length });
  }
  /* 새로 펼쳐진 묶음이 화면 밖이면 보이게. 바로 앞의 것（방금 답한 질문과 그 까닭）은 화면에 남긴다 */
  function show(el) {
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => {
      if (!el.isConnected) return;
      const scene = $(".st-scene"), view = scene.getBoundingClientRect(), before = el.previousElementSibling && el.previousElementSibling.lastElementChild;
      const by = Math.min(el.getBoundingClientRect().bottom - view.bottom, (before || el).getBoundingClientRect().top - view.top - 12);
      if (by > 0) scene.scrollBy({ top: by, behavior: still ? "auto" : "smooth" });
    });
  }
  /* 원고를 읽어 단계 목록으로. 읽을 수 있는 단계가 없으면 false */
  function read({ source, results }) {
    const doc = B().parse(source || "", results);
    if (!doc.steps.length) return false;
    cur.doc = doc; cur.steps = doc.steps;
    return true;
  }

  /* ---------- 아래 막대: 왼쪽 문제 이동, 오른쪽 단계 이동 ---------- */
  /* 검은 단추 글: 접힌 묶음이 있으면 이어서, 마지막 단계에서는 다음 문제로, 남은 문제가 없으면 꺼내기로 */
  const mainText = (last, hasNext, more) => (more ? t("继续") : last ? (hasNext ? t("下一题") : t("去回想")) : t("下一步"));
  /* 지금 보는 해설을 만든 AI. 누르면 제작 기록（record.js） */
  function byHtml() {
    const by = cur.state === "ready" && !cur.peek && cur.lesson ? PR.studyRecord.who(cur.lesson.by) : "";
    // 부탁한 도구를 쓰지 못한 해설은 까닭이 적힌 제작 기록으로 안내한다
    const missed = by && cur.lesson.toolUnused, text = missed ? t("没有用上指定的工具") : by;
    return by ? '<button type="button" class="st-by' + (missed ? " st-missed" : "") + '" data-st-record="' + esc(cur.id) + '" title="' + esc(text + " · " + t("制作记录")) + '">' + PR.icon("log", "sm") + "<span>" + esc(text) + "</span></button>" : "";
  }
  function footHtml() {
    const last = cur.idx >= cur.steps.length - 1, more = cur.board ? cur.board.more() > 0 : false, prevP = neighbor(-1), nextP = neighbor(1), draft = cur.state !== "ready" || cur.peek;
    const list = order(), at = list.findIndex((p) => p.id === cur.id), p = S().problem(cur.id);
    const where = p && at >= 0 ? t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) + " · " + (at + 1) + " / " + list.length : "";
    const prob = (d, ok, name, icon) => '<button type="button" class="st-icon" data-st-prob="' + d + '" aria-label="' + esc(name) + '" title="' + esc(name) + '"' + (ok ? "" : " disabled") + ">" + svg(icon) + "</button>";
    const go = !cur.steps.length ? "" : '<div class="st-go"><button type="button" class="st-round st-glass" data-st-step="-1" aria-label="' + esc(t("上一步")) + '" title="' + esc(t("上一步")) + '"' +
      (cur.idx === 0 ? " disabled" : "") + ">" + svg(ICON.back) + '</button><button type="button" class="st-btn" data-st-step="1"' + (draft && last && !more ? " disabled" : "") + ">" + esc(mainText(last && !draft, !!nextP, more)) + svg(ICON.next) + "</button></div>";
    return '<div class="st-foot"><div class="st-pn" role="group" aria-label="' + esc(t("题目切换")) + '">' + prob(-1, prevP, t("上一题"), ICON.back) +
      '<span class="st-pn-at">' + esc(where) + "</span>" + prob(1, nextP, t("下一题"), ICON.next) + "</div>" + byHtml() + go + "</div>";
  }
  function paintFoot() {
    const a = document.activeElement, on = a && a.dataset && a.closest && a.closest("#stLesson .st-say") ? a.dataset : null;
    $(".st-say").innerHTML = footHtml();
    if (on) refocus(on.stStep ? '[data-st-step="' + on.stStep + '"]' : '[data-st-prob="' + on.stProb + '"]');
  }

  /* ---------- 해설이 없거나 만드는 중 ---------- */
  function paintEmpty(msg) {
    const job = ((S().data && S().data.jobs) || []).find((j) => j.kind === "lesson" && j.key === cur.id), now = live();
    drop();
    const p = S().problem(cur.id), pic = p ? S().clip(p) || '<div class="st-clip st-textonly">' + S().rich(p.text || "") + "</div>" : "";
    let h = '<div class="st-empty st-start">' + (pic ? '<div class="st-start-pic">' + pic + "</div>" : "") + '<h1 class="st-title">' + esc(now ? t("正在制作讲解") : t("还没有讲解")) + "</h1>";
    if (now) {
      const usual = S().typical(S().data.jobs, "lesson");
      h += '<p class="st-wait"><span class="st-clock" data-clock="' + esc(now.id) + '" data-bare>' + esc(S().jobStatus(now, null, true)) + "</span></p>" +
        '<p class="st-wait-note">' + esc(t("写好的步骤会马上出现在这里。可以先看别的题。")) + (usual ? "" : " " + esc(t("通常要几分钟。"))) + "</p>" +
        '<button type="button" class="st-quiet" data-st-record="' + esc(cur.id) + '">' + esc(t("制作记录")) + "</button>" +
        '<button type="button" class="st-quiet" data-st-cancel="' + esc(now.id) + '">' + esc(t("取消")) + "</button>";
    } else {
      if (job && job.state === "error") h += '<p class="st-err" role="alert">' + esc(t("生成失败：{e}", { e: job.error || "" })) + "</p>";
      else if (job && job.state === "cancelled") h += "<p>" + esc(t("已取消")) + "</p>";
      else h += "<p>" + esc(t("AI 会从最基本的原理开始，用能动手的图来讲这道题。")) + "</p>";
      if (msg) h += '<p class="st-err" role="alert">' + esc(msg) + "</p>";
      h += '<button type="button" class="st-btn" data-st-make>' + esc(job && job.state === "error" ? t("重试") : t("生成讲解")) + "</button>";
      if (job && job.state === "error") h += '<button type="button" class="st-quiet" data-st-record="' + esc(cur.id) + '">' + esc(t("制作记录")) + "</button>";
    }
    const scene = $(".st-scene");
    scene.innerHTML = h + helpHtml() + "</div>"; scene.removeAttribute("data-st-anchor");
    $(".st-route").innerHTML = "";
    cur.state = now ? "making" : "empty"; cur.steps = []; cur.doc = null;
    paintFoot(); S().tick(); watchDraft();
    showProblem(cur.id);
  }

  async function load(id, again) {
    const token = ++seq, was = cur.id === id ? cur : null;
    if (!was) {
      drop();
      const scene = $(".st-scene");
      $(".st-route").innerHTML = $(".st-say").innerHTML = "";
      scene.removeAttribute("data-st-anchor");
      const p = S().problem(id);
      scene.innerHTML = '<div class="st-empty" role="status">' + (p && S().clip(p) || "") + '<p>' + esc(t("加载中…")) + '</p></div>';
      showProblem(id);
    }
    if (!was || was.state !== "ready") { cur = Object.assign(blank(id), was ? { board: was.board, shown: was.shown } : {}); cur.state = "loading"; }
    let d;
    try { d = await S().lesson(id, again); } catch (e) { if (token === seq) paintEmpty(e.message); return; }
    if (token !== seq) return;
    cur.photo = (d && d.photo) || cur.photo;
    if (!d || !d.lesson) return d && d.draft && live() ? takeDraft(d.draft) : paintEmpty();
    cur.saved = d; cur.lesson = d.lesson; cur.peek = false; cur.state = "ready";
    if (!read(d.lesson)) return paintEmpty(t("读不出这个讲解"));
    renderStep(); PR.studyShare?.refresh(id, d); watchDraft();
  }

  /* ---------- 만드는 모습: 원고를 가끔 다시 읽어 새로 써진 단계를 보여 준다 ---------- */
  function takeDraft(draft) {
    const before = new Map(cur.steps.map((s) => [s.id, cur.doc ? sourceOf(s) : ""]));
    if (cur.state === "loading" || cur.state === "empty") cur.state = "making";
    if (!read(draft)) return paintEmpty();
    const fresh = cur.steps.filter((s) => before.get(s.id) !== sourceOf(s)).pop();
    if (cur.follow && fresh) cur.idx = cur.steps.indexOf(fresh);
    cur.idx = Math.min(cur.idx, cur.steps.length - 1);
    S().now.scene = cur.steps[cur.idx].id;  // 자리는 저장하지 않는다: 아직 없는 해설이다
    renderStep();
  }
  function watchDraft() {
    clearTimeout(peekTimer);
    if (S().now.mode !== "learn" || !live() || (cur.state === "ready" && !cur.peek)) return;
    peekTimer = setTimeout(async () => {
      const id = cur.id, token = seq;
      if (!document.hidden) {
        const d = await S().api("lesson/" + encodeURIComponent(id)).catch(() => null);
        if (token !== seq || id !== cur.id || S().now.mode !== "learn") return;
        if (d && d.photo) cur.photo = d.photo;
        if (d && d.draft && live() && (cur.state === "making" || cur.peek)) takeDraft(d.draft);
      }
      watchDraft();
    }, PEEK);
  }
  async function peek(on) {
    const token = ++seq;
    cur.peek = on; cur.follow = true; drop();
    if (!on) { read(cur.lesson); S().now.scene = ""; return renderStep(); }
    const d = await S().api("lesson/" + encodeURIComponent(cur.id)).catch(() => null);
    if (token !== seq) return;
    if (cur.peek && d && d.draft) takeDraft(d.draft); else { cur.peek = false; read(cur.lesson); PR.toast(esc(t("还没有写好的步骤"))); renderStep(); }
    watchDraft();
  }

  /* ---------- 이동 ---------- */
  function step(i) {
    const to = cur.steps[i]; if (!to) return;
    if (cur.state === "ready" && !cur.peek) return S().go({ scene: to.id });
    cur.follow = i === cur.steps.length - 1; cur.idx = i; S().now.scene = to.id; renderStep();
  }
  function advance() {
    if (!cur.board) return;
    if (cur.board.more() > 0) return cur.board.reveal(cur.board.open() + 1);
    if (cur.idx < cur.steps.length - 1) return step(cur.idx + 1);
    if (cur.state !== "ready" || cur.peek) return;
    const n = neighbor(1);
    n ? S().go({ problem: n.id }) : S().go({ mode: "recall" });
  }
  function retreat() { if (cur.board && cur.idx > 0) step(cur.idx - 1); }
  const refocus = (sel) => { const b = $(sel + ":not(:disabled)") || $(".st-go .st-btn:not(:disabled)"); if (b) b.focus({ preventScroll: true }); };
  const make = (more) => S().run("lesson", Object.assign({ problems: [cur.id] }, more));

  function onClick(e) {
    const b = e.target.closest("button"); if (!b || !b.closest("#stLesson") || S().now.mode !== "learn") return;
    const d = b.dataset;
    if (d.guide !== undefined && hints[d.guide]) {
      PR.chatAsk({ draft: hints[d.guide].draft(), refs: [], study: cur.id,
        answerStyle: d.guide === "0" ? "hint" : "easy" });
      return;
    }
    if (d.stGo) { step(cur.steps.findIndex((s) => s.id === d.stGo)); return refocus(".st-track [aria-current]"); }
    if ("stSteps" in d) { cur.menu = !cur.menu; paintRoute(); return refocus(cur.menu ? ".st-steps-go[aria-current]" : ".st-step-name"); }
    if (d.stJump) { closeMenu(false); step(cur.steps.findIndex((s) => s.id === d.stJump)); return refocus(".st-step-name"); }
    if (d.stStep) return d.stStep === "1" ? advance() : retreat();
    if (d.stProb) { const n = neighbor(+d.stProb); if (n) S().go({ problem: n.id }); return; }
    if ("stPeek" in d) return void peek(!cur.peek);
    const token = seq;
    if ("stMake" in d) {
      b.disabled = true;
      make().then(() => { if (token === seq && cur.state === "empty") paintEmpty(); })
        .catch(err => { if (token === seq) paintEmpty(err.message); });
      return;
    }
    if (d.stCancel) S().cancel(d.stCancel).then(() => { if (token !== seq) return; if (cur.state === "ready") { if (cur.peek) peek(false); else paintBar(); } else paintEmpty(); }).catch((err) => PR.toast(esc(err.message)));
  }
  function onKey(e) {
    if (S().now.mode !== "learn" || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT|DIALOG)$/.test((e.target || {}).tagName || "") || document.querySelector("dialog[open]")) return;
    if (cur.menu) {  // 단계 목록이 열려 있으면 ←/→ 가 단계를 넘기지 않는다
      if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const rows = Array.from(document.querySelectorAll("#stLesson .st-steps-go")), i = rows.indexOf(document.activeElement);
        const to = rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length];
        if (to) to.focus();
      }
      return;
    }
    if (e.target && e.target.closest && e.target.closest(".bd-plot, [role=group] button")) return;  // 그래프 위의 화살표는 그래프가 쓴다
    if (e.key === "ArrowRight") advance(); else if (e.key === "ArrowLeft") retreat();
  }

  /* ---------- 이벤트 ---------- */
  function onNow(now) {
    const entering = lastMode !== "learn" && now.mode === "learn";
    lastMode = now.mode;
    if (now.mode !== "learn") { ++seq; cur.menu = false; clearTimeout(peekTimer); drop(); const box = $(".st-scene"); if (box) box.removeAttribute("data-st-anchor"); return; }
    const list = order();
    if (!now.problem || !S().problem(now.problem)) {
      if (list.length) return S().go({ problem: list[0].id });
      drop(); cur = blank(""); $(".st-route").innerHTML = ""; $(".st-say").innerHTML = "";
      $(".st-scene").innerHTML = '<div class="st-empty"><h1 class="st-title">' + esc(t("还没有题目")) + '</h1><button type="button" class="st-btn" data-st-find>' + esc(t("去找题")) + "</button></div>";
      return;
    }
    if (now.problem !== cur.id || cur.state === "idle") return void load(now.problem);
    if (cur.state === "ready" && !cur.peek) { renderStep(); if (entering) watchDraft(); }
    else if (entering) load(now.problem, true);
  }
  function onData() {
    if (S().now.mode !== "learn" || !cur.id || cur.state === "loading") return;
    const has = !!(S().problem(cur.id) || {}).lesson;
    if (has && cur.state !== "ready" && !live()) return void load(cur.id, true);  // 막 다 만들어졌다
    if (!has && cur.state === "ready") { S().forget(cur.id); cur.lesson = null; return paintEmpty(); }  // 지웠다
    if (cur.state === "ready") { paintRoute(); paintFoot(); }
  }
  function onJobs() {
    if (S().now.mode !== "learn" || !cur.id || cur.state === "loading" || cur.state === "idle") return;
    const job = live();
    if (cur.state === "ready") { if (!job && cur.peek) return void load(cur.id, true); return paintBar(); }
    if (cur.state === "making" && cur.steps.length && job) return paintBar();
    if (!job && (S().problem(cur.id) || {}).lesson) return void load(cur.id, true);
    paintEmpty();
  }
  /* 저장된 해설이 바뀜（새로 만듦·채팅에서 고침·되돌림） */
  function onLesson(d) { if (d.problem === cur.id && S().now.mode === "learn") load(cur.id); else if (d.problem === cur.id) cur.state = "idle"; }

  /* 고친 단계가 지금 보이면 잠깐 눈에 띄게 */
  let flashTimer = 0;
  function flash(ids) {
    const now = cur.steps[cur.idx], el = $(".st-scene");
    if (!now || !el || !(ids || []).includes(now.id)) return;
    el.classList.add("st-just-edited"); clearTimeout(flashTimer);
    flashTimer = setTimeout(() => el.classList.remove("st-just-edited"), 1600);
  }
  /* 채팅이 읽는 지금 자리: 단계, 슬라이더 값, 고른 답 */
  PR.studyLessonPos = (id) => {
    const now = cur.steps[cur.idx];
    if (cur.state !== "ready" || cur.peek || cur.id !== id || !now || !cur.board) return null;
    return { step: now.id, title: title(now), at: (cur.idx + 1) + "/" + cur.steps.length, values: cur.touched ? cur.board.values() : null, picked: cur.picked && cur.picked.step === now.id ? pickedText(now) : "" };
  };
  function pickedText(now) {
    const cell = now.parts.flat().find((c) => c.kind === "ask" && c.line === cur.picked.line), choice = cell && cell.choices[cur.picked.choice];
    return choice ? cell.question + " → " + choice.text : "";
  }

  PR.studyLesson = { mainText, state: () => cur, advance, retreat, load, flash, make };
  PR.on("study-answers", () => {
    if (S().now.mode !== "learn") return;
    paintRoute();
    showProblem(cur.id);
    $(".st-answer-toggle")?.focus({ preventScroll: true });
  });
  PR.on("study-now", onNow); PR.on("study-data", onData); PR.on("study-jobs", onJobs); PR.on("study-lesson", onLesson);
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", (e) => {
      if (cur.menu && e.target.closest && !e.target.closest(".st-steps, .st-step-name")) closeMenu(!e.target.closest("button, a, input, textarea, select"));
      if (e.target.closest && e.target.closest("[data-st-find]")) S().go({ mode: "find" }); else onClick(e);
    });
    document.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) watchDraft(); });
  }
})(window.PR);
