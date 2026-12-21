/* 문제집 모드: 문제 찾기（#stFind）. 도크의 PDF 창에서 문제가 있는 쪽을 골라 문제를 찾고, 작업을 보고, 찾은 문제를 훑어보고 고친다.
   배우기로 문제를 열면 다음 3문제의 설명을 미리 만들어 둔다（책 전체를 미리 하지 않는다）. */
(function (PR) {
  "use strict";
  const F = PR.studyFinder = {};
  const LIMIT = 5, NEXT = 3, PARALLEL = 2;  // PARALLEL: study/jobs.py 의 일꾼 수

  /* 고른 쪽에 n 을 넣거나 뺀다. 한 번에 limit 쪽까지: 넘치면 그대로 두고 error:"count" */
  F.togglePick = function (pages, n, limit) {
    const max = limit || LIMIT, now = pages || [], rest = now.filter((x) => x !== n);
    if (rest.length < now.length) return { pages: rest };
    if (now.length >= max) return { pages: now.slice(), error: "count" };
    return { pages: [...now, n].sort((x, y) => x - y) };
  };

  /* 순서상 지금 문제 다음 3문제 중 설명도 작업도 없고, 아직 요청하지 않은 것 */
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
    const ids = F.nextLessons(S.data.problems || [], S.setting("order", "concept"), now.problem, S.jobFor, asked);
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
  const KIND = { calc: () => t("计算"), think: () => t("思考"), memory: () => t("记忆") };
  const MARK = { o: "O", tri: "△", x: "X" };
  let picked = [], menu = "", editing = "", editVal = "", doneOpen = false, focused = false, flash = "", flashTimer = 0;

  root.innerHTML = '<div class="sf">' +
    '<div class="sf-pick"><h2 class="sf-title" tabindex="-1">' + t("找题") + '</h2><p class="sf-hint">' + t("在右边的原书里翻到有题的页，点“选这一页”。一次最多 {n} 页。", { n: LIMIT }) + "</p>" +
    '<div class="sf-row"><div class="sf-chips" aria-label="' + t("选好的页") + '"></div><button type="button" class="sf-go st-btn" disabled>' + t("找题") + '</button></div><p class="sf-scan" hidden></p>' +
    '<button type="button" class="sf-btn sf-openbook" hidden>' + t("打开原书") + "</button>" +
    '<p class="sf-msg" id="sfMsg" role="status" aria-live="polite"></p></div>' +
    '<section class="sf-work" aria-label="' + t("进行中的工作") + '" hidden></section>' +
    '<div class="sf-empty" hidden><b>' + t("选好要学的页，找出里面的题") + "</b><p>" + t("在右边的原书里选几页有题的页，再点“找题”。先找几页就够了，不用整本书。") + "</p><ol><li>" + t("过一遍：只看题和答案") + "</li><li>" + t("学懂：弄懂每一步和理由") + "</li><li>" + t("回想：遮住讲解，自己写出来") + "</li></ol></div>" +
    '<div class="sf-head" hidden><h2>' + t("题目") + '</h2><span class="sf-count"></span><div class="sf-seg" role="group" aria-label="' + t("排列顺序") + '"><button type="button" data-order="concept">' + t("按概念") + '</button><button type="button" data-order="book">' + t("按书的顺序") + "</button></div></div>" +
    '<div class="sf-list"></div></div>';
  const $ = (s) => root.querySelector(s);
  const msg = $("#sfMsg"), go = $(".sf-go");
  const data = () => S.data || { pages: [], problems: [], scanned: {}, jobs: [], state: {} };
  const say = (text, bad) => { msg.textContent = text || ""; msg.classList.toggle("bad", !!bad); };
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

  /* ---------- 그리기: 한 프레임에 한 번 ---------- */
  const dirty = new Set();
  let frame = 0;
  function flush() {
    frame = 0;
    if (dirty.delete("list")) list();
    if (dirty.delete("jobs")) jobs();
  }
  function mark(...parts) {
    parts.forEach((p) => dirty.add(p));
    if (typeof requestAnimationFrame !== "function") return flush();
    if (!frame) frame = requestAnimationFrame(flush);
  }
  /* 사람이 누른 직후 초점을 옮겨야 할 때는 바로 그린다 */
  const drawList = () => { dirty.add("list"); flush(); };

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
    PR.emit("study-picked", picked.slice());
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
  /* 그대로 쓰는 쪽의 첫 문제로 목록을 옮기고 잠깐 강조한다 */
  function showReused(pages) {
    const first = PR.studySchedule.order(data().problems, S.setting("order", "concept")).find((p) => pages.includes(p.page));
    if (!first) return;
    clearTimeout(flashTimer);
    flash = first.id; drawList();
    const el = $('.sf-prob[data-id="' + first.id + '"]'), box = root.getBoundingClientRect(), r = el.getBoundingClientRect();
    root.scrollTo({ top: root.scrollTop + r.top - box.top - (root.clientHeight - r.height) / 2, behavior: smooth() });
    flashTimer = setTimeout(() => { flash = ""; const on = $(".sf-flash"); if (on) on.classList.remove("sf-flash"); }, 1200);
  }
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
    if (j.kind === "scan") return t("在第 {n} 页找题", { n: j.key });
    if (j.kind === "render") {
      const q = S.problem(String(j.key).split("/")[0]);
      return q ? t("为第 {page} 页 {no} 题做图示", { page: q.page, no: q.no }) : t("做图示");
    }
    const p = S.problem(j.key);
    if (j.kind === "look") return p ? t("检查第 {page} 页 {no} 题的图", { page: p.page, no: p.no }) : t("检查图");
    return p ? t("为第 {page} 页 {no} 题做讲解", { page: p.page, no: p.no }) : t("做讲解");
  }
  /* 한 줄: 점（상태）· 할 일 / 상태와 시간（data-clock, core.js 가 1초마다 바꾼다）· 모델 · 단추 */
  function jobLi(j, all) {
    const id = esc(j.id), drop = t("从列表里去掉");
    const act = live(j) ? '<button type="button" class="sf-btn" data-cancel="' + id + '">' + t("取消") + "</button>"
      : j.state === "error" ? '<button type="button" class="sf-btn" data-retry="' + id + '">' + t("再试一次") + "</button>"
      : j.state === "done" && j.kind !== "scan" && S.problem(String(j.key).split("/")[0]) ? '<button type="button" class="sf-btn" data-open="' + esc(String(j.key).split("/")[0]) + '">' + t("打开") + "</button>" : "";
    const x = live(j) ? "" : '<button type="button" class="sf-x" data-clear="' + id + '" aria-label="' + drop + '" title="' + drop + '">' + PR.icon("x", "sm") + "</button>";
    return '<li class="sf-job" data-state="' + j.state + '" data-kind="' + j.kind + '"><span class="sf-jd" aria-hidden="true"></span>' +
      '<span class="sf-jb"><span class="sf-jt">' + esc(jobText(j)) + '</span><span class="sf-js"' + (live(j) ? ' data-clock="' + id + '"' : "") + ">" + esc(S.jobStatus(j, all)) + "</span>" +
      (j.model ? '<span class="sf-jm">' + esc(j.model) + "</span>" : "") + (j.state === "error" && j.error ? '<span class="sf-je">' + esc(j.error) + "</span>" : "") + "</span>" +
      act + x + "</li>";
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
    const all = (data().jobs || []).filter((j) => ["scan", "lesson", "look", "render"].includes(j.kind));
    const rank = (j) => (j.state === "running" ? 0 : j.state === "queued" ? 1 : 2);
    const now = all.filter((j) => live(j) || j.state === "error").sort((a, b) => rank(a) - rank(b) || S.jobOrder(a) - S.jobOrder(b));
    const done = all.filter((j) => j.state === "done" || j.state === "cancelled").reverse();  // 최근 것부터
    const box = $(".sf-work"), n = now.filter(live).length, notes = [];
    if (now.some((j) => j.state === "queued")) notes.push(t("同时做 {n} 个，其余排队。", { n: PARALLEL }));
    if (now.some((j) => j.kind === "lesson" && live(j)) && !S.typical(all, "lesson")) notes.push(t("几分钟后文字先出现，图随后一张张补上。可以先看别的题。"));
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
      else if (j.kind === "render") {
        const at = String(j.key).indexOf("/");
        await S.api("render", { problem: j.key.slice(0, at), scene: j.key.slice(at + 1) });
        await S.load();
      }
      else if (j.kind === "look") await S.relesson(j.key);  // 그림은 이미 있다. 다시 찍어 보낼지는 fig-check.js 가 정한다
      else await S.run("lesson", { problems: [j.key], again: !!(S.problem(j.key) || {}).lesson });
      await S.clearJobs(id);  // 새 작업이 대신하니 실패한 줄은 뺀다
    } catch (err) { say(err.message, true); }
  }
  async function clear(which) {
    if (which === "all") doneOpen = false;
    try { await S.clearJobs(which === "all" ? "" : which); } catch (err) { say(err.message, true); }
  }

  /* ---------- 문제 목록 ---------- */
  const circled = "①②③④⑤⑥⑦⑧⑨⑩";
  /* 목록에 보일 글: 줄바꿈은 띄어쓰기로, 220자까지, 큰 수식（$$）은 줄 안 수식으로. $ 짝이 안 맞게 잘렸으면 그 앞에서 자른다 */
  const brief = (s) => { let x = String(s || "").replace(/\$\$/g, "$").replace(/\s*\n\s*/g, " ").slice(0, 220); if ((x.match(/\$/g) || []).length % 2) x = x.slice(0, x.lastIndexOf("$")); return x; };
  /* 한 줄: 쪽（PDF로 가는 단추）| 번호·종류·최근 채점 / 문제 글（두 줄）/ 답 | 설명 상태（없으면 만들기 단추）· … */
  function row(p) {
    const a = p.answer || {}, marks = (data().state.marks || {})[p.id] || [], last = marks.length ? marks[marks.length - 1].mark : "";
    const job = S.jobFor("lesson", p.id), id = esc(p.id), open = menu === p.id;
    const les = p.lesson ? '<span class="sf-les" data-s="has">' + PR.icon("check", "sm") + "<span>" + t("有讲解") + "</span></span>"
      : job ? '<span class="sf-les" data-s="busy"><span>' + (job.state === "queued" ? t("排队中") : t("生成中")) + "</span></span>"
      : '<button type="button" class="sf-btn sf-make" data-lesson="' + id + '">' + t("生成讲解") + "</button>";
    const from = { book: t("书上的答案"), user: t("你填的答案"), ai: t("AI 解出的答案，需要确认") }[a.from] || "";
    const ans = a.from ? '<span class="sf-ans" data-from="' + esc(a.from) + '" title="' + esc(from) + '"><span class="sf-al">' + (a.from === "ai" ? t("AI 的答案") : t("答案")) + "</span>" + (a.no ? "<i>" + (circled[a.no - 1] || a.no) + "</i>" : "") + '<span class="sf-at">' + S.rich(brief(a.text)) + "</span></span>"
      : '<span class="sf-ans none">' + t("答案不明") + "</span>";
    const jump = esc(t("在原书里看第 {n} 页", { n: p.page }));
    return '<div class="sf-prob' + (flash === p.id ? " sf-flash" : "") + '" data-id="' + id + '">' +
      '<button type="button" class="sf-page" data-page="' + p.page + '" aria-label="' + jump + '" title="' + jump + '">' + t("{n}页", { n: p.page }) + "</button>" +
      '<button type="button" class="sf-main" data-open="' + id + '"><span class="sf-top"><b class="sf-no">' + t("{no} 题", { no: esc(p.no) }) + "</b>" +
      (KIND[p.kind] ? '<span class="sf-kind">' + esc(KIND[p.kind]()) + "</span>" : "") +
      (last ? '<span class="sf-mark" data-m="' + last + '" aria-label="' + t("最近一次：{m}", { m: MARK[last] }) + '">' + MARK[last] + "</span>" : "") + "</span>" +
      '<span class="sf-q">' + S.rich(brief(p.text)) + "</span>" + ans + "</button>" +
      '<div class="sf-side">' + les + '<button type="button" class="sf-more" data-more="' + id + '" aria-haspopup="true" aria-expanded="' + open + '" aria-label="' + t("这道题的选项") + '" title="' + t("这道题的选项") + '">' + PR.icon("more") + "</button></div>" +
      (open ? '<div class="sf-menu" role="menu"><button type="button" role="menuitem" data-edit="' + id + '">' + (a.from ? t("修改答案") : t("填写答案")) + '</button><button type="button" role="menuitem" data-lesson="' + id + '"' + (job ? " disabled" : "") + ">" + (p.lesson ? t("重新生成讲解") : t("生成讲解")) + '</button><button type="button" role="menuitem" data-hide="' + id + '">' + t("隐藏这道题") + "</button></div>" : "") +
      (editing === p.id ? '<form class="sf-edit" data-form="' + id + '"><label for="sfAns">' + t("答案（选项编号或答案文字）") + '</label><input id="sfAns" class="sf-input" autocomplete="off" value="' + esc(editVal) + '"><button type="submit" class="sf-btn">' + t("保存") + '</button><button type="button" class="sf-btn" data-cancel-edit>' + t("取消") + "</button></form>" : "") + "</div>";
  }
  function list() {
    const d = data(), how = S.setting("order", "concept"), items = PR.studySchedule.order(d.problems, how);
    $(".sf-empty").hidden = items.length > 0; $(".sf-head").hidden = !items.length;
    $(".sf-count").textContent = items.length ? t("有讲解 {n} / {m}", { n: items.filter((p) => p.lesson).length, m: items.length }) : "";
    root.querySelectorAll("[data-order]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.order === how)));
    const group = (p) => (how === "book" ? p.page : p.topic || ""), count = new Map();
    items.forEach((p) => count.set(group(p), (count.get(group(p)) || 0) + 1));
    let prev = null;
    const active = document.activeElement, box = $(".sf-list");
    const was = active && active.id === "sfAns", pos = was ? active.selectionStart : 0;
    const key = active && box.contains(active) && ["open", "page", "more", "lesson"].find((k) => active.dataset[k] !== undefined);
    const keep = key ? "[data-" + key + '="' + active.dataset[key] + '"]' : "", id = keep && active.closest(".sf-prob").dataset.id;
    box.innerHTML = items.map((p) => {
      const g = group(p), n = count.get(g);
      const head = g !== prev ? '<h3 class="sf-topic"><span>' + esc(how === "book" ? t("第 {n} 页", { n: g }) : g || t("其他")) + "</span>" + (n > 1 ? '<span class="sf-tn">' + t("{n} 道题", { n }) + "</span>" : "") + "</h3>" : "";
      prev = g;
      return head + row(p);
    }).join("");
    const back = keep && ($('.sf-prob[data-id="' + id + '"] ' + keep) || $('.sf-prob[data-id="' + id + '"] [data-more]'));
    if (back) back.focus({ preventScroll: true });
    const el = editing && $("#sfAns");
    if (el && (was || !focused)) { el.focus(); if (was) el.setSelectionRange(pos, pos); focused = true; }
  }
  async function fix(id, set) {
    try { S.op({ op: "fix", problem: id, set }); await S.flush(); await S.load(); } catch (err) { say(err.message, true); }
  }

  async function makeLesson(id) {
    const again = !!(S.problem(id) || {}).lesson;
    if (again && PR.confirm && !(await PR.confirm({ title: t("重新生成讲解？"), body: t("新讲解出来之前，仍然可以看现在的讲解。重新生成会用掉模型用量。"), ok: t("重新生成") }))) return;
    try { await S.run("lesson", again ? { problems: [id], again: true } : { problems: [id] }); } catch (err) { say(err.message, true); }
  }

  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) { if (menu) { menu = ""; drawList(); } return; }
    const d = b.dataset;
    if (d.unpick) return F.toggle(+d.unpick);
    if (d.cancel) return S.cancel(d.cancel);
    if (d.retry) return retry(d.retry);
    if (d.clear) return clear(d.clear);
    if (d.fold !== undefined) { doneOpen = !doneOpen; return keep($(".sf-work"), jobs); }
    if (d.order) return S.set({ order: d.order });
    if (d.open) return S.go({ mode: "learn", problem: d.open });
    if (d.page) return S.go({ page: +d.page });
    if (d.lesson) { menu = ""; drawList(); const el = $('[data-more="' + d.lesson + '"]'); if (el) el.focus(); return makeLesson(d.lesson); }
    if (d.more) { menu = menu === d.more ? "" : d.more; drawList(); const el = $('[data-more="' + d.more + '"]'); return el && el.focus(); }
    if (d.edit) { editing = d.edit; menu = ""; focused = false; const p = S.problem(d.edit); editVal = p && p.answer && p.answer.from ? p.answer.no ? String(p.answer.no) : p.answer.text : ""; return drawList(); }
    if (d.hide) {
      menu = ""; drawList();
      if (!PR.confirm || await PR.confirm({ title: t("隐藏这道题？"), body: t("隐藏后，这道题不会再出现在列表里。"), ok: t("隐藏") })) fix(d.hide, { hidden: true });
      return;
    }
    if (d.cancelEdit !== undefined) { const id = editing; editing = ""; drawList(); const el = $('[data-more="' + id + '"]'); if (el) el.focus(); }
  });
  root.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-form]");
    if (!f) return;
    e.preventDefault();
    const id = f.dataset.form, p = S.problem(id), v = f.querySelector("input").value.trim();
    editing = ""; if (!v) return drawList();
    fix(id, { answer: F.parseAnswer(v, p && p.choices) });
  });
  root.addEventListener("input", (e) => { if (e.target.id === "sfAns") editVal = e.target.value; });
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !(menu || editing)) return;
    e.stopPropagation();
    const id = menu || editing; menu = ""; editing = ""; drawList();
    const el = $('[data-more="' + id + '"]'); if (el) el.focus();
  });
  document.addEventListener("pointerdown", (e) => { if (menu && !e.target.closest(".sf-prob")) { menu = ""; drawList(); } });

  /* ---------- 이벤트 ---------- */
  PR.on("study-data", () => mark("list", "jobs"));
  PR.on("study-jobs", () => mark("jobs", "list"));
  chips();
  bookOn(!PR.studyBook || PR.studyBook.isOpen());
})(window.PR);
