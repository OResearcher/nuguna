/* 문제집 모드: 모델과 추론 강도 고르기（#stEngine）. 역할은 둘: scan（문제 찾기）, lesson（설명과 "왜?"）.
   버튼 하나에 설명 AI의 지금 값을 "Claude Sonnet 5.5 · 中"처럼 보이고, 누르면 역할별 목록이 뜬다.
   "문서에 질문하기"와 같은 목록（/api/chat/models）과 같은 단계（PR.chatEffort）를 쓰고, 고른 값은 문서마다 저장한다.
   문서에서 고르지 않은 역할은 설정 값（응답의 study）, 그것도 없으면 기본 모델을 쓴다. */
(function (PR) {
  "use strict";
  const E = PR.studyEngine = {};
  const ROLES = ["scan", "lesson"];
  const noStudy = () => ({ scan: { model: "", effort: "" }, lesson: { model: "", effort: "" } });
  let models = [], dflt = "", catalog = {}, studyCfg = noStudy(), loaded = false, open = false, asked = 0, sig = "";

  /* 저장된 모델이 목록에 없거나 쓸 수 없으면 기본 모델 */
  const usable = (m) => m && m.ready !== false;
  E.resolve = (list, def, saved) =>
    list.find((m) => m.id === saved && usable(m)) || list.find((m) => m.id === def && usable(m)) || list.find(usable) || list[0] || null;
  E.levels = (m, cat) => (m ? PR.chatEffort.levels(m, cat) : []);
  /* 이 모델이 받지 못하는 값은 기본("")으로 본다 */
  E.effort = (m, saved, cat) => (E.levels(m, cat).includes(saved) ? saved : "");
  E.fallback = (m, cat) => (m ? PR.chatEffort.fallback({ catalog: cat, chatOptions: {} }, m) : "");
  /* 버튼 글: 모델 이름 + " · " + 지금 쓰는 추론 강도 이름（강도가 없는 모델은 이름만） */
  E.text = function (m, saved, cat) {
    if (!m) return "";
    if (!E.levels(m, cat).length) return m.label;
    const v = E.effort(m, saved, cat) || E.fallback(m, cat);
    return v ? m.label + " · " + PR.chatEffort.label(v) : m.label;
  };
  /* 이 역할에 쓰일 모델과 추론 강도（서버 jobs.py 와 같은 규칙） */
  E.pick = function (role, doc, list, def, study) {
    const set = (study && study[role]) || {}, own = doc.model || "";
    const model = E.resolve(list, def, own || set.model || "");
    const from = model && model.id === own ? "doc" : model && !own && model.id === set.model ? "settings" : "default";
    return { model, effort: doc.effort || (own ? "" : set.effort || ""), from };
  };
  /* 고르기: 모델을 바꾸면 추론은 기본으로. id ""는 "설정 따름" */
  E.chooseModel = (role, id) => PR.study.set({ [role + "_model"]: id, [role + "_effort"]: "" });
  E.chooseEffort = (role, v) => PR.study.set({ [role + "_effort"]: v });

  const picked = (role, doc) => E.pick(role, doc || PR.study.roleSetting(role), models, dflt, studyCfg);
  const textOf = (p) => E.text(p.model, p.effort, catalog);
  /* 질문 창·문제 목록이 쓰는 "모델 · 단계" 글. 아직 못 받았으면 "" */
  E.summary = (role) => (loaded === true ? textOf(picked(role)) : "");

  const root = document.getElementById("stEngine");
  if (!root) return;
  const esc = PR.esc;

  const option = (role, id, on, off, name, sub) =>
    '<button type="button" role="radio" class="se-opt" data-role="' + role + '" data-model="' + esc(id) + '" aria-checked="' + on + '"' + (off ? ' aria-disabled="true"' : "") +
    "><span><b>" + esc(name) + "</b><small>" + esc(sub) + "</small></span>" + (on ? PR.icon("check", "sm") : "") + "</button>";

  function groupHtml(role, title, hint) {
    const doc = PR.study.roleSetting(role), now = picked(role, doc), m = now.model, follow = !doc.model;
    const list = option(role, "", follow, false, PR.t("跟随设置"), textOf(picked(role, { model: "", effort: "" }))) +
      models.map((x) => {
        const off = x.ready === false;
        const sub = off ? x.hint : [x.source, x.id === dflt ? PR.t("默认") : ""].filter(Boolean).join(" · ");
        return option(role, x.id, !follow && !!m && x.id === m.id, off, x.label, sub);
      }).join("");
    const levels = E.levels(m, catalog);
    /* "기본"을 골랐을 때 실제로 쓰일 단계: 설정 따름이면 설정 값이 먼저 */
    const fb = E.effort(m, follow ? (studyCfg[role] || {}).effort : "", catalog) || E.fallback(m, catalog);
    const effort = E.effort(m, doc.effort, catalog);
    const chip = (v, text, sub) => '<button type="button" role="radio" class="se-chip" data-role="' + role + '" data-effort="' + v + '" aria-checked="' + (effort === v) + '">' + esc(text) + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</button>";
    const eff = levels.length
      ? '<div class="se-effort"><span class="se-h" id="seEffortH-' + role + '">' + PR.t("思考强度") + '</span><div class="se-chips" role="radiogroup" aria-labelledby="seEffortH-' + role + '">' +
        chip("", PR.t("默认"), fb ? PR.chatEffort.label(fb) : "") + levels.map((v) => chip(v, PR.chatEffort.label(v))).join("") + "</div></div>"
      : "";
    return '<div class="se-group"><div class="se-title" id="seH-' + role + '">' + esc(title) + "</div>" + (hint ? '<p class="se-hint">' + esc(hint) + "</p>" : "") +
      '<div class="se-list" role="radiogroup" aria-labelledby="seH-' + role + '">' + list + "</div>" + eff + "</div>";
  }

  /* 설명에 넣을 그림 종류（study/visuals）. 없으면 둘 다 켬 */
  E.visuals = () => Object.assign({ manim: true, archify: true }, PR.study.setting("visuals", {}));
  const toggle = (key, text, on) => '<button type="button" role="switch" class="se-switch" data-visual="' + key + '" aria-checked="' + on + '"><span>' + esc(text) + '</span><i aria-hidden="true"></i></button>';
  function visualsHtml() {
    const v = E.visuals();
    return '<div class="se-group"><div class="se-title" id="seH-visuals">' + esc(PR.t("讲解里的图")) + '</div><p class="se-hint">' + esc(PR.t("开启后，AI 会在需要的场景做出来放进去。制作会多花一些时间。")) + "</p>" +
      '<div role="group" aria-labelledby="seH-visuals">' + toggle("manim", PR.t("讲解里加入视频（Manim）"), v.manim) +
      '<p class="se-hint">' + esc(PR.t("每个概念做一个讲清“为什么”的视频。一个大约需要 10～15 分钟。")) + "</p>" + toggle("archify", PR.t("讲解里加入图解"), v.archify) + "</div></div>";
  }
  const popHtml = () =>
    '<div class="se-pop" id="sePop" role="group" aria-label="' + PR.t("模型和思考强度") + '">' +
    groupHtml("scan", PR.t("找题用的模型")) + groupHtml("lesson", PR.t("讲解用的模型"), PR.t("讲解和“为什么”的回答都用它")) + visualsHtml() +
    '<p class="se-note">' + PR.t("强度越高越慢，用量越多。") + "</p>" +
    (PR.openSettings ? '<button type="button" class="se-link" data-act="settings">' + PR.t("默认值在设置里改") + "</button>" : "") + "</div>";

  /* 값이 바뀌면（처음 받음·고르기·설정 저장） 알린다 */
  function announce() {
    if (loaded !== true) return;
    const next = JSON.stringify(ROLES.map((r) => [E.summary(r), PR.study.roleSetting(r)]));
    if (next !== sig) { sig = next; PR.emit("study-engine"); }
  }

  function render() {
    const now = loaded === true ? picked("lesson") : null, m = now && now.model;
    const at = document.activeElement && root.contains(document.activeElement) ? document.activeElement : null;
    const pop = root.querySelector(".se-pop"), scrolled = pop ? pop.scrollTop : 0;
    const label = m ? textOf(now) : PR.t("选择模型");
    let title = PR.t("选择模型和思考强度");
    if (m) {
      const scan = textOf(picked("scan"));
      title = scan === label ? label : PR.t("找题：{scan} / 讲解：{lesson}", { scan, lesson: label });
    }
    root.innerHTML = '<button type="button" class="btn se-btn" aria-haspopup="true" aria-expanded="' + open + '"' + (open ? ' aria-controls="sePop"' : "") + ' title="' + esc(title) + '"' + (m ? "" : " disabled") + ">" + PR.icon("sparkle", "se-ico") +
      '<span class="se-label">' + esc(m ? m.label.replace(/^Claude /, "") : label) + "</span>" + (m && label !== m.label ? '<span class="se-level">' + esc(label.slice(m.label.length).trim()) + "</span>" : "") + PR.icon("chevron", "sm") + "</button>" + (open && m ? popHtml() : "");
    const next = root.querySelector(".se-pop");
    if (next) next.scrollTop = scrolled;
    if (at) {
      const d = at.dataset, role = '[data-role="' + d.role + '"]';
      const again = d.model !== undefined ? role + '[data-model="' + d.model + '"]' : d.effort !== undefined ? role + '[data-effort="' + d.effort + '"]' : d.visual ? '[data-visual="' + d.visual + '"]' : d.act ? '[data-act="' + d.act + '"]' : ".se-btn";
      const el = root.querySelector(again); if (el) el.focus();
    }
    announce();
  }
  function setOpen(v, focusBtn) {
    open = v; render();
    if (v) (root.querySelector('[role="radio"][aria-checked="true"]') || root.querySelector(".se-pop button")).focus();
    else if (focusBtn) root.querySelector(".se-btn").focus();
  }

  root.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("se-btn")) return setOpen(!open);
    if (t.dataset.model !== undefined) { if (t.getAttribute("aria-disabled") !== "true") { E.chooseModel(t.dataset.role, t.dataset.model); render(); } return; }
    if (t.dataset.effort !== undefined) { E.chooseEffort(t.dataset.role, t.dataset.effort); render(); return; }
    if (t.dataset.visual) { const v = E.visuals(), k = t.dataset.visual; PR.study.set({ visuals: Object.assign(v, { [k]: !v[k] }) }); render(); return; }
    if (t.dataset.act === "settings") { setOpen(false); PR.openSettings("chat"); }
  });
  root.addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return setOpen(false, true); }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const items = [...root.querySelectorAll('.se-pop button:not([aria-disabled="true"])')], i = items.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    items[(i + step + items.length) % items.length].focus();
  });
  root.addEventListener("focusout", (e) => { if (open && e.relatedTarget && !root.contains(e.relatedTarget)) setOpen(false); });
  document.addEventListener("pointerdown", (e) => { if (open && !root.contains(e.target)) setOpen(false); });

  async function load() {
    const n = ++asked;
    try {
      const [m, c] = await Promise.all([PR.api("/api/chat/models"), PR.api("/api/engines").catch(() => ({}))]);
      if (n !== asked) return;
      models = m.models || []; dflt = m.default || ""; catalog = c.models || {}; studyCfg = m.study || noStudy();
    } catch (err) { if (n !== asked) return; }  /* 다시 받기에 실패하면 먼저 받은 목록을 그대로 쓴다 */
    loaded = true; render();
  }
  PR.on("study-data", () => { if (!loaded) { loaded = "loading"; load(); } else if (loaded !== "loading") render(); });
  PR.on("settings-saved", () => { if (loaded) load(); });
  render();
})(window.PR);
