/* 문제 찾기의 목록（.sf-list）: 문제 하나에 한 줄, 쪽마다 접는다. 검색과 거르기, 여러 개 골라 한꺼번에 하기, 문제마다의 메뉴.
   - 문제가 많으면（LONG 넘게） 지금 책에서 보는 쪽만 펴 둔다. 사람이 펴고 접은 것은 그대로 지킨다.
   - 묶음（쪽 또는 개념）마다 HTML 을 견주어 달라진 묶음만 다시 그린다. 200문제에서도 메뉴가 바로 열린다.
   거르고 고르는 셈은 pick.js, "확인 필요"는 check.js, 다시 읽기는 reread.js, 범위 잡기는 range.js, 고치기는 problem-form.js 가 한다. */
(function (PR) {
  "use strict";
  const LONG = 40;
  const U = PR.studyListUtil = {
    /* 목록에 보일 글: 줄바꿈은 띄어쓰기로, 140자까지, 큰 수식（$$）은 줄 안 수식으로. $ 짝이 안 맞게 잘렸으면 그 앞에서 자른다 */
    brief(s) {
      let x = String(s || "").replace(/\$\$/g, "$").replace(/\s*\n\s*/g, " ").slice(0, 140);
      if ((x.match(/\$/g) || []).length % 2) x = x.slice(0, x.lastIndexOf("$"));
      return x.replace(/\\dfrac/g, "\\tfrac");
    },
    /* 거르기마다의 문제들. needs: check.js 가 찾은 것 */
    kinds: (problems, hidden, needs) => ({
      all: problems, none: problems.filter((p) => !p.lesson), check: problems.filter((p) => needs.has(p.id) || p.stale), hidden: hidden || [],
    }),
    /* 묶기: 책 순서면 쪽, 개념 순서면 개념. → [{key, rows}] */
    groups(rows, how) {
      if (how === "book") return PR.pick.byPage(rows).map((g) => ({ key: String(g.page), page: g.page, rows: g.rows }));
      const out = [];
      rows.forEach((p) => { const k = "t:" + (p.topic || ""); let g = out.find((x) => x.key === k); if (!g) out.push(g = { key: k, topic: p.topic || "", rows: [] }); g.rows.push(p); });
      return out;
    },
    /* 펴 둘까: 사람이 정한 대로, 아니면 짧은 목록은 모두, 긴 목록은 지금 보는 쪽만. 찾는 중（narrow）이면 모두 */
    isOpen: (g, set, o) => set.has(g.key) ? set.get(g.key) : o.narrow || o.total <= LONG || (o.page ? g.rows.some((p) => p.page === o.page) : false),
  };
  const F = PR.studyFinder, root = document.getElementById("stFind"), box = root && root.querySelector(".sf-list");
  if (!box) return;
  const S = PR.study, P = PR.pick, esc = PR.esc, t = PR.t;
  const MARK = { o: "O", tri: "△", x: "X" }, CIRC = "①②③④⑤⑥⑦⑧⑨⑩";
  let expandedHistory = "";
  let query = "", kind = "all", picked = new Set(), last = "", menu = "", asking = "", askVal = "", why = "", page = 0, flash = "", flashTimer = 0, shift = false;
  let opened = new Map(), shown = [], state = { needs: new Map(), gaps: new Map() };
  const data = () => S.data || { problems: [], hidden: [], state: {} };
  const labelOf = (p) => t("第 {page} 页 {no} 题", { page: p.page, no: p.no || "?" });

  /* ---------- 틀 ---------- */
  box.innerHTML = '<div class="sf-head" hidden><div class="sf-tools"><input type="search" class="sf-input sf-search" placeholder="' + esc(t("找题：12 页、3 题、文字")) + '" aria-label="' + esc(t("筛选题目")) + '">' +
    '<div class="sf-seg" role="group" aria-label="' + esc(t("排列顺序")) + '"><button type="button" data-order="book">' + esc(t("按书的顺序")) + '</button><button type="button" data-order="concept">' + esc(t("按概念")) + "</button></div></div>" +
    '<div class="sf-filters"><div class="sf-chipset" role="group" aria-label="' + esc(t("只看")) + '"></div><button type="button" class="sf-readchip" data-goreads hidden></button><button type="button" class="sf-foldall" data-foldall></button></div></div>' +
    '<div class="sf-groups"></div><p class="sf-nothing" hidden></p><div class="sf-bar" role="group" aria-label="' + esc(t("对选中的题")) + '" hidden></div>';
  const $ = (s) => box.querySelector(s);

  /* ---------- 한 줄 ---------- */
  const WHY = {
    choices: (p) => (p.choices || []).length ? t("选项有 {n} 个，和别的题不一样。", { n: p.choices.length }) : t("没有读到选项。"),
    answer: () => t("没有读到答案。"), range: () => t("答案的编号比选项还多。"), short: () => t("题目文字太短。"), same: () => t("同一页里有两道编号相同的题。"),
  };
  function lessonHtml(p) {
    const job = S.jobFor("lesson", p.id), read = S.jobFor("read", p.id);
    if (read) return '<span class="sf-les" data-s="busy"><span>' + t("识别中") + "</span></span>";
    if (job) return '<span class="sf-les" data-s="busy"><span>' + (job.state === "queued" ? t("排队中") : t("生成中")) + "</span></span>";
    if (kind === "hidden") return '<button type="button" class="sf-btn sf-make" data-unhide="' + esc(p.id) + '">' + t("重新显示") + "</button>";
    if (p.lesson) return '<span class="sf-les" data-s="has" title="' + esc(t("有讲解")) + '">' + PR.icon("check", "sm") + "<span>" + t("讲解") + "</span></span>";
    return '<button type="button" class="sf-btn sf-make" data-lesson="' + esc(p.id) + '">' + t("生成讲解") + "</button>";
  }
  function answerHtml(p) {
    const a = p.answer || {}, from = { book: t("书上的答案"), user: t("你填的答案"), ai: t("AI 解出的答案，需要确认") }[a.from] || "";
    if (!a.from) return '<button type="button" class="sf-ans none" data-form="' + esc(p.id) + '" data-focus="answer" title="' + esc(t("填写答案")) + '">' + t("答案？") + "</button>";
    if (!S.showAnswers) return "";
    return '<span class="sf-ans" data-from="' + esc(a.from) + '" title="' + esc(from + ": " + S.plain(S.answerText(p))) + '">' + (a.no ? "<i>" + (CIRC[a.no - 1] || a.no) + "</i>" : '<span class="sf-at">' + S.rich(U.brief(a.text)) + "</span>") + "</span>";
  }
  const item = (attr, text, more) => '<button type="button" role="menuitem" ' + attr + (more || "") + ">" + esc(text) + "</button>";
  function menuHtml(p) {
    const id = '="' + esc(p.id) + '"', busy = !!S.jobFor("lesson", p.id), reading = S.jobFor("read", p.id) ? " disabled" : "";
    return '<div class="sf-menu" role="menu">' + item("data-ask" + id, t("重新识别这道题…"), reading) + item("data-range" + id, t("重新框选范围…"), reading) + item("data-form" + id, t("手动修改…")) + "<hr>" +
      item("data-lesson" + id, p.lesson ? t("重新生成讲解") : t("生成讲解"), busy ? " disabled" : "") + (p.lesson ? item("data-dropl" + id, t("删除讲解")) : "") + item("data-hide" + id, t("隐藏这道题")) + "</div>";
  }
  /* 줄 아래로 펴지는 것: 다시 읽기의 한마디, 확인이 필요한 까닭 */
  function underHtml(p) {
    const id = esc(p.id);
    if (asking === p.id) return '<form class="sf-under" data-askform="' + id + '"><label for="sfAsk">' + t("哪里读错了？告诉 AI 会读得更准（可以不写）") + '</label><input id="sfAsk" class="sf-input" maxlength="300" autocomplete="off" placeholder="' + esc(t("例：第 3 个选项的指数错了")) + '" value="' + esc(askVal) + '">' +
      '<button type="submit" class="sf-btn sf-strong">' + t("重新识别") + '</button><button type="button" class="sf-btn" data-closeunder="' + id + '">' + t("取消") + "</button></form>";
    if (expandedHistory === p.id) {
      const list = data().state.marks?.[p.id] || [];
      const due = PR.studySchedule.recall([p], { [p.id]: list });
      const next = due.later[0]?.next;
      const when = next ? t("下次复习 · {date}", { date: next.toLocaleDateString() }) : due.due.length ? t("今天复习") : "";
      return '<div class="sf-under sf-history">' + list.map((m, i) =>
        '<span>' + esc((i + 1) + " · " + new Date(m.at).toLocaleDateString() + " " + MARK[m.mark]) + '</span>'
      ).join("") + '<b>' + esc(when) + '</b></div>';
    }
    if (why !== p.id) return "";
    const list = (state.needs.get(p.id) || []).map((k) => WHY[k](p));
    if (p.stale) list.push(t("做完讲解以后，这道题改过了。"));
    return '<div class="sf-under"><p>' + esc(list.join(" ")) + "</p>" + (list.length > (p.stale ? 1 : 0)
      ? '<button type="button" class="sf-btn" data-ask="' + id + '">' + t("重新识别…") + '</button><button type="button" class="sf-btn" data-form="' + id + '">' + t("手动修改…") + '</button><button type="button" class="sf-btn" data-okay="' + id + '">' + t("这样是对的") + "</button>" : "") +
      (p.stale ? '<button type="button" class="sf-btn" data-lesson="' + id + '">' + t("重新生成讲解") + "</button>" : "") + '<button type="button" class="sf-x" data-closeunder="' + id + '" aria-label="' + esc(t("关闭")) + '">' + PR.icon("x", "sm") + "</button></div>";
  }
  function row(p, how) {
    const marks = (data().state.marks || {})[p.id] || [], mark = marks.length ? marks[marks.length - 1].mark : "", id = esc(p.id), name = esc(labelOf(p)), on = picked.has(p.id);
    const recent = marks.slice(-3).map(m => MARK[m.mark]).join(" ");
    const history = t("最近的复习：{marks}", { marks: recent });
    const need = (state.needs.has(p.id) || p.stale) && kind !== "hidden";
    return '<div class="sf-prob' + (on ? " is-on" : "") + (flash === p.id ? " sf-flash" : "") + '" data-id="' + id + '">' +
      '<label class="sf-check"><input type="checkbox" data-pickone="' + id + '"' + (on ? " checked" : "") + ' aria-label="' + name + '"></label>' +
      '<button type="button" class="sf-no" data-locate="' + id + '" title="' + esc(t("在原书里看这道题")) + '">' + (how === "book" ? esc(t("{no} 题", { no: p.no || "?" })) : name) + "</button>" +
      '<button type="button" class="sf-main" data-learn="' + id + '"><span class="sf-q">' + S.rich(U.brief(p.text)) + "</span></button>" +
      '<div class="sf-side">' + (need ? '<button type="button" class="sf-need" data-why="' + id + '" aria-expanded="' + (why === p.id) + '">' + (state.needs.has(p.id) ? t("待确认") : t("题目改过")) + "</button>" : "") + answerHtml(p) +
      (mark ? '<button type="button" class="sf-mark" data-history="' + id + '" aria-expanded="' + (expandedHistory === p.id) + '" data-m="' + mark + '" aria-label="' + esc(history) + '" title="' + esc(history) + '">' + recent + "</button>" : "") + lessonHtml(p) +
      (kind === "hidden" ? "" : '<button type="button" class="sf-more" data-more="' + id + '" aria-haspopup="true" aria-expanded="' + (menu === p.id) + '" aria-label="' + esc(t("这道题的选项")) + '" title="' + esc(t("这道题的选项")) + '">' + PR.icon("more") + "</button>") + "</div>" +
      (menu === p.id ? menuHtml(p) : "") + underHtml(p) + "</div>";
  }
  function groupHtml(g, how, open) {
    const ids = g.rows.map((p) => p.id), cover = P.coverage(picked, ids), needs = g.rows.filter((p) => state.needs.has(p.id)).length, lost = how === "book" && kind === "all" && !query.trim() ? state.gaps.get(g.page) || [] : [];
    const name = how === "book" ? t("第 {n} 页", { n: g.page }) : g.topic || t("其他"), key = esc(g.key), finding = how === "book" && S.jobFor("scan", g.page);
    return '<div class="sf-gh"><label class="sf-check"><input type="checkbox" data-pickall="' + key + '" data-cover="' + cover + '"' + (cover === "all" ? " checked" : "") + ' aria-label="' + esc(t("全选：{name}", { name })) + '"></label>' +
      '<button type="button" class="sf-gt" data-fold="' + key + '" aria-expanded="' + open + '">' + PR.icon("chevron", "sm") + "<b>" + esc(name) + "</b><span>" + esc(t("{n} 道题", { n: g.rows.length })) + "</span>" + (needs ? "<em>" + esc(t("待确认 {n}", { n: needs })) + "</em>" : "") + "</button>" +
      (how === "book" && kind !== "hidden" ? '<button type="button" class="sf-btn sf-quiet" data-rescan="' + g.page + '"' + (finding ? " disabled" : "") + ">" + (finding ? t("正在找题") : t("重新查找这一页")) + "</button>" : "") + "</div>" +
      (lost.length ? '<p class="sf-gap">' + esc(t("好像少了 {list} 题。", { list: lost.join(", ") })) + ' <button type="button" class="sf-btn" data-addon="' + g.page + '">' + t("在原书上框选") + "</button></p>" : "") +
      (open ? '<div class="sf-rows">' + g.rows.map((p) => row(p, how)).join("") + "</div>" : "");
  }

  /* ---------- 그리기 ---------- */
  function draw() {
    const d = data(), how = S.order(), problems = S.ordered(), had = d.problems.length + (d.hidden || []).length;
    state = PR.studyCheck.check(PR.studySchedule.order(d.problems, "book"));
    const sets = U.kinds(problems, d.hidden, state.needs);
    if (kind !== "all" && !sets[kind].length) kind = "all";
    shown = P.filter(sets[kind], query);
    const all = new Set([...d.problems, ...(d.hidden || [])].map((p) => p.id));
    picked = new Set([...picked].filter((id) => all.has(id)));
    $(".sf-head").hidden = !had;
    const NAMES = { all: t("全部"), none: t("没有讲解"), check: t("待确认"), hidden: t("已隐藏") };
    $(".sf-chipset").innerHTML = Object.keys(NAMES).filter((k) => k === "all" || sets[k].length).map((k) => '<button type="button" data-kind="' + k + '" aria-pressed="' + (k === kind) + '">' + esc(NAMES[k]) + " <span>" + sets[k].length + "</span></button>").join("");
    box.querySelectorAll("[data-order]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.order === how)));
    const groups = U.groups(shown, how), o = { narrow: !!query.trim() || kind !== "all", total: problems.length, page }, open = groups.map((g) => U.isOpen(g, opened, o));
    const fold = $(".sf-foldall"), any = open.some(Boolean);
    fold.hidden = groups.length < 2; fold.textContent = any ? t("全部收起") : t("全部展开"); fold.dataset.foldall = any ? "close" : "open";
    const none = $(".sf-nothing"); none.hidden = !had || shown.length > 0; none.textContent = t("没有符合的题。");
    patch(groups, how, open);
    bar();
  }
  /* 묶음마다 견주어 달라진 것만 갈아 끼운다. 누르던 단추·쓰던 칸의 초점은 지킨다 */
  function patch(groups, how, open) {
    const host = $(".sf-groups"), a = document.activeElement, inside = a && host.contains(a), old = new Map([...host.children].map((el) => [el.dataset.g, el]));
    const attr = inside && ["pickone", "pickall", "locate", "learn", "history", "more", "lesson", "unhide", "why", "fold", "rescan", "form", "ask"].find((k) => a.dataset[k] !== undefined);
    const sel = attr ? "[data-" + attr + '="' + CSS.escape(a.dataset[attr]) + '"]' : a && a.id === "sfAsk" ? "#sfAsk" : "", caret = sel === "#sfAsk" ? a.selectionStart : 0;
    const rowOf = inside && a.closest(".sf-prob") ? a.closest(".sf-prob").dataset.id : "";
    let prev = null;
    groups.forEach((g, i) => {
      const html = groupHtml(g, how, open[i]);
      let el = old.get(g.key);
      if (!el) { el = document.createElement("section"); el.className = "sf-group"; el.dataset.g = g.key; }
      old.delete(g.key);
      if (el._html !== html) { el.innerHTML = html; el._html = html; el.querySelectorAll('[data-cover="some"]').forEach((c) => { c.indeterminate = true; }); }
      el.classList.toggle("is-here", how === "book" && g.page === page);
      const at = prev ? prev.nextSibling : host.firstChild;
      if (at !== el) host.insertBefore(el, at);
      prev = el;
    });
    old.forEach((el) => el.remove());
    if (inside && !host.contains(document.activeElement)) {
      const back = (sel && host.querySelector(sel)) || (rowOf && host.querySelector('[data-more="' + CSS.escape(rowOf) + '"]'));
      if (back) { back.focus({ preventScroll: true }); if (back.id === "sfAsk") back.setSelectionRange(caret, caret); }
    }
  }
  /* 아래 띠: 고른 문제로 할 수 있는 일만 */
  let dropping = false;
  const withLessons = rows => rows.filter(p => p.lesson);
  function bar() {
    const el = $(".sf-bar"), rows = chosen(), again = withLessons(rows).length, make = rows.length - again, hid = kind === "hidden";
    const b = (act, text, cls) => '<button type="button" class="sf-btn' + (cls || "") + '" data-do="' + act + '">' + esc(text) + "</button>";
    const html = !rows.length ? "" : '<b class="sf-bar-n">' + esc(t("已选 {n} 道题", { n: rows.length })) + "</b>" + (hid ? b("show", t("重新显示"), " sf-strong")
      : (make ? b("make", t("生成讲解 {n}", { n: make }), " sf-strong") : "") + (again ? b("again", t("重新生成讲解 {n}", { n: again })) : "") + b("read", t("重新识别题目")) + b("hide", t("隐藏"))) +
      (again ? b("drop", t("删除讲解 {n}", { n: again }), " is-danger") : "") +
      '<button type="button" class="sf-x" data-do="none" aria-label="' + esc(t("取消选择")) + '" title="' + esc(t("取消选择")) + '">' + PR.icon("x", "sm") + "</button>";
    if (el._html !== html) { const f = el.contains(document.activeElement) && document.activeElement.dataset.do; el.innerHTML = el._html = html; const back = f && el.querySelector('[data-do="' + f + '"]'); if (back) back.focus({ preventScroll: true }); }
    el.hidden = !html;
    const drop = el.querySelector('[data-do="drop"]');
    if (drop) drop.disabled = dropping;
  }
  const chosen = () => [...(S.data ? S.data.problems : []), ...((S.data && S.data.hidden) || [])].filter((p) => picked.has(p.id));
  const redraw = (now) => F.paint("list", now);
  const focus = (attr, id) => { const el = box.querySelector("[data-" + attr + '="' + CSS.escape(id) + '"]'); if (el) el.focus({ preventScroll: true }); };

  /* ---------- 동작 ---------- */
  async function fix(ids, set) {
    try { ids.forEach((id) => S.op({ op: "fix", problem: id, set }, true)); await S.flush(); await S.load(); } catch (err) { F.say(err.message, true); }
  }
  async function hide(ids, on) {
    ids.forEach((id) => picked.delete(id));
    await fix(ids, { hidden: on });
    if (on) PR.toast(esc(t("已隐藏 {n} 道题", { n: ids.length })), { label: t("撤销"), fn: () => fix(ids, { hidden: false }) }, 10000);
  }
  /* 해설 만들기. again: 이미 있는 것을 다시. 여럿이면 드는 시간과 사용량을 먼저 알린다 */
  async function make(ids, again) {
    const n = ids.length, wait = t("新讲解出来之前，仍然可以看现在的讲解。");
    if ((again || n > 1) && !(await PR.confirm(n > 1 ? { title: again ? t("重新生成 {n} 个讲解？", { n }) : t("生成 {n} 个讲解？", { n }), body: (again ? wait + " " : "") + t("一个要几分钟，会用掉模型用量。连续失败 3 次，剩下的就会停下。"), ok: again ? t("重新生成") : t("生成讲解") }
      : { title: t("重新生成讲解？"), body: wait + " " + t("重新生成会用掉模型用量。"), ok: t("重新生成") }))) return;
    try {
      for (const part of P.chunk(ids)) await S.run("lesson", again ? { problems: part, again: true } : { problems: part });
      ids.forEach((id) => picked.delete(id)); redraw();
    } catch (err) { F.say(err.message, true); PR.toast(esc(err.message)); }
  }
  async function dropSelected(rows) {
    const ids = withLessons(rows).map(p => p.id);
    if (dropping || !ids.length) return;
    // Selection survives searches and folded groups. Freeze the scope before the dialog opens.
    const visible = new Set(Array.from(box.querySelectorAll("[data-pickone]"), input => input.dataset.pickone));
    const outside = ids.filter(id => !visible.has(id)).length;
    const busy = new Set(ids.filter(id => S.jobFor("lesson", id)));
    const answer = await PR.confirm({
      title: t("删除选中的 {n} 个讲解？", { n: ids.length }),
      body: [
        outside && t("包括当前列表中看不到的 {n} 个讲解。", { n: outside }),
        busy.size && t("正在制作的 {n} 个也会停止。", { n: busy.size }),
        t("题目、标记、对话和笔记都会保留。"),
      ].filter(Boolean).join(" "),
      danger: true, ok: busy.size ? t("停止并删除") : t("删除讲解"),
      alt: busy.size && busy.size < ids.length ? t("只删除其余的") : "",
    });
    if (!answer) return;
    const targets = answer === "alt" ? ids.filter(id => !busy.has(id)) : ids;
    dropping = true;
    bar();
    try {
      // One batch gives Undo the full selection, including lessons from other pages.
      const result = await S.dropLessons(targets, { stop: busy.size > 0 && answer !== "alt" });
      result.dropped.forEach(id => picked.delete(id));
      if (!picked.has(last)) last = "";
    } catch (err) {
      // A failed file move can leave part of the batch in the trash.
      try { await S.load(); } catch { /* report the original error */ }
      F.say(err.message, true);
      PR.toast(esc(err.message + " " + t("请在讲解管理中检查已删除的讲解。")));
    } finally {
      dropping = false;
      redraw(true);
    }
  }
  async function bulk(what) {
    const rows = chosen(), ids = rows.map((p) => p.id);
    if (what === "none") { picked = new Set(); return redraw(true); }
    if (what === "make") return make(rows.filter((p) => !p.lesson).map((p) => p.id), false);
    if (what === "again") return make(withLessons(rows).map((p) => p.id), true);
    if (what === "drop") return dropSelected(rows);
    if (what === "hide") return hide(ids, true);
    if (what === "show") return hide(ids, false);
    if (what === "read") {
      if (ids.length > 1 && !(await PR.confirm({ title: t("重新识别 {n} 道题？", { n: ids.length }), body: t("只放大这些题重新读一遍，结果先给你看，确认后才会改。会用掉一些模型用量。"), ok: t("重新识别") }))) return;
      for (const part of P.chunk(ids)) await PR.studyReread.ask(part, "");
      picked = new Set(); redraw();
    }
  }
  box.addEventListener("click", (e) => { shift = e.shiftKey; }, true);
  box.addEventListener("change", (e) => {
    const d = e.target.dataset, rows = shown.map((p) => p.id);
    if (d.pickone) { picked = P.toggle(picked, rows, d.pickone, e.target.checked, shift ? last : ""); last = d.pickone; }
    else if (d.pickall) { const g = U.groups(shown, S.order()).find((x) => x.key === d.pickall); g.rows.forEach((p) => (e.target.checked ? picked.add(p.id) : picked.delete(p.id))); last = ""; }
    else return;
    redraw(true);
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b && b.dataset;
    if (!b) { if (menu && !e.target.closest(".sf-menu")) { menu = ""; redraw(true); } return; }
    const shut = () => { menu = ""; };
    if (d.order) return S.set({ order: d.order });
    if (d.kind) { kind = d.kind; picked = new Set(); redraw(true); const el = box.querySelector('[data-kind="' + kind + '"]'); return el && el.focus(); }
    if (d.foldall) { const on = d.foldall === "open"; opened = new Map(U.groups(shown, S.order()).map((g) => [g.key, on])); return redraw(true); }
    if (d.fold) { opened.set(d.fold, b.getAttribute("aria-expanded") !== "true"); return redraw(true); }
    if (d.goreads !== undefined) return PR.studyReread.show();
    if (d.learn) return S.go({ mode: "learn", problem: d.learn });
    if (d.locate) return PR.emit("study-locate", { problem: d.locate });
    if (d.rescan) return PR.studyReread.page(+d.rescan);
    if (d.addon) return PR.studyRange.open({ page: +d.addon });
    if (d.more) { menu = menu === d.more ? "" : d.more; why = ""; redraw(true); const first = box.querySelector(".sf-menu button"); return first ? first.focus({ preventScroll: true }) : focus("more", d.more); }
    if (d.history) {
      expandedHistory = expandedHistory === d.history ? "" : d.history;
      why = asking = "";
      return redraw(true);
    }
    if (d.why || d.ask) expandedHistory = "";
    if (d.why) { why = why === d.why ? "" : d.why; asking = ""; return redraw(true); }
    if (d.closeunder) { why = asking = askVal = ""; redraw(true); return focus("more", d.closeunder); }
    if (d.ask) { shut(); asking = d.ask; askVal = why = ""; redraw(true); const el = $("#sfAsk"); return el && el.focus(); }
    if (d.okay) { why = ""; return fix([d.okay], { ok: true }); }
    if (d.range) { shut(); redraw(true); return PR.studyRange.open({ problem: d.range }); }
    if (d.form) { shut(); redraw(true); return PR.studyForm.open({ problem: d.form, focus: d.focus }); }
    if (d.lesson) { shut(); redraw(true); focus("more", d.lesson); return make([d.lesson], !!(S.problem(d.lesson) || {}).lesson); }
    if (d.dropl) { shut(); return S.dropLessons([d.dropl], { stop: true }).catch((err) => F.say(err.message, true)); }
    if (d.hide) { shut(); return hide([d.hide], true); }
    if (d.unhide) return hide([d.unhide], false);
    if (d.do) return bulk(d.do);
  });
  box.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = e.target.dataset.askform;
    if (!id) return;
    const hint = askVal.trim();
    asking = askVal = ""; redraw(true); focus("more", id);
    await PR.studyReread.ask([id], hint);
  });
  box.addEventListener("input", (e) => {
    if (e.target.id === "sfAsk") askVal = e.target.value;
    if (e.target.classList.contains("sf-search")) { query = e.target.value; redraw(true); }
  });
  box.addEventListener("keydown", (e) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.closest(".sf-menu")) {
      const rows = [...box.querySelectorAll(".sf-menu button:not(:disabled)")], i = rows.indexOf(e.target);
      e.preventDefault(); return rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length].focus();
    }
    if (e.key !== "Escape") return;
    const id = menu || asking || why;
    if (id) { e.stopPropagation(); menu = asking = why = askVal = ""; redraw(true); return focus("more", id); }
    if (picked.size) { e.stopPropagation(); picked = new Set(); redraw(true); }
  });
  document.addEventListener("pointerdown", (e) => { if (menu && !e.target.closest(".sf-menu, [data-more]")) { menu = ""; redraw(true); } });

  /* ---------- 책과 같이 움직인다 ---------- */
  /* 책에서 문제 상자를 눌렀거나, 새로 넣은 문제: 그 줄을 펴서 가운데로 옮기고 잠깐 강조한다 */
  function reveal(id) {
    const p = S.problem(id);
    if (!p) return;
    if (!shown.some((x) => x.id === id)) { query = ""; kind = "all"; $(".sf-search").value = ""; }
    const g = U.groups(P.filter(S.ordered(), query), S.order()).find((x) => x.rows.some((q) => q.id === id));
    if (g) opened.set(g.key, true);
    clearTimeout(flashTimer); flash = id; redraw(true);
    const el = box.querySelector('.sf-prob[data-id="' + CSS.escape(id) + '"]');
    if (el) { const a = root.getBoundingClientRect(), r = el.getBoundingClientRect(); root.scrollTo({ top: root.scrollTop + r.top - a.top - (root.clientHeight - r.height) / 2, behavior: F.smooth() }); }
    flashTimer = setTimeout(() => { flash = ""; redraw(); }, 1200);
  }
  PR.on("study-found", ({ problem }) => reveal(problem));
  /* 책을 넘기면 그 쪽 묶음으로 따라간다. 목록을 만지는 동안（커서가 목록 위） 에는 표시만 바꾼다 */
  let following = 0;
  PR.on("study-book-page", (n) => {
    if (n === page || S.now.mode !== "find") { page = n; return; }
    page = n;
    clearTimeout(following);
    following = setTimeout(() => {
      redraw(true);
      if (root.matches(":hover") || root.contains(document.activeElement)) return;
      const el = $(".sf-group.is-here"), head = $(".sf-head");
      if (!el) return;
      const a = root.getBoundingClientRect(), r = el.getBoundingClientRect(), top = head.offsetHeight + 8;
      if (r.top < a.top + top || r.top > a.bottom - 120) root.scrollTo({ top: root.scrollTop + r.top - a.top - top, behavior: F.smooth() });
    }, 250);
  });
  PR.on("study-reads", (n) => { const b = $(".sf-readchip"); b.hidden = !n; b.textContent = t("重新识别的结果 {n}", { n }); });
  F.painter("list", draw);
  PR.on("study-data", () => redraw());
  PR.on("study-jobs", () => redraw());
})(window.PR);
