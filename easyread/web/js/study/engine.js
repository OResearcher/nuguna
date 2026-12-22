/* 문제집 모드: 모델과 추론 강도 고르기（#stEngine）. 역할은 둘: scan（문제 찾기）, lesson（설명과 "왜?"）.
   버튼 하나에 설명 AI의 지금 값을 "Claude Sonnet 5.5 · 中"처럼 보이고, 누르면 역할별 목록이 뜬다.
   "문서에 질문하기"와 같은 목록（/api/chat/models）과 같은 단계（PR.chatEffort）를 쓰고, 고른 값은 문서마다 저장한다.
   문서에서 고르지 않은 역할은 설정 값（응답의 study）, 그것도 없으면 기본 모델을 쓴다. */
(function (PR) {
  "use strict";
  const E = PR.studyEngine = {};
  const ROLES = ["scan", "lesson"];
  const noStudy = () => ({ scan: { model: "", effort: "" }, lesson: { model: "", effort: "" } });
  let tab = "lesson", models = [], dflt = "", catalog = {}, studyCfg = noStudy(), loaded = false, open = false, asked = 0, sig = "";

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
  /* 이름에서 "Claude "를 뗀다: 묶음 머리글이 이미 말한다 */
  E.short = (s) => String(s || "").replace(/Claude (?=(?:Opus|Sonnet|Haiku|Fable))/g, "");
  /* 출처별 묶음: 처음 나온 차례대로, 출처가 없으면 "" */
  E.groups = function (list) {
    const out = [];
    (list || []).forEach((m) => {
      const k = m.source || "";
      let g = out.find((x) => x.source === k);
      if (!g) out.push((g = { source: k, items: [] }));
      g.items.push(m);
    });
    return out;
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

  const row = (cls, role, attrs, inner) => '<button type="button" role="radio" class="' + cls + '" data-role="' + role + '"' + attrs + ">" + inner + "</button>";

  /* 모델 한 줄: 이름만 보이고 출처는 묶음 머리글이 말한다 */
  function modelRow(role, x, on) {
    const off = x.ready === false, isDef = x.id === dflt;
    const label = x.label + " · " + (x.source || "") + (isDef ? ", " + PR.t("默认") : "");
    return row("se-opt", role, ' data-model="' + esc(x.id) + '" aria-checked="' + on + '"' + (off ? ' aria-disabled="true"' : "") + ' aria-label="' + esc(label) + '"',
      '<span class="se-name">' + esc(E.short(x.label)) + "</span>" + (isDef ? '<span class="se-badge">' + esc(PR.t("默认")) + "</span>" : "") +
      (off ? '<span class="se-sub">' + esc(x.hint || "") + "</span>" : "") + (on ? PR.icon("check", "sm") : ""));
  }

  function panelHtml(role) {
    const doc = PR.study.roleSetting(role), m = picked(role, doc).model, follow = !doc.model;
    const follows = row("se-opt se-follow", role, ' data-model="" aria-checked="' + follow + '"',
      '<span class="se-name">' + esc(PR.t("跟随设置")) + '</span><span class="se-sub">' + esc(E.short(textOf(picked(role, { model: "", effort: "" })))) + "</span>" + (follow ? PR.icon("check", "sm") : ""));
    const groups = E.groups(models).map((g) =>
      '<div class="se-group" role="presentation">' + (g.source ? '<div class="se-group-h" aria-hidden="true">' + esc(g.source) + "</div>" : "") +
      g.items.map((x) => modelRow(role, x, !follow && !!m && x.id === m.id)).join("") + "</div>").join("");
    const levels = E.levels(m, catalog);
    /* "기본"을 골랐을 때 실제로 쓰일 단계: 설정 따름이면 설정 값이 먼저 */
    const fb = E.effort(m, follow ? (studyCfg[role] || {}).effort : "", catalog) || E.fallback(m, catalog);
    const effort = E.effort(m, doc.effort, catalog);
    const seg = (v, text) => '<button type="button" role="radio" class="se-seg-opt" data-role="' + role + '" data-effort="' + v + '" aria-checked="' + (effort === v) + '">' + esc(text) + "</button>";
    const eff = levels.length
      ? '<section class="se-sec se-effort" aria-labelledby="seEffortH"><h3 class="se-h" id="seEffortH">' + esc(PR.t("思考强度")) + '</h3>' +
        '<div class="se-seg" role="radiogroup" aria-labelledby="seEffortH" style="--n:' + (levels.length + 1) + '">' + seg("", PR.t("默认")) + levels.map((v) => seg(v, PR.chatEffort.label(v))).join("") + "</div>" +
        (effort === "" && fb ? '<p class="se-seg-note">' + esc(PR.t("默认是{level}", { level: PR.chatEffort.label(fb) })) + "</p>" : "") + "</section>"
      : "";
    return (role === "lesson" ? '<p class="se-hint">' + esc(PR.t("讲解和“为什么”的回答都用它")) + "</p>" : "") +
      '<section class="se-sec se-models" aria-labelledby="seModelH"><h3 class="se-h" id="seModelH">' + esc(PR.t("模型")) + '</h3><div class="se-list" role="radiogroup" aria-labelledby="seModelH">' + follows + groups + "</div></section>" +
      eff + (role === "lesson" ? visualsHtml() : "");
  }

  /* 설명에 넣을 그림 종류（study/visuals）. 없으면 다이어그램만 켬. 영상은 해설마다 하나라 오래 걸려 직접 켤 때만 */
  E.visuals = () => Object.assign({ manim: false, archify: true }, PR.study.setting("visuals", {}));
  const toggle = (key, name, sub, on) => '<button type="button" role="switch" class="se-switch" data-visual="' + key + '" aria-checked="' + on + '"><span class="se-switch-text"><span class="se-name">' + esc(name) + "</span>" +
    (sub ? '<span class="se-sub">' + esc(sub) + "</span>" : "") + '</span><i aria-hidden="true"></i></button>';
  function visualsHtml() {
    const v = E.visuals();
    return '<section class="se-sec se-visuals" aria-labelledby="seH-visuals"><h3 class="se-h" id="seH-visuals">' + esc(PR.t("讲解里的图")) + "</h3>" +
      toggle("structured", PR.t("连贯讲解"), PR.t("先核对解题依据，再串起步骤。仅用于新生成的讲解。"), PR.study.setting("structured", true)) +
      toggle("manim", PR.t("讲解里加入视频（Manim）"), PR.t("对有可用模板的讲解自动制作视频。"), v.manim) + toggle("archify", PR.t("讲解里加入图解"), "", v.archify) +
      '<p class="se-hint">' + esc(PR.t("开启后，AI 会在需要的场景做出来放进去。制作会多花一些时间。")) + "</p></section>";
  }
  const tabHtml = (role, title) => '<button type="button" role="tab" class="se-role" id="seTab-' + role + '" data-tab="' + role + '" aria-selected="' + (tab === role) + '" aria-controls="sePanel" tabindex="' + (tab === role ? 0 : -1) + '">' +
    '<span class="se-role-name">' + esc(title) + '</span><span class="se-role-val">' + esc(E.short(textOf(picked(role)))) + "</span></button>";
  const popHtml = () =>
    '<div class="se-pop st-glass" id="sePop" role="group" aria-label="' + esc(PR.t("模型和思考强度")) + '">' +
    '<div class="se-roles" role="tablist" aria-label="' + esc(PR.t("模型和思考强度")) + '">' + tabHtml("scan", PR.t("找题用的模型")) + tabHtml("lesson", PR.t("讲解用的模型")) + "</div>" +
    '<div class="se-panel" id="sePanel" role="tabpanel" aria-labelledby="seTab-' + tab + '">' + panelHtml(tab) + "</div>" +
    '<div class="se-foot"><p class="se-note">' + esc(PR.t("强度越高越慢，用量越多。")) + "</p>" +
    (PR.openSettings ? '<button type="button" class="se-link" data-act="settings">' + esc(PR.t("默认值在设置里改")) + "</button>" : "") + "</div></div>";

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
      '<span class="se-label">' + esc(m ? E.short(m.label) : label) + "</span>" + (m && label !== m.label ? '<span class="se-level">' + esc(label.slice(m.label.length).trim()) + "</span>" : "") + PR.icon("chevron", "sm") + "</button>" + (open && m ? popHtml() : "");
    const next = root.querySelector(".se-pop");
    if (next) next.scrollTop = scrolled;
    if (at) {
      const d = at.dataset, role = '[data-role="' + d.role + '"]';
      const again = d.tab ? '[data-tab="' + d.tab + '"]' : d.model !== undefined ? role + '[data-model="' + d.model + '"]' : d.effort !== undefined ? role + '[data-effort="' + d.effort + '"]' : d.visual ? '[data-visual="' + d.visual + '"]' : d.act ? '[data-act="' + d.act + '"]' : ".se-btn";
      const el = root.querySelector(again); if (el) el.focus();
    }
    announce();
  }
  function setOpen(v, focusBtn) {
    open = v; render();
    if (v) (root.querySelector('[role="tab"][aria-selected="true"]') || root.querySelector(".se-pop button")).focus();
    else if (focusBtn) root.querySelector(".se-btn").focus();
  }

  root.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("se-btn")) return setOpen(!open);
    if (t.dataset.tab) { tab = t.dataset.tab; render(); const nt = root.querySelector('[data-tab="' + tab + '"]'); if (nt) nt.focus(); return; }
    if (t.dataset.model !== undefined) { if (t.getAttribute("aria-disabled") !== "true") { E.chooseModel(t.dataset.role, t.dataset.model); render(); } return; }
    if (t.dataset.effort !== undefined) { E.chooseEffort(t.dataset.role, t.dataset.effort); render(); return; }
    if (t.dataset.visual) {
      const v = E.visuals(), k = t.dataset.visual;
      PR.study.set(k === "structured" ? { structured: !PR.study.setting(k, true) } : { visuals: Object.assign(v, { [k]: !v[k] }) });
      render(); root.querySelector('[data-visual="' + k + '"]')?.focus(); return;
    }
    if (t.dataset.act === "settings") { setOpen(false); PR.openSettings("chat"); }
  });
  root.addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return setOpen(false, true); }
    const cur = document.activeElement;
    if (cur && cur.dataset && cur.dataset.tab && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      tab = ROLES[(ROLES.indexOf(tab) + (e.key === "ArrowRight" ? 1 : -1) + ROLES.length) % ROLES.length];
      render();
      const nt = root.querySelector('[data-tab="' + tab + '"]'); if (nt) nt.focus();
      return;
    }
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
