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
  /* problem 이 없으면 그 턴의 문제（fallback）를 쓴다 */
  function parse(text, fallback) {
    let d;
    try { d = JSON.parse(texSafe(text)); } catch (e) { return null; }
    if (d && typeof d.problem !== "string" && fallback) d.problem = fallback;
    const ok = d && typeof d.problem === "string" && Array.isArray(d.ops) && d.ops.length &&
      d.ops.every((o) => o && ["edit", "add", "remove"].includes(o.op) && (o.op !== "add" || o.scene));
    return ok ? d : null;
  }
  const turnProblem = (m) => (m.study && m.study.problem) || ((m.study_edits || [])[0] || {}).problem || S.now.problem || "";
  /* 이 블록이 저장되는 source. 턴이 있으면 "turn:<id>:b<n>"（n 은 nuguna-edit 블록끼리만 센 순서）, 옛 메시지는 카드 key */
  function sourceOf(ctx) {
    const m = ctx.message;
    if (!m.study_turn) return ctx.key;
    const at = +ctx.key.slice(ctx.key.lastIndexOf(":") + 1);
    const n = PR.chatBlocks.split(m.content).filter((p) => p.lang).slice(0, at + 1).filter((p) => p.lang === "nuguna-edit").length - 1;
    return "turn:" + m.study_turn + ":b" + Math.max(0, n);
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

  /* 옛 메시지（턴 없음）: 제안을 보고 [적용]을 누르는 흐름 그대로 */
  function renderManual(text, ctx) {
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

  /* 턴이 있는 메시지: 답이 끝나면 서버가 이미 적용했다. 상태 → 쓰는 중 / 적용하는 중 / 적용됨 / 되돌림 / 오류 */
  const btnOf = (act, label, key, cls, off) => '<button type="button" class="btn sm ' + cls + '" data-edit="' + act + '" data-key="' + esc(key) + '"' + (off ? " disabled" : "") + ">" + esc(label) + "</button>";
  function stateOf(ctx, spec) {
    const src = sourceOf(ctx), u = state(ctx.key), m = ctx.message;
    const hit = (history.get(spec.problem) || []).filter((h) => h.source === src).pop();
    const err = (m.study_edit_errors || []).find((e) => e.source === src);
    const evt = (m.study_edits || []).some((e) => e.source === src && !e.undone);
    if (!ctx.done) return { kind: "writing", src };
    if (u.undone || state(src).undone) return { kind: "undone", src };
    if (hit) return { kind: "applied", src, hit };
    if (u.error || err) return { kind: "error", src, text: u.error || err.message };
    // 저장된 답인데 기록에 없다 = 이미 되돌렸다. 방금 끝난 답은 기록을 다시 받을 때까지 기다린다
    if (m.id && history.has(spec.problem) && !evt && !asked.has(spec.problem)) return { kind: "undone", src };
    return { kind: "applying", src };
  }
  function render(text, ctx) {
    if (!ctx.message.study_turn) return renderManual(text, ctx);
    if (!ctx.done) return head(ctx.live ? note(t("正在写修改内容…")) : note(t("这条建议没生成完整，请再问一次"), "err"));
    const spec = parse(text, turnProblem(ctx.message));
    if (!spec) return head(note(t("这条建议读不出来，请再问一次"), "err"));
    const st = stateOf(ctx, spec), u = state(ctx.key), p = S.data && S.problem(spec.problem);
    if (st.kind === "writing") return head(note(t("正在写修改内容…")));
    if (st.kind === "applying") return head(note(t("应用中…")));
    const before = st.hit ? new Map(Object.entries(st.hit.before || {})) : scenesOf(S.lessons[spec.problem]);
    const ops = '<ul class="ch-edit-ops">' + spec.ops.map((op) => "<li>" + lineOf(op, before) + "</li>").join("") + "</ul>";
    const detail = st.kind === "applied" ? detailOf(spec, before) : "";
    const open = detail ? '<details data-key="' + esc(ctx.key) + '"' + (u.open ? " open" : "") + "><summary>" + esc(t("查看改动的文字")) + "</summary>" + detail + "</details>" : "";
    const off = u.busy;
    if (st.kind === "applied") {
      const away = p && S.now.problem !== spec.problem;
      return head(ops + open + (drawn(spec) && making(spec.problem) ? note(t("图还在生成中")) : "") +
        (away ? note(t("已应用到第 {page} 页 {no} 题", { page: p.page, no: p.no })) : "") + (u.error ? note(u.error, "err") : "") +
        '<div class="ch-edit-acts"><span class="ch-edit-done">' + PR.icon("check", "sm") + esc(t("已立即应用")) + "</span>" +
        (away ? btnOf("show", t("查看"), ctx.key, "quiet") : "") + btnOf("undo", off ? t("撤销中…") : t("撤销这次修改"), ctx.key, "quiet", off) + "</div>");
    }
    const again = btnOf("apply", off ? t("应用中…") : t("再次应用"), ctx.key, "", off);
    return head(ops + (st.kind === "error" ? note(st.text, "err") : "") +
      '<div class="ch-edit-acts">' + (st.kind === "undone" ? '<span class="ch-edit-done">' + esc(t("已撤销")) + "</span>" : "") + again + "</div>");
  }

  /* 도구로 고친 것（블록이 없는 source "turn:<id>:m…"）은 답 아래 한 줄씩 */
  const fed = new Map(); // 턴 id → 답 메시지（기록이 늦게 와도 그 자리를 다시 그리려고）
  const failed = new Set();
  function toolEdits(m) {
    const pid = turnProblem(m), pre = "turn:" + m.study_turn + ":m", seen = new Map();
    (m.study_edits || []).filter((e) => e.source.startsWith(pre) && !e.undone && !state(e.source).undone).forEach((e) => seen.set(e.source, e));
    (history.get(pid) || []).filter((h) => h.source.startsWith(pre)).forEach((h) => seen.set(h.source, Object.assign({ problem: pid }, seen.get(h.source), h)));
    return [...seen.values()];
  }
  PR.chatFoot = function (m) {
    if (!m.study_turn) return "";
    fed.set(m.study_turn, m);
    const pid = turnProblem(m);
    if (m.id && pid && !history.has(pid) && !asked.has(pid) && !failed.has(pid)) {
      const got = loadHistory(pid).then(repaintFoot, () => { failed.add(pid); }).finally(() => asked.delete(pid));
      asked.set(pid, got);
    }
    return '<div class="ch-foot" data-foot="' + esc(m.study_turn) + '">' + footRows(m) + "</div>";
  };
  function footRows(m) {
    return toolEdits(m).map((e) => {
      const n = (e.scenes || []).length || (e.removed || []).length;
      const show = e.show || (e.scenes || [])[0] || "", a = ' data-source="' + esc(e.source) + '" data-problem="' + esc(e.problem) + '" data-version="' + esc(String(e.version)) + '"';
      return '<div class="ch-edit-foot"><span class="ch-edit-done">' + PR.icon("check", "sm") + esc(n ? t("讲解已修改 · {n} 张", { n }) : t("讲解已修改")) + "</span>" +
        (show ? '<button type="button" class="btn sm quiet" data-foot-act="show"' + a + ' data-scene="' + esc(show) + '">' + esc(t("查看")) + "</button>" : "") +
        '<button type="button" class="btn sm quiet" data-foot-act="undo"' + a + (state(e.source).busy ? " disabled" : "") + ">" + esc(t("撤销这次修改")) + "</button></div>";
    }).join("");
  }
  function repaintFoot() {
    document.querySelectorAll(".ch-foot[data-foot]").forEach((el) => { const m = fed.get(el.dataset.foot); if (m) el.innerHTML = footRows(m); });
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
    const spec = ctx.done && parse(ctx.text, ctx.message.study_turn ? turnProblem(ctx.message) : "");
    if (!spec) return;
    const pid = spec.problem;
    if ((history.has(pid) && S.lessons[pid]) || asked.has(pid)) return;
    const got = Promise.all([loadHistory(pid), S.lesson(pid)]).then(() => PR.chatBlocks.repaint(), (e) => { state(ctx.key).error = e.message; PR.chatBlocks.repaint(); })
      .finally(() => asked.delete(pid));
    asked.set(pid, got);
  }

  /* 고친 설명을 제자리에서 다시 그린다（study-edited 한 번에 한 번）. 지금 그 문제를 배우는 중일 때만 장면을 옮긴다 */
  async function redraw(ev) {
    const pid = ev.problem, L = PR.studyLesson, show = ev.show || "";
    const here = S.now.problem === pid && S.now.mode === "learn";
    const was = here && L ? L.state().scenes.map((s) => s.id) : [], scene0 = S.now.scene;
    const c = (S.lessons[pid] || {}).concept; // 공통 개념의 장면을 보여 줄 때는 접힌 개념을 펼친다
    if (c && show.startsWith("concept/") && (S.setting("fold", {}) || {})[c.id] && show !== "concept/" + (c.short || {}).id) {
      S.set({ fold: Object.assign({}, S.setting("fold", {}), { [c.id]: false }) });
    }
    const shared = !!ev.undone || [].concat(ev.scenes || [], ev.removed || []).some((id) => String(id).startsWith("concept/"));
    await S.relesson(pid, shared);
    S.load().catch(() => {}); // 새 렌더 작업을 지켜본다
    if (!here || !L) return;
    const ids = L.state().scenes.map((s) => s.id);
    if (!ids.length) return;
    const near = ids[Math.max(0, Math.min(was.indexOf(scene0), ids.length - 1))];
    S.go({ mode: "learn", problem: pid, scene: ids.includes(show) ? show : ids.includes(scene0) ? scene0 : near });
    L.flash(ev.scenes);
  }
  /* AI 가 고친 것（source "turn:<id>:…"）이면 다시 그린 장면을 찍어 그 채팅에 돌려준다. AI 는 view 로 결과를 본다.
     그 문제를 보고 있지 않거나 찍을 그림이 없으면 image 없이 알린다（AI 가 기다리지 않게） */
  const frame = () => (typeof requestAnimationFrame === "function" ? new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))) : Promise.resolve());
  async function sendShot(ev) {
    const m = /^turn:([0-9a-f]{10}):/.exec(ev.source || "");
    if (!m) return;
    let s = null;
    if (S.now.problem === ev.problem && PR.studyLesson && PR.studyLesson.shot) {
      await frame();
      s = await PR.studyLesson.shot().catch(() => null);
    }
    await S.api("snapshot", { turn: m[1], problem: ev.problem, scene: s ? s.scene : "", source: ev.source, image: s ? s.image : null }).catch(() => {});
  }
  let pending = Promise.resolve();
  async function onEdited(ev) {
    if (ev.source) state(ev.source).undone = !!ev.undone;
    try { await Promise.all([loadHistory(ev.problem), redraw(ev)]); } catch (e) { say(e.message); }
    PR.chatBlocks.repaint(); repaintFoot();
    say(ev.undone ? t("已撤销") : t("讲解已修改"));
    await sendShot(ev);
  }
  PR.on("study-edited", (ev) => { pending = onEdited(ev); });

  async function run(key, undo) {
    const ctx = PR.chatBlocks.get(key), turn = !!(ctx && ctx.message.study_turn);
    const spec = ctx && parse(ctx.text, turn ? turnProblem(ctx.message) : "");
    const u = state(key);
    if (!spec || u.busy) return;
    const pid = spec.problem, src = sourceOf(ctx);
    u.busy = true; u.error = ""; PR.chatBlocks.repaint(key);
    try {
      // 옛 메시지는 적용하면서 그 문제의 배우기로 간다. 턴이 있는 메시지는 다른 문제면 옮기지 않는다
      if (!turn && (S.now.problem !== pid || S.now.mode !== "learn")) S.go({ mode: "learn", problem: pid });
      const before = scenesOf(await S.lesson(pid));
      const done = (history.get(pid) || []).filter((h) => h.source === src).pop();
      const d = await S.api("edit", undo ? { problem: pid, undo: done && done.version, source: src } : { problem: pid, ops: spec.ops, source: src });
      const scenes = d.scenes || [], added = undo ? "" : scenes.find((id) => !before.has(id));
      PR.emit("study-edited", { problem: pid, version: d.version, source: src, scenes, removed: d.removed || [], show: undo ? "" : added || scenes[0] || "", undone: undo || undefined });
      await pending;
      u.undone = undo;
    } catch (e) {
      u.error = undo ? t("没能撤销：{msg}", { msg: e.message }) : t("没能应用：{msg}", { msg: e.message });
      say(u.error);
    }
    u.busy = false; PR.chatBlocks.repaint();
    document.querySelector('[data-block="' + CSS.escape(key) + '"] [data-edit]')?.focus();
  }

  /* 답 아래 줄（도구로 고친 것）: [보기] 는 그 장면으로, [되돌리기] 는 그 고침만 */
  async function footUndo(b) {
    const d = b.dataset, u = state(d.source);
    if (u.busy) return;
    u.busy = true; b.disabled = true;
    try {
      await S.api("edit", { problem: d.problem, undo: d.version, source: d.source });
      PR.emit("study-edited", { problem: d.problem, version: d.version, source: d.source, undone: true });
      await pending;
    } catch (err) { say(t("没能撤销：{msg}", { msg: err.message })); }
    u.busy = false; repaintFoot();
  }
  document.addEventListener("click", (e) => {
    const f = e.target.closest("[data-foot-act]");
    if (f) return f.dataset.footAct === "undo" ? footUndo(f) : S.go({ mode: "learn", problem: f.dataset.problem, scene: f.dataset.scene });
    const b = e.target.closest("[data-edit]");
    if (!b) return;
    if (b.dataset.edit !== "show") return run(b.dataset.key, b.dataset.edit === "undo");
    const ctx = PR.chatBlocks.get(b.dataset.key), spec = ctx && parse(ctx.text, turnProblem(ctx.message));
    const hit = spec && (history.get(spec.problem) || []).filter((h) => h.source === sourceOf(ctx)).pop();
    if (spec) S.go({ mode: "learn", problem: spec.problem, scene: (hit && (hit.show || (hit.scenes || [])[0])) || "" });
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
