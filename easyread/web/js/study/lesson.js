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
  function blank(id) { return { id, state: "idle", lesson: null, concept: null, scenes: [], idx: 0, can: {}, rev: 0, max: 0, back: false, shown: "", figEl: null, menu: false, reading: false }; }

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
  /* 단계 이름은 수식이 들 수 있다: 보이는 곳은 S().rich, 낭독기·채팅에는 S().plain */
  const stepName = (at) => (at === "intro" ? (cur.lesson.schema === 2 ? t("先弄懂这些") : t("答案和路线")) : at === "end" ? t("总结") : at + " " + ((((cur.lesson.steps || [])[at - 1]) || {}).name || ""));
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
      ' aria-label="' + esc(S().plain(cur.scenes[i].title)) + '" title="' + esc(S().plain(cur.scenes[i].title)) + '"></button>').join("") + "</span>").join("");
    const rows = groups.map((g) => {
      const fold = g.concept && cur.concept ? '<button type="button" class="st-txt" data-st-fold aria-expanded="' + !folded(cur.concept) + '">' +
        esc(folded(cur.concept) ? t("展开为 {n} 张", { n: (cur.concept.scenes || []).length }) : t("收起为 1 张")) + "</button>" : "";
      return '<div class="st-steps-row"><button type="button" class="st-steps-go" data-st-jump="' + esc(cur.scenes[g.dots[0]].id) + '"' + (g.dots.includes(cur.idx) ? ' aria-current="step"' : "") +
        "><b>" + S().rich(stepName(g.at)) + "</b><span>" + g.dots.length + "</span></button>" + fold + "</div>";
    }).join("");
    const goal = goalText(cur.lesson.goal);
    return '<div class="st-route-top"><button type="button" class="st-step-name" data-st-steps aria-haspopup="true" aria-expanded="' + cur.menu + '"><span>' + S().rich(stepName(now.at)) + "</span>" + svg(ICON.down) + "</button>" +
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
  /* 장면 머리의 공통 조각: 용어 칩, 공통 개념·생각 이름, 식 띠. 기존 장면과 이어 읽기가 함께 쓴다 */
  function chipsHtml(sc) {
    const chips = termsOf(sc).map((x, i) => '<button type="button" class="st-chip' + (x.key ? " st-c" + x.key : "") + '" data-st-term="' + i + '" aria-expanded="false">' +
      (x.sym && x.sym.length <= 4 && !/[\uac00-\ud7a3]/.test(x.sym) ? "<i>" + S().tex(x.sym, false) + "</i>" : "") + "<b>" + S().rich(x.name) + "</b></button>").join("");
    return chips ? '<div class="st-terms">' + chips + '</div><p class="st-term-note" hidden></p>' : "";
  }
  function eyebrowHtml(sc) {
    const concept = sc.fromConcept && cur.concept
      ? '<p class="st-eyebrow"><span>' + esc(t("公共概念")) + " · " + S().rich(cur.concept.name) + "</span>" + (conceptCount() > 1 ? "<span>" + esc(t("用到这个概念的题 {n} 道", { n: conceptCount() })) + "</span>" : "") +
        (cur.can.film ? '<button type="button" class="st-quiet" data-st-film>' + esc(t("制作概念视频")) + "</button>" : "") + "</p>" : "";
    const film2 = cur.can.film && !cur.concept && cur.lesson.why && cur.lesson.why.scene === sc.id;
    const idea = !concept && (sc.idea || film2) ? '<p class="st-eyebrow">' + (sc.idea ? "<span>" + S().rich(sc.idea) + "</span>" : "") +
      (film2 ? '<button type="button" class="st-quiet" data-st-film>' + esc(t("制作视频")) + "</button>" : "") + "</p>" : "";
    return concept + idea;
  }
  const eqHtml = (sc) => sc.eq && !(sc.fig && sc.fig.kind === "lines") ? '<div class="st-strip"><div class="st-eq" data-st-text>' + S().tex(sc.eq, true) + "</div></div>" : "";
  function sceneHtml(sc, i) {
    if (cur.reading && sc.id !== "film" && !sc.fromConcept) return readHtml(sc, i || 0);
    /* lines 그림이 이미 식 목록이라 식 띠를 또 그리지 않는다 */
    /* 개념 영상 장면은 제목 → 영상 → 글: 낱말 칩은 영상 아래로 */
    const film = sc.id === "concept/film" || sc.id === "film", fig = '<div class="st-fig"></div>', words = chipsHtml(sc);
    /* [data-st-text]: 고르고 칠할 수 있는 글（study/surface.js） */
    return bandHtml(sc) + eyebrowHtml(sc) + '<h1 class="st-title" data-st-text aria-live="polite">' + S().rich(sc.title) + "</h1>" +
      (film ? fig + words : words + fig) + eqHtml(sc) + '<div class="st-body" data-st-text>' + S().paras(sc.body) + "</div>";
  }
  const anchorOf = (sc) => PR.studyAnchor.encode(sc.fromConcept && cur.concept
    ? { concept: cur.concept.id, scene: sc.id.replace(/^concept\//, "") } : { problem: cur.id, scene: sc.id });
  /* ---------- 이어 읽기（schema 2 explanation v1）: 모든 장면을 한 줄기 원고로 펼쳐 두고 스크롤로 읽는다 ---------- */
  const EXP_RULES = ["rl.series.tau@1", "coil.direction@1"];
  const isReading = (l) => !!(l && l.schema === 2 && l.explanation && l.explanation.version === 1);
  const stepOf = (sc) => { const all = cur.lesson && cur.lesson.explanation && cur.lesson.explanation.steps; return (all && sc && all[sc.id]) || {}; };
  const proseHtml = (v) => Array.isArray(v) ? S().paras(v) : String(v == null ? "" : v).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => "<p>" + S().rich(x) + "</p>").join("");
  function readHtml(sc, i) {
    const step = stepOf(sc), terms = termsOf(sc);
    const previous = cur.scenes[i - 1], prev = previous && stepOf(previous);
    const question = String(step.question || sc.title || "");
    const from = i > 0 && prev.conclusion ? '<p class="st-from" data-st-prev="' + esc(cur.scenes[i - 1].id) + '"><span class="st-from-label">' + esc(t("上一步")) + "</span><span>" + S().rich(prev.conclusion) + "</span></p>" : "";
    const take = step.conclusion ? '<div class="st-take"><span class="st-take-label">' + esc(t("总结")) + '</span><div class="st-take-body" data-st-text>' + S().rich(step.conclusion) + "</div></div>" : "";
    const more = step.more ? '<details class="st-more" data-st-more><summary>' + esc(t("更多")) + '</summary><div class="st-more-body" data-st-text>' + proseHtml(step.more) + "</div></details>" : "";
    const helpReason = step.reason ? '<div class="st-help-reason">' + proseHtml(step.reason) + "</div>" : "";
    const helpTerms = terms.length ? '<ul class="st-help-terms">' + terms.map((x) => "<li><b>" + S().rich(x.name) + "</b> " + S().rich(x.note || "") + "</li>").join("") + "</ul>" : "";
    const help = '<div class="st-help-row"><button type="button" class="st-quiet st-help-btn" data-st-help aria-expanded="false" aria-controls="st-help-' + i + '">' + esc(t("理由卡住了")) + '</button>' +
      '<div class="st-help" id="st-help-' + i + '" hidden>' + from + helpReason + helpTerms + "<p>" + esc(t("现在看的题目和步骤会一起发给 AI。不懂哪一步、为什么，直接问。")) + "</p></div></div>";
    const ex = cur.lesson.explanation;
    const trace = ex.experiment?.kind === "trace";
    const experiment = trace ? sc.id === ex.experiment.scene : ex.experiment && EXP_RULES.includes(ex.rule) && sc.id === cur.experimentId;
    const slot = experiment ? '<div class="st-experiment" tabindex="-1"></div>' :
      (ex.experiment?.kind === "rl" && ["same-test", "why-not-flip", "check"].includes(sc.id) ?
        '<button type="button" class="st-quiet st-return-plot" data-st-plot>그래프로 돌아가기</button>' : "");
    return bandHtml(sc) + eyebrowHtml(sc) + '<h2 class="st-title" data-st-text data-st-q>' + S().rich(question) + "</h2>" +
      (i === 0 ? chipsHtml(sc) : "") + '<div class="st-fig"></div>' + (trace ? slot : "") + '<div class="st-body" data-st-text>' + S().paras(sc.body) + "</div>" + eqHtml(sc) + (trace ? "" : slot) + take + more + (step.reason || terms.length ? help : "");
  }
  function readAllHtml() {
    cur.experimentId = (cur.scenes.find(s => s.id === "measure") || cur.scenes.find(s => s.at !== "intro" && s.id !== "film") || cur.scenes[0]).id;
    return cur.scenes.map((sc, i) => '<article data-st-anchor="' + esc(anchorOf(sc)) + '" class="st-read-step' + (i === cur.idx ? " is-current" : "") + '" data-st-id="' + esc(sc.id) + '" data-st-i="' + i + '"' +
      (i === cur.idx ? ' aria-current="true"' : "") + ">" + sceneHtml(sc, i) + "</article>").join("");
  }
  function stepEl(id) {
    const box = $(".st-scene");
    if (!box || typeof box.querySelectorAll !== "function") return null;
    return Array.from(box.querySelectorAll(".st-read-step")).find((el) => el.getAttribute && el.getAttribute("data-st-id") === id) || null;
  }
  function markReading(id) {
    const box = $(".st-scene");
    if (!box || typeof box.querySelectorAll !== "function") return;
    Array.from(box.querySelectorAll(".st-read-step")).forEach((el) => {
      const on = el.getAttribute && el.getAttribute("data-st-id") === id;
      if (el.classList) el.classList.toggle("is-current", on);
      if (on) el.setAttribute("aria-current", "true"); else el.removeAttribute && el.removeAttribute("aria-current");
    });
  }
  function scrollStep(id) {
    const el = stepEl(id);
    if (!el) return;
    const box = $(".st-scene");
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 14;
  }
  let readBox = null;
  function bindReadScroll(box) {
    if (!box || readBox === box || typeof box.addEventListener !== "function") return;
    readBox = box;
    box.addEventListener("scroll", onReadScroll, { passive: true });
  }
  function openState(box) {
    const out = { more: [], help: [] };
    if (!box || typeof box.querySelectorAll !== "function") return out;
    Array.from(box.querySelectorAll(".st-read-step")).forEach((el) => {
      const id = el.getAttribute && el.getAttribute("data-st-id"); if (!id) return;
      if (el.querySelector && el.querySelector("details.st-more[open]")) out.more.push(id);
      if (el.querySelector && el.querySelector("[data-st-help][aria-expanded='true']")) out.help.push(id);
    });
    return out;
  }
  function restoreOpen(box, st) {
    if (!box || typeof box.querySelectorAll !== "function") return;
    Array.from(box.querySelectorAll(".st-read-step")).forEach((el) => {
      const id = el.getAttribute && el.getAttribute("data-st-id");
      if (st.more.includes(id) && el.querySelector) { const d = el.querySelector("details.st-more"); if (d) d.setAttribute("open", ""); }
      if (st.help.includes(id) && el.querySelector) {
        const b = el.querySelector("[data-st-help]"), p = el.querySelector(".st-help");
        if (b && p) { b.setAttribute("aria-expanded", "true"); p.hidden = false; }
      }
    });
  }
  const figOpts = (sc) => ({ steps: cur.lesson.steps, goal: goalText(cur.lesson.goal), problem: cur.id, scene: sc.id, concept: sc.fromConcept && cur.concept ? cur.concept.id : "" });
  function paintReadFig() {
    const box = $(".st-scene"), steps = box && typeof box.querySelectorAll === "function" ? Array.from(box.querySelectorAll(".st-read-step")) : [];
    cur.readEls = Object.create(null);
    if (!steps.length) {
      const sc = cur.scenes[cur.idx], holder = $(".st-fig");
      const el = sc && sc.fig && holder ? F().place(holder, sc.fig, figOpts(sc)) : null;
      if (holder && !el) holder.innerHTML = "";
      cur.max = 0; cur.rev = 0; cur.figEl = el || null;
      return;
    }
    cur.scenes.forEach((sc) => {
      const sec = steps.find((el) => el.getAttribute && el.getAttribute("data-st-id") === sc.id), holder = sec && typeof sec.querySelector === "function" ? sec.querySelector(".st-fig") : null;
      if (!holder) return;
      const el = sc.fig ? F().place(holder, sc.fig, figOpts(sc)) : null;
      if (!el) holder.innerHTML = "";
      if (el) { const n = F().steps(el); F().reveal(el, n); cur.readEls[sc.id] = el; }
    });
    cur.max = 0; cur.rev = 0;
    const active = cur.scenes[cur.idx];
    cur.figEl = active ? cur.readEls[active.id] || null : null;
  }
  function onReadScroll() {
    if (!cur.reading || cur.state !== "ready" || S().now.mode !== "learn") return;
    const box = $(".st-scene");
    if (!box || typeof box.querySelectorAll !== "function" || typeof box.getBoundingClientRect !== "function") return;
    const steps = Array.from(box.querySelectorAll(".st-read-step"));
    if (!steps.length) return;
    const br = box.getBoundingClientRect(), line = br.top + Math.min(120, (box.clientHeight || br.height || 400) * 0.25);
    let pick = 0;
    steps.forEach((el, k) => {
      const r = typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect() : null;
      if (r && r.top <= line + 1) pick = k;
    });
    if (box.scrollTop > 0 && box.clientHeight && box.scrollTop + box.clientHeight >= box.scrollHeight - 2) pick = steps.length - 1;
    const id = steps[pick].getAttribute && steps[pick].getAttribute("data-st-id");
    const idx = cur.scenes.findIndex((s) => s.id === id);
    if (idx >= 0 && idx !== cur.idx) { cur.scrollFromUser = true; S().go({ scene: id }); cur.scrollFromUser = false; }
  }
  function syncRoute() {
    const el = $(".st-route"); if (!el) return;
    const html = routeHtml(); if (el.innerHTML === html) return;
    const a = document.activeElement, inRoute = a && a.closest && a.closest(".st-route");
    const keep = inRoute ? (a.dataset && a.dataset.stSteps !== undefined ? ".st-step-name" : a.matches && a.matches(".st-step-name") ? ".st-step-name" : ".st-steps-go[aria-current]") : "";
    el.innerHTML = html;
    if (keep) refocus(keep);
  }
  function syncSay() {
    const el = $(".st-say"); if (!el) return;
    const html = sayHtml(); if (el.innerHTML === html) return;
    const a = document.activeElement, k = a && a.dataset && a.dataset.stStep;
    el.innerHTML = html;
    if (k) refocus('[data-st-step="' + k + '"]');
  }
  function renderReading(i) {
    const sc = cur.scenes[i], box = $(".st-scene");
    cur.reading = true; cur.idx = i; cur.back = false; cur.toEnd = false;
    const fromScroll = !!cur.scrollFromUser; cur.scrollFromUser = false;
    const moved = cur.shown !== sc.id;
    if (!cur.shown) {
      const top = cur.keepTop == null ? null : cur.keepTop; cur.keepTop = null;
      const open = cur.readingMounted ? openState(box) : { more: [], help: [] };
      cur.readingMounted = true;
      cur.shown = sc.id;
      box.innerHTML = readAllHtml();
      restoreOpen(box, open);
      bindReadScroll(box);
      paintFig();
      if (cur.lesson.explanation?.experiment) {
        const slot = $(".st-experiment");
        if (slot) PR.studyExperiment?.mount?.(slot, cur.lesson);
      }
      const anchor = anchorOf(sc);
      box.removeAttribute("data-st-anchor");
      cur.figEl = cur.readEls ? cur.readEls[sc.id] || null : null;
      if (top != null && box) box.scrollTop = top;
      else if (i > 0) scrollStep(sc.id);
      else if (box) box.scrollTop = 0;
      PR.emit("study-scene", { anchor, all: true });
    } else if (moved) {
      cur.shown = sc.id;
      markReading(sc.id);
      const anchor = anchorOf(sc);
      cur.figEl = cur.readEls ? cur.readEls[sc.id] || null : null;
      if (!fromScroll) scrollStep(sc.id);
      PR.emit("study-scene", { anchor, moved: true });
    }
    syncRoute(); syncSay();
    const sp = { problem: cur.id, keys: sc.spots || [], cover: false, terms: termsOf(sc), spots: cur.lesson.spots || [] };
    S().spots(sp);
    const seen = ((S().data.state || {}).seen || {})[cur.id] || 0;
    if (i === cur.scenes.length - 1 && seen < cur.scenes.length) S().op({ op: "seen", problem: cur.id, n: cur.scenes.length });
  }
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
    if (cur.reading) return paintReadFig();
    const sc = cur.scenes[cur.idx], box = $(".st-fig");
    const el = sc.fig && F().place(box, sc.fig, { steps: cur.lesson.steps, goal: goalText(cur.lesson.goal), problem: cur.id, scene: sc.id, concept: sc.fromConcept && cur.concept ? cur.concept.id : "" });
    if (!el) box.innerHTML = "";
    cur.max = 0; cur.figEl = el || null;
    if (el) { cur.max = F().steps(el); F().reveal(el, cur.rev); }
  }
  function renderScene() {
    if (cur.state !== "ready") return;
    const now = S().now;
    let i = cur.scenes.findIndex((s) => s.id === now.scene);
    if (i < 0) {
      const alt = /^concept\//.test(now.scene || "") ? cur.scenes.find((s) => s.fromConcept) : null;
      return S().go({ scene: (alt || cur.scenes[0]).id });
    }
    if (isReading(cur.lesson)) { cur.reading = true; return renderReading(i); }
    if (cur.reading) { cur.readEls = null; cur.max = 0; cur.rev = 0; cur.shown = ""; }
    cur.reading = false;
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
        (usual ? "" : '<p class="st-wait-note">' + esc(t("几分钟后文字先出现，图随后一张张补上。可以先看别的题。")) + "</p>") +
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
    if ("stPlot" in d) {
      const plot = $(".st-experiment");
      if (plot) { plot.focus({ preventScroll: true }); plot.scrollIntoView({ block: "center" }); }
      return;
    }
    if ("stHelp" in d) {
      const row = b.closest && b.closest(".st-help-row"), panel = row && row.querySelector ? row.querySelector(".st-help") : null;
      if (panel) { const open = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(open)); panel.hidden = !open; }
      return;
    }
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
      const step = cur.reading && b.closest ? b.closest(".st-read-step") : null;
      const sid = step && step.getAttribute && step.getAttribute("data-st-id");
      const sc = (sid && cur.scenes.find((s) => s.id === sid)) || cur.scenes[cur.idx];
      const x = termsOf(sc)[+d.stTerm], note = step && step.querySelector ? step.querySelector(".st-term-note") : $(".st-term-note");
      if (!x || !note) return;
      const open = b.getAttribute("aria-expanded") !== "true";
      document.querySelectorAll("#stLesson .st-chip").forEach((c) => c.setAttribute("aria-expanded", "false"));
      if (cur.reading) document.querySelectorAll("#stLesson .st-term-note").forEach((n) => { if (n !== note) n.hidden = true; });
      b.setAttribute("aria-expanded", String(open)); note.hidden = !open; note.innerHTML = open ? "<b>" + S().rich(x.name) + "</b> " + S().rich(x.note || "") : "";
    } else if ("stFilm" in d) { makeFilm(b); }
    else if ("stRedraw" in d) { b.disabled = true; S().run("lesson", { problems: [cur.id], again: true }).then(() => { if (cur.state === "ready") paintFig(); }).catch(() => { b.disabled = false; }); }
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
    if (scenes.map((s) => s.id).join() !== cur.scenes.map((s) => s.id).join()) {
      const box = $(".st-scene");
      if (cur.reading) { cur.keepTop = box && box.scrollTop || 0; cur.shown = ""; }
      cur.scenes = scenes; renderScene();
    }
  }
  function onJobs() {
    if (S().now.mode !== "learn") return;
    if (cur.state === "empty") return paintEmpty();
    /* 그리는 작업이 끝나거나 멈추면 "그리는 중" 자리를 다시 그린다 */
    const sc = cur.state === "ready" && cur.scenes[cur.idx], live = !!S().jobFor("lesson", cur.id);
    if (sc && sc.fig && sc.fig.kind === "wait" && cur.drawing !== live) { cur.drawing = live; paintFig(); }
  }
  /* 저장된 설명이 바뀜: 장면 글이 그대로면 그 그림만 바꿔 그린다（스크롤·초점 그대로） */
  function onLesson(d) {
    if (d.problem !== cur.id) return;
    if (cur.state === "empty" && S().now.mode === "learn") return void load(cur.id);  // 글이 막 나왔다
    if (cur.state !== "ready") return;
    const box = $(".st-scene");
    const text = (s) => JSON.stringify(Object.assign({}, s, { fig: null })), fig = (s) => JSON.stringify((s && s.fig) || null);
    const old = cur.scenes[cur.idx], film = !!cur.can.film, oldScenes = cur.scenes, wasReading = cur.reading;
    const oldEx = cur.lesson && cur.lesson.explanation, oldWhy = cur.lesson && cur.lesson.why;
    cur.lesson = d.lesson; cur.concept = d.concept; cur.can = d.can || {};
    cur.scenes = expand(cur.lesson, cur.concept, folded(cur.concept));
    if (!cur.scenes.length) return paintEmpty();
    const now = cur.scenes.find((s) => s.id === old.id), reading = isReading(cur.lesson);
    if (wasReading || reading) {
      if (S().now.mode !== "learn") { cur.shown = ""; return; }
      if (!reading) { cur.reading = false; cur.readEls = null; cur.shown = ""; return renderScene(); }
      const sig = (list, ex, why) => JSON.stringify([ex, why, list.map((s) => Object.assign({}, s, { fig: null }))]);
      const figs = (list) => JSON.stringify(list.map((s) => (s && s.fig) || null));
      if (!wasReading || sig(cur.scenes, cur.lesson.explanation, cur.lesson.why) !== sig(oldScenes, oldEx, oldWhy) || film !== !!cur.can.film) {
        cur.keepTop = box && box.scrollTop || 0; cur.shown = ""; return renderScene();
      }
      if (figs(cur.scenes) !== figs(oldScenes)) paintFig();
      return renderScene();
    }
    if (!now || text(now) !== text(old) || film !== !!cur.can.film) cur.shown = "";
    if (S().now.mode !== "learn") { if (fig(now) !== fig(old)) cur.shown = ""; return; }
    if (cur.shown && fig(now) !== fig(old)) { cur.idx = cur.scenes.indexOf(now); paintFig(); cur.rev = Math.min(cur.rev, cur.max); }
    renderScene();
  }
  /* 다이어그램은 다 읽힌 뒤에야 걸음 수를 알린다 */
  function onFig(d) {
    if (cur.state !== "ready") return;
    if (cur.reading) {
      if (d && d.el && cur.readEls && Object.values(cur.readEls).includes(d.el)) F().reveal(d.el, d.steps);
      return;
    }
    if (d.el !== cur.figEl) return;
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
    return { at: (cur.idx + 1) + "/" + cur.scenes.length, step: S().plain(stepName(cur.scenes[cur.idx].at)) };
  };
  /* 고친 장면이 지금 보이면 잠깐 눈에 띄게 */
  let flashTimer = 0;
  function flash(ids) {
    const sc = cur.state === "ready" && cur.scenes[cur.idx], el = $(".st-scene");
    if (!sc || !el || !(ids || []).includes(sc.id)) return;
    const step = cur.reading ? stepEl(sc.id) : null;
    if (el.classList) el.classList.add("st-just-edited");
    if (step && step.classList) step.classList.add("st-just-edited");
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      if (el.classList) el.classList.remove("st-just-edited");
      if (step && step.classList) step.classList.remove("st-just-edited");
    }, 1600);
  }

  /* 지금 장면의 그림 판（svg·graph）을 화면에 보이는 그대로 PNG 로 찍는다（찍는 일은 fig-text.js） */
  async function shot() {
    const sc = cur.state === "ready" && cur.scenes[cur.idx];
    const image = sc && cur.figEl ? await PR.studyFigText.capture(cur.figEl, getComputedStyle(document.getElementById("stLesson") || document.body).backgroundColor) : "";
    return image ? { problem: cur.id, scene: sc.id, image } : null;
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
