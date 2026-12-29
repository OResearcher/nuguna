/* 문제집 모드: 문제 찾기（#stFind）의 틀, 쪽 고르기, 작업 줄. 찾은 문제의 목록은 finder-list.js, 다시 읽은 결과는 reread.js 가
   이 파일이 만든 칸（.sf-list, .sf-reads）에 그린다. 세 파일은 PR.studyFinder 와 이벤트로만 만난다.
   배우기로 문제를 열면 바로 다음 문제의 해설을 미리 만들어 둔다（책 전체를 미리 하지 않는다）. */
(function (PR) {
  "use strict";
  const F = PR.studyFinder = {};
  const LIMIT = 5, NEXT = 1, PARALLEL = 2;  // PARALLEL: study/jobs.py 의 일꾼 수

  /* 고른 쪽에 n 을 넣거나 뺀다. 한 번에 limit 쪽까지: 넘치면 그대로 두고 error:"count" */
  F.togglePick = function (pages, n, limit) {
    const max = limit || LIMIT, now = pages || [], rest = now.filter((x) => x !== n);
    if (rest.length < now.length) return { pages: rest };
    if (now.length >= max) return { pages: now.slice(), error: "count" };
    return { pages: [...now, n].sort((x, y) => x - y) };
  };

  /* 순서상 바로 다음 문제에 해설도 작업도 없고, 아직 요청하지 않았으면 그것. 해설 하나가 몇 분과 적지 않은 사용량을 쓰므로 하나만 앞서 만든다
     （지운 해설은 서버가 건너뛴다: study_api.py） */
  F.nextLessons = function (problems, how, currentId, jobFor, asked) {
    const list = PR.studySchedule.order(problems, how), i = list.findIndex((p) => p.id === currentId);
    if (i < 0) return [];
    return list.slice(i + 1, i + 1 + NEXT).filter((p) => !p.lesson && !asked.has(p.id) && !jobFor("lesson", p.id)).map((p) => p.id);
  };
  const asked = new Set();
  /* 지금 문제의 설명이 있거나 이미 만들고 있을 때만 다음 문제를 준비한다. 그렇지 않으면 다음 문제들이 일꾼 둘을 먼저 차지해
     지금 보는 문제의 "설명 만들기"가 몇 분씩 줄을 선다 */
  F.prefetch = function (now) {
    const S = PR.study;
    if (!now || now.mode !== "learn" || !now.problem || !S.data) return null;
    const cur = (S.data.problems || []).find((p) => p.id === now.problem), job = S.jobFor("lesson", now.problem);
    if (!cur || !(cur.lesson || (job && job.state === "running"))) return null;
    const ids = F.nextLessons(S.data.problems || [], S.order(), now.problem, S.jobFor, asked);
    if (!ids.length) return null;
    ids.forEach((id) => asked.add(id));
    return Promise.resolve(S.run("lesson", { problems: ids, ahead: true })).catch(() => ids.forEach((id) => asked.delete(id)));
  };
  PR.on("study-now", F.prefetch);
  PR.on("study-jobs", () => F.prefetch(PR.study.now));  // 지금 문제의 설명을 만들기 시작했거나
  PR.on("study-data", () => F.prefetch(PR.study.now));  // 다 만들었을 때

  /* 고른 쪽을 어떻게 찾을지. choice: true = 찾아 둔 결과 그대로, "alt" = 다시 찾기, false = 취소. reuse 는 그대로 쓰는 쪽 */
  F.planScan = function (picked, scanned, choice) {
    const old = picked.filter((n) => scanned[n]);
    if (old.length && choice === false) return { pages: [], again: false, reuse: [] };
    if (old.length && choice === "alt") return { pages: picked.slice(), again: true, reuse: [] };
    return { pages: picked.filter((n) => !scanned[n]), again: false, reuse: old };
  };

  /* 답 입력: 보기 번호（1, ②）이면 그 보기, 아니면 글 */
  F.parseAnswer = function (text, choices) {
    const s = String(text || "").trim(), c = choices || [];
    const n = /^\d{1,2}$/.test(s) ? +s : s.length === 1 ? "①②③④⑤⑥⑦⑧⑨⑩".indexOf(s) + 1 : 0;
    return n >= 1 && n <= c.length ? { no: n, text: c[n - 1] } : { no: 0, text: s };
  };

  const root = document.getElementById("stFind");
  if (!root) return;
  const S = PR.study, esc = PR.esc, t = PR.t;
  let picked = [], doneOpen = false, pickOpen = null;  // pickOpen: 사람이 펴거나 접은 뜻. null 이면 형편대로

  root.innerHTML = '<div class="sf">' +
    '<div class="sf-pick"><h2 class="sf-title" tabindex="-1">' + t("找题") + '</h2><button type="button" class="sf-more-pages" data-picker aria-controls="sfPicker">' + PR.icon("plus", "sm") + "<span>" + t("在更多页里找题") + "</span></button>" +
    '<div id="sfPicker"><p class="sf-hint">' + t("在右边的原书里翻到有题的页，点“选这一页”。一次最多 {n} 页。", { n: LIMIT }) + "</p>" +
    '<div class="sf-row"><div class="sf-chips" aria-label="' + t("选好的页") + '"></div><button type="button" class="sf-go st-btn" disabled>' + t("找题") + '</button></div><p class="sf-scan" hidden></p></div>' +
    '<button type="button" class="sf-btn sf-openbook" hidden>' + t("打开原书") + "</button>" +
    '<p class="sf-msg" id="sfMsg" role="status" aria-live="polite"></p></div>' +
    '<div class="sf-start" hidden></div>' +
    '<section class="sf-work" aria-label="' + t("进行中的工作") + '" hidden></section>' +
    '<section class="sf-reads" aria-label="' + t("重新识别的结果") + '" hidden></section>' +
    '<div class="sf-empty" hidden><b>' + t("选好要学的页，找出里面的题") + "</b><p>" + t("在右边的原书里选几页有题的页，再点“找题”。先找几页就够了，不用整本书。") + "</p><ol><li>" + t("过一遍：只看题和答案") + "</li><li>" + t("学懂：弄懂每一步和理由") + "</li><li>" + t("回想：遮住讲解，自己写出来") + "</li></ol></div>" +
    '<div class="sf-list"></div></div>';
  const $ = (s) => root.querySelector(s);
  const msg = $("#sfMsg"), go = $(".sf-go");
  const data = () => S.data || { pages: [], problems: [], scanned: {}, jobs: [], state: {} };
  const say = (text, bad) => { msg.textContent = text || ""; msg.classList.toggle("bad", !!bad); };
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

  function quickStart() {
    const box = $(".sf-start");
    if (!box) return;
    const { problems, state } = data();
    box.hidden = !problems.length;
    if (box.hidden) return;
    const at = S.resume(), p = at && S.problem(at.problem);
    const { queue, topics } = PR.studySchedule.progress(problems, state.marks);
    const resume = p ? '<button class="sf-btn" data-resume>' + esc(t("继续学习 · 第 {page} 页 {no} 题", p)) + '</button>' : "";
    const review = queue.due.length ? '<button class="sf-btn" data-st-mode="recall">' + esc(t("今日复习 {n} 题", { n: queue.due.length })) + '</button>' : "";
    const weak = topics.slice(0, 3).map(({ topic, count, id }) =>
      '<button class="st-quiet" data-open="' + esc(id) + '">' + esc(t("再练习：{topic} · {n} 题", { topic, n: count })) + '</button>').join("");
    const html = '<div>' + resume + review + '<button class="sf-btn" data-st-answers aria-pressed="' + S.showAnswers + '">' +
      esc(S.showAnswers ? t("隐藏答案") : t("显示答案")) + '</button>' +
      (PR.toolLibrary ? '<button type="button" class="sf-btn" data-tool-library>' + esc(t("工具库")) + '</button>' : "") +
      '</div>' + (weak ? '<div>' + weak + '</div>' : "");
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }
  PR.on("study-now", now => { if (now.mode === "find") quickStart(); });
  PR.on("study-data", () => { if (S.now.mode === "find") quickStart(); });
  PR.on("study-answers", () => {
    quickStart();
    F.paint("list", true);
    if (S.now.mode === "find") $(".sf-start [data-st-answers]")?.focus({ preventScroll: true });
  });
  F.say = say;
  F.smooth = smooth;

  /* ---------- 그리기: 한 프레임에 한 번. 목록과 결과도 이 줄에 선다 ---------- */
  const painters = {}, dirty = new Set();
  let frame = 0;
  function flush() {
    frame = 0;
    const names = [...dirty];
    dirty.clear();
    names.forEach((n) => painters[n] && painters[n]());
  }
  /* 다음 프레임에 그린다. now 면 바로（사람이 누른 직후 초점을 옮겨야 할 때） */
  F.paint = function (name, now) {
    dirty.add(name);
    if (now || typeof requestAnimationFrame !== "function") return flush();
    if (!frame) frame = requestAnimationFrame(flush);
  };
  F.painter = (name, fn) => { painters[name] = fn; };

  /* ---------- 쪽 고르기와 찾기 ---------- */
  F.picked = () => picked.slice();
  /* PDF 탭의 "이 쪽 고르기"와 고른 쪽 칩의 ×가 부른다 */
  F.toggle = function (n) {
    const r = F.togglePick(picked, n);
    if (r.error) { say(t("一次最多找 {n} 页", { n: LIMIT }), true); return false; }
    picked = r.pages; say(""); chips();
    return true;
  };
  function chips() {
    $(".sf-chips").innerHTML = picked.length ? picked.map((n) => {
      const name = t("第 {n} 页", { n }), off = t("不选第 {n} 页", { n });
      return '<span class="sf-chip">' + esc(name) + '<button type="button" data-unpick="' + n + '" aria-label="' + esc(off) + '" title="' + esc(off) + '">' + PR.icon("x", "sm") + "</button></span>";
    }).join("") : '<span class="sf-none">' + t("还没选页") + "</span>";
    go.textContent = picked.length ? t("在 {n} 页里找题", { n: picked.length }) : t("找题");
    go.disabled = !picked.length;
    picker();
    PR.emit("study-picked", picked.slice());
  }
  /* 찾은 문제가 있으면 쪽 고르기는 한 줄로 접는다. 쪽을 골랐거나 사람이 펴면 연다 */
  function picker() {
    const any = data().problems.length > 0 || (data().hidden || []).length > 0, open = !any || picked.length > 0 || pickOpen === true;
    root.querySelector(".sf").classList.toggle("has", any);
    $("#sfPicker").hidden = !open; $(".sf-title").hidden = any;
    const b = $("[data-picker]"); b.hidden = !any; b.setAttribute("aria-expanded", String(open));
  }
  function scanBy() {
    const ai = PR.studyEngine && PR.studyEngine.summary ? PR.studyEngine.summary("scan") : "", el = $(".sf-scan");
    el.hidden = !ai; el.textContent = ai ? t("用 {model} 找题", { model: ai }) : "";
  }
  PR.on("study-engine", scanBy);
  PR.on("study-data", scanBy);
  /* 찾아 둔 쪽이 섞여 있으면 그대로 쓸지 묻는다 */
  function askReuse(pages) {
    const scanned = data().scanned, old = pages.filter((n) => scanned[n]);
    if (!old.length || !PR.confirm) return Promise.resolve(true);
    const listed = old.map((n) => t("第 {n} 页（{c} 道题）", { n, c: scanned[n].count })).join(", ");
    const then = old.length < pages.length ? t("直接用的话，只找新选的页。") : t("直接用的话，马上就能在列表里看。");
    return PR.confirm({ title: t("有些页已经找过了"), body: t("{list}已经找过了。", { list: listed }) + " " + then, alt: t("重新查找"), ok: t("直接用") });
  }
  /* 그대로 쓰는 쪽의 첫 문제로 목록을 옮긴다 */
  const showReused = (pages) => { const first = S.ordered().find((p) => pages.includes(p.page)); if (first) PR.emit("study-found", { problem: first.id }); };
  go.addEventListener("click", async () => {
    const pages = picked.slice();
    if (!pages.length) return;
    const choice = await askReuse(pages);
    if (choice === false) return;  // 고른 쪽은 그대로 둔다
    const plan = F.planScan(pages, data().scanned, choice);
    say(""); go.disabled = true;
    try {
      if (plan.pages.length) await S.run("scan", { pages: plan.pages, again: plan.again });
      picked = picked.filter((n) => !pages.includes(n));
      if (plan.reuse.length) { say(t("第 {pages} 页直接用已经找到的结果。", { pages: plan.reuse.join(", ") })); showReused(plan.reuse); }
    } catch (err) { say(err.message, true); }
    chips();
  });
  /* PDF 탭을 닫아 두면 고를 곳이 없으니 여는 단추를 보인다 */
  const bookOn = (on) => { $(".sf-openbook").hidden = on; };
  $(".sf-openbook").addEventListener("click", () => PR.studyBook && PR.studyBook.show(true));
  PR.on("study-book", bookOn);

  /* ---------- 작업 ---------- */
  const live = (j) => j.state === "queued" || j.state === "running";
  function jobText(j) {
    if (j.kind === "scan") return data().scanned[j.key] ? t("重新查找第 {n} 页", { n: j.key }) : t("在第 {n} 页找题", { n: j.key });
    const p = S.problem(j.key);
    if (j.kind === "read") return p ? t("重新识别第 {page} 页 {no} 题", { page: p.page, no: p.no }) : t("识别第 {n} 页选出的范围", { n: j.ask.page });
    return p ? t("为第 {page} 页 {no} 题做讲解", { page: p.page, no: p.no }) : t("做讲解");
  }
  /* 한 줄: 점（상태）· 할 일 / 상태와 시간（data-clock, core.js 가 1초마다 바꾼다）· 모델 · 단추 */
  function jobLi(j, all) {
    const id = esc(j.id), drop = t("从列表里去掉");
    const act = live(j) ? '<button type="button" class="sf-btn" data-cancel="' + id + '">' + t("取消") + "</button>"
      : j.state === "error" ? '<button type="button" class="sf-btn" data-retry="' + id + '">' + t("再试一次") + "</button>"
      : j.state === "done" && j.kind === "lesson" && S.problem(j.key) ? '<button type="button" class="sf-btn" data-open="' + esc(j.key) + '">' + t("打开") + "</button>" : "";
    const x = live(j) ? "" : '<button type="button" class="sf-x" data-clear="' + id + '" aria-label="' + drop + '" title="' + drop + '">' + PR.icon("x", "sm") + "</button>";
    return '<li class="sf-job" data-state="' + j.state + '" data-kind="' + j.kind + '"><span class="sf-jd" aria-hidden="true"></span>' +
      '<span class="sf-jb"><span class="sf-jt">' + esc(jobText(j)) + '</span><span class="sf-js"' + (live(j) ? ' data-clock="' + id + '"' : "") + ">" + esc(S.jobStatus(j, all)) + "</span>" +
      (j.model ? '<span class="sf-jm">' + esc(PR.studyRecord.who(j)) + "</span>" : "") + (j.state === "error" && j.error ? '<span class="sf-je">' + esc(j.error) + "</span>" : "") + "</span>" +
      (j.kind === "lesson" && j.state !== "queued" ? '<button type="button" class="sf-btn" data-st-record="' + esc(j.key) + '">' + esc(t("制作记录")) + "</button>" : "") + act + x + "</li>";
  }
  /* 다시 그려도 누르던 단추에 초점을 둔다（같은 data- 값의 단추）. 그 단추가 사라졌으면 가까운 곳으로 */
  function keep(box, draw) {
    const a = document.activeElement, k = a && box.contains(a) && ["cancel", "retry", "clear", "open", "fold"].find((x) => a.dataset[x] !== undefined);
    draw();
    if (!k) return;
    const back = box.querySelector("[data-" + k + '="' + a.dataset[k] + '"]') || (!box.hidden && box.querySelector("button")) || $(".sf-title");
    back.focus({ preventScroll: true });
  }
  /* 하는 중·오류는 늘 보이고, 끝난 것（완료·취소）은 접어 두고 한꺼번에 지운다 */
  function jobs() {
    const all = (data().jobs || []).filter((j) => ["scan", "read", "lesson"].includes(j.kind));
    const rank = (j) => (j.state === "running" ? 0 : j.state === "queued" ? 1 : 2);
    const now = all.filter((j) => live(j) || j.state === "error").sort((a, b) => rank(a) - rank(b) || S.jobOrder(a) - S.jobOrder(b));
    const done = all.filter((j) => j.state === "done" || j.state === "cancelled").reverse();  // 최근 것부터
    const box = $(".sf-work"), n = now.filter(live).length, notes = [];
    if (now.some((j) => j.state === "queued")) notes.push(t("同时做 {n} 个，其余排队。", { n: PARALLEL }));
    if (now.some((j) => j.kind === "lesson" && live(j)) && !S.typical(all, "lesson")) notes.push(t("讲解要做几分钟，做好一步就先显示一步。可以先看别的题。"));
    keep(box, () => {
      box.hidden = !all.length;
      box.innerHTML = (n ? '<div class="sf-wh"><h3>' + t("进行中的工作") + '</h3><span class="sf-wn">' + n + "</span></div>" : "") +
        (notes.length ? '<p class="sf-note">' + esc(notes.join(" ")) + "</p>" : "") +
        (now.length ? '<ul class="sf-jobs">' + now.map((j) => jobLi(j, all)).join("") + "</ul>" : "") +
        (done.length ? '<div class="sf-done"><button type="button" class="sf-fold" data-fold aria-expanded="' + doneOpen + '">' + PR.icon("chevron", "sm") + "<span>" + t("已结束 {n} 项", { n: done.length }) + "</span></button>" +
          '<button type="button" class="sf-btn sf-clear" data-clear="all" title="' + t("清除已结束的工作") + '" aria-label="' + t("清除已结束的工作") + '">' + t("清除") + "</button></div>" +
          (doneOpen ? '<ul class="sf-jobs sf-donelist">' + done.map((j) => jobLi(j, all)).join("") + "</ul>" : "") : "");
    });
  }
  async function retry(id) {
    const j = (data().jobs || []).find((x) => x.id === id);
    if (!j) return;
    try {
      if (j.kind === "scan") await S.run("scan", { pages: [Number(j.key)], again: !!data().scanned[j.key] });
      else if (j.kind === "read") await S.run("read", { regions: S.places(j.ask), problem: j.ask.kind === "problem" ? j.key : "", hint: j.ask.hint });
      else await S.run("lesson", { problems: [j.key], again: !!(S.problem(j.key) || {}).lesson, request: j.request || "" });
      await S.clearJobs(id);  // 새 작업이 대신하니 실패한 줄은 뺀다
    } catch (err) { say(err.message, true); }
  }
  async function clear(which) {
    if (which === "all") doneOpen = false;
    try { await S.clearJobs(which === "all" ? "" : which); } catch (err) { say(err.message, true); }
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b && b.dataset;
    if (!b) return;
    if ("toolLibrary" in d) return PR.toolLibrary.open();
    if (d.unpick) return F.toggle(+d.unpick);
    if (d.picker !== undefined) { pickOpen = $("#sfPicker").hidden; picker(); if (pickOpen && PR.studyBook && !PR.studyBook.isOpen()) PR.studyBook.show(true); return; }
    if (d.cancel) return S.cancel(d.cancel);
    if (d.retry) return retry(d.retry);
    if (d.clear) return clear(d.clear);
    if (d.fold !== undefined && b.closest(".sf-work")) { doneOpen = !doneOpen; return keep($(".sf-work"), jobs); }
    if ("resume" in d) {
      const at = S.resume();
      if (at) S.go({ mode: "learn", problem: at.problem, scene: at.scene || "" });
      return;
    }
    if (d.open) return S.go({ mode: "learn", problem: d.open });
  });

  /* ---------- 이벤트 ---------- */
  F.painter("jobs", jobs);
  PR.on("study-data", () => { picker(); $(".sf-empty").hidden = data().problems.length > 0 || (data().hidden || []).length > 0; F.paint("jobs"); });
  PR.on("study-jobs", () => F.paint("jobs"));
  chips();
  bookOn(!PR.studyBook || PR.studyBook.isOpen());
})(window.PR);
