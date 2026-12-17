/* 문제집 모드: 문제 찾기（#stFind）. 오른쪽 책 원본에서 문제가 있는 쪽을 골라 문제를 찾고, 작업을 보고, 찾은 문제를 훑어보고 고친다.
   배우기로 문제를 열면 다음 3문제의 설명을 미리 만들어 둔다（책 전체를 미리 하지 않는다）. */
(function (PR) {
  "use strict";
  const F = PR.studyFinder = {};
  const LIMIT = 5, NEXT = 3;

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
    return Promise.resolve(S.run("lesson", { problems: ids })).catch(() => ids.forEach((id) => asked.delete(id)));
  };
  PR.on("study-now", F.prefetch);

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
  let picked = [], seen = 0, menu = "", editing = "", editVal = "", doneOpen = false, focused = false;

  root.innerHTML = '<div class="sf">' +
    '<div class="sf-pick"><h2 class="sf-label">' + t("挑出有题的页") + '</h2><p class="sf-hint">' + t("在右边的原书里翻到有题的页，点“选这一页”。一次最多 {n} 页。", { n: LIMIT }) + "</p>" +
    '<div class="sf-row"><div class="sf-chips" aria-label="' + t("选好的页") + '"></div><button type="button" class="sf-go" disabled>' + t("找题") + "</button></div>" +
    '<button type="button" class="sf-btn sf-openbook" hidden>' + t("打开原书") + "</button>" +
    '<p class="sf-msg" id="sfMsg" role="status" aria-live="polite"></p></div>' +
    '<div class="sf-strip" aria-label="' + t("书页") + '"></div><ul class="sf-jobs" aria-label="' + t("进行中的工作") + '"></ul>' +
    '<div class="sf-empty" hidden><b>' + t("选好要学的页，找出里面的题") + "</b><p>" + t("在右边的原书里选几页有题的页，再点“找题”。先找几页就够了，不用整本书。") + "</p><ol><li>" + t("过一遍：只看题和答案") + "</li><li>" + t("学懂：弄懂每一步和理由") + "</li><li>" + t("回想：遮住讲解，自己写出来") + "</li></ol></div>" +
    '<div class="sf-head" hidden><h2>' + t("题目") + '</h2><div class="sf-seg" role="group" aria-label="' + t("排列顺序") + '"><button type="button" data-order="concept">' + t("按概念") + '</button><button type="button" data-order="book">' + t("按书的顺序") + "</button></div></div>" +
    '<div class="sf-list"></div></div>';
  const $ = (s) => root.querySelector(s);
  const msg = $("#sfMsg"), go = $(".sf-go");
  const data = () => S.data || { pages: [], problems: [], scanned: {}, jobs: [], state: {} };
  const say = (text, bad) => { msg.textContent = text || ""; msg.classList.toggle("bad", !!bad); };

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
    root.querySelectorAll(".sf-t").forEach((el) => el.toggleAttribute("data-picked", picked.includes(+el.dataset.n)));
    PR.emit("study-picked", picked.slice());
  }
  go.addEventListener("click", async () => {
    const pages = picked.slice(), again = pages.filter((n) => data().scanned[n]);
    if (!pages.length) return;
    if (again.length && PR.confirm && !(await PR.confirm({ title: t("再找一遍吗？"), body: t("第 {pages} 页已经找过了。再找一遍，这几页的题目会按新结果更新。", { pages: again.join(", ") }), ok: t("再找一遍") }))) return;
    say(""); go.disabled = true;
    try { await S.run("scan", { pages, again: again.length > 0 }); picked = picked.filter((n) => !pages.includes(n)); } catch (err) { say(err.message, true); }
    chips();
  });
  /* 책 원본을 닫아 두면 고를 곳이 없으니 여는 단추를 보인다 */
  const bookOn = (on) => { $(".sf-openbook").hidden = on; };
  $(".sf-openbook").addEventListener("click", () => PR.studyBook && PR.studyBook.show(true));
  PR.on("study-book", bookOn);

  /* ---------- 쪽 미리 보기 줄 ---------- */
  function strip() {
    const d = data(), now = seen || S.now.page;  // 책을 손으로 넘겨 본 쪽이 있으면 그 쪽
    $(".sf-strip").innerHTML = d.pages.map((p) => {
      const sc = d.scanned[p.n], job = S.jobFor("scan", p.n), cur = p.n === now;
      const text = job ? t("第 {n} 页，正在找题", { n: p.n }) : sc ? t("第 {n} 页，{c} 道题", { n: p.n, c: sc.count }) : t("第 {n} 页", { n: p.n });
      return '<div class="sf-t" data-n="' + p.n + '" data-s="' + (job ? "busy" : sc ? "done" : "idle") + '"' + (picked.includes(p.n) ? " data-picked" : "") + '><button type="button" class="sf-thumb" data-n="' + p.n + '"' + (cur ? ' aria-current="true"' : "") + ' aria-label="' + esc(text) + '" title="' + esc(text) + '">' +
        '<img loading="lazy" alt="" src="/p/' + encodeURIComponent(S.pid) + "/" + p.img + '?w=240"><span class="sf-tn">' + p.n + "</span>" +
        (sc && !job ? '<span class="sf-tc">' + sc.count + "</span>" : "") + '<span class="sf-tk" aria-hidden="true">' + PR.icon("check", "sm") + "</span>" + (job ? '<span class="sf-tb"><i></i></span>' : "") + "</button>" +
        (job ? '<button type="button" class="sf-tx" data-cancel="' + esc(job.id) + '" aria-label="' + t("取消") + '" title="' + t("取消") + '">' + PR.icon("x", "sm") + "</button>" : "") + "</div>";
    }).join("");
  }
  function onPage(n) {
    seen = n;
    const cur = $('.sf-thumb[aria-current="true"]');
    if (cur) cur.removeAttribute("aria-current");
    const el = $('.sf-thumb[data-n="' + n + '"]');
    if (el) { el.setAttribute("aria-current", "true"); el.scrollIntoView({ block: "nearest", inline: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); }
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
      else if (j.kind === "lesson") await S.run("lesson", { problems: [j.key] });
      else await S.run("why", { id: j.key });
    } catch (err) { say(err.message, true); }
  }

  /* ---------- 문제 목록 ---------- */
  const circled = "①②③④⑤⑥⑦⑧⑨⑩";
  const oneLine = (s) => { let x = String(s || "").split("\n")[0].slice(0, 160); if ((x.match(/\$/g) || []).length % 2) x = x.slice(0, x.lastIndexOf("$")); return x; };
  function row(p) {
    const a = p.answer || {}, marks = (data().state.marks || {})[p.id] || [], last = marks.length ? marks[marks.length - 1].mark : "";
    const les = p.lesson ? ["has", t("有讲解")] : S.jobFor("lesson", p.id) ? ["busy", t("生成中")] : ["none", t("没有讲解")];
    const ans = a.from ? '<span class="sf-ans" title="' + esc({ book: t("书上的答案"), user: t("你填的答案"), ai: t("AI 解出的答案，需要确认") }[a.from] || "") + '">' + (a.no ? '<i>' + (circled[a.no - 1] || a.no) + "</i> " : "") + S.rich(oneLine(a.text)) + "</span>" : '<span class="sf-ans none">' + t("答案不明") + "</span>";
    const open = menu === p.id;
    return '<div class="sf-prob" data-id="' + esc(p.id) + '"><button type="button" class="sf-main" data-open="' + esc(p.id) + '"><span class="sf-no"><b>' + t("{no} 题", { no: esc(p.no) }) + "</b><small>" + t("第 {n} 页", { n: p.page }) + "</small></span>" +
      '<span class="sf-q">' + S.rich(oneLine(p.text)) + '</span><span class="sf-kind">' + esc((KIND[p.kind] || (() => ""))()) + "</span>" + ans + '<span class="sf-les" data-s="' + les[0] + '">' + les[1] + "</span>" +
      '<span class="sf-mark" data-m="' + last + '"' + (last ? ' aria-label="' + t("最近一次：{m}", { m: MARK[last] }) + '"' : "") + ">" + (MARK[last] || "") + "</span></button>" +
      '<button type="button" class="sf-more" data-more="' + esc(p.id) + '" aria-haspopup="true" aria-expanded="' + open + '" aria-label="' + t("这道题的选项") + '">…</button>' +
      (open ? '<div class="sf-menu" role="menu"><button type="button" role="menuitem" data-edit="' + esc(p.id) + '">' + (a.from ? t("修改答案") : t("填写答案")) + '</button><button type="button" role="menuitem" data-hide="' + esc(p.id) + '">' + t("隐藏这道题") + "</button></div>" : "") +
      (editing === p.id ? '<form class="sf-edit" data-form="' + esc(p.id) + '"><label for="sfAns">' + t("答案（选项编号或答案文字）") + '</label><input id="sfAns" class="sf-input" autocomplete="off" value="' + esc(editVal) + '"><button type="submit" class="sf-btn">' + t("保存") + '</button><button type="button" class="sf-btn" data-cancel-edit>' + t("取消") + "</button></form>" : "") + "</div>";
  }
  function list() {
    const d = data(), how = S.setting("order", "concept"), items = PR.studySchedule.order(d.problems, how);
    $(".sf-empty").hidden = items.length > 0; $(".sf-head").hidden = !items.length;
    root.querySelectorAll("[data-order]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.order === how)));
    let prev = null;
    const was = document.activeElement && document.activeElement.id === "sfAns", pos = was ? document.activeElement.selectionStart : 0;
    $(".sf-list").innerHTML = items.map((p) => {
      const g = how === "book" ? p.page : p.topic || "";
      const head = g !== prev ? '<h3 class="sf-topic">' + esc(how === "book" ? t("第 {n} 页", { n: g }) : g || t("其他")) + "</h3>" : "";
      prev = g;
      return head + row(p);
    }).join("");
    const el = editing && $("#sfAns");
    if (el && (was || !focused)) { el.focus(); if (was) el.setSelectionRange(pos, pos); focused = true; }
  }
  async function fix(id, set) {
    try { S.op({ op: "fix", problem: id, set }); await S.flush(); await S.load(); } catch (err) { say(err.message, true); }
  }

  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) { if (menu) { menu = ""; list(); } return; }
    const d = b.dataset;
    if (d.unpick) return F.toggle(+d.unpick);
    if (d.n) return S.go({ page: +d.n });
    if (d.cancel) return S.cancel(d.cancel);
    if (d.retry) return retry(d.retry);
    if (d.order) return S.set({ order: d.order });
    if (d.open) return S.go({ mode: "learn", problem: d.open });
    if (d.more) { menu = menu === d.more ? "" : d.more; list(); const el = $('[data-more="' + d.more + '"]'); return el && el.focus(); }
    if (d.edit) { editing = d.edit; menu = ""; focused = false; const p = S.problem(d.edit); editVal = p && p.answer && p.answer.from ? p.answer.no ? String(p.answer.no) : p.answer.text : ""; return list(); }
    if (d.hide) {
      menu = ""; list();
      if (!PR.confirm || await PR.confirm({ title: t("隐藏这道题？"), body: t("隐藏后，这道题不会再出现在列表里。"), ok: t("隐藏") })) fix(d.hide, { hidden: true });
      return;
    }
    if (d.cancelEdit !== undefined) { const id = editing; editing = ""; list(); const el = $('[data-more="' + id + '"]'); if (el) el.focus(); }
  });
  root.addEventListener("submit", (e) => {
    const f = e.target.closest("[data-form]");
    if (!f) return;
    e.preventDefault();
    const id = f.dataset.form, p = S.problem(id), v = f.querySelector("input").value.trim();
    editing = ""; if (!v) return list();
    fix(id, { answer: F.parseAnswer(v, p && p.choices) });
  });
  root.addEventListener("input", (e) => { if (e.target.id === "sfAns") editVal = e.target.value; });
  root.addEventListener("toggle", (e) => { if (e.target.matches && e.target.matches(".sf-fold details")) doneOpen = e.target.open; }, true);
  root.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !(menu || editing)) return;
    e.stopPropagation();
    const id = menu || editing; menu = ""; editing = ""; list();
    const el = $('[data-more="' + id + '"]'); if (el) el.focus();
  });
  document.addEventListener("pointerdown", (e) => { if (menu && !e.target.closest(".sf-prob")) { menu = ""; list(); } });

  /* ---------- 이벤트 ---------- */
  PR.on("study-data", () => {
    strip(); list(); jobs();
    onPage(seen || S.now.page);
  });
  PR.on("study-jobs", () => { strip(); jobs(); list(); });
  PR.on("study-now", (now) => { if (now.page) onPage(now.page); });
  PR.on("study-book-page", (n) => { if (S.now.mode === "find" && n) onPage(n); });  // 책을 손으로 넘기면 미리 보기 줄도 따라간다
  chips();
  bookOn(!PR.studyBook || PR.studyBook.isOpen());
})(window.PR);
