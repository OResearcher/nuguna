/* 문제집 모드: 모델과 추론 강도 고르기（#stEngine）.
   버튼 하나에 "Claude Sonnet 5.5 · 中"처럼 지금 값을 보이고, 누르면 목록이 뜬다.
   "문서에 질문하기"와 같은 목록（/api/chat/models）과 같은 단계（PR.chatEffort）를 쓰고, 고른 값은 문서마다 저장한다. */
(function (PR) {
  "use strict";
  const E = PR.studyEngine = {};
  let models = [], dflt = "", catalog = {}, loaded = false, open = false;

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
  /* 고르기: 모델을 바꾸면 추론은 기본으로 */
  E.chooseModel = (id) => PR.study.set({ model: id, effort: "" });
  E.chooseEffort = (v) => PR.study.set({ effort: v });

  const root = document.getElementById("stEngine");
  if (!root) return;
  const esc = PR.esc;
  const current = () => E.resolve(models, dflt, PR.study.setting("model", ""));

  function popHtml(m, effort) {
    const list = models.map((x) => {
      const off = x.ready === false, on = m && x.id === m.id;
      const sub = off ? x.hint : [x.source, x.id === dflt ? PR.t("默认") : ""].filter(Boolean).join(" · ");
      return '<button type="button" role="radio" class="se-opt" data-model="' + esc(x.id) + '" aria-checked="' + !!on + '"' + (off ? ' aria-disabled="true"' : "") + "><span><b>" + esc(x.label) + "</b><small>" + esc(sub) + "</small></span>" +
        (on ? PR.icon("check", "sm") : "") + "</button>";
    }).join("");
    const levels = E.levels(m, catalog);
    const fb = E.fallback(m, catalog);
    const chip = (v, text, sub) => '<button type="button" role="radio" class="se-chip" data-effort="' + v + '" aria-checked="' + (effort === v) + '">' + esc(text) + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</button>";
    const eff = levels.length
      ? '<div class="se-effort"><span class="se-h" id="seEffortH">' + PR.t("思考强度") + '</span><div class="se-chips" role="radiogroup" aria-labelledby="seEffortH">' +
        chip("", PR.t("默认"), fb ? PR.chatEffort.label(fb) : "") + levels.map((v) => chip(v, PR.chatEffort.label(v))).join("") + "</div></div>"
      : "";
    return '<div class="se-pop st-glass" id="sePop" role="group" aria-label="' + PR.t("模型和思考强度") + '"><div class="se-list" role="radiogroup" aria-label="' + PR.t("模型") + '">' + list + "</div>" + eff +
      '<p class="se-note">' + PR.t("用来找题和做讲解。强度越高越慢，用量越多。") + "</p>" +
      (PR.openSettings ? '<button type="button" class="se-link" data-act="settings">' + PR.t("打开设置") + "</button>" : "") + "</div>";
  }

  function render() {
    const m = current(), effort = m ? E.effort(m, PR.study.setting("effort", ""), catalog) : "";
    const key = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset : {};
    const label = loaded && m ? E.text(m, effort, catalog) : PR.t("选择模型");
    root.innerHTML = '<button type="button" class="se-btn st-glass" aria-haspopup="true" aria-expanded="' + open + '"' + (open ? ' aria-controls="sePop"' : "") + ' title="' + PR.t("选择模型和思考强度") + '"' + (m ? "" : " disabled") + ">" +
      '<span class="se-label">' + esc(loaded && m ? m.label : label) + "</span>" + (loaded && m && label !== m.label ? '<span class="se-level">' + esc(label.slice(m.label.length).trim()) + "</span>" : "") + PR.icon("chevron", "sm") + "</button>" + (open && m ? popHtml(m, effort) : "");
    const again = key.model ? '[data-model="' + key.model + '"]' : key.effort !== undefined ? '[data-effort="' + key.effort + '"]' : key.act ? '[data-act="' + key.act + '"]' : "";
    if (again) { const el = root.querySelector(again); if (el) el.focus(); }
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
    if (t.dataset.model !== undefined) { if (t.getAttribute("aria-disabled") !== "true") { E.chooseModel(t.dataset.model); render(); } return; }
    if (t.dataset.effort !== undefined) { E.chooseEffort(t.dataset.effort); render(); return; }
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
    try {
      const [m, c] = await Promise.all([PR.api("/api/chat/models"), PR.api("/api/engines").catch(() => ({}))]);
      models = m.models || []; dflt = m.default || ""; catalog = c.models || {};
    } catch (err) { models = []; }
    loaded = true; render();
  }
  PR.on("study-data", () => { if (!loaded) { loaded = "loading"; load(); } else if (loaded !== "loading") render(); });
  render();
})(window.PR);
