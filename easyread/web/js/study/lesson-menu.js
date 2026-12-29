/* 배우기의 ⋯ 메뉴: 다시 만들기（한마디 부탁과 함께）, 이전 해설로, 제작 기록, 해설 지우기, 해설 관리.
   지우기·되돌리기는 여기서도 관리 시트에서도 S.dropLessons / S.restoreLessons 하나를 쓴다. */
(function (PR) {
  "use strict";
  const S = PR.study;
  if (!S) return;
  const esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);

  /* ---------- 지우고 되살리기（어디서나 같은 길） ---------- */
  /* ids: 문제 id 목록 또는 "all". 묻지 않고 지우고 [되돌리기]를 준다. quiet 면 알림은 부른 쪽이 맡는다. → 서버의 답 {dropped, skipped, batch} */
  S.dropLessons = async function (ids, opts) {
    opts = opts || {};
    const r = await S.api("drop", { problems: ids, stop: !!opts.stop });
    r.dropped.forEach(S.forget);
    await S.load();
    if (!opts.quiet) {
      const n = r.dropped.length, skipped = r.skipped.length;
      const text = [
        n && (n > 1 ? t("已删除 {n} 个讲解", { n }) : t("已删除讲解")),
        skipped && t("已跳过正在制作的 {n} 个讲解", { n: skipped }),
      ].filter(Boolean).join(" · ");
      PR.toast(esc(text || t("没有选中讲解")), n ? { label: t("撤销"), fn: async () => {
        try {
          const { restored, kept } = await S.restoreLessons(r.batch);
          const message = t("已恢复 {n} 个讲解", { n: restored.length });
          PR.toast(esc(kept.length ? message + " · " + t("保留了 {n} 个新讲解", { n: kept.length }) : message));
        } catch (e) { PR.toast(esc(e.message)); }
      } } : null, 10000);
    }
    return r;
  };
  S.restoreLessons = async function (batch) {
    const r = await S.api("restore", { batch });
    r.restored.forEach(S.forget);
    await S.load();
    return r;
  };
  /* 이전 판으로. version 이 없으면 바로 앞 판. 되돌린 것도 새 판이라 다시 되돌릴 수 있다 */
  S.backLesson = async function (problem, version) {
    const r = await S.api("back", { problem, version: version || 0 });
    await S.refresh(problem);
    return r;
  };

  /* ---------- 메뉴 ---------- */
  const box = () => document.querySelector("#stLesson .st-more-pop"), button = () => document.querySelector("#stLesson [data-st-more]");
  const item = (act, text, more) => '<button type="button" class="st-more-item' + (act === "drop" ? " is-danger" : "") + '" data-more="' + act + '">' + esc(text) + (more ? "<span>" + esc(more) + "</span>" : "") + "</button>";
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(PR.lang === "zh" ? "zh-CN" : PR.lang, { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }); };

  function close(focus) {
    const el = box(); if (!el) return;
    el.remove();
    const b = button(); if (b) { b.setAttribute("aria-expanded", "false"); if (focus) b.focus(); }
  }
  function fill(html) { const el = box(); if (!el) return; el.innerHTML = html; const first = el.querySelector("textarea, button"); if (first) first.focus(); }
  async function open() {
    const el = document.createElement("div"), id = S.now.problem;
    el.className = "st-more-pop st-glass"; el.setAttribute("role", "group"); el.setAttribute("aria-label", t("讲解的更多操作"));
    document.querySelector("#stLesson .st-route").append(el);
    button().setAttribute("aria-expanded", "true");
    const making = !!S.jobFor("lesson", id);
    fill((making ? "" : item("redo", t("重新生成…"))) + item("versions", t("以前的讲解…")) + item("record", t("制作记录")) +
      (PR.toolLibrary ? item("tools", t("工具库")) : "") + item("drop", t("删除讲解")) + '<hr>' + item("manage", t("讲解管理")));
  }
  function redoHtml() {
    return '<form class="st-more-form"><label for="stRedo">' + esc(t("想怎么改？（可以不写）")) + '</label><textarea id="stRedo" rows="3" maxlength="500" placeholder="' + esc(t("例：从更简单的例子开始，多用 3D 图")) + '"></textarea>' +
      '<p class="st-more-note">' + esc(t("新讲解做好之前，现在的讲解会一直留着。")) + '</p><p class="st-err" role="alert" hidden></p><div class="st-more-go"><button type="button" class="st-quiet" data-more="close">' + esc(t("取消")) + '</button><button type="submit" class="st-btn">' + esc(t("重新生成")) + "</button></div></form>";
  }
  async function versions(id) {
    fill('<p class="st-more-note">' + esc(t("读取中…")) + "</p>");
    let rows = [];
    try { rows = (await S.api("history/" + encodeURIComponent(id))).versions; } catch (e) { return fill('<p class="st-err" role="alert">' + esc(e.message) + "</p>"); }
    fill(rows.length ? '<p class="st-more-note">' + esc(t("点一个就换成它。现在的讲解也会留在这里。")) + "</p>" + rows.map((h) =>
      '<button type="button" class="st-more-item" data-more="back" data-version="' + h.version + '">' + esc(S.plain(h.title)) + "<span>" + esc([when(h.at), PR.studyRecord.who(h), PR.studyRecord.how(h.from)].filter(Boolean).join(" · ")) + "</span></button>").join("") : '<p class="st-more-note">' + esc(t("没有以前的讲解")) + "</p>");
  }
  async function act(b) {
    const what = b.dataset.more, id = S.now.problem;
    if (what === "close") return close(true);
    if (what === "redo") return fill(redoHtml());
    if (what === "versions") return versions(id);
    if (what === "record") { close(true); return PR.studyRecord.open(id); }
    if (what === "tools") {
      close(true);
      const draft = S.jobFor("lesson", id) ? null : async request => {
        if (S.now.mode !== "learn" || S.now.problem !== id || S.jobFor("lesson", id)) return;
        await open();
        fill(redoHtml());
        const input = box().querySelector("textarea");
        input.value = request;
        input.focus();
      };
      return PR.toolLibrary.open(null, null, draft, S.problem(id)?.text);
    }
    if (what === "manage") { close(); return PR.studyManage.open(); }
    b.disabled = true;
    try {
      if (what === "drop") { close(); await S.dropLessons([id], { stop: true }); }
      if (what === "back") {
        close(); const r = await S.backLesson(id, +b.dataset.version);
        PR.toast(esc(t("已换成以前的讲解")), { label: t("撤销"), fn: () => S.backLesson(id, r.lesson.version - 1).catch((e) => PR.toast(esc(e.message))) }, 10000);
      }
    } catch (e) { PR.toast(esc(e.message)); }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("button");
    if (b && b.closest("#stLesson") && "stMore" in b.dataset) return void (box() ? close() : open());
    if (b && b.dataset.more && b.closest(".st-more-pop")) return void act(b);
    if (box() && !e.target.closest(".st-more-pop")) close();
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest && e.target.closest(".st-more-form");
    if (!form) return;
    e.preventDefault();
    const go = form.querySelector('[type="submit"]'), err = form.querySelector(".st-err");
    go.disabled = true; err.hidden = true;
    try { await PR.studyLesson.make({ again: true, request: form.querySelector("textarea").value.trim() }); close(true); } catch (x) { err.textContent = x.message; err.hidden = false; go.disabled = false; }
  });
  document.addEventListener("keydown", (e) => {
    if (!box()) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(true); }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const rows = Array.from(box().querySelectorAll(".st-more-item")), i = rows.indexOf(document.activeElement);
      if (i >= 0) { e.preventDefault(); e.stopPropagation(); rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length].focus(); }
    }
  }, true);
  PR.on("study-now", () => close());
})(window.PR);
