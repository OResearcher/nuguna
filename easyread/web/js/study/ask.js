/* 문제마다 "AI에게 질문": 오른쪽 도크의 "AI 질문" 탭(#stAsk). 저장은 core.js 의 why/why_del 작업 그대로다.
   다른 화면 파일은 PR.studyAsk.open 만 부른다. 도크 틀과 열고 닫기는 shell.js(PR.studyShell)가 맡는다. */
(function (PR) {
  "use strict";
  const S = () => PR.study;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);

  /* ---------- 질문 줄 (순수 함수) ---------- */
  const alive = (state) => Object.entries((state && state.whys) || {}).filter(([, w]) => !w.deleted);
  const byAt = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
  const item = (answers) => ([id, w]) => Object.assign({ id }, w, { answer: (answers || {})[id] || null });
  /* 한 문제의 질문: 오래된 것부터 */
  const thread = (state, answers, problemId) => alive(state).filter(([, w]) => w.problem === problemId).map(item(answers)).sort(byAt);
  /* 모든 문제의 질문: 새것부터. 목록에 없는(숨긴) 문제의 것은 뺀다 */
  function history(state, answers, problems) {
    const known = new Map((problems || []).map((p) => [p.id, p]));
    return alive(state).filter(([, w]) => known.has(w.problem)).map(item(answers))
      .map((q) => Object.assign(q, { of: known.get(q.problem) })).sort((a, b) => byAt(b, a));
  }
  const badge = (state, problemId) => alive(state).filter(([, w]) => w.problem === problemId).length;
  /* 답이 없는 질문의 상태. 작업이 done 이면 답을 받아 오는 중이다 */
  function status(jobs, id) {
    const job = (jobs || []).find((j) => j.kind === "why" && j.key === id);
    if (job && (job.state === "queued" || job.state === "running" || job.state === "done")) return { wait: true, error: "" };
    return { wait: false, error: (job && job.state === "error" && job.error) || "" };
  }

  /* ---------- 아래 단추 ---------- */
  const data = () => (S() && S().data) || {};
  const label = (id) => { const n = badge(data().state, id); return t("问 AI") + (n ? " · " + n : ""); };
  const button = (id) => '<button type="button" class="st-quiet" data-sa-open="' + esc(id) + '" aria-haspopup="dialog">' + esc(label(id)) + "</button>";

  /* 질문이 없을 때의 글. 문제가 없으면 안내만, 추천 질문은 장면이 있고 없고에 따라 다르다 */
  function blank(hasProblem, hasScene) {
    if (!hasProblem) return { title: t("选一道题就能提问"), note: "", tips: [] };
    return {
      title: t("有不懂的就问吧"), note: t("问过的和回答都会留在这道题里"),
      tips: hasScene ? [t("我没看懂这一步为什么是这样"), t("这个式子是从哪里来的？"), t("请用更简单的例子讲一下")]
        : [t("请从头讲一下这道题"), t("请告诉我为什么这个答案是对的"), t("类似的题容易在哪里弄混？")],
    };
  }

  /* ---------- 패널(#stAsk) ---------- */
  let cur = null, el = null, sig = "", answered = null;
  const pending = new Set(); // 보냈지만 작업 상태가 아직 안 온 질문
  const $ = (s) => el.querySelector(s);
  const sceneAt = () => (cur && !cur.whole && cur.at) || null;
  const visible = () => {
    if (!PR.studyShell) return !!cur;
    const s = PR.studyShell.state();
    return s.open && s.tab === "ask";
  };

  function build() {
    if (el) return true;
    el = document.getElementById("stAsk");
    if (!el) return false;
    el.innerHTML = '<header class="sa-head"><h2>' + esc(t("关于这道题的提问")) + '</h2><span class="sa-of"></span></header>' +
      '<div class="sa-body" tabindex="-1"></div><p class="sa-live" aria-live="polite"></p>' +
      '<p class="sa-hint" hidden>' + esc(t("先自己想一想答案再问，效果更好。")) + "</p>" +
      '<div class="sa-in"><button type="button" class="sa-chip" data-sa-whole hidden></button>' +
      '<div class="sa-box"><textarea rows="1" aria-label="' + esc(t("写下想问的")) + '" placeholder="' + esc(t("写下卡在哪里，也可以留空")) + '"></textarea>' +
      '<button type="button" class="sa-send" data-sa-send aria-label="' + esc(t("发送")) + '" title="' + esc(t("发送")) + '">' + PR.icon("arrowUp") + "</button></div>" +
      '<p class="sa-by" hidden></p></div>';
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === "Enter" && !e.shiftKey && e.target.tagName === "TEXTAREA") { e.preventDefault(); send(); }
    });
    return true;
  }

  /* 배우기에서 지금 보는 장면. 다른 화면에는 장면이 없다 */
  function sceneNow(problem) {
    const L = PR.studyLesson && S().now.mode === "learn" && PR.studyLesson.state();
    const sc = L && L.state === "ready" && L.id === problem && L.scenes[L.idx];
    return sc ? { scene: sc.id, title: sc.title } : null;
  }
  /* 꺼내기에서 아직 답을 다 펼치지 않았는가 */
  function unseen() {
    if (!cur || !cur.problem || S().now.mode !== "recall" || !PR.studyRecall) return false;
    const rc = PR.studyRecall.state(), n = ((rc.lesson && rc.lesson.steps) || []).length;
    return !n || rc.shown.size < n;
  }

  /* 패널이 보는 문제를 바꾼다. 쓰던 글은 문제가 바뀔 때만 비운다 */
  function aim(id, at) {
    const mode = S().now.mode;
    if (!cur || cur.problem !== id) {
      cur = { problem: id, mode, at: at || sceneNow(id), whole: false, from: null };
      sig = ""; answered = null;
      $("textarea").value = "";
      $(".sa-live").textContent = "";
    } else {
      const next = at || sceneNow(id);
      if (next || cur.mode !== mode) cur.at = next;
      cur.mode = mode;
    }
    const p = id && S().problem(id);
    $(".sa-of").textContent = p ? t("第 {page} 页 {no} 题", { page: p.page, no: p.no }) : "";
    $(".sa-in").hidden = !p;
    paintInput();
  }
  /* 지금 화면의 문제·장면을 따라간다 */
  function follow(toEnd) {
    if (!build()) return;
    const id = (S().now || {}).problem;
    aim(id && S().problem(id) ? id : "", null);
    paint(toEnd);
  }
  const toBottom = () => { const b = $(".sa-body"); if (b.querySelector(".sa-item")) b.scrollTop = b.scrollHeight; };

  function open(o) {
    if (!S().problem(o.problem) || !build()) return;
    aim(o.problem, o.scene ? { scene: o.scene, title: o.sceneTitle || "" } : null);
    cur.from = o.from || null;
    paint(true);
    if (PR.studyShell) PR.studyShell.dock("ask");
    toBottom();
    $("textarea").focus({ preventScroll: true });
  }

  function close(back) {
    if (!cur) return;
    const from = cur.from;
    if (PR.studyShell) PR.studyShell.dock("book");
    if (!back) return;
    const shown = (n) => n && n.isConnected && n.offsetParent;
    const to = [from, document.querySelector('.st-top [data-sa-open], .st-top [aria-controls="stAsk"]'), document.querySelector('[data-st-dock="book"]')].find(shown);
    if (to) to.focus();
  }

  function paintInput() {
    const chip = $(".sa-chip"), at = sceneAt();
    chip.hidden = !at;
    if (at) {
      chip.innerHTML = "<span>" + esc(t("当前场景：{title}", { title: at.title })) + '</span><i aria-hidden="true">×</i>';
      chip.setAttribute("aria-label", t("当前场景：{title}", { title: at.title }) + " ×");
    }
    const ai = PR.studyEngine && PR.studyEngine.summary ? PR.studyEngine.summary("lesson") : "";
    $(".sa-by").hidden = !ai;
    $(".sa-by").textContent = ai ? t("{model} 来回答", { model: ai }) : "";
  }

  const when = (at) => { const d = new Date(at); return isNaN(d) ? "" : d.toLocaleString(undefined, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); };
  function itemHtml(q) {
    const model = (q.answer && q.answer.by && q.answer.by.model) || "";
    let a;
    if (q.answer) a = S().paras(String(q.answer.text || "").split(/\n{2,}/));
    else if (q.st.wait) a = '<div class="sa-wait"><span class="thinking" aria-hidden="true"><i></i><i></i><i></i></span><span>' + esc(t("AI 正在写回答")) + "</span></div>";
    else a = (q.st.error ? '<p class="sa-err">' + esc(q.st.error) + "</p>" : "") + '<button type="button" class="st-quiet" data-sa-run="' + esc(q.id) + '">' + esc(t("重新获取")) + "</button>";
    return '<section class="sa-item"><div class="sa-user"><p class="sa-meta"><span class="sa-when">' + esc(when(q.at)) + '</span><button type="button" class="sa-del" data-sa-del="' + esc(q.id) + '">' + esc(t("清除")) + "</button>" +
      '<span class="sa-ctx">' + esc(q.scene && q.title ? t("场景 · {title}", { title: q.title }) : t("整道题")) + "</span></p>" +
      '<p class="sa-q">' + (q.text ? S().rich(q.text) : "<i>" + esc(t("（未写内容）")) + "</i>") + "</p></div>" +
      '<div class="sa-ai"><p class="sa-who"><span class="sa-av">' + PR.icon("sparkle") + "</span><b>AI</b><span>" + esc(model) + '</span></p><div class="sa-a">' + a + "</div></div></section>";
  }
  function blankHtml() {
    const b = blank(!!cur.problem, !!sceneAt());
    return '<div class="sa-empty">' + PR.icon("sparkle") + "<h3>" + esc(b.title) + "</h3>" + (b.note ? "<p>" + esc(b.note) + "</p>" : "") +
      b.tips.map((x, i) => '<button type="button" class="sa-tip" data-sa-tip="' + i + '">' + esc(x) + "</button>").join("") + "</div>";
  }

  /* 같은 내용이면 DOM 을 건드리지 않는다 */
  function paint(toEnd) {
    if (!cur) return;
    const d = data(), list = cur.problem ? thread(d.state, d.answers, cur.problem) : [];
    list.forEach((q) => {
      if (q.answer) return;
      q.st = status(d.jobs, q.id);
      if (pending.has(q.id) && !q.st.error) q.st.wait = true;
    });
    $(".sa-hint").hidden = !unseen();
    const next = JSON.stringify([cur.problem, list, list.length ? false : !!sceneAt()]);
    if (next === sig) return;
    sig = next;
    const body = $(".sa-body"), near = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
    const had = body.contains(document.activeElement) && document.activeElement.dataset;
    const keep = had && (had.saRun ? '[data-sa-run="' + had.saRun + '"]' : had.saDel ? '[data-sa-del="' + had.saDel + '"]' : had.saTip ? '[data-sa-tip="' + had.saTip + '"]' : "");
    body.innerHTML = list.length ? list.map(itemHtml).join("") : blankHtml();
    if (had) ((keep && body.querySelector(keep)) || body).focus({ preventScroll: true });
    const done = list.filter((q) => q.answer).map((q) => q.id);
    const fresh = answered && done.some((id) => !answered.has(id));
    answered = new Set(done);
    if (fresh) $(".sa-live").textContent = t("回答来了");
    if (!list.length) body.scrollTop = 0;
    else if (toEnd || near) body.scrollTop = body.scrollHeight;
  }

  async function run(id, saved) {
    pending.add(id);
    paint();
    try {
      if (saved) await S().flush();
      await S().run("why", { id });
    } catch (e) { /* 질문 아래에 다시 받기 단추가 남는다 */ }
    pending.delete(id);
    paint();
  }
  function send(preset) {
    if (!cur || !cur.problem) return;
    const input = $("textarea"), at = sceneAt(), id = "w" + Date.now().toString(36);
    /* 서버는 빈 text 를 받지 않는다. 비워 두면 기본 질문을 넣는다 */
    const text = preset || input.value.trim() || (at ? t("我没看懂这里为什么是这样。") : t("我没看懂这道题。"));
    if (!preset) input.value = "";
    $(".sa-live").textContent = "";
    pending.add(id);
    S().op({ op: "why", id, problem: cur.problem, scene: at ? at.scene : "", title: at ? at.title : "", text });
    run(id, true);
    paint(true);
    input.focus();
  }

  async function remove(id) {
    if (PR.confirm && !(await PR.confirm({ title: t("删除这个提问？"), ok: t("清除"), danger: true }))) return;
    S().op({ op: "why_del", id });
    if (cur) $("textarea").focus();
  }

  function onClick(e) {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("saSend" in d) send();
    else if ("saWhole" in d) { cur.whole = true; paintInput(); paint(); $("textarea").focus(); }
    else if (d.saTip) send(blank(true, !!sceneAt()).tips[+d.saTip]);
    else if (d.saRun) run(d.saRun, false);
    else if (d.saDel) remove(d.saDel);
  }

  PR.studyAsk = { thread, history, badge, status, button, blank, open, close };

  const relabel = () => document.querySelectorAll("[data-sa-open]").forEach((b) => { b.textContent = label(b.dataset.saOpen); });
  const sync = () => { if (visible()) follow(); else paint(); };
  PR.on("study-data", () => { relabel(); sync(); });
  PR.on("study-jobs", () => paint());
  PR.on("study-engine", () => { if (cur) paintInput(); });
  PR.on("study-now", sync);
  PR.on("study-spots", sync); // 설명을 늦게 받아 장면이 그려진 때
  PR.on("study-dock", (s) => { if (s.open && s.tab === "ask") { follow(true); if (el) toBottom(); } });
  if (typeof document !== "undefined" && document.addEventListener) {
    /* 꺼내기에서 답을 펼치면 위의 한 줄을 거둔다 */
    document.addEventListener("click", (e) => { if (el && cur && e.target.closest && e.target.closest("[data-st-ans]")) $(".sa-hint").hidden = !unseen(); });
  }
})(window.PR);
