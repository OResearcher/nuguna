/* 문제집의 고치기 제안 카드（채팅의 nuguna-edit 블록）. 담당: W4.
   [적용] → POST study/edit → 설명 자료를 바꾸고 배우기의 그 장면으로. 적용했는지는 서버의 고친 기록（source=카드 key）으로 안다. */
(function (PR) {
  "use strict";
  if (PR.mode !== "study" || !PR.chatBlocks) return;
  const S = PR.study, esc = (s) => PR.esc(s), t = (s, v) => PR.t(s, v);
  const ui = new Map();      // key → {busy, error, undone, open}
  const history = new Map(); // 문제 id → [{version, source}]
  const asked = new Map();   // 문제 id → 받는 중
  const state = (key) => { if (!ui.has(key)) ui.set(key, {}); return ui.get(key); };

  /* JSON 문자열 안의 TeX 는 \\ 여야 한다. 모델이 한 번만 적은 것（\frac, \tau …）은 두 번으로 */
  const texSafe = (s) => s.replace(/(?<!\\)((?:\\\\)*)\\(?=(?:[a-mo-tv-zA-Z]|n(?:u|eq|abla|ot))[a-zA-Z])/g, "$1\\\\");
  function parse(text) {
    let d;
    try { d = JSON.parse(texSafe(text)); } catch (e) { return null; }
    const ok = d && typeof d.problem === "string" && Array.isArray(d.ops) && d.ops.length &&
      d.ops.every((o) => o && ["edit", "add", "remove"].includes(o.op) && (o.op !== "add" || o.scene));
    return ok ? d : null;
  }

  /* 화면에서 부르는 장면 id → 장면 */
  function scenesOf(d) {
    const out = new Map();
    ((d && d.lesson && d.lesson.scenes) || []).forEach((s) => { if (s.use !== "concept") out.set(s.id, s); });
    const c = (d && d.concept) || {};
    [].concat(c.short || [], c.scenes || []).forEach((s) => out.set("concept/" + s.id, s));
    return out;
  }
  const figName = (fig) => (!fig ? "" : fig.kind === "manim" ? t("视频") : fig.kind === "archify" ? t("图解") : t("图"));
  const drawn = (spec) => spec.ops.some((o) => ["manim", "archify"].includes((o.op === "add" ? o.scene : o).fig?.kind));
  const making = (pid) => ((PR.study && PR.study.data && PR.study.data.jobs) || [])
    .some((j) => j.kind === "render" && String(j.key).startsWith(pid + "/") && (j.state === "queued" || j.state === "running"));

  function lineOf(op, before) {
    const old = before.get(op.scene);
    const title = op.op === "add" ? op.scene.title || "" : (old && old.title) || op.title || op.scene; // 고치기 전 제목으로 부른다
    const kind = op.op === "add" ? figName(op.scene.fig) : figName(op.fig);
    const s = op.op === "add" ? t("新增一步“{title}”", { title }) : op.op === "remove" ? t("去掉“{title}”", { title }) : t("修改“{title}”", { title });
    return esc(s) + (kind ? ' <span class="ch-edit-kind">' + esc(kind) + "</span>" : "");
  }

  /* 펼치면 보이는 바뀌는 글 */
  function textOf(scene) {
    if (!scene) return "";
    return (scene.title ? "<p><b>" + S.rich(scene.title) + "</b></p>" : "") + S.paras(scene.body) +
      (scene.eq ? '<div class="ch-edit-eq">' + S.tex(scene.eq, true) + "</div>" : "");
  }
  function detailOf(spec, before) {
    const side = (label, html) => (html ? '<div class="ch-edit-side"><span>' + esc(label) + "</span><div>" + html + "</div></div>" : "");
    return spec.ops.map((op) => {
      const old = before.get(op.scene);
      if (op.op === "add") return side(t("改后"), textOf(op.scene));
      if (op.op === "remove") return side(t("改前"), textOf(old));
      const changed = {};
      ["title", "body", "eq"].forEach((k) => { if (k in op) changed[k] = op[k]; });
      const was = {};
      Object.keys(changed).forEach((k) => { if (old) was[k] = old[k]; });
      return side(t("改前"), textOf(was)) + side(t("改后"), textOf(changed));
    }).join("");
  }

  const head = (inner) => '<div class="ch-edit"><b class="ch-edit-title">' + PR.icon("edit", "sm") + esc(t("修改讲解的建议")) + "</b>" + inner + "</div>";
  const note = (s, cls) => '<p class="ch-edit-note' + (cls ? " " + cls : "") + '">' + esc(s) + "</p>";

  function render(text, ctx) {
    if (!ctx.done) return head(ctx.live ? note(t("正在准备修改建议…")) : note(t("这条建议没生成完整，请再问一次"), "err"));
    const spec = parse(text);
    if (!spec) return head(note(t("这条建议读不出来，请再问一次"), "err"));
    const u = state(ctx.key);
    const done = (history.get(spec.problem) || []).filter((h) => h.source === ctx.key).pop();
    // 적용했으면 지금 설명은 고친 뒤의 것이라, '전' 글은 서버의 고친 기록에서
    const before = done ? new Map(Object.entries(done.before || {})) : scenesOf(S.lessons[spec.problem]);
    const p = S.data && S.problem(spec.problem);
    const missing = S.data && !p;
    const detail = detailOf(spec, before);
    const btn = (act, label, cls) => '<button type="button" class="btn sm ' + cls + '" data-edit="' + act + '" data-key="' + esc(ctx.key) + '"' +
      (u.busy || !ctx.message.id || !history.has(spec.problem) || missing ? " disabled" : "") + ">" + esc(label) + "</button>";
    return head('<ul class="ch-edit-ops">' + spec.ops.map((op) => "<li>" + lineOf(op, before) + "</li>").join("") + "</ul>" +
      (detail ? '<details data-key="' + esc(ctx.key) + '"' + (u.open ? " open" : "") + "><summary>" + esc(t("查看改动的文字")) + "</summary>" + detail + "</details>" : "") +
      (missing ? note(t("找不到这道题"), "err") : "") +
      (p && !done && S.now.problem !== spec.problem ? note(t("这是第 {page} 页 {no} 题的建议，应用时会跳到那道题", { page: p.page, no: p.no })) : "") +
      (done && drawn(spec) && making(spec.problem) ? note(t("图还在生成中")) : "") +
      (u.error ? note(u.error, "err") : "") +
      '<div class="ch-edit-acts">' + (done ? '<span class="ch-edit-done">' + PR.icon("check", "sm") + esc(t("已应用")) + "</span>" + btn("undo", u.busy ? t("撤销中…") : t("撤销这次修改"), "")
        : (u.undone ? '<span class="ch-edit-done">' + esc(t("已撤销")) + "</span>" : "") + btn("apply", u.busy ? t("应用中…") : t("应用"), "accent")) + "</div>");
  }

  /* 상태 변화는 소리 내어 읽게（카드는 통째로 다시 그려지므로 알림 자리는 바깥에 둔다） */
  let live = null;
  function say(text) {
    if (!live) {
      live = document.createElement("div");
      live.className = "ch-edit-live"; live.setAttribute("aria-live", "polite");
      document.body.appendChild(live);
    }
    live.textContent = text;
  }

  async function loadHistory(pid) {
    const d = await S.api("edits/" + encodeURIComponent(pid));
    history.set(pid, d.edits || []);
  }
  function bind(el, ctx) {
    const spec = ctx.done && parse(ctx.text);
    if (!spec) return;
    const pid = spec.problem;
    if ((history.has(pid) && S.lessons[pid]) || asked.has(pid)) return;
    const got = Promise.all([loadHistory(pid), S.lesson(pid)]).then(() => PR.chatBlocks.repaint(), (e) => { state(ctx.key).error = e.message; PR.chatBlocks.repaint(); })
      .finally(() => asked.delete(pid));
    asked.set(pid, got);
  }

  /* 고친 설명을 다시 받고（relesson）배우기의 그 장면으로. d 는 study/edit 의 답 */
  async function adopt(pid, d, before, spec, undo) {
    const after = scenesOf(d);
    const added = undo ? "" : [...after.keys()].find((id) => !before.has(id));
    const touched = spec.ops.map((o) => o.scene).find((id) => typeof id === "string" && after.has(id));
    const kept = S.now.problem === pid && after.has(S.now.scene) ? S.now.scene : "";
    const scene = added || touched || kept;
    const c = d.concept;
    if (c && scene.startsWith("concept/") && (S.setting("fold", {}) || {})[c.id] && scene !== "concept/" + (c.short || {}).id) {
      S.set({ fold: Object.assign({}, S.setting("fold", {}), { [c.id]: false }) });
    }
    const shared = spec.ops.some((o) => String((o.op === "add" ? o.after : o.scene) || "").startsWith("concept/"));
    await S.relesson(pid, shared);
    S.go({ mode: "learn", problem: pid, scene });
    S.load().catch(() => {}); // 새 렌더 작업을 지켜본다
  }

  async function run(key, undo) {
    const ctx = PR.chatBlocks.get(key), spec = ctx && parse(ctx.text);
    const u = state(key);
    if (!spec || u.busy) return;
    const pid = spec.problem;
    u.busy = true; u.error = ""; PR.chatBlocks.repaint(key);
    try {
      if (S.now.problem !== pid) S.go({ mode: "learn", problem: pid });
      const before = scenesOf(await S.lesson(pid));
      const done = (history.get(pid) || []).filter((h) => h.source === key).pop();
      const d = await S.api("edit", undo ? { problem: pid, undo: done && done.version } : { problem: pid, ops: spec.ops, source: key });
      await adopt(pid, d, before, spec, undo);
      await loadHistory(pid);
      u.undone = undo;
      say(undo ? t("已撤销") : t("已应用"));
    } catch (e) {
      u.error = undo ? t("没能撤销：{msg}", { msg: e.message }) : t("没能应用：{msg}", { msg: e.message });
      say(u.error);
    }
    u.busy = false; PR.chatBlocks.repaint();
    document.querySelector('[data-block="' + CSS.escape(key) + '"] [data-edit]')?.focus();
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]");
    if (b) run(b.dataset.key, b.dataset.edit === "undo");
  });
  document.addEventListener("toggle", (e) => {
    const d = e.target;
    if (d.matches?.(".ch-edit details")) state(d.dataset.key).open = d.open;
  }, true);
  let problem = "";
  PR.on("study-now", (now) => { if (now.problem !== problem) { problem = now.problem; PR.chatBlocks.repaint(); } });

  PR.on("study-jobs", () => PR.chatBlocks.repaint());  // 그림이 다 만들어지면 '만드는 중'을 걷는다
  PR.chatBlocks.add("nuguna-edit", { render, bind });
})(window.PR);
