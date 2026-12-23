/* 문제를 손으로 고치거나 넣는 창: 책 그림을 보며 번호·글·보기·답을 쓴다. 쓰는 대로 수식이 그려진다.
   있는 문제는 고친 칸만 fix 로 보내고（책에서 읽은 것은 그대로 남는다）, 새 문제는 POST study/add 로 넣는다. */
(function (PR) {
  "use strict";
  const U = PR.studyFormUtil = {
    lines: (text) => String(text || "").split("\n").map((x) => x.replace(/^\s*(?:[\u2460-\u2473]|\(?\d{1,2}[.)](?=\s))\s*/, "").trim()).filter(Boolean),
    one: (choices) => (choices || []).map((c) => c.replace(/\s*\n\s*/g, " ")).join("\n"),  // 보기 → 한 줄에 하나
    /* 달라진 칸만. 글·보기·답의 뜻이 바뀌었으면 changed（옛 해설을 가린다） */
    diff(old, now) {
      const set = {}, a = old.answer || {}, b = now.answer;
      if (now.no !== (old.no || "")) set.no = now.no;
      if (now.text !== (old.text || "").trim()) set.text = now.text;
      if (JSON.stringify(now.choices) !== JSON.stringify(U.lines(U.one(old.choices)))) set.choices = now.choices;
      if (b.no !== (a.no || 0) || (!b.no && b.text !== (a.text || ""))) set.answer = b;
      if ("text" in set || "choices" in set || "answer" in set) set.changed = true;
      return set;
    },
  };
  if (PR.mode !== "study" || !document.getElementById("stFind")) return;
  const S = PR.study, F = PR.studyFinder, esc = PR.esc, t = PR.t;

  /* o: {problem（id）, regions（새 문제의 자리）, draft（미리 채울 글）, focus: "answer"} → 저장했으면 true */
  function open(o) {
    return new Promise((done) => {
      const p = o.problem ? S.problem(o.problem) : null, v = o.draft || p || { no: "", text: "", choices: [], answer: {} }, a = v.answer || {};
      const pic = S.clip(o.regions && o.regions.length ? asProblem(o.regions) : p);
      const box = PR.el("dialog", { class: "sp-form st-glass", "aria-labelledby": "spTitle" }, '<form method="dialog"><h2 id="spTitle">' + esc(p ? t("修改第 {page} 页 {no} 题", { page: p.page, no: p.no || "?" }) : t("手动添加题目")) + "</h2>" +
        '<div class="sp-body">' + (pic ? '<div class="sp-pic">' + pic + "</div>" : "") +
        '<div class="sp-two"><label>' + esc(t("编号")) + '<input class="input" name="no" maxlength="20" autocomplete="off"></label><label>' + esc(t("答案（选项编号或答案文字）")) + '<input class="input" name="answer" autocomplete="off"></label></div>' +
        "<label>" + esc(t("题目")) + '<textarea class="input" name="text" rows="4" maxlength="4000"></textarea></label><label>' + esc(t("选项（一行一个，没有就空着）")) + '<textarea class="input" name="choices" rows="5"></textarea></label>' +
        '<p class="sp-tip">' + esc(t("公式写在 $ 和 $ 之间，例如 $\\frac{L}{R}$")) + '</p><div class="sp-look" aria-label="' + esc(t("预览")) + '"></div></div><p class="sp-err" role="alert" hidden></p>' +
        '<div class="sp-acts"><button type="button" class="btn" data-sp="close">' + esc(t("取消")) + '</button><button type="submit" class="btn accent">' + esc(t("保存")) + "</button></div></form>");
      const form = box.querySelector("form"), f = form.elements, err = box.querySelector(".sp-err");
      f.no.value = v.no || ""; f.text.value = v.text || ""; f.choices.value = U.one(v.choices); f.answer.value = a.no ? String(a.no) : a.text || "";
      const read = () => { const choices = U.lines(f.choices.value); return { no: f.no.value.trim(), text: f.text.value.trim(), choices, answer: F.parseAnswer(f.answer.value, choices) }; };
      const look = () => { const n = read(); box.querySelector(".sp-look").innerHTML = "<p>" + S.rich(n.text) + "</p>" + (n.choices.length ? "<ol>" + n.choices.map((c, i) => "<li" + (n.answer.no === i + 1 ? ' class="on"' : "") + ">" + S.rich(c) + "</li>").join("") + "</ol>" : ""); };
      const start = JSON.stringify(read());
      let saved = false;
      const shut = async (ask) => {
        if (ask && JSON.stringify(read()) !== start && !(await PR.confirm({ title: t("不保存就关闭？"), body: t("刚才写的会丢掉。"), ok: t("关闭"), danger: true }))) return;
        box.close(); box.remove(); done(saved);
      };
      form.addEventListener("input", look);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const now = read(), go = form.querySelector('[type="submit"]');
        if (!now.text) { err.textContent = t("请写下题目内容"); err.hidden = false; return f.text.focus(); }
        go.disabled = true; err.hidden = true;
        try {
          if (p) {
            const set = U.diff(p, now);
            if (o.regions && o.draft) { const own = asProblem(o.regions, p.page); if (JSON.stringify(S.places(own)) !== JSON.stringify(S.places(p))) { set.boxes = own.boxes; set.more = own.more; } }
            if (Object.keys(set).length) { S.op({ op: "fix", problem: p.id, set: { ...set, ok: true } }, true); if (!(await S.flush())) throw new Error(t("保存失败，请再试一次")); }
          } else o.made = (await S.api("add", { regions: o.regions, set: now })).problem;
          await S.load();
          saved = true; shut();
          if (o.made) PR.emit("study-found", { problem: o.made });
        } catch (x) { err.textContent = x.message; err.hidden = false; go.disabled = false; }
      });
      box.addEventListener("cancel", (e) => { e.preventDefault(); shut(true); });
      box.addEventListener("click", (e) => { if (e.target.closest("[data-sp=close]")) shut(true); });
      box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
      document.body.append(box);
      look(); box.showModal();
      const first = o.focus === "answer" ? f.answer : f.text; first.focus(); if (first.select && o.focus) first.select();
    });
  }
  /* 끌어 잡은 자리들 → 문제의 page·boxes·more 모양 */
  function asProblem(regions, page) {
    const first = page || Math.min(...regions.map((r) => r.page)), rest = [...new Set(regions.map((r) => r.page))].filter((n) => n !== first).sort((x, y) => x - y), of = (n) => regions.filter((r) => r.page === n).map((r) => r.box);
    return { page: first, boxes: of(first), more: rest.map((n) => ({ page: n, boxes: of(n) })) };
  }
  PR.studyForm = { open };
})(window.PR);
