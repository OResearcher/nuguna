/* 문제집 모드: 해설 관리 시트. 만든 해설을 골라서（하나·범위·모두） 다시 만들고 지운다. 지운 것은 바로 되돌릴 수 있고 30일 동안 휴지통에 있다.
   목록 위쪽 단추（reader.html 의 [data-st-manage]）와 배우기의 ⋯ 메뉴에서 PR.studyManage.open() 으로 연다.
   서버: GET study/manage, POST study/drop·restore·clean·reveal, 모든 책은 /api/study/…（manage.py）. 문제·표시·고친 답·채팅·형광펜은 건드리지 않는다. */
(function (PR) {
  "use strict";
  const MAX = 40;  // 한 번에 보내는 해설 수（서버 MAX_KEYS["lesson"]）

  /* ---------- 순수 함수（시험이 직접 부른다） ---------- */
  function fmtSize(n) {
    n = Math.max(0, Number(n) || 0);
    if (n < 1024) return n + " B";
    const units = ["KB", "MB", "GB", "TB"];
    let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
    return n.toFixed(1) + " " + units[i];
  }
  /* "3쪽"·"3页" 은 쪽, "2번" 은 번호, 숫자만이면 번호, 그 밖에는 문제 글·해설 제목에서 찾는다 */
  function filterLessons(list, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return list.slice();
    const page = q.match(/^(\d+)\s*(?:쪽|页|頁|p|page)$/), no = q.match(/^(\d+)\s*(?:번|题|題|no)?$/);
    return list.filter((r) => {
      if (page) return String(r.page) === String(Number(page[1]));
      if (no) return String(Number(r.no)) === String(Number(no[1])) || String(r.no) === no[1];
      return [r.text, r.problem, r.title].join(" ").toLowerCase().includes(q);
    });
  }
  function chunk(list, n) {
    const out = [];
    for (let i = 0; i < list.length; i += n || MAX) out.push(list.slice(i, i + (n || MAX)));
    return out;
  }
  /* 긴 경로는 가운데를 줄인다（전체는 title 과 [경로 복사]） */
  const middle = (s, n) => s.length > (n || 60) ? s.slice(0, Math.ceil((n || 60) * .4)) + "…" + s.slice(-Math.floor((n || 60) * .55)) : s;
  function ago(iso, now) {
    const t = Date.parse(iso || "");
    if (!t) return "";
    const m = Math.floor(((now || Date.now()) - t) / 60000);
    if (m < 1) return PR.t("刚刚");
    if (m < 60) return PR.t("{n} 分钟前", { n: m });
    if (m < 1440) return PR.t("{n} 小时前", { n: Math.floor(m / 60) });
    if (m < 43200) return PR.t("{n} 天前", { n: Math.floor(m / 1440) });
    return new Date(t).toLocaleDateString(PR.lang === "zh" ? "zh-CN" : PR.lang);
  }
  /* 쪽 머리말로 묶는다（쪽 순서를 지킨다） */
  function byPage(list) {
    const out = [];
    list.forEach((r) => {
      let g = out[out.length - 1];
      if (!g || g.page !== r.page) out.push(g = { page: r.page, rows: [] });
      g.rows.push(r);
    });
    return out;
  }
  /* 고르기: shift 면 마지막에 누른 줄부터 이 줄까지를 이 줄의 새 상태로 */
  function pick(picked, ids, id, on, from) {
    const next = new Set(picked), a = ids.indexOf(from), b = ids.indexOf(id);
    (from && a >= 0 && b >= 0 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id]).forEach((x) => (on ? next.add(x) : next.delete(x)));
    return next;
  }
  /* 보이는 줄 가운데 몇이나 골랐나: "none" · "some" · "all" */
  const coverage = (picked, ids) => { const n = ids.filter((id) => picked.has(id)).length; return !n ? "none" : n === ids.length ? "all" : "some"; };
  const api = { middle, fmtSize, filterLessons, chunk, ago, byPage, pick, coverage, MAX };
  PR.studyManage = api;
  if (typeof document === "undefined" || !document.createElement) return;

  /* ---------- 시트 ---------- */
  const S = PR.study, esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  let box = null, trigger = null, data = null, err = "", query = "", timer = 0, seq = 0, last = "", undo = null, working = false;
  let picked = new Set();
  const visible = () => filterLessons(data ? data.lessons : [], query);

  function say(text) {
    const live = box && box.querySelector(".sm-live");
    if (live) { live.textContent = ""; setTimeout(() => { live.textContent = text; }, 30); }
  }
  async function pull() {
    const mine = ++seq;
    try {
      const d = await S.api("manage");
      if (mine !== seq) return;
      data = d; err = "";
      picked = new Set([...picked].filter((p) => d.lessons.some((r) => r.problem === p)));
    } catch (e) { err = e.message; }
    paint();
  }
  const later = () => { if (!box || !box.open || working) return; clearTimeout(timer); timer = setTimeout(pull, 400); };
  async function act(fn) {
    if (working) return;
    working = true; err = ""; paint();
    try { await fn(); } catch (e) { err = e.message; } finally { working = false; await pull(); }
  }

  /* ---------- 그리기 ---------- */
  const off = () => (working ? " disabled" : "");
  function rowHtml(r) {
    const id = "sm-c-" + r.problem, on = picked.has(r.problem);
    const meta = [r.making ? "" : ago(r.at), t("{n} 步", { n: r.steps }), r.model].filter(Boolean).join(" · ");
    return '<li class="sm-row' + (on ? " is-on" : "") + '" data-problem="' + esc(r.problem) + '">' +
      '<label class="sm-check" for="' + id + '"><input type="checkbox" id="' + id + '" data-sm="pick" data-problem="' + esc(r.problem) + '"' + (on ? " checked" : "") + ' aria-label="' + esc(t("第 {page} 页 {no} 题", { page: r.page, no: r.no })) + '"></label>' +
      '<button type="button" class="sm-main" data-sm="open" data-problem="' + esc(r.problem) + '"><span class="sm-name"><b class="sm-no">' + esc(t("第 {n} 题", { n: r.no })) + '</b><span class="sm-text">' + S.rich(r.title || r.text) + "</span></span>" +
      '<span class="sm-meta">' + (r.making ? "<em>" + esc(t("正在制作新的讲解")) + "</em> · " : "") + esc(meta) + "</span></button>" +
      '<div class="sm-acts"><button type="button" class="btn icon sm" data-sm="redo" data-problem="' + esc(r.problem) + '" title="' + esc(t("重新生成")) + '" aria-label="' + esc(t("重新生成")) + '"' + (r.making || working ? " disabled" : "") + ">" + PR.icon("refresh", "sm") + "</button>" +
      '<button type="button" class="btn icon sm" data-sm="drop" data-problem="' + esc(r.problem) + '" title="' + esc(t("删除")) + '" aria-label="' + esc(t("删除")) + '"' + off() + ">" + PR.icon("trash", "sm") + "</button></div></li>";
  }
  function listHtml(rows) {
    if (!data.lessons.length) return '<p class="sm-none">' + esc(t("还没有生成的讲解")) + "</p>";
    if (!rows.length) return '<p class="sm-none">' + esc(t("没有符合的讲解")) + "</p>";
    return byPage(rows).map((g) => '<h4 class="sm-page">' + esc(t("第 {n} 页", { n: g.page })) + '</h4><ul class="sm-rows">' + g.rows.map(rowHtml).join("") + "</ul>").join("");
  }
  function oldHtml() {
    return data.old.any ? '<div class="sm-old"><p>' + esc(data.old.count ? t("还留着 {n} 个旧方式的讲解（{size}），现在已经打不开了。", { n: data.old.count, size: fmtSize(data.old.bytes) }) : t("还留着旧方式讲解的文件（{size}），现在已经用不到了。", { size: fmtSize(data.old.bytes) })) +
      '</p><button type="button" class="btn sm" data-sm="clean-old"' + off() + ">" + esc(t("全部删除")) + "</button></div>" : "";
  }
  function storeHtml() {
    const trash = data.trash.reduce((n, b) => n + b.problems.length, 0);
    return '<div class="sm-line"><div><b>' + esc(t("保存位置")) + '</b><span class="sm-folder" tabindex="0" title="' + esc(data.folder) + '">' + esc(middle(data.folder)) + '</span></div><button type="button" class="btn sm" data-sm="copy">' + esc(t("复制路径")) + '</button><button type="button" class="btn sm" data-sm="reveal">' + esc(t("打开文件夹")) + "</button></div>" +
      '<div class="sm-line"><div><b>' + esc(t("已删除的讲解")) + "</b><span>" + esc(trash ? t("{n} 个 · {size} · 30 天后自动清除", { n: trash, size: fmtSize(data.trash_bytes) }) : t("没有")) + "</span></div>" +
      (trash ? '<button type="button" class="btn sm" data-sm="restore-last"' + off() + ">" + esc(t("恢复最近删除的")) + '</button><button type="button" class="btn sm" data-sm="clean-trash"' + off() + ">" + esc(t("清空")) + "</button>" : "") + "</div>" +
      '<div class="sm-line"><div><b>' + esc(t("所有书的讲解")) + "</b><span>" + esc(t("把文献库里每本书的讲解一起删除")) + '</span></div><button type="button" class="btn sm" data-sm="drop-everywhere"' + off() + ">" + esc(t("全部删除…")) + "</button></div>";
  }
  /* 아래 띠: 고른 것이 있으면 할 일, 방금 지웠으면 되돌리기 */
  function barHtml() {
    const n = picked.size;
    if (n) return '<span class="sm-bar-t">' + esc(t("已选 {n} 个", { n })) + '</span><button type="button" class="btn sm" data-sm="unpick">' + esc(t("取消选择")) + '</button><button type="button" class="btn sm" data-sm="redo"' + off() + ">" + esc(t("重新生成")) + '</button><button type="button" class="btn sm danger-fill" data-sm="drop"' + off() + ">" + esc(t("删除")) + "</button>";
    if (undo) return '<span class="sm-bar-t">' + esc(undo.text) + '</span><button type="button" class="btn sm" data-sm="undo"' + off() + ">" + esc(t("撤销")) + '</button><button type="button" class="btn icon sm" data-sm="undo-close" aria-label="' + esc(t("关闭")) + '">×</button>';
    return "";
  }
  function paintPicks() {
    const rows = visible(), ids = rows.map((r) => r.problem), how = coverage(picked, ids), all = box.querySelector(".sm-all");
    all.checked = ids.length > 0 && how === "all"; all.indeterminate = how === "some"; all.disabled = !ids.length;
    box.querySelectorAll(".sm-row").forEach((li) => { const on = picked.has(li.dataset.problem); li.classList.toggle("is-on", on); li.querySelector("input").checked = on; });
    const bar = box.querySelector(".sm-bar"), html = barHtml();
    if (bar.innerHTML !== html) bar.innerHTML = html;
    bar.hidden = !html;
  }
  function paint() {
    if (!box) return;
    const $ = (s) => box.querySelector(s), body = $(".sm-body"), at = document.activeElement, key = at && box.contains(at) && at.dataset.sm ? '[data-sm="' + at.dataset.sm + '"]' + (at.dataset.problem ? '[data-problem="' + at.dataset.problem + '"]' : "") : "";
    $(".sm-err").textContent = err; $(".sm-err").hidden = !err;
    body.hidden = !data;
    if (!data) return;
    const rows = visible();
    $(".sm-count").textContent = query.trim() ? rows.length + " / " + data.lessons.length : t("{n} 个", { n: data.lessons.length });
    $(".sm-oldbox").innerHTML = oldHtml(); $(".sm-list").innerHTML = listHtml(rows); $(".sm-storebox").innerHTML = storeHtml();
    $('[data-sm="drop-all"]').disabled = working || !(data.lessons.length + data.making.length);
    paintPicks();
    if (key && !box.contains(document.activeElement)) { const el = box.querySelector(key + ":not(:disabled)") || $(".sm-q"); if (el) el.focus({ preventScroll: true }); }
  }

  /* ---------- 동작 ---------- */
  async function redo(ids) {
    if (ids.length > 1 && !(await PR.confirm({ title: t("重新生成 {n} 个讲解？", { n: ids.length }), body: t("新讲解做好之前，现在的讲解会一直留着。每个要几分钟，会用掉模型用量。"), ok: t("重新生成") }))) return;
    await act(async () => { for (const part of chunk(ids)) await S.run("lesson", { problems: part, again: true }); picked = new Set(); say(t("已开始重新生成")); });
  }
  /* 고른 것은 묻지 않고 지우고 되돌리기를 준다. 만드는 중인 것이 섞여 있을 때만 멈출지 묻는다 */
  async function drop(ids) {
    const all = ids === "all", busy = all ? data.making.length : ids.filter((id) => data.making.includes(id)).length, n = all ? data.lessons.length : ids.length;
    let stop = false;
    if (all) {
      if (!(await PR.confirm({ title: t("删除这本书的全部讲解？"), body: t("讲解 {n} 个。", { n }) + (busy ? t("正在制作的 {n} 个也会停止。", { n: busy }) : "") + t("题目、标记、对话和笔记都会保留。"), danger: true, ok: t("全部删除") }))) return;
      stop = true;
    } else if (busy) {
      const v = await PR.confirm({ title: t("有 {n} 个正在制作", { n: busy }), body: t("要停止制作并一起删除吗？"), danger: true, ok: t("停止并删除"), alt: busy < ids.length ? t("只删除其余的") : "" });
      if (!v) return;
      stop = v !== "alt";
    }
    await act(async () => {
      const r = await S.dropLessons(ids, { stop, quiet: true });
      picked = new Set();
      undo = r.dropped.length ? { text: t("已删除 {n} 个讲解", { n: r.dropped.length }), run: () => S.restoreLessons(r.batch) } : null;
      if (undo) say(undo.text);
    });
  }
  async function dropEverywhere() {
    const all = await PR.api("/api/study/lessons"), books = all.books.filter((b) => b.lessons), n = books.reduce((k, b) => k + b.lessons, 0);
    if (!n) return say(t("还没有生成的讲解"));
    if (!(await PR.confirm({ title: t("删除所有书的讲解？"), body: t("{books} 本书，讲解 {n} 个。", { books: books.length, n }) + t("题目、标记、对话和笔记都会保留。"), danger: true, ok: t("全部删除") }))) return;
    await act(async () => {
      const r = await PR.api("/api/study/drop", { method: "POST", body: { stop: true } }), done = r.books.filter((b) => b.dropped.length);
      S.lessons = {}; await S.load(); picked = new Set();
      undo = done.length ? { text: t("已删除 {n} 个讲解", { n: done.reduce((k, b) => k + b.dropped.length, 0) }), run: async () => { await PR.api("/api/study/restore", { method: "POST", body: { books: done } }); S.lessons = {}; await S.load(); } } : null;
    });
  }
  async function onClick(e) {
    const b = e.target.closest("[data-sm]");
    if (!b || b.disabled || b.tagName === "INPUT") return;
    const what = b.dataset.sm, one = b.dataset.problem, ids = one ? [one] : [...picked];
    if (what === "close") return close();
    if (what === "open") { close(); return S.go({ mode: "learn", problem: one, scene: "" }); }
    if (what === "unpick") { picked = new Set(); return paintPicks(); }
    if (what === "redo") return redo(ids);
    if (what === "drop") return drop(ids);
    if (what === "drop-all") return drop("all");
    if (what === "drop-everywhere") return dropEverywhere().catch((x) => { err = x.message; paint(); });
    if (what === "undo") { const u = undo; undo = null; return act(async () => { await u.run(); say(t("已恢复")); }); }
    if (what === "undo-close") { undo = null; return paintPicks(); }
    if (what === "restore-last") { const row = data.trash[data.trash.length - 1]; undo = null; return act(async () => { const r = await S.restoreLessons(row.id); say(t("已恢复 {n} 个讲解", { n: r.restored.length })); }); }
    if (what === "reveal") return act(() => S.api("reveal", {}));
    if (what === "copy") { try { await navigator.clipboard.writeText(data.folder); b.textContent = t("已复制"); say(t("已复制")); } catch (x) { err = x.message; paint(); } return; }
    if (what === "clean-old" || what === "clean-trash") {
      const old = what === "clean-old";
      if (await PR.confirm({ title: old ? t("删除旧方式的讲解？") : t("清空已删除的讲解？"), body: t("删除后无法找回。") + (old ? t("题目、标记、对话和笔记都会保留。") : ""), danger: true, ok: old ? t("全部删除") : t("清空") })) {
        return act(async () => { undo = null; const r = await S.api("clean", { what: old ? "old" : "trash" }); say(t("已清理 {size}", { size: fmtSize(r.freed) })); });
      }
    }
  }
  /* 체크 상자: Shift 를 누른 채 누르면 마지막에 누른 줄까지 한꺼번에 */
  let shift = false;
  function onChange(e) {
    const c = e.target;
    if (c.classList.contains("sm-all")) { const ids = visible().map((r) => r.problem); ids.forEach((id) => (c.checked ? picked.add(id) : picked.delete(id))); last = ""; return paintPicks(); }
    if (c.dataset.sm !== "pick") return;
    picked = pick(picked, visible().map((r) => r.problem), c.dataset.problem, c.checked, shift ? last : "");
    last = c.dataset.problem; paintPicks();
  }
  function onKey(e) {
    e.stopPropagation();
    if (/^(TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.type === "search") return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); visible().forEach((r) => picked.add(r.problem)); return paintPicks(); }
    if (e.key === "Delete" && picked.size) { e.preventDefault(); return void drop([...picked]); }
  }

  /* ---------- 열고 닫기 ---------- */
  function build() {
    box = PR.el("dialog", { class: "st-manage st-glass", "aria-labelledby": "smTitle" },
      '<div class="sm-head"><h2 id="smTitle">' + esc(t("讲解管理")) + '</h2><span class="sm-count"></span><button type="button" class="btn icon" data-sm="close" aria-label="' + esc(t("关闭")) + '">×</button></div>' +
      '<p class="sm-err" role="alert" hidden></p><p class="sm-live" role="status" aria-live="polite"></p>' +
      '<div class="sm-body" hidden><div class="sm-tools"><label class="sm-check"><input type="checkbox" class="sm-all" aria-label="' + esc(t("全选")) + '"></label><input type="search" class="input sm-q" placeholder="' + esc(t("筛选题目")) + '" aria-label="' + esc(t("筛选题目")) + '">' +
      '<button type="button" class="btn sm" data-sm="drop-all">' + esc(t("全部删除…")) + '</button></div><div class="sm-scroll"><div class="sm-oldbox"></div><div class="sm-list"></div>' +
      '<details class="sm-store"><summary>' + esc(t("保存位置和已删除的讲解")) + '</summary><div class="sm-storebox"></div></details></div><div class="sm-bar" hidden></div></div>');
    document.body.appendChild(box);
    box.addEventListener("click", (e) => { shift = e.shiftKey; });
    box.addEventListener("click", onClick);
    box.addEventListener("change", onChange);
    box.querySelector(".sm-q").addEventListener("input", (e) => { query = e.target.value; paint(); });
    box.addEventListener("cancel", (e) => { e.preventDefault(); if (picked.size) { picked = new Set(); paintPicks(); } else close(); });  // Esc: 고른 것부터 푼다
    box.addEventListener("keydown", onKey);
    box.addEventListener("pointerdown", (e) => {  // 바깥을 누르면 닫는다
      const r = box.getBoundingClientRect();
      if (e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close();
    });
  }
  function open() {
    if (!box) build();
    if (box.open) return;
    trigger = document.activeElement; undo = null; last = "";
    box.showModal();
    box.querySelector('[data-sm="close"]').focus();
    pull();
  }
  function close() {
    if (!box || !box.open) return;
    clearTimeout(timer); picked = new Set();
    box.close();
    if (trigger && trigger.focus && document.contains(trigger)) trigger.focus();
  }
  api.open = open; api.close = close;

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-st-manage]");
    if (b && document.body.classList.contains("ng-study")) { e.preventDefault(); open(); }
  });
  ["study-data", "study-jobs", "study-edited"].forEach((ev) => PR.on(ev, later));
})(window.PR);
