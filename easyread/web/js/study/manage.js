/* 문제집 모드: 해설 관리 시트. 만든 해설의 목록·크기·저장 위치, 캐시 비우기, 다시 만들기·지우기·고친 기록.
   목록 위쪽 단추（reader.html 의 [data-st-manage]）로 열고 PR.studyManage.open() 으로도 연다.
   서버: GET study/manage, POST study/purge·drop·reveal（manage.py）. 이벤트: study-data·study-jobs·study-edited 에 다시 읽는다. */
(function (PR) {
  "use strict";
  const MAX = 5;  // 한 번에 보내는 해설 수（서버 MAX_KEYS["lesson"]）
  const PARTS = ["lessons", "concepts", "media", "work", "edits", "pages"];
  const partName = (k) => ({ lessons: PR.t("讲解"), concepts: PR.t("共通概念"), media: PR.t("图和视频"), work: PR.t("工作文件"), edits: PR.t("修改记录"), pages: PR.t("题目") })[k];

  /* ---------- 순수 함수（시험이 직접 부른다） ---------- */
  function fmtSize(n) {
    n = Math.max(0, Number(n) || 0);
    if (n < 1024) return n + " B";
    const units = ["KB", "MB", "GB", "TB"];
    let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
    return n.toFixed(1) + " " + units[i];
  }
  /* "3쪽"·"3页" 은 쪽, "2번" 은 번호, 숫자만이면 번호, 그 밖에는 문제 글·개념 이름에서 찾는다 */
  function filterLessons(list, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return list.slice();
    const page = q.match(/^(\d+)\s*(?:쪽|页|頁|p|page)$/), no = q.match(/^(\d+)\s*(?:번|题|題|no)?$/);
    return list.filter((r) => {
      if (page) return String(r.page) === String(Number(page[1]));
      if (no) return String(Number(r.no)) === String(Number(no[1])) || String(r.no) === no[1];
      return [r.text, r.problem, r.concept_name].join(" ").toLowerCase().includes(q);
    });
  }
  function chunk(list, n) {
    const out = [];
    for (let i = 0; i < list.length; i += n || MAX) out.push(list.slice(i, i + (n || MAX)));
    return out;
  }
  /* 긴 경로는 가운데를 줄인다（전체는 title 과 [경로 복사]） */
  const middle = (s, n) => s.length > (n || 60) ? s.slice(0, Math.ceil((n || 60) * .4)) + "…" + s.slice(-Math.floor((n || 60) * .55)) : s;
  const sourceLabel = (src) => String(src || "").startsWith("turn:") ? PR.t("AI 提问") : PR.t("手动");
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
  const api = { middle, fmtSize, filterLessons, chunk, sourceLabel, ago, byPage, MAX };
  PR.studyManage = api;
  if (typeof document === "undefined" || !document.createElement) return;

  /* ---------- 시트 ---------- */
  const S = PR.study;
  const esc = (s) => PR.esc(s);
  let box = null, trigger = null, data = null, err = "", query = "", timer = 0, seq = 0;
  const picked = new Set(), openLog = new Set();
  let working = false;

  function say(text) {
    const live = box && box.querySelector(".sm-live");
    if (live) { live.textContent = ""; setTimeout(() => { live.textContent = text; }, 30); }
  }
  function fail(e) { err = (e && e.message) || String(e); paint(); }

  async function pull() {
    const mine = ++seq;
    try {
      const d = await S.api("manage");
      if (mine !== seq) return;
      data = d; err = "";
      [...picked].forEach((p) => { if (!d.lessons.some((r) => r.problem === p)) picked.delete(p); });
    } catch (e) { err = e.message; }
    paint();
  }
  const later = () => { if (!box || !box.open) return; clearTimeout(timer); timer = setTimeout(pull, 400); };

  /* 서버가 돌려준 inventory 로 다시 그린다 */
  function take(r) { if (r && r.inventory) { data = r.inventory; err = ""; } paint(); }
  async function act(fn) {
    if (working) return;
    working = true; err = "";
    paint();
    try { await fn(); } catch (e) { err = e.message; } finally { working = false; paint(); }
  }

  /* ---------- 그리기 ---------- */
  function storageHtml() {
    const parts = data.parts, total = PARTS.reduce((n, k) => n + parts[k].bytes, 0) || 1;
    const bar = PARTS.filter((k) => parts[k].bytes > 0)
      .map((k) => '<i class="sm-seg sm-' + k + '" style="flex-grow:' + parts[k].bytes + '" title="' + esc(partName(k) + " " + fmtSize(parts[k].bytes)) + '"></i>').join("");
    const legend = PARTS.map((k) => '<li><i class="sm-dot sm-' + k + '"></i>' + esc(partName(k)) + " <b>" + fmtSize(parts[k].bytes) + "</b></li>").join("");
    return '<h3 class="sm-h">' + PR.t("保存位置") + "</h3>" +
      '<div class="sm-path"><span class="sm-folder" tabindex="0" title="' + esc(data.folder) + '">' + esc(middle(data.folder)) + "</span>" +
      '<button type="button" class="btn sm" data-sm="reveal">' + PR.t("打开文件夹") + '</button><button type="button" class="btn sm" data-sm="copy">' + PR.t("复制路径") + "</button></div>" +
      '<div class="sm-bar" role="img" aria-label="' + esc(PR.t("保存位置") + " " + fmtSize(data.total)) + '">' + bar + '</div><ul class="sm-legend">' + legend + "</ul>";
  }
  function cacheHtml() {
    const rows = [
      ["work", PR.t("工作文件"), PR.t("检查视频时留下的临时文件"), data.parts.work.bytes],
      ["orphans", PR.t("没用的图和视频"), PR.t("没有任何讲解用到的文件"), data.orphans.bytes],
      ["history", PR.t("修改记录"), PR.t("清除后就不能撤销修改了"), data.parts.edits.bytes],
    ];
    return '<h3 class="sm-h">' + PR.t("清理缓存") + "</h3>" + rows.map(([what, name, note, size]) =>
      '<div class="sm-cache"><div class="sm-cache-t"><b>' + esc(name) + "</b><span>" + esc(note) + '</span></div><span class="sm-size">' + fmtSize(size) +
      '</span><button type="button" class="btn sm" data-sm="purge" data-what="' + what + '"' + (size > 0 && !working ? "" : " disabled") + ">" + PR.t("清理") + "</button></div>").join("");
  }
  function logHtml(r) {
    if (!r.edits.length) return '<p class="sm-none">' + PR.t("没有修改记录") + "</p>";
    return '<ul class="sm-log">' + r.edits.map((h) => "<li><span>" + esc(ago(h.at) + " · " + sourceLabel(h.source)) + "</span>" +
      '<button type="button" class="sm-link" data-sm="undo" data-problem="' + esc(r.problem) + '" data-version="' + esc(h.version) + '">' + PR.t("恢复到这次修改前") + "</button></li>").join("") + "</ul>";
  }
  function rowHtml(r) {
    const id = "sm-c-" + r.problem, log = openLog.has(r.problem);
    const meta = PR.t("{n} 个场景 · 改过 {k} 次 · {size} · {when}", { n: r.scenes, k: r.edits.length, size: fmtSize(r.bytes), when: ago(r.made) });
    return '<li class="sm-row' + (r.busy ? " is-busy" : "") + '" data-problem="' + esc(r.problem) + '">' +
      '<input type="checkbox" id="' + id + '" data-sm="pick" data-problem="' + esc(r.problem) + '"' + (picked.has(r.problem) ? " checked" : "") + ">" +
      '<label for="' + id + '" class="sm-main"><b class="sm-no">' + PR.t("第 {n} 题", { n: r.no }) + '</b><span class="sm-text">' + esc(S.plain(String(r.text).replace(/\\[,;]/g, " ").replace(/\\Omega/g, "Ω").replace(/\\text\{([^}]*)\}/g, "$1"))) + "</span>" +
      '<span class="sm-meta">' + esc(meta) + (r.busy ? ' · <em>' + PR.t("制作中") + "</em>" : "") + "</span></label>" +
      '<div class="sm-acts"><button type="button" class="sm-link" data-sm="open" data-problem="' + esc(r.problem) + '">' + PR.t("打开") + "</button>" +
      '<button type="button" class="sm-link" data-sm="redo" data-problem="' + esc(r.problem) + '"' + (r.busy ? " disabled" : "") + ">" + PR.t("重新生成") + "</button>" +
      '<button type="button" class="sm-link" data-sm="log" data-problem="' + esc(r.problem) + '" aria-expanded="' + log + '">' + PR.t("记录") + "</button>" +
      '<button type="button" class="sm-link is-danger" data-sm="drop" data-problem="' + esc(r.problem) + '"' + (r.busy ? " disabled" : "") + ">" + PR.t("删除") + "</button></div>" +
      (log ? '<div class="sm-logbox">' + logHtml(r) + "</div>" : "") + "</li>";
  }
  function listHtml() {
    const rows = filterLessons(data.lessons, query);
    if (!data.lessons.length) return '<p class="sm-none">' + PR.t("还没有生成的讲解") + "</p>";
    if (!rows.length) return '<p class="sm-none">' + PR.t("没有符合的讲解") + "</p>";
    return byPage(rows).map((g) => '<h4 class="sm-page">' + PR.t("第 {n} 页", { n: g.page }) + '</h4><ul class="sm-rows">' + g.rows.map(rowHtml).join("") + "</ul>").join("");
  }
  function bulkHtml() {
    const n = picked.size;
    return n ? '<span>' + PR.t("已选 {n} 个", { n }) + '</span><button type="button" class="btn sm" data-sm="bulk-redo">' + PR.t("重新生成") +
      '</button><button type="button" class="btn sm danger" data-sm="bulk-drop">' + PR.t("删除") + "</button>" : "";
  }
  function paint() {
    if (!box) return;
    const $ = (s) => box.querySelector(s);
    const body = $(".sm-body");
    $(".sm-err").textContent = err; $(".sm-err").hidden = !err;
    if (!data) { $(".sm-sum").textContent = ""; body.hidden = true; return; }
    body.hidden = false;
    $(".sm-sum").textContent = PR.t("共 {n} 个讲解 · {size}", { n: data.lessons.length, size: fmtSize(data.total) });
    $(".sm-store").innerHTML = storageHtml();
    $(".sm-caches").innerHTML = cacheHtml();
    const rows = filterLessons(data.lessons, query);
    $(".sm-count").textContent = query.trim() ? PR.t("{n} 个", { n: rows.length }) + " / " + data.lessons.length : PR.t("{n} 个", { n: data.lessons.length });
    $(".sm-list").innerHTML = listHtml();
    const bulk = $(".sm-bulk"); bulk.innerHTML = bulkHtml(); bulk.hidden = !picked.size;
    box.querySelectorAll("button[data-sm]").forEach((b) => { if (working && !b.disabled && b.dataset.sm !== "undo") b.disabled = true; });
  }

  /* ---------- 동작 ---------- */
  const redo = (ids) => act(async () => {
    for (const part of chunk(ids)) await S.run("lesson", { problems: part, again: true });
    ids.forEach((id) => { delete S.lessons[id]; picked.delete(id); });
    await S.load(); await pull();
  });
  const drop = (ids) => act(async () => {
    let last = null;
    for (const part of chunk(ids)) last = await S.api("drop", { problems: part });
    ids.forEach((id) => {
      delete S.lessons[id]; picked.delete(id); openLog.delete(id);
      if (S.now.problem === id && S.now.mode === "learn") S.go({ mode: "skim", problem: id });
    });
    take(last);
    await S.load();
  });
  async function onClick(e) {
    const b = e.target.closest("[data-sm]");
    if (!b || b.disabled) return;
    const what = b.dataset.sm, id = b.dataset.problem;
    if (what === "close") return close();
    if (what === "reveal") return act(() => S.api("reveal", {}));
    if (what === "copy") {
      try { await navigator.clipboard.writeText(data.folder); say(PR.t("已复制")); } catch (x) { fail(x); }
      return;
    }
    if (what === "purge") {
      const w = b.dataset.what;
      if (w !== "work") {
        const ok = await PR.confirm({ title: w === "history" ? PR.t("清除修改记录？") : PR.t("清理没用的图和视频？"), danger: true, ok: PR.t("清理"),
          body: w === "history" ? PR.t("这些讲解将不能再撤销修改。") : PR.t("这些文件不属于任何讲解，清理后无法找回。") });
        if (!ok) return;
      }
      return act(async () => { const r = await S.api("purge", { what: w }); take(r); say(PR.t("已清理 {size}", { size: fmtSize(r.freed) })); });
    }
    if (what === "open") { close(); return S.go({ mode: "learn", problem: id }); }
    if (what === "log") { openLog.has(id) ? openLog.delete(id) : openLog.add(id); return paint(); }
    if (what === "undo") {
      return act(async () => {
        const r = await S.api("edit", { problem: id, undo: b.dataset.version });
        PR.emit("study-edited", { problem: id, version: b.dataset.version, undone: true });
        delete S.lessons[id];
        await pull();
        return r;
      });
    }
    if (what === "redo" || what === "bulk-redo") {
      const ids = what === "redo" ? [id] : [...picked];
      if (await PR.confirm({ title: ids.length > 1 ? PR.t("重新生成 {n} 个讲解？", { n: ids.length }) : PR.t("重新生成这个讲解？"), body: PR.t("现在的讲解会被新的覆盖。"), ok: PR.t("重新生成") })) redo(ids);
      return;
    }
    if (what === "drop" || what === "bulk-drop") {
      const ids = what === "drop" ? [id] : [...picked];
      if (await PR.confirm({ title: ids.length > 1 ? PR.t("删除 {n} 个讲解？", { n: ids.length }) : PR.t("删除这个讲解？"), body: PR.t("题目会保留，随时可以重新生成。"), danger: true, ok: PR.t("删除") })) drop(ids);
    }
  }

  /* ---------- 열고 닫기 ---------- */
  function build() {
    box = PR.el("dialog", { class: "st-manage st-glass", "aria-labelledby": "smTitle" },
      '<div class="sm-head"><h2 id="smTitle">' + PR.t("讲解管理") + '</h2><button type="button" class="btn icon" data-sm="close" aria-label="' + esc(PR.t("关闭")) + '">×</button></div>' +
      '<div class="sm-scroll"><p class="sm-sum"></p><p class="sm-err" role="alert" hidden></p><p class="sm-live" role="status" aria-live="polite"></p>' +
      '<div class="sm-body" hidden><section class="sm-store"></section><section class="sm-caches"></section>' +
      '<section class="sm-listsec"><h3 class="sm-h">' + PR.t("讲解列表") + '</h3><div class="sm-find"><input type="search" class="input sm-q" placeholder="' + esc(PR.t("筛选题目")) + '" aria-label="' + esc(PR.t("筛选题目")) + '"><span class="sm-count"></span></div>' +
      '<div class="sm-bulk" hidden></div><div class="sm-list"></div></section></div></div>');
    document.body.appendChild(box);
    box.addEventListener("click", onClick);
    box.addEventListener("change", (e) => {
      const c = e.target.closest('[data-sm="pick"]');
      if (!c) return;
      c.checked ? picked.add(c.dataset.problem) : picked.delete(c.dataset.problem);
      const bulk = box.querySelector(".sm-bulk"); bulk.innerHTML = bulkHtml(); bulk.hidden = !picked.size;
    });
    box.querySelector(".sm-q").addEventListener("input", (e) => { query = e.target.value; paint(); });
    box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    box.addEventListener("keydown", (e) => e.stopPropagation());
    box.addEventListener("click", (e) => {  // 바깥을 누르면 닫는다
      const r = box.getBoundingClientRect();
      if (e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close();
    });
  }
  function open() {
    if (!box) build();
    if (box.open) return;
    trigger = document.activeElement;
    box.showModal();
    box.querySelector('[data-sm="close"]').focus();
    pull();
  }
  function close() {
    if (!box || !box.open) return;
    clearTimeout(timer);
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
