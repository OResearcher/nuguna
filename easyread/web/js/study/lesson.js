/* 배우기（now.mode === "learn"）: 답을 먼저 보여 주고, 답까지 가는 길을 장면 하나씩 넘기며 배운다.
   그림은 figures.js, 글과 수식은 PR.study.rich/tex, 기록은 PR.study.op 만 쓴다. 다른 화면 파일은 부르지 않고 이벤트로만 만난다.
   장면 목록: 설명의 scenes 에서 use:"concept" 자리를 공통 개념의 장면（접었으면 short 하나）으로 바꿔 끼운다. */
(function (PR) {
  "use strict";
  const S = () => PR.study, F = () => PR.studyFigures;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
  const ICON = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9l6 6 6-6"/>' };
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + "</svg>";
  const $ = (sel) => document.querySelector("#stLesson " + sel);
  let cur = blank(""), seq = 0, lastMode = "";
  function blank(id) { return { id, state: "idle", lesson: null, concept: null, scenes: [], idx: 0, can: {}, rev: 0, max: 0, back: false, shown: "", figEl: null, menu: false }; }

  /* ---------- 장면 목록 ---------- */
  function expand(lesson, concept, folded) {
    const out = [];
    ((lesson && lesson.scenes) || []).forEach((sc) => {
      if (sc.use !== "concept") return out.push(sc);
      if (!concept) return;
      /* 접으면 개념 영상이 있을 때는 영상, 없으면 short */
      const film = (concept.scenes || []).find((c) => c.id === "film");
      const list = folded && (film || concept.short) ? [film || concept.short] : concept.scenes || [];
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

  /* ---------- 길: 지금 단계와 정답 한 줄, 장면마다 한 칸, 단계 목록 팝오버 ---------- */
  function stepGroups() {
    const groups = [];
    cur.scenes.forEach((sc, i) => {
      let g = groups[groups.length - 1];
      if (!g || g.at !== sc.at) groups.push((g = { at: sc.at, dots: [], concept: false }));
      g.dots.push(i); g.concept = g.concept || !!sc.fromConcept;
    });
    return groups;
  }
  function routeHtml() {
    const groups = stepGroups(), now = cur.scenes[cur.idx];
    const track = groups.map((g) => '<span class="st-track-g" style="--n:' + g.dots.length + '">' + g.dots.map((i) =>
      '<button type="button" data-st-go="' + esc(cur.scenes[i].id) + '" class="' + (i < cur.idx ? "past" : "") + '"' + (i === cur.idx ? ' aria-current="step"' : "") +
      ' aria-label="' + esc(cur.scenes[i].title) + '" title="' + esc(cur.scenes[i].title) + '"></button>').join("") + "</span>").join("");
    const rows = groups.map((g) => {
      const fold = g.concept && cur.concept ? '<button type="button" class="st-txt" data-st-fold aria-expanded="' + !folded(cur.concept) + '">' +
        esc(folded(cur.concept) ? t("展开为 {n} 张", { n: (cur.concept.scenes || []).length }) : t("收起为 1 张")) + "</button>" : "";
      return '<div class="st-steps-row"><button type="button" class="st-steps-go" data-st-jump="' + esc(cur.scenes[g.dots[0]].id) + '"' + (g.dots.includes(cur.idx) ? ' aria-current="step"' : "") +
        "><b>" + esc(stepName(g.at)) + "</b><span>" + g.dots.length + "</span></button>" + fold + "</div>";
    }).join("");
    const goal = goalText(cur.lesson.goal);
    return '<div class="st-route-top"><button type="button" class="st-step-name" data-st-steps aria-haspopup="true" aria-expanded="' + cur.menu + '"><span>' + esc(stepName(now.at)) + "</span>" + svg(ICON.down) + "</button>" +
      '<span class="st-route-n">' + (cur.idx + 1) + " / " + cur.scenes.length + "</span>" +
      '<span class="st-route-end"><span class="st-goal-label">' + esc(t("正确答案")) + '</span><span class="st-goal">' + S().rich(goal) + "</span></span></div>" +
      '<div class="st-track">' + track + "</div>" +
      '<div class="st-steps st-glass"' + (cur.menu ? "" : " hidden") + ">" + rows + "</div>";
  }
  const paintRoute = () => { $(".st-route").innerHTML = routeHtml(); };
  /* 닫으면 초점은 단계 이름 단추로. 바깥의 다른 조작을 누른 때에는 빼앗지 않는다 */
  function closeMenu(focus) {
    if (!cur.menu) return;
    cur.menu = false; paintRoute();
    if (focus) refocus(".st-step-name");
  }

  /* ---------- 장면 ---------- */
  /* 정답은 진행 머리에 늘 있다. AI 가 따로 푼 답이 다르면 첫 장면에 확인 띠 */
  function bandHtml(sc) {
    const ck = cur.lesson.check || {};
    if (sc.at !== "intro" || ck.same !== false) return "";
    return '<div class="st-band" data-st-text role="note"><b>' + esc(t("需要确认")) + "</b><span>" + S().rich(t("AI 另算的答案：{x}", { x: ck.mine || "" })) + "</span>" + (ck.note ? "<span>" + S().rich(ck.note) + "</span>" : "") + "</div>";
  }
  function sceneHtml(sc) {
    const terms = termsOf(sc);
    const chips = terms.map((x, i) => '<button type="button" class="st-chip' + (x.key ? " st-c" + x.key : "") + '" data-st-term="' + i + '" aria-expanded="false">' +
      (x.sym && x.sym.length <= 4 && !/[\uac00-\ud7a3]/.test(x.sym) ? "<i>" + S().tex(x.sym, false) + "</i>" : "") + "<b>" + esc(x.name) + "</b></button>").join("");
    const concept = sc.fromConcept && cur.concept
      ? '<p class="st-eyebrow"><span>' + esc(t("公共概念")) + " · " + esc(cur.concept.name) + "</span>" + (conceptCount() > 1 ? "<span>" + esc(t("用到这个概念的题 {n} 道", { n: conceptCount() })) + "</span>" : "") +
        (cur.can.film ? '<button type="button" class="st-quiet" data-st-film>' + esc(t("制作概念视频")) + "</button>" : "") + "</p>" : "";
    /* lines 그림이 이미 식 목록이라 식 띠를 또 그리지 않는다 */
    const eq = sc.eq && !(sc.fig && sc.fig.kind === "lines") ? '<div class="st-strip"><div class="st-eq" data-st-text>' + S().tex(sc.eq, true) + "</div></div>" : "";
    /* [data-st-text]: 고르고 칠할 수 있는 글（study/surface.js） */
    const words = chips ? '<div class="st-terms">' + chips + '</div><p class="st-term-note" hidden></p>' : "";
    /* 개념 영상 장면은 제목 → 영상 → 글: 낱말 칩은 영상 아래로 */
    const film = sc.id === "concept/film", fig = '<div class="st-fig"></div>';
    return bandHtml(sc) + concept + '<h1 class="st-title" data-st-text aria-live="polite">' + esc(sc.title) + "</h1>" +
      (film ? fig + words : words + fig) + eq + '<div class="st-body" data-st-text>' + S().paras(sc.body) + "</div>";
  }
  const anchorOf = (sc) => PR.studyAnchor.encode(sc.fromConcept && cur.concept
    ? { concept: cur.concept.id, scene: sc.id.replace(/^concept\//, "") } : { problem: cur.id, scene: sc.id });
  /* 장면 글의 감싸개는 .st-scene 그대로다（안에 한 겹을 더 두면 CSS 의 자식 선택자가 깨진다）. 장면이 아닌 화면에서는 뗀다 */
  const unmark = () => { const box = $(".st-scene"); if (box) box.removeAttribute("data-st-anchor"); };
  /* 검은 단추 글: 마지막 장면에서는 다음 문제로, 남은 문제가 없으면 꺼내기로 */
  const mainText = (last, hasNext) => (last ? (hasNext ? t("下一题") : t("去回想")) : t("下一步"));
  function sayHtml() {
    const last = cur.idx >= cur.scenes.length - 1 && cur.rev >= cur.max, prevP = neighbor(-1), nextP = neighbor(1);
    const list = order(), at = list.findIndex((p) => p.id === cur.id), p = S().problem(cur.id);
    const where = p && at >= 0 ? t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) + " · " + (at + 1) + " / " + list.length : "";
    const prob = (d, ok, name, icon) => '<button type="button" class="st-icon" data-st-prob="' + d + '" aria-label="' + esc(name) + '" title="' + esc(name) + '"' + (ok ? "" : " disabled") + ">" + svg(icon) + "</button>";
    return '<div class="st-foot"><div class="st-pn" role="group" aria-label="' + esc(t("题目切换")) + '">' + prob(-1, prevP, t("上一题"), ICON.back) +
      '<span class="st-pn-at">' + esc(where) + "</span>" + prob(1, nextP, t("下一题"), ICON.next) + "</div>" +
      '<div class="st-go"><button type="button" class="st-round st-glass" data-st-step="-1" aria-label="' + esc(t("上一步")) + '" title="' + esc(t("上一步")) + '"' +
      (cur.idx === 0 && cur.rev === 0 ? " disabled" : "") + ">" + svg(ICON.back) + '</button><button type="button" class="st-btn" data-st-step="1">' + esc(mainText(last, !!nextP)) + svg(ICON.next) + "</button></div></div>";
  }
  function paintFig() {
    const sc = cur.scenes[cur.idx], box = $(".st-fig");
    const el = sc.fig && F().draw(sc.fig, { steps: cur.lesson.steps, goal: goalText(cur.lesson.goal), problem: cur.id, scene: sc.id, concept: sc.fromConcept && cur.concept ? cur.concept.id : "" });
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
      cur.toEnd = cur.back; cur.rev = cur.back ? 1e9 : 0; cur.shown = sc.id; $(".st-scene").innerHTML = sceneHtml(sc); paintFig();
      const anchor = anchorOf(sc);
      $(".st-scene").setAttribute("data-st-anchor", anchor);
      cur.rev = Math.min(cur.rev, cur.max); cur.back = false;
      if (cur.figEl) F().reveal(cur.figEl, cur.rev);
      $(".st-scene").scrollTop = 0;
      PR.emit("study-scene", { anchor });
    }
    paintRoute(); $(".st-say").innerHTML = sayHtml();
    const sp = { problem: cur.id, keys: sc.spots || [], cover: false, terms: termsOf(sc), spots: cur.lesson.spots || [] };
    S().spots(sp);
    const seen = ((S().data.state || {}).seen || {})[cur.id] || 0;
    if (i === cur.scenes.length - 1 && seen < cur.scenes.length) S().op({ op: "seen", problem: cur.id, n: cur.scenes.length });
  }

  /* ---------- 설명이 없거나 만드는 중일 때 ---------- */
  function paintEmpty(msg) {
    const job = ((S().data && S().data.jobs) || []).find((j) => j.kind === "lesson" && j.key === cur.id), live = S().jobFor("lesson", cur.id);
    let h = '<div class="st-empty"><h1 class="st-title">' + esc(t("还没有讲解")) + "</h1>";
    if (live) {
      /* 몇 분씩 걸린다: 시간이 흐르는 것（data-clock, core.js 가 1초마다 바꾼다）과 보통 걸리는 시간을 보인다. 알림 영역에는 상태 낱말만 */
      const usual = S().typical(S().data.jobs, "lesson");
      h += '<p class="st-wait"><span role="status">' + esc(live.state === "queued" ? t("排队中…") : t("讲解生成中…")) + "</span>" +
        '<span class="st-clock" data-clock="' + esc(live.id) + '" data-bare>' + esc(S().jobStatus(live, null, true)) + "</span></p>" +
        (live.model ? '<p class="st-wait-m">' + esc(live.model) + "</p>" : "") +
        (usual ? "" : '<p class="st-wait-note">' + esc(t("讲解一道题可能要几分钟。可以先看别的题，做好了会自动出现。")) + "</p>") +
        '<button type="button" class="st-quiet" data-st-cancel="' + esc(live.id) + '">' + esc(t("取消")) + "</button>";
    }
    else {
      if (job && job.state === "error") h += '<p class="st-err" role="alert">' + esc(t("生成失败：{e}", { e: job.error || "" })) + "</p>";
      else if (job && job.state === "cancelled") h += "<p>" + esc(t("已取消")) + "</p>";
      if (msg) h += '<p class="st-err" role="alert">' + esc(msg) + "</p>";
      h += '<button type="button" class="st-btn" data-st-make>' + esc(job && job.state === "error" ? t("重试") : t("生成讲解")) + "</button>";
    }
    $(".st-route").innerHTML = ""; $(".st-say").innerHTML = ""; $(".st-scene").innerHTML = h + "</div>";
    cur.state = "empty"; unmark();
  }
  async function load(id, again) {
    const token = ++seq, keep = cur.back;
    cur = blank(id); cur.back = keep; cur.state = "loading";
    let d;
    try { d = await S().lesson(id, again); } catch (e) { if (token === seq) paintEmpty(e.message); return; }
    if (token !== seq) return;
    if (!d || !d.lesson) return paintEmpty();
    cur.lesson = d.lesson; cur.concept = d.concept || null; cur.can = d.can || {};
    cur.scenes = expand(cur.lesson, cur.concept, folded(cur.concept)); cur.state = "ready";
    if (!cur.scenes.length) return paintEmpty();
    renderScene();
  }

  /* ---------- 이동 ---------- */
  function advance() {
    if (cur.state !== "ready") return;
    cur.toEnd = false;
    if (cur.rev < cur.max) { cur.rev++; F().reveal(cur.figEl, cur.rev); refreshSay(); return showNew(); }
    if (cur.idx < cur.scenes.length - 1) return S().go({ scene: cur.scenes[cur.idx + 1].id });
    const n = neighbor(1);
    n ? S().go({ problem: n.id }) : S().go({ mode: "recall" });
  }
  function retreat() {
    if (cur.state !== "ready") return;
    cur.toEnd = false;
    if (cur.rev > 0) { cur.rev--; F().reveal(cur.figEl, cur.rev); return refreshSay(); }
    if (cur.idx > 0) { cur.back = true; S().go({ scene: cur.scenes[cur.idx - 1].id }); }
  }
  /* 한 단계 더 펼친 조각이 화면 밖이면 보이게 */
  function showNew() {
    const el = cur.figEl && cur.figEl.querySelector && cur.figEl.querySelector(".st-new");
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }
  function refreshSay() { const on = document.activeElement && document.activeElement.dataset.stStep; $(".st-say").innerHTML = sayHtml(); if (on) refocus('[data-st-step="' + on + '"]'); }
  const refocus = (sel) => { const b = $(sel + ":not(:disabled)") || $(".st-go .st-btn"); if (b) b.focus(); };

  function onClick(e) {
    const b = e.target.closest("button"); if (!b || !b.closest("#stLesson") || S().now.mode !== "learn") return;
    const d = b.dataset;
    if (d.stGo) { S().go({ scene: d.stGo }); return refocus('.st-track [aria-current]'); }
    if ("stSteps" in d) {
      cur.menu = !cur.menu; paintRoute();
      return refocus(cur.menu ? ".st-steps-go[aria-current]" : ".st-step-name");
    }
    if (d.stJump) { closeMenu(false); S().go({ scene: d.stJump }); return refocus(".st-step-name"); }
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
    } else if ("stFilm" in d) { makeFilm(b); }
    else if ("stMake" in d) { S().run("lesson", { problems: [cur.id] }).then(() => paintEmpty()).catch((err) => paintEmpty(err.message)); }
    else if (d.stCancel) S().cancel(d.stCancel).then(paintEmpty);
  }
  async function makeFilm(b) {
    const problem = cur.id;
    b.disabled = true;
    try {
      await S().api("film", { problem });
      await S().load();  // 새 작업을 받고 지켜본다
      await S().relesson(problem, true);
    } catch (err) {
      b.disabled = false;
      const p = document.createElement("p");
      p.className = "st-err"; p.setAttribute("role", "alert"); p.textContent = err.message;
      b.parentNode.appendChild(p);
    }
  }
  function onKey(e) {
    if (S().now.mode !== "learn" || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
    /* 단계 목록이 열려 있으면 ←/→ 가 장면을 넘기지 않는다 */
    if (cur.menu) {
      if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const rows = Array.from(document.querySelectorAll("#stLesson .st-steps-go")), i = rows.indexOf(document.activeElement);
        const to = rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length];
        if (to) to.focus();
      }
      return;
    }
    if (e.key === "ArrowRight") advance(); else if (e.key === "ArrowLeft") retreat();
  }

  /* ---------- 이벤트 ---------- */
  function onNow(now) {
    const entering = lastMode !== "learn" && now.mode === "learn";
    lastMode = now.mode;
    if (now.mode !== "learn") { cur.menu = false; unmark(); return; }
    if (entering) { cur.shown = ""; if (cur.state === "empty") paintEmpty(); }
    const list = order();
    if (!now.problem || !S().problem(now.problem)) {
      if (list.length) return S().go({ problem: list[0].id });
      cur = blank(""); $(".st-route").innerHTML = ""; $(".st-say").innerHTML = ""; unmark();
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
    if (scenes.map((s) => s.id).join() !== cur.scenes.map((s) => s.id).join()) { cur.scenes = scenes; renderScene(); }
  }
  function onJobs() {
    if (S().now.mode !== "learn") return;
    if (cur.state === "empty") paintEmpty();
  }
  /* 저장된 설명이 바뀜: 장면 글이 그대로면 그 그림만 바꿔 그린다（스크롤·초점 그대로） */
  function onLesson(d) {
    if (cur.state !== "ready" || d.problem !== cur.id) return;
    const text = (s) => JSON.stringify(Object.assign({}, s, { fig: null })), fig = (s) => JSON.stringify((s && s.fig) || null);
    const old = cur.scenes[cur.idx], film = !!cur.can.film;
    cur.lesson = d.lesson; cur.concept = d.concept; cur.can = d.can || {};
    cur.scenes = expand(cur.lesson, cur.concept, folded(cur.concept));
    if (!cur.scenes.length) return paintEmpty();
    const now = cur.scenes.find((s) => s.id === old.id);
    if (!now || text(now) !== text(old) || film !== !!cur.can.film) cur.shown = "";
    if (S().now.mode !== "learn") { if (fig(now) !== fig(old)) cur.shown = ""; return; }
    if (cur.shown && fig(now) !== fig(old)) { cur.idx = cur.scenes.indexOf(now); paintFig(); cur.rev = Math.min(cur.rev, cur.max); }
    renderScene();
  }
  /* 다이어그램은 다 읽힌 뒤에야 걸음 수를 알린다 */
  function onFig(d) {
    if (cur.state !== "ready" || d.el !== cur.figEl) return;
    cur.max = d.steps; cur.rev = cur.toEnd ? d.steps : Math.min(cur.rev, d.steps);
    F().reveal(cur.figEl, cur.rev);
    if (S().now.mode === "learn") refreshSay();
  }
  function onPick(d) {
    if (S().now.mode !== "learn" || cur.state !== "ready" || !d) return;
    const sc = cur.scenes.find((s) => s.id === d.scene) || (/^concept\//.test(d.scene || "") ? cur.scenes.find((s) => s.fromConcept) : null);
    if (sc) S().go({ scene: sc.id });
  }

  /* 채팅이 읽는 지금 위치: "<번호>/<전체>"와 길의 단계 이름 */
  PR.studyLessonPos = (id) => {
    if (cur.state !== "ready" || cur.id !== id || !cur.scenes[cur.idx]) return null;
    return { at: (cur.idx + 1) + "/" + cur.scenes.length, step: stepName(cur.scenes[cur.idx].at) };
  };
  /* 고친 장면이 지금 보이면 잠깐 눈에 띄게 */
  let flashTimer = 0;
  function flash(ids) {
    const sc = cur.state === "ready" && cur.scenes[cur.idx], el = $(".st-scene");
    if (!sc || !el || !(ids || []).includes(sc.id)) return;
    el.classList.add("st-just-edited");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => el.classList.remove("st-just-edited"), 1600);
  }

  /* 지금 장면의 그림 판（svg·graph）을 화면에 보이는 그대로 PNG 로 찍는다. AI 가 배우는 사람과 같은 그림을 본다.
     class 로 정한 색과 굵기는 계산된 값으로 옮겨 적고, 걸음마다 나타나는 조각（data-step）은 모두 보이게 한다. */
  const SHOT_PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "stroke-opacity",
    "opacity", "font-size", "font-weight", "font-family", "font-style", "text-anchor", "dominant-baseline", "visibility", "display"];
  async function shot() {
    const sc = cur.state === "ready" && cur.scenes[cur.idx];
    const svg = sc && cur.figEl && (cur.figEl.matches("svg") ? cur.figEl : cur.figEl.querySelector("svg"));
    const box = svg && svg.getBoundingClientRect();
    if (!box || box.width < 8 || box.height < 8) return null;
    const copy = svg.cloneNode(true), from = [svg, ...svg.querySelectorAll("*")], to = [copy, ...copy.querySelectorAll("*")];
    from.forEach((el, i) => {
      const cs = getComputedStyle(el), later = el.closest("[data-step]");
      to[i].setAttribute("style", SHOT_PROPS.filter((k) => !(later && k === "display")).map((k) => k + ":" + cs.getPropertyValue(k)).join(";"));
      to[i].removeAttribute("class");
    });
    const w = Math.round(box.width), h = Math.round(box.height), scale = Math.min(2, 1600 / w);
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", w); copy.setAttribute("height", h);
    const img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy)); });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const g = canvas.getContext("2d");
    const bg = getComputedStyle(document.getElementById("stLesson") || document.body).backgroundColor;
    g.fillStyle = !bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)" ? "#fff" : bg;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { problem: cur.id, scene: sc.id, image: canvas.toDataURL("image/png") };
  }

  const api = { expand, mainText, state: () => cur, advance, retreat, load, flash, shot };
  PR.studyLesson = api;
  PR.on("study-now", onNow); PR.on("study-data", onData); PR.on("study-jobs", onJobs); PR.on("study-pick", onPick);
  PR.on("study-lesson", onLesson); PR.on("study-fig", onFig);
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("click", (e) => {
      if (cur.menu && e.target.closest && !e.target.closest(".st-steps, .st-step-name")) closeMenu(!e.target.closest("button, a, input, textarea, select"));
      if (e.target.closest && e.target.closest("[data-st-find]")) S().go({ mode: "find" }); else onClick(e);
    });
    document.addEventListener("keydown", onKey);
  }
})(window.PR);
