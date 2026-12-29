/* 设置对话框（文献库页和阅读页共用）：外壳、左边的目录、保存。
   页：AI 模型（settings-chat.js）、翻译（settings-translation.js）、阅读 / 快捷键 / 通用（settings-tabs.js）、侧边栏和文献库位置（library/，只在文献库页面有）。
   每一项改了就存，没有“保存”按钮；右上角显示存好了没有。
   本文件里的 engine 不再单独成页，只留它的 collect：存的时候从 cfg 取翻译设置。
   PR.openSettings("keys") 直接打开某一页；不指定就从“AI 模型”页开始（不记上次停在哪页）。 */
(function (PR) {
  "use strict";
  const dlg = () => PR.$("#settingsDlg");
  const ALL_TABS = [["chat", PR.t("AI 模型"), "sparkle"], ["translate", PR.t("翻译"), "page"], ["reading", PR.t("阅读"), "book"], ["library", PR.t("侧边栏"), "panel"],
    ["cloud", PR.t("文献库位置"), "folder"], ["keys", PR.t("快捷键"), "keyboard"], ["general", PR.t("通用"), "gear"]];
  const tabs = () => ALL_TABS.filter(([k]) => PR.settingsTabs[k]);  // “侧边栏”页只在文献库页面有
  PR.settingsTabs = PR.settingsTabs || {};
  const st = (PR.settingsState = { tab: "chat", cfg: null, presets: [], groups: [], found: null, chat: null, ui: null });

  PR.opt = (list, val) => list.map(([v, l]) => '<option value="' + PR.esc(v) + '"' + (String(v) === String(val) ? " selected" : "") + ">" + PR.esc(l) + "</option>").join("");

  let opener = null;
  /* 正在打字的那格先失焦，它的 change 会把值存下来 */
  function close() {
    st.recording = null;
    if (dlg().contains(document.activeElement)) document.activeElement.blur();
    dlg().classList.remove("open");
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }

  PR.openSettings = async function (tab) {
    await modelSaveQueue;
    if (!st.codeToolsBusy) Object.assign(st, { codeTools: null, codeToolsError: "" });
    const [d, chat] = await Promise.all([PR.api("/api/config"), PR.api("/api/chat/models").catch(() => null)]);
    if (!PR.token) PR.token = (await PR.api("/api/library")).token;
    Object.assign(st, { tab: typeof tab === "string" && tab !== "engine" ? tab : "chat", cfg: d.config, presets: d.presets, groups: d.groups || [], chat,
      pick: null, advOpen: false, ui: { features: Object.assign({}, PR.features), keys_on: PR.keysOn, keys: Object.assign({}, PR.keymap) },
      theme: PR.ls.get("easyread-prefs", {}).theme || "auto", recording: null, editing: null, form: null, chatKeys: null, type: null, transChecked: false });
    if (chat && PR.studySettings) chat.study = PR.studySettings.normalize(chat.study, chat.models);
    if (!dlg().classList.contains("open")) opener = document.activeElement;
    render();
    dlg().classList.add("open");
    dlg().querySelector(".dialog").focus({ preventScroll: true });
    // 每次打开都问一次（后端有缓存，很快）：刚装好或更新了 Claude Code / Codex，版本号和模型名单马上跟上
    const r = await PR.api("/api/engines?catalog=1").catch(() => null);
    if (r) found(r);
  };
  /* 本机工具和本机模型的检测结果。正在填模型表单时只记下来，不重画，免得打断输入 */
  function found(r) {
    const next = { found: r.found, sources: r.sources, models: r.models, locals: r.locals };
    if (JSON.stringify(Object.values(next)) === JSON.stringify(Object.keys(next).map((k) => st[k]))) return;
    if (st.tab === "reading" || st.form || !dlg().classList.contains("open")) { Object.assign(st, next); return; }
    sync(); Object.assign(st, next); render();
  }
  window.addEventListener("focus", async () => {
    if (!dlg().classList.contains("open")) return;
    const r = await PR.api("/api/engines?catalog=1").catch(() => null);
    if (r) found(r);
  });
  const btn = PR.$("#settingsBtn");
  if (btn) btn.onclick = () => PR.openSettings();
  const wanted = new URLSearchParams(location.search).get("settings");  // 换界面语言刷新后回到原来那一页
  if (ALL_TABS.some(([k]) => k === wanted)) {
    window.addEventListener("load", () => {
      const url = new URL(location.href);
      url.searchParams.delete("settings");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
      PR.openSettings(wanted);
    }, { once: true });
  }

  function sync() { const t = PR.settingsTabs[st.tab]; if (t && t.sync) t.sync(st, dlg()); }
  PR.settingsRender = render;
  /* 重画会换掉整块内容，焦点按 id 或 data-* 找回来，键盘操作不会断 */
  function focusKey() {
    const el = document.activeElement;
    if (!el || !dlg().contains(el) || el.classList.contains("dialog")) return "";
    if (el.id) return "#" + CSS.escape(el.id);
    if (el.dataset.toolPolicy && el.type === "radio") return 'input[name="' + CSS.escape(el.name) + '"][value="' + CSS.escape(el.value) + '"]';
    const data = [...el.attributes].filter((a) => a.name.startsWith("data-")).map((a) => "[" + a.name + '="' + CSS.escape(a.value) + '"]').join("");
    return data ? el.tagName.toLowerCase() + data : "";
  }
  function render() {
    const oldBody = dlg().querySelector(".set-body"), key = focusKey();
    const scroll = oldBody && oldBody.dataset.tab === st.tab ? oldBody.scrollTop : 0;
    const t = PR.settingsTabs[st.tab], list = tabs(), title = (list.find(([k]) => k === st.tab) || list[0])[1];
    dlg().querySelector(".dialog").innerHTML =
      '<nav class="set-nav" aria-label="' + PR.t("设置") + '"><h2>' + PR.t("设置") + "</h2>" + list.map(([k, l, icon]) => '<button type="button" data-set-tab="' + k + '"' + (st.tab === k ? ' aria-current="page"' : "") + ">" +
        PR.icon(icon, "sm") + "<span>" + l + "</span></button>").join("") + "</nav>" +
      '<div class="set-main"><header class="set-head"><h3>' + title + '</h3><select class="input set-nav-select" id="setNavSelect" aria-label="' + PR.t("设置") + '">' + PR.opt(list, st.tab) + "</select>" +
      saveStatusHtml() + '<button type="button" class="btn icon" id="setClose" aria-label="' + PR.t("关闭") + '" title="' + PR.t("关闭") + '">' + PR.icon("x", "sm") + "</button></header>" +
      '<div class="set-body" data-tab="' + st.tab + '">' + (t ? t.render(st) : "") + "</div>" + footerHtml() + "</div>";
    dlg().querySelector(".set-body").scrollTop = scroll;
    const back = key && dlg().querySelector(key);
    if (back) back.focus({ preventScroll: true });
    else if (key) dlg().querySelector(".dialog").focus({ preventScroll: true });
  }
  function go(tab) { sync(); st.tab = tab; st.recording = null; st.editing = null; st.form = null; render(); }
  PR.settingsGo = go;

  /* 只有添加、修改模型时才有底栏 */
  function footerHtml() {
    if (st.tab !== "chat" || !st.editing) return "";
    const adding = st.editing === "new";
    return '<div class="actions set-foot"><button class="btn line" data-cm="cancel">' + (adding ? PR.t("取消") : PR.t("完成")) +
      "</button>" + (adding && st.form ? '<button class="btn accent" data-cm="ok">' + PR.t("添加模型") + "</button>" : "") + "</div>";
  }

  function saveStatusHtml() {
    return '<span id="modelSaveStatus" class="set-save-status" data-state="' + (st.modelSavePhase || "idle") + '" role="status" aria-live="polite" title="' + PR.esc(st.modelSaveDetail || "") + '">' + PR.esc(st.modelSaveStatus || "") + '</span>';
  }
  let statusTimer, saveRevision = 0;
  function setSaveStatus(phase, text, detail = "") {
    clearTimeout(statusTimer);
    Object.assign(st, { modelSavePhase: phase, modelSaveStatus: text, modelSaveDetail: detail });
    const el = PR.$("#modelSaveStatus");
    if (el) { el.dataset.state = phase; el.textContent = text; el.title = detail; }
    if (phase === "saved") statusTimer = setTimeout(() => setSaveStatus("idle", ""), 2200);
  }

  let modelSaveQueue = Promise.resolve();
  PR.saveModelSettings = function () {
    const config = JSON.parse(JSON.stringify(PR.settingsTabs.engine.collect(st)));
    const chat = JSON.parse(JSON.stringify({ models: st.chat.models, default: st.chat.default, keys: st.chatKeys || {}, study: st.chat.study }));
    const revision = ++saveRevision;
    setSaveStatus("saving", PR.t("正在保存…"));
    modelSaveQueue = modelSaveQueue.then(async () => {
      await PR.api("/api/chat/models", { method: "POST", body: chat });
      await PR.api("/api/config", { method: "POST", body: config });
      if (revision === saveRevision) setSaveStatus("saved", PR.t("已保存"));
      PR.onSettingsSaved && PR.onSettingsSaved();
      PR.emit("settings-saved", st);
    }).catch((err) => {
      if (revision === saveRevision) setSaveStatus("error", PR.t("保存失败"), err.message);
      PR.toast(PR.t("保存失败：{msg}", { msg: err.message }));
    });
    return modelSaveQueue;
  };

  /* 界面偏好（功能开关、快捷键、主题、排版）：改一项就生效并存下 */
  PR.saveUiSettings = function () {
    PR.applyUi(st.ui, true);
    setSaveStatus("saved", PR.t("已保存"));
  };
  PR.saveTheme = function () {
    const prefs = PR.ls.get("easyread-prefs", {});
    prefs.theme = st.theme; PR.ls.set("easyread-prefs", prefs);
    PR.savePrefs("reader", { theme: st.theme });
    if (PR.prefs) PR.prefs.theme = st.theme;
    PR.applyTheme(st.theme);
    setSaveStatus("saved", PR.t("已保存"));
  };
  PR.saveTypeSettings = function () {  // 阅读页里立刻生效；文献库页只存起来
    PR.ls.set("easyread-prefs", Object.assign(PR.ls.get("easyread-prefs", {}), st.type));
    if (PR.resetAllType) PR.resetAllType(st.type); else PR.savePrefs("reader", st.type);
    setSaveStatus("saved", PR.t("已保存"));
  };
  /* 界面语言和译文语言写在页面里，由后端生成，所以存好后刷新，再回到这一页 */
  PR.saveLanguage = async function (path, body) {
    setSaveStatus("saving", PR.t("正在保存…"));
    try {
      await modelSaveQueue;
      if (PR.flushPrefs) await PR.flushPrefs();
      await PR.api(path, { method: "POST", body });
    } catch (err) {
      setSaveStatus("error", PR.t("保存失败"), err.message);
      PR.toast(PR.t("保存失败：{msg}", { msg: PR.esc(err.message) }));
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set("settings", st.tab);
    location.replace(url);
  };

  /* 恢复默认：后端还原（范围见 settings_api.reset_settings；模型、API Key、文献库位置和界面语言都不动）。
     先等自动保存发完，免得旧值随后又写回去 */
  PR.resetSettings = async function (scope) {
    await modelSaveQueue;
    const r = await PR.api("/api/settings/reset", { method: "POST", body: { scope } });
    st.cfg = r.config;
    return r;
  };
  /* 本机缓存的偏好，真正的值在 prefs.json 和 config.json。看过的提示、导出位置这类不是设置，留着 */
  const PREF_CACHE = ["easyread-prefs", "easyread-ui", "easyread-keys", "easyread-lib-side", "easyread-dock-left", "easyread-auto-translate",
    "easyread-sort", "easyread-side-w", "easyread-note-split", "easyread-note-layout", "easyread-note-zoom",
    "easyread-cite-style", "easyread-cite-order", "easyread-export", "easyread-import"];
  async function resetAll() {
    if (!(await PR.confirm({ title: PR.t("恢复所有设置？"), ok: PR.t("恢复默认"), danger: true,
      body: PR.t("排版、主题、阅读工具、快捷键、侧栏显示和翻译设置都会恢复默认，译文语言改回跟随界面语言。已添加的模型和 API Key、文献库位置和界面语言保持不变，论文和笔记也不受影响。") }))) return;
    if (PR.flushPrefs) await PR.flushPrefs();  // 还在排队的偏好先发掉，不然刷新页面时会把旧值写回去
    await PR.resetSettings("all");
    PREF_CACHE.forEach((k) => PR.ls.del(k));
    try { Object.keys(localStorage).filter((k) => k.startsWith("easyread-web-layout-")).forEach((k) => PR.ls.del(k)); } catch (e) { /* 读不到就算了 */ }
    location.reload();
  }

  PR.showText = function (title, text) {
    const d = PR.$("#textDlg");
    d.querySelector(".dialog").innerHTML = "<h2>" + PR.esc(title) + '</h2><pre class="logview">' + PR.esc(text || PR.t("（还没有记录）")) + '</pre><div class="actions"><button class="btn" data-close>' + PR.t("关闭") + "</button></div>";
    d.classList.add("open");
    const pre = d.querySelector("pre"); pre.scrollTop = pre.scrollHeight;
  };
  const td = PR.$("#textDlg");
  if (td) td.addEventListener("click", (e) => { if (e.target.id === "textDlg" || e.target.closest("[data-close]")) td.classList.remove("open"); });

  let backdropPress = false;
  dlg().addEventListener("pointerdown", (e) => { backdropPress = e.target === dlg(); });
  dlg().addEventListener("pointercancel", () => { backdropPress = false; });
  dlg().addEventListener("click", async (e) => {
    const closeBackdrop = backdropPress && e.target === dlg();
    backdropPress = false;
    if (closeBackdrop || e.target.closest("#setClose")) return close();
    const tb = e.target.closest("[data-set-tab]");
    if (tb) return go(tb.dataset.setTab);
    if (e.target.closest("#showLog")) { const r = await PR.api("/api/log"); PR.showText(PR.t("运行日志"), r.text + "\n\n" + PR.t("（完整日志：{path}）", { path: r.path })); return; }
    if (e.target.closest("#setResetAll")) { try { await resetAll(); } catch (err) { PR.toast(PR.t("恢复失败：{msg}", { msg: PR.esc(err.message) })); } return; }
    const t = PR.settingsTabs[st.tab];
    if (t && t.click && (await t.click(e, st, dlg()))) render();
  });
  dlg().addEventListener("input", (e) => {
    const t = PR.settingsTabs[st.tab];
    if (t && t.input) t.input(e, st);
  });
  dlg().addEventListener("change", async (e) => {
    if (e.target.id === "setNavSelect") return go(e.target.value);
    const t = PR.settingsTabs[st.tab];
    if (t && t.change && await t.change(e, st, dlg())) render();
  });
  document.addEventListener("keydown", (e) => {
    if (document.querySelector('.translation-dialog, dialog.confirm[open], dialog.tool-library[open]')) return;
    if (!dlg().classList.contains("open")) return;
    const t = PR.settingsTabs[st.tab];
    if (st.recording && t && t.key) { e.preventDefault(); e.stopImmediatePropagation(); if (t.key(e, st)) render(); return; }
    if (document.querySelector("#ctxmenu.open")) return;
    if (td && td.classList.contains("open")) { if (e.key === "Escape") td.classList.remove("open"); return; }
    if (e.key === "Escape") close();
    if (e.key === "Tab") {  // 焦点留在设置里
      const all = PR.$$("button, select, input, textarea, a[href], summary", dlg()).filter((el) => !el.disabled && el.offsetParent);
      const first = all[0], last = all[all.length - 1], at = document.activeElement;
      if (e.shiftKey ? at === first || !dlg().contains(at) || at.classList.contains("dialog") : at === last || !dlg().contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    }
  }, true);

  /* ---------- 翻译设置：存的时候从 cfg 取（页面在 settings-chat.js，改动随时写回 cfg） ---------- */
  PR.settingsTabs.engine = {
    collect(state) {
      const c = state.cfg, o = c.openai;
      return { engine: c.engine, batch_pages: c.batch_pages, concurrency: c.concurrency, page_cap: c.page_cap, auto_translate: c.auto_translate,
        translation_instructions: c.translation_instructions || "",
        translation_prompt: c.translation_prompt ?? null,
        translate_figure_text: c.translate_figure_text !== false,
        figure_images: { enabled: !!c.figure_images?.enabled, provider: c.figure_images?.provider || "codex", base_url: c.figure_images?.base_url || "",
          model: c.figure_images?.model || "", api_key: c.figure_images?.api_key || "" },
        paper_concurrency: Number.isInteger(c.paper_concurrency) ? Math.max(1, Math.min(4, c.paper_concurrency)) : 1,
        claude: { model: c.claude.model, command: c.claude.command, reasoning_effort: c.claude.reasoning_effort || "" },
        codex: { model: c.codex.model, command: c.codex.command, reasoning_effort: c.codex.reasoning_effort || "", service_tier: c.codex.service_tier || "" },
        ...Object.fromEntries((state.sources || []).map((x) => x.id).filter((k) => c[k] && k !== "claude" && k !== "codex").map((k) => [k, { model: c[k].model || "", command: c[k].command || "", reasoning_effort: c[k].reasoning_effort || "" }])),
        openai: { custom_apis: o.custom_apis || [], preset: o.preset, connection: o.connection || "", base_url: o.base_url, api: o.api, model: o.model, api_key: o.api_key, vision: o.vision,
          reasoning_effort: o.reasoning_effort || "", service_tier: o.service_tier || "" } };
    },
  };
})(window.PR);
