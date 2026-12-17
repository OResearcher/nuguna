/* 문제마다 "AI에게 질문": 왼쪽 칸(.st-main) 아래에서 올라오는 시트. 저장은 core.js 의 why/why_del 작업 그대로다.
   다른 화면 파일은 PR.studyAsk.open 만 부르고, 아래 단추는 button() 이 만든 글을 그대로 넣는다. */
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

  /* ---------- 시트 ---------- */
  let cur = null, el = null, sig = "", answered = null, hideTimer = 0;
  const $ = (s) => el.querySelector(s);

  function build() {
    const main = document.querySelector(".st-main");
    el = document.createElement("div");
    el.className = "sa-sheet";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "false");
    el.setAttribute("aria-labelledby", "saTitle");
    el.innerHTML = '<header class="sa-head st-glass"><h2 id="saTitle">' + esc(t("关于这道题的提问")) + '</h2><span class="sa-of"></span>' +
      '<button type="button" class="sa-x" data-sa-close aria-label="' + esc(t("关闭")) + '" title="' + esc(t("关闭")) + '">' + PR.icon("x", "sm") + "</button></header>" +
      '<p class="sa-hint" hidden>' + esc(t("先自己想一想答案再问，效果更好。")) + "</p>" +
      '<div class="sa-body" tabindex="-1"></div><p class="sa-live" aria-live="polite"></p>' +
      '<div class="sa-in"><button type="button" class="sa-chip" data-sa-whole hidden></button>' +
      '<div class="sa-row"><textarea rows="1" aria-label="' + esc(t("写下想问的")) + '" placeholder="' + esc(t("写下卡在哪里，也可以留空")) + '"></textarea>' +
      '<button type="button" class="sa-send" data-sa-send>' + esc(t("发送")) + "</button></div>" +
      '<p class="sa-by" hidden></p></div>';
    main.appendChild(el);
    el.addEventListener("click", onClick);
    $("textarea").addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      e.preventDefault(); send();
    });
  }

  /* 배우기에서 지금 보는 장면. 다른 화면에는 장면이 없다 */
  function sceneNow(problem) {
    const L = PR.studyLesson && S().now.mode === "learn" && PR.studyLesson.state();
    const sc = L && L.state === "ready" && L.id === problem && L.scenes[L.idx];
    return sc ? { scene: sc.id, title: sc.title } : null;
  }
  /* 꺼내기에서 아직 답을 다 펼치지 않았는가 */
  function unseen() {
    if (S().now.mode !== "recall" || !PR.studyRecall) return false;
    const rc = PR.studyRecall.state(), n = ((rc.lesson && rc.lesson.steps) || []).length;
    return !n || rc.shown.size < n;
  }

  function open(o) {
    if (!el) build();
    const p = S().problem(o.problem);
    if (!p) return;
    const at = o.scene ? { scene: o.scene, title: o.sceneTitle || "" } : sceneNow(p.id);
    cur = { problem: p.id, mode: S().now.mode, at, whole: false, from: o.from || null };
    sig = ""; answered = null;
    $(".sa-of").textContent = t("第 {page} 页 {no} 题", { page: p.page, no: p.no });
    $("textarea").value = "";
    $(".sa-live").textContent = "";
    clearTimeout(hideTimer);
    el.hidden = false;
    paintInput();
    paint(true);
    void el.offsetHeight; // 닫힌 자리에서 올라오게 한 번 그려 둔다
    el.classList.add("on");
    $("textarea").focus({ preventScroll: true });
  }

  function close(back) {
    if (!cur) return;
    const from = cur.from;
    cur = null;
    el.classList.remove("on");
    hideTimer = setTimeout(() => { el.hidden = true; }, 200);
    if (!back) return;
    const to = from && from.isConnected && from.offsetParent ? from : document.querySelector("#stLesson [data-sa-open]");
    if (to) to.focus();
  }

  function paintInput() {
    const chip = $(".sa-chip"), at = !cur.whole && cur.at;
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
    let a;
    if (q.answer) a = '<div class="sa-a">' + S().rich(q.answer.text) + "</div>" + (q.answer.by && q.answer.by.model ? '<p class="sa-model">' + esc(q.answer.by.model) + "</p>" : "");
    else if (q.st.wait) a = '<p class="sa-wait">' + esc(t("正在写回答…")) + "</p>";
    else a = (q.st.error ? '<p class="sa-err">' + esc(q.st.error) + "</p>" : "") + '<button type="button" class="st-quiet" data-sa-run="' + esc(q.id) + '">' + esc(t("重新获取")) + "</button>";
    return '<section class="sa-item"><p class="sa-meta"><span>' + esc((q.scene && q.title) || t("整道题")) + " · " + esc(when(q.at)) + '</span><button type="button" class="sa-del" data-sa-del="' + esc(q.id) + '">' + esc(t("清除")) + "</button></p>" +
      '<p class="sa-q">' + (q.text ? S().rich(q.text) : "<i>" + esc(t("（未写内容）")) + "</i>") + "</p>" + a + "</section>";
  }

  /* 같은 내용이면 DOM 을 건드리지 않는다 */
  function paint(toEnd) {
    if (!cur) return;
    const d = data(), list = thread(d.state, d.answers, cur.problem);
    list.forEach((q) => { if (!q.answer) q.st = status(d.jobs, q.id); });
    $(".sa-hint").hidden = !unseen();
    const next = JSON.stringify(list);
    if (next === sig) return;
    sig = next;
    const body = $(".sa-body"), near = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
    const had = body.contains(document.activeElement) && document.activeElement.dataset;
    const keep = had && (had.saRun ? '[data-sa-run="' + had.saRun + '"]' : had.saDel ? '[data-sa-del="' + had.saDel + '"]' : "");
    body.innerHTML = list.length ? list.map(itemHtml).join("") : '<p class="sa-empty">' + esc(t("有不懂的就问吧。问过的和回答都会留在这道题里。")) + "</p>";
    if (had) ((keep && body.querySelector(keep)) || body).focus({ preventScroll: true });
    const done = list.filter((q) => q.answer).map((q) => q.id);
    const fresh = answered && done.some((id) => !answered.has(id));
    answered = new Set(done);
    if (fresh) $(".sa-live").textContent = t("回答来了");
    if (toEnd || near) body.scrollTop = body.scrollHeight;
  }

  async function run(id, saved) {
    if (saved) await S().flush();
    try { await S().run("why", { id }); } catch (e) { /* 질문 아래에 다시 받기 단추가 남는다 */ }
    paint();
  }
  function send() {
    const input = $("textarea"), at = !cur.whole && cur.at, id = "w" + Date.now().toString(36);
    /* 서버는 빈 text 를 받지 않는다. 비워 두면 기본 질문을 넣는다 */
    const text = input.value.trim() || (at ? t("我没看懂这里为什么是这样。") : t("我没看懂这道题。"));
    input.value = "";
    $(".sa-live").textContent = "";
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
    if ("saClose" in d) close(true);
    else if ("saSend" in d) send();
    else if ("saWhole" in d) { cur.whole = true; paintInput(); $("textarea").focus(); }
    else if (d.saRun) run(d.saRun, false);
    else if (d.saDel) remove(d.saDel);
  }

  PR.studyAsk = { thread, history, badge, status, button, open, close };

  const relabel = () => document.querySelectorAll("[data-sa-open]").forEach((b) => { b.textContent = label(b.dataset.saOpen); });
  PR.on("study-data", () => { relabel(); paint(); });
  PR.on("study-jobs", () => paint());
  PR.on("study-engine", () => { if (cur) paintInput(); });
  PR.on("study-now", (now) => {
    if (!cur) return;
    if (now.problem !== cur.problem || now.mode !== cur.mode) return close(false);
    const at = sceneNow(cur.problem);
    if (at) { cur.at = at; paintInput(); }
    paint();
  });
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !cur || e.defaultPrevented || e.isComposing) return;
      e.preventDefault(); close(true);
    });
    /* 꺼내기에서 답을 펼치면 위의 한 줄을 거둔다 */
    document.addEventListener("click", (e) => { if (cur && e.target.closest && e.target.closest("[data-st-ans]")) $(".sa-hint").hidden = !unseen(); });
  }
})(window.PR);
