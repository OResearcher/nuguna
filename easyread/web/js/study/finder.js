/* 문제집 모드: 문제 찾기（#stFind）. 오른쪽 책 원본에서 문제가 있는 쪽을 골라 문제를 찾고, 작업을 보고, 찾은 문제를 훑어보고 고친다.
   배우기로 문제를 열면 다음 3문제의 설명을 미리 만들어 둔다（책 전체를 미리 하지 않는다）. */
(function (PR) {
  "use strict";
  const F = PR.studyFinder = {};
  const LIMIT = 5, NEXT = 3, SPAN = 12;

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
  F.prefetch = function (now) {
    const S = PR.study;
    if (!now || now.mode !== "learn" || !now.problem || !S.data) return null;
    const ids = F.nextLessons(S.data.problems || [], S.setting("order", "concept"), now.problem, S.jobFor, asked);
    if (!ids.length) return null;
    ids.forEach((id) => asked.add(id));
    return Promise.resolve(S.run("lesson", { problems: ids, ahead: true })).catch(() => ids.forEach((id) => asked.delete(id)));
  };
  PR.on("study-now", F.prefetch);

  /* 고른 쪽을 어떻게 찾을지. choice: true = 찾아 둔 결과 그대로, "alt" = 다시 찾기, false = 취소. reuse 는 그대로 쓰는 쪽 */
  F.planScan = function (picked, scanned, choice) {
    const old = picked.filter((n) => scanned[n]);
    if (old.length && choice === false) return { pages: [], again: false, reuse: [] };
    if (old.length && choice === "alt") return { pages: picked.slice(), again: true, reuse: [] };
    return { pages: picked.filter((n) => !scanned[n]), again: false, reuse: old };
  };

  /* 미리 보기 줄에 그릴 범위 [from, to). i = 지금 쪽의 자리. 지금 쪽이 앞 범위 안이면 그대로 둔다 */
  F.stripWindow = function (i, len, prev) {
    if (prev && i >= prev.from && i < prev.to && prev.to <= len) return prev;
    return { from: Math.max(0, i - SPAN), to: Math.min(len, i + SPAN + 1) };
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
  let picked = [], seen = 0, menu = "", editing = "", editVal = "", doneOpen = false, focused = false, flash = "", flashTimer = 0, win = null, follow = false;

  root.innerHTML = '<div class="sf">' +
    '<div class="sf-pick"><h2 class="sf-label">' + t("挑出有题的页") + '</h2><p class="sf-hint">' + t("在右边的原书里翻到有题的页，点“选这一页”。一次最多 {n} 页。", { n: LIMIT }) + "</p>" +
    '<div class="sf-row"><div class="sf-chips" aria-label="' + t("选好的页") + '"></div><button type="button" class="sf-go" disabled>' + t("找题") + '</button></div><p class="sa-scan" hidden></p>' +
    '<button type="button" class="sf-btn sf-openbook" hidden>' + t("打开原书") + "</button>" +
    '<p class="sf-msg" id="sfMsg" role="status" aria-live="polite"></p></div>' +
    '<div class="sf-strip" aria-label="' + t("书页") + '"></div><ul class="sf-jobs" aria-label="' + t("进行中的工作") + '"></ul>' +
    '<div class="sf-empty" hidden><b>' + t("选好要学的页，找出里面的题") + "</b><p>" + t("在右边的原书里选几页有题的页，再点“找题”。先找几页就够了，不用整本书。") + "</p><ol><li>" + t("过一遍：只看题和答案") + "</li><li>" + t("学懂：弄懂每一步和理由") + "</li><li>" + t("回想：遮住讲解，自己写出来") + "</li></ol></div>" +
    '<div class="sf-head" hidden><h2>' + t("题目") + '</h2><div class="sf-seg" role="group" aria-label="' + t("排列顺序") + '"><button type="button" data-order="concept">' + t("按概念") + '</button><button type="button" data-order="book">' + t("按书的顺序") + "</button></div></div>" +
    '<div class="sf-list"></div><section class="sa-hist" aria-labelledby="saHist" hidden></section></div>';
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
    if (dirty.delete("strip")) strip();
    if (dirty.delete("list")) list();
    if (dirty.delete("jobs")) jobs();
    if (dirty.delete("hist")) hist();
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
  /* 책 원본의 "이 쪽 고르기"와 고른 쪽 칩의 ×가 부른다 */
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
    mark("strip");
    PR.emit("study-picked", picked.slice());
  }
  function scanBy() {
    const ai = PR.studyEngine && PR.studyEngine.summary ? PR.studyEngine.summary("scan") : "", el = $(".sa-scan");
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
  /* 책 원본을 닫아 두면 고를 곳이 없으니 여는 단추를 보인다 */
  const bookOn = (on) => { $(".sf-openbook").hidden = on; };
  $(".sf-openbook").addEventListener("click", () => PR.studyBook && PR.studyBook.show(true));
  PR.on("study-book", bookOn);

  /* ---------- 쪽 미리 보기 줄 ---------- */
  function cell(p, job, sc, cur, sel) {
    const text = job ? t("第 {n} 页，正在找题", { n: p.n }) : sc ? t("第 {n} 页，{c} 道题", { n: p.n, c: sc.count }) : t("第 {n} 页", { n: p.n });
    return '<div class="sf-t" data-n="' + p.n + '" data-s="' + (job ? "busy" : sc ? "done" : "idle") + '"' + (sel ? " data-picked" : "") + '><button type="button" class="sf-thumb" data-n="' + p.n + '"' + (cur ? ' aria-current="true"' : "") + ' aria-label="' + esc(text) + '" title="' + esc(text) + '">' +
      '<img loading="lazy" alt="" src="/p/' + encodeURIComponent(S.pid) + "/" + p.img + '?w=240"><span class="sf-tn">' + p.n + "</span>" +
      (sc && !job ? '<span class="sf-tc">' + sc.count + "</span>" : "") + '<span class="sf-tk" aria-hidden="true">' + PR.icon("check", "sm") + "</span>" + (job ? '<span class="sf-tb"><i></i></span>' : "") + "</button>" +
      (job ? '<button type="button" class="sf-tx" data-cancel="' + esc(job.id) + '" aria-label="' + t("取消") + '" title="' + t("取消") + '">' + PR.icon("x", "sm") + "</button>" : "") + "</div>";
  }
  /* 지금 쪽 둘레만 두고, 서명이 바뀐 칸만 다시 만든다 */
  function strip() {
    const d = data(), box = $(".sf-strip"), now = seen || S.now.page;  // 책을 손으로 넘겨 본 쪽이 있으면 그 쪽
    win = F.stripWindow(Math.max(0, d.pages.findIndex((p) => p.n === now)), d.pages.length, win);
    const have = new Map([...box.children].map((el) => [+el.dataset.n, el]));
    const make = document.createElement("template");
    let at = box.firstElementChild;
    d.pages.slice(win.from, win.to).forEach((p) => {
      const sc = d.scanned[p.n], job = S.jobFor("scan", p.n), cur = p.n === now, sel = picked.includes(p.n);
      const sig = JSON.stringify([p.n, p.img, sc ? sc.count : null, job ? job.id : "", sel, cur]);
      const old = have.get(p.n);
      have.delete(p.n);
      let el = old, focus = "";
      if (!old || old.dataset.sig !== sig) {
        make.innerHTML = cell(p, job, sc, cur, sel);
        el = make.content.firstElementChild;
        el.dataset.sig = sig;
        if (old) {
          if (old.contains(document.activeElement)) focus = document.activeElement.className;
          if (at === old) at = el;
          old.replaceWith(el);
        }
      }
      if (el === at) at = at.nextElementSibling; else box.insertBefore(el, at);
      const back = focus && el.querySelector("." + focus);
      if (back) back.focus({ preventScroll: true });
    });
    have.forEach((el) => el.remove());
    const cur = follow && $('.sf-thumb[aria-current="true"]');
    if (!cur) return;
    follow = false;
    /* 가로로만 옮긴다: 아래 목록을 보는 중에 화면이 위로 끌려가지 않게 */
    const b = box.getBoundingClientRect(), r = cur.getBoundingClientRect();
    box.scrollTo({ left: box.scrollLeft + r.left - b.left - (box.clientWidth - r.width) / 2, behavior: smooth() });
  }
  function onPage(n) {
    seen = n;
    follow = true;
    mark("strip");
  }

  /* ---------- 작업 ---------- */
  function jobText(j) {
    if (j.kind === "scan") return t("在第 {n} 页找题", { n: j.key });
    if (j.kind === "lesson") { const p = S.problem(j.key); return p ? t("为第 {page} 页 {no} 题做讲解", { page: p.page, no: p.no }) : t("做讲解"); }
    return t("回答你的疑问");
  }
  const STATE = { queued: () => t("排队中"), running: () => t("进行中"), done: () => t("完成"), cancelled: () => t("已取消"), error: () => t("出错了") };
  function jobLi(j) {
    const live = j.state === "queued" || j.state === "running";
    return '<li class="sf-job" data-state="' + j.state + '"><span class="sf-jt">' + esc(jobText(j)) + '</span><span class="sf-js">' + esc(STATE[j.state] ? STATE[j.state]() : j.state) + (j.model ? " · " + esc(j.model) : "") + "</span>" +
      (j.state === "error" ? '<span class="sf-je">' + esc(j.error || "") + "</span>" : "") +
      (live ? '<button type="button" class="sf-btn" data-cancel="' + esc(j.id) + '">' + t("取消") + "</button>" : j.state === "error" ? '<button type="button" class="sf-btn" data-retry="' + esc(j.id) + '">' + t("再试一次") + "</button>" : "") + "</li>";
  }
  function jobs() {
    const all = data().jobs || [], shown = all.filter((j) => j.state !== "done" && j.state !== "cancelled"), rest = all.filter((j) => j.state === "done" || j.state === "cancelled");
    $(".sf-jobs").innerHTML = shown.map(jobLi).join("") + (rest.length ? '<li class="sf-fold"><details' + (doneOpen ? " open" : "") + "><summary>" + t("已结束 {n} 项", { n: rest.length }) + '</summary><ul class="sf-jobs">' + rest.map(jobLi).join("") + "</ul></details></li>" : "");
  }
  async function retry(id) {
    const j = (data().jobs || []).find((x) => x.id === id);
    if (!j) return;
    try {
      if (j.kind === "scan") await S.run("scan", { pages: [Number(j.key)], again: !!data().scanned[j.key] });
      else if (j.kind === "lesson") await S.run("lesson", { problems: [j.key], again: !!(S.problem(j.key) || {}).lesson });
      else await S.run("why", { id: j.key });
    } catch (err) { say(err.message, true); }
  }

  /* ---------- 문제 목록 ---------- */
  const circled = "①②③④⑤⑥⑦⑧⑨⑩";
  const oneLine = (s) => { let x = String(s || "").split("\n")[0].slice(0, 160); if ((x.match(/\$/g) || []).length % 2) x = x.slice(0, x.lastIndexOf("$")); return x; };
  /* "질문 N" 표. 누르면 그 문제의 질문 창까지 연다 */
  function asked_(id) {
    const n = PR.studyAsk ? PR.studyAsk.badge(data().state, id) : 0;
    return n ? '<button type="button" class="sa-count" data-ask="' + esc(id) + '">' + esc(t("提问 {n}", { n })) + "</button>" : "";
  }
  function openAsk(id, from) {
    S.go({ mode: "learn", problem: id });
    PR.studyAsk.open({ problem: id, from });
  }
  /* ---------- 내 질문 기록 ---------- */
  const HIST = 20;
  let histShown = HIST, histSig = "";
  function hist() {
    if (!PR.studyAsk) return;
    const d = data(), all = PR.studyAsk.history(d.state, d.answers, d.problems), box = $(".sa-hist");
    const rows = all.slice(0, histShown).map((q) => {
      const st = q.answer ? null : PR.studyAsk.status(d.jobs, q.id);
      const a = q.answer ? oneLine(q.answer.text) : st.wait ? t("正在写回答…") : st.error || t("重新获取");
      return [q.problem, q.of.page, q.of.no, oneLine(q.text), a, q.at, !q.answer, q.id];
    });
    const sig = JSON.stringify([rows, all.length]);
    box.hidden = !all.length;
    if (sig === histSig) return;
    histSig = sig;
    const had = box.contains(document.activeElement) && document.activeElement.dataset.q;
    box.innerHTML = '<h2 id="saHist">' + esc(t("我的提问记录")) + "</h2>" + rows.map(([id, page, no, q, a, at, none, wid]) => {
      const day = new Date(at);
      return '<button type="button" class="sa-row-h" data-ask="' + esc(id) + '" data-q="' + esc(wid) + '"><span class="sa-hof">' + esc(t("第 {page} 页 {no} 题", { page, no })) + '</span><span class="sa-hq">' + S.rich(q) + '</span><span class="sa-ha' + (none ? " none" : "") + '">' + (none ? esc(a) : S.rich(a)) + '</span><span class="sa-hat">' + esc(isNaN(day) ? "" : day.toLocaleDateString(undefined, { month: "numeric", day: "numeric" })) + "</span></button>";
    }).join("") + (all.length > rows.length ? '<button type="button" class="sf-btn" data-hist-more>' + esc(t("显示更多")) + "</button>" : "");
    const back = had && box.querySelector('[data-q="' + had + '"]');
    if (back) back.focus({ preventScroll: true });
  }

  function row(p) {
    const a = p.answer || {}, marks = (data().state.marks || {})[p.id] || [], last = marks.length ? marks[marks.length - 1].mark : "";
    const les = p.lesson ? ["has", t("有讲解")] : S.jobFor("lesson", p.id) ? ["busy", t("生成中")] : ["none", t("没有讲解")];
    const ans = a.from ? '<span class="sf-ans" title="' + esc({ book: t("书上的答案"), user: t("你填的答案"), ai: t("AI 解出的答案，需要确认") }[a.from] || "") + '">' + (a.no ? '<i>' + (circled[a.no - 1] || a.no) + "</i> " : "") + S.rich(oneLine(a.text)) + "</span>" : '<span class="sf-ans none">' + t("答案不明") + "</span>";
    const open = menu === p.id;
    const page = t("第 {n} 页", { n: p.page }), jump = esc(t("在原书里看第 {n} 页", { n: p.page }));
    return '<div class="sf-prob' + (flash === p.id ? " sf-flash" : "") + '" data-id="' + esc(p.id) + '"><button type="button" class="sf-main" data-open="' + esc(p.id) + '"><span class="sf-no"><b>' + t("{no} 题", { no: esc(p.no) }) + "</b></span>" +
      '<span class="sf-q">' + S.rich(oneLine(p.text)) + '</span><span class="sf-kind">' + esc((KIND[p.kind] || (() => ""))()) + "</span>" + ans + '<span class="sf-les" data-s="' + les[0] + '">' + les[1] + "</span>" +
      '<span class="sf-mark" data-m="' + last + '"' + (last ? ' aria-label="' + t("最近一次：{m}", { m: MARK[last] }) + '"' : "") + ">" + (MARK[last] || "") + "</span></button>" +
      asked_(p.id) +
      '<button type="button" class="sf-page" data-page="' + p.page + '" aria-label="' + jump + '" title="' + jump + '">' + page + "</button>" +
      '<button type="button" class="sf-more" data-more="' + esc(p.id) + '" aria-haspopup="true" aria-expanded="' + open + '" aria-label="' + t("这道题的选项") + '">…</button>' +
      (open ? '<div class="sf-menu" role="menu"><button type="button" role="menuitem" data-edit="' + esc(p.id) + '">' + (a.from ? t("修改答案") : t("填写答案")) + '</button><button type="button" role="menuitem" data-lesson="' + esc(p.id) + '"' + (S.jobFor("lesson", p.id) ? " disabled" : "") + ">" + (p.lesson ? t("重新生成讲解") : t("生成讲解")) + '</button><button type="button" role="menuitem" data-hide="' + esc(p.id) + '">' + t("隐藏这道题") + "</button></div>" : "") +
      (editing === p.id ? '<form class="sf-edit" data-form="' + esc(p.id) + '"><label for="sfAns">' + t("答案（选项编号或答案文字）") + '</label><input id="sfAns" class="sf-input" autocomplete="off" value="' + esc(editVal) + '"><button type="submit" class="sf-btn">' + t("保存") + '</button><button type="button" class="sf-btn" data-cancel-edit>' + t("取消") + "</button></form>" : "") + "</div>";
  }
  function list() {
    const d = data(), how = S.setting("order", "concept"), items = PR.studySchedule.order(d.problems, how);
    $(".sf-empty").hidden = items.length > 0; $(".sf-head").hidden = !items.length;
    root.querySelectorAll("[data-order]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.order === how)));
    let prev = null;
    const active = document.activeElement, box = $(".sf-list");
    const was = active && active.id === "sfAns", pos = was ? active.selectionStart : 0;
    const key = active && box.contains(active) && ["open", "page", "more", "ask"].find((k) => active.dataset[k] !== undefined);
    const keep = key ? "[data-" + key + '="' + active.dataset[key] + '"]' : "", id = keep && active.closest(".sf-prob").dataset.id;
    box.innerHTML = items.map((p) => {
      const g = how === "book" ? p.page : p.topic || "";
      const head = g !== prev ? '<h3 class="sf-topic">' + esc(how === "book" ? t("第 {n} 页", { n: g }) : g || t("其他")) + "</h3>" : "";
      prev = g;
      return head + row(p);
    }).join("");
    const back = keep && $('.sf-prob[data-id="' + id + '"] ' + keep);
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
    if (d.n) return S.go({ page: +d.n });
    if (d.cancel) return S.cancel(d.cancel);
    if (d.retry) return retry(d.retry);
    if (d.order) return S.set({ order: d.order });
    if (d.ask) return openAsk(d.ask, b);
    if (d.histMore !== undefined) { const at = histShown; histShown += HIST; hist(); const next = root.querySelectorAll(".sa-row-h")[at]; return next && next.focus(); }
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
  root.addEventListener("toggle", (e) => { if (e.target.matches && e.target.matches(".sf-fold details")) doneOpen = e.target.open; }, true);
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !(menu || editing)) return;
    e.stopPropagation();
    const id = menu || editing; menu = ""; editing = ""; drawList();
    const el = $('[data-more="' + id + '"]'); if (el) el.focus();
  });
  document.addEventListener("pointerdown", (e) => { if (menu && !e.target.closest(".sf-prob")) { menu = ""; drawList(); } });

  /* ---------- 이벤트 ---------- */
  PR.on("study-data", () => {
    mark("list", "jobs", "hist");
    onPage(seen || S.now.page);
  });
  PR.on("study-jobs", () => mark("strip", "jobs", "list", "hist"));
  PR.on("study-now", (now) => { if (now.page) onPage(now.page); });
  PR.on("study-book-page", (n) => { if (S.now.mode === "find" && n) onPage(n); });  // 책을 손으로 넘기면 미리 보기 줄도 따라간다
  chips();
  bookOn(!PR.studyBook || PR.studyBook.isOpen());
})(window.PR);
