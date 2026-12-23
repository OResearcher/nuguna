/* 다시 읽은 결과（.sf-reads）: 다시 찾은 쪽, 다시 읽은 문제, 손으로 잡은 범위. 서버는 결과를 바로 넣지 않고（study/reread.py） 여기서 보여 준 뒤
   고른 줄만 넣는다. 책 그림과 지금 것·새것을 나란히 놓아 눈으로 견주게 한다. */
(function (PR) {
  "use strict";
  const U = PR.studyRereadUtil = {
    /* 처음부터 골라 두는 줄: 바뀐 것과 새것. 이번에 안 보인 문제는 사람이 골라야만 숨긴다 */
    preset: (rows) => rows.filter((r) => r.state === "changed" || r.state === "new").map((r) => r.row),
    count: (rows) => rows.reduce((o, r) => { o[r.state]++; return o; }, { same: 0, changed: 0, new: 0, gone: 0 }),
  };
  const F = PR.studyFinder, root = document.getElementById("stFind"), box = root && root.querySelector(".sf-reads");
  if (!box) return;
  const S = PR.study, esc = PR.esc, t = PR.t;
  const chosen = new Map();  // 결과 → 고른 줄들. 같은 쪽을 또 찾으면 at 이 달라져 새로 시작한다
  let busy = "", known = null;
  const R = PR.studyReread = {};
  const reads = () => (S.data && S.data.reads) || [];
  const keyOf = (d) => d.key + "@" + d.at;
  const picks = (d) => { const k = keyOf(d); if (!chosen.has(k)) chosen.set(k, new Set(U.preset(d.rows))); return chosen.get(k); };

  const run = async (kind, body, said) => {
    try { await S.run(kind, body); F.say(said); PR.toast(esc(said)); return true; } catch (err) { F.say(err.message, true); PR.toast(esc(err.message)); return false; }
  };
  /* 문제들만 다시 읽기 */
  R.ask = (ids, hint) => run("read", { problems: ids, hint: hint || "" }, t("开始重新识别了。结果会先给你看。"));
  /* 쪽 전체를 다시 찾기 */
  R.page = (n) => run("scan", { pages: [n], again: true }, t("开始重新查找第 {n} 页了。结果会先给你看。", { n }));
  R.show = () => { box.scrollIntoView({ behavior: F.smooth(), block: "start" }); const h = box.querySelector("h3"); if (h) h.focus({ preventScroll: true }); };

  /* ---------- 그리기 ---------- */
  const NAMES = { no: () => t("编号"), text: () => t("题目"), choices: () => t("选项"), answer: () => t("答案"), boxes: () => t("范围") };
  const none = () => '<span class="sr-none">' + t("（没有）") + "</span>";
  function value(q, field) {
    if (field === "choices") return (q.choices || []).length ? "<ol>" + q.choices.map((c) => "<li>" + S.rich(c) + "</li>").join("") + "</ol>" : none();
    if (field === "answer") return S.answerText(q) ? S.rich(S.answerText(q)) : none();
    if (field === "boxes") return S.clip(q) || none();
    return q[field] ? S.rich(q[field]) : none();
  }
  function changed(r) {
    return [...r.fields].sort((a, b) => (b === "boxes") - (a === "boxes")).map((k) => '<div class="sr-field"><h5>' + esc(NAMES[k]()) + '</h5><div class="sr-now"><span class="sr-tag">' + t("现在") + "</span>" + value(r.now, k) + '</div><div class="sr-next"><span class="sr-tag">' + t("新的") + "</span>" + value(r.next, k) + "</div></div>").join("");
  }
  const whole = (q) => '<div class="sr-whole"><p>' + S.rich(q.text) + "</p>" + (q.choices.length ? value(q, "choices") : "") + (S.answerText(q) ? '<p class="sr-ans"><span class="sr-tag">' + t("答案") + "</span>" + value(q, "answer") + "</p>" : "") + "</div>";
  function rowHtml(d, r) {
    const q = r.next || r.now, on = picks(d).has(r.row), id = "sr-" + d.key + "-" + r.row, one = d.rows.length === 1;
    const tag = { changed: d.kind === "add" ? t("已有的题") : t("有变化"), new: t("新找到"), gone: t("这次没看到") }[r.state];
    const head = '<span class="sr-no">' + esc(t("{no} 题", { no: q.no || "?" })) + '</span><span class="sr-state" data-s="' + r.state + '">' + esc(tag) + "</span>" + (r.state === "gone" ? '<span class="sr-note">' + esc(t("保持不变。选中就会隐藏它。")) + "</span>" : "");
    return '<li class="sr-row" data-s="' + r.state + '">' + (one ? '<div class="sr-head">' + head + "</div>"
      : '<label class="sr-head" for="' + esc(id) + '"><input type="checkbox" id="' + esc(id) + '" data-readpick="' + esc(d.key) + '" data-row="' + esc(r.row) + '"' + (on ? " checked" : "") + ">" + head + "</label>") +
      (r.state === "gone" ? '<p class="sr-line">' + S.rich(PR.studyListUtil.brief(q.text)) + "</p>" : (r.fields.includes("boxes") ? "" : S.clip(q)) + (r.state === "new" ? whole(q) : changed(r))) + "</li>";
  }
  function title(d) {
    if (d.kind === "page") return t("重新查找了第 {n} 页", { n: d.page });
    const now = d.kind === "problem" && d.rows[0] && d.rows[0].now;
    return now ? t("重新识别了第 {page} 页 {no} 题", { page: d.page, no: now.no || "?" }) : t("读了第 {n} 页框选的范围", { n: d.page });
  }
  function card(d) {
    const c = U.count(d.rows), rows = d.rows.filter((r) => r.state !== "same"), n = rows.length, one = d.rows.length === 1, got = one ? n : picks(d).size, off = busy === d.key ? " disabled" : "", key = esc(d.key);
    const sum = [[c.same, t("没变 {n}", { n: c.same })], [c.changed, t("有变化 {n}", { n: c.changed })], [c.new, t("新找到 {n}", { n: c.new })], [c.gone, t("没看到 {n}", { n: c.gone })]].filter((x) => x[0]).map((x) => x[1]).join(" · ");
    const go = !n ? "" : '<button type="button" class="sf-btn sf-strong" data-take="' + key + '"' + (off || (got ? "" : " disabled")) + ">" + esc(one ? (rows[0].state === "new" ? t("加进题目") : t("换成新的")) : t("采用选中的 {n} 项", { n: got })) + "</button>";
    return '<article class="sr-card" data-key="' + key + '"><header><h3 tabindex="-1">' + esc(title(d)) + "</h3>" + (one && n ? "" : '<span class="sr-sum">' + esc(sum) + "</span>") + "</header>" +
      (d.hint ? '<p class="sr-hint">' + esc(t("你告诉 AI 的：{text}", { text: d.hint })) + "</p>" : "") + (n ? '<ul class="sr-rows">' + rows.map((r) => rowHtml(d, r)).join("") + "</ul>" : '<p class="sr-line">' + esc(t("和现在的一样，没有要改的。")) + "</p>") +
      '<footer>' + go + '<button type="button" class="sf-btn" data-leave="' + key + '"' + off + ">" + (n ? (one && rows[0].state === "new" ? t("不加") : t("保持不变")) : t("知道了")) + "</button>" +
      (one && n ? '<button type="button" class="sf-btn sf-quiet" data-edit="' + key + '"' + off + ">" + t("改一下再用…") + "</button>" : "") + "</footer></article>";
  }
  function draw() {
    const list = reads(), a = document.activeElement, at = a && box.contains(a) && (a.id ? "#" + CSS.escape(a.id) : ["take", "leave", "edit"].filter((k) => a.dataset[k]).map((k) => "[data-" + k + '="' + CSS.escape(a.dataset[k]) + '"]')[0]);
    const html = list.map(card).join("");
    box.hidden = !list.length;
    if (box._html !== html) { box.innerHTML = html; box._html = html; const back = at && box.querySelector(at); if (back) back.focus({ preventScroll: true }); }
    PR.emit("study-reads", list.length);
  }

  /* ---------- 고르고 넣기 ---------- */
  const doc = (key) => reads().find((d) => d.key === key);
  async function finish(key, path, body, said) {
    const lead = box.getBoundingClientRect().top;
    busy = key; F.paint("reads", true);
    try {
      const r = await S.api(path, body);
      await S.load();
      if (said) said(r);
    } catch (err) { F.say(err.message, true); PR.toast(esc(err.message)); await S.load().catch(() => {}); }
    busy = ""; F.paint("reads", true);
    if (lead < 0 && !box.hidden) R.show();
  }
  box.addEventListener("change", (e) => {
    const d = e.target.dataset, r = d.readpick && doc(d.readpick);
    if (!r) return;
    const set = picks(r);
    if (e.target.checked) set.add(d.row); else set.delete(d.row);
    F.paint("reads", true);
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button"), d = b && b.dataset;
    if (!b) return;
    if (d.take) {
      const r = doc(d.take), rows = r.rows.length === 1 ? [r.rows[0].row] : [...picks(r)];
      return finish(d.take, "take", { key: r.key, at: r.at, rows }, (got) => { PR.toast(esc(t("已更新 {n} 道题", { n: got.problems.length }))); if (got.problems.length === 1) PR.emit("study-found", { problem: got.problems[0] }); });
    }
    if (d.leave) return finish(d.leave, "leave", { key: d.leave });
    if (d.edit) {  // 새로 읽은 글을 손으로 다듬어 넣는다. 저장하면 이 결과는 치운다
      const r = doc(d.edit), next = r.rows[0].next, id = r.rows[0].id;
      return PR.studyForm.open({ problem: id, regions: S.places(next), draft: next }).then((saved) => { if (saved) finish(r.key, "leave", { key: r.key }); });
    }
  });

  F.painter("reads", draw);
  PR.on("study-data", () => {
    F.paint("reads");
    const now = new Set(reads().map(keyOf)), fresh = known && [...now].some((k) => !known.has(k));
    known = now;
    if (fresh) F.say("");
    if (fresh) PR.toast(esc(t("重新识别的结果出来了")), { label: t("查看"), fn: () => { if (S.now.mode !== "find") S.go({ mode: "find" }); F.paint("reads", true); R.show(); } }, 8000);
  });
})(window.PR);
