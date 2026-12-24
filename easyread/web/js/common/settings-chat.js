/* 设置 → 模型：翻译和“问 AI”合在一页。
   上面一排卡片是你能用的模型，每张卡片可以标“翻译”和“问 AI 默认”；点卡片弹出菜单：设为翻译、设为问 AI、修改、删除；拖动卡片排序。
   添加和修改的表单在 settings-model-form.js，API 连接和 Key 在 settings-connections.js。
   下面是翻译自己的设置（每批几页、同时译几段、导入后自动翻译、试译一句）。
   存的时候：翻译用的那张卡片写进 config 的 engine 和对应配置（后台翻译读这些），整份名单写进 chat.models。
   API 的 Key 每个服务或连接只存一份，翻译和问 AI 共用。 */
(function (PR) {
  "use strict";
  const T = PR.settingsTabs;
  const isApi = (k) => k === "api";
  const root = () => PR.$("#settingsDlg");
  const preset = (s, id) => s.presets.find((x) => x.id === id);

  /* ---------- 翻译用的是哪张卡片 ---------- */
  function sameAsTranslation(s, m) {
    const c = s.cfg, e = c.engine;
    if (m.engine !== e) return false;
    if (["reasoning_effort", "service_tier"].some((k) => (m[k] || "") !== (c[e][k] || ""))) return false;
    if (PR.isCli(e)) return (m.model || "") === (c[e].model || "");
    const o = c.openai, p = preset(s, m.preset);
    return (m.preset || "") === (o.preset || "") && (m.model || "") === (o.model || "") && (m.connection || "") === (o.connection || "") &&
      (m.base_url || (p ? p.base_url : "")) === (o.base_url || "");
  }
  const transIndex = (s) => s.chat.models.findIndex((m) => sameAsTranslation(s, m));

  /* 翻译现在用的模型不在名单里（以前分两页设的）：给它补一张卡片 */
  function ensureTranslationCard(s) {
    if (s.transChecked || !s.chat) return;
    s.transChecked = true;
    if (s.cfg.engine === "none") { s.cfg.engine = "claude"; s.cfg.auto_translate = false; }  // 旧的“不翻译”= 关掉自动翻译
    if (transIndex(s) >= 0) return;
    const c = s.cfg, e = c.engine, o = c.openai, p = preset(s, o.preset);
    const f = e === "openai" ? { kind: "api", preset: o.preset || "", connection: o.connection || "", model: o.model || "", base_url: o.base_url || "", api: o.api || "chat" }
      : { kind: e, model: c[e].model || "" };
    Object.assign(f, { reasoning_effort: c[e].reasoning_effort || "", service_tier: c[e].service_tier || "" });
    s.chat.models.unshift(Object.assign(toModel(s, f, p), { id: "m" + Date.now().toString(36) }));
  }

  /* 把一张卡片设成翻译用：写进 cfg 的 engine 和对应那一节 */
  function useForTranslation(s, m) {
    const c = s.cfg;
    if (m.engine === "openai") {
      const p = preset(s, m.preset), typed = (s.chatKeys || {})[PR.apiKeyId(m.preset, m.base_url, m.connection)];
      Object.assign(c.openai, { preset: m.preset || "", connection: m.connection || "", base_url: m.base_url || (p ? p.base_url : ""), api: m.api || (p && p.api) || "chat",
        model: m.model, api_key: typed || (PR.apiHasKey(s, m.preset, m.base_url, m.connection) ? "••••" : ""), vision: typeof m.vision === "boolean" ? m.vision : !!c.openai.vision });
    } else {
      if (m.engine === "codex" && c.codex.model !== (m.model || "")) c.codex.reasoning_effort = "";
      c[m.engine].model = m.model || "";
    }
    c.engine = m.engine;
    c[m.engine].reasoning_effort = m.reasoning_effort || "";
    c[m.engine].service_tier = m.service_tier || "";
  }

  function roleButton(i, action, active, label, hint) {
    return '<button type="button" class="model-role" data-cm="' + action + '" data-i="' + i +
      '" aria-pressed="' + active + '" title="' + PR.esc(hint) + '">' +
      (active ? PR.icon("check", "sm") : "") + PR.esc(label) + '</button>';
  }

  function assignRole(s, m, action) {
    readTranslation(s);
    if (action === "translate") useForTranslation(s, m);
    else s.chat.default = m.id;
    PR.saveModelSettings();
  }

  /* 卡片上的名字和下面一行小字；“习题集”一节的下拉框也用它，两张同名卡片才分得开 */
  function cardName(s, m) {
    const follows = !m.model && PR.isCli(m.engine);
    const primary = follows ? (PR.modelDefault(s, m.engine) || m.source || PR.cliName(m.engine))
      : s.models && m.engine === "claude" ? PR.modelName(s, "claude", m.model) : m.label || m.name;
    const detail = follows ? [primary !== m.source ? m.source : "", PR.modelDefault(s, m.engine) ? PR.t("跟随默认") : PR.modelDefaultLabelText(s, m.engine)].filter(Boolean).join(" · ") :
      [m.source, m.model && m.model !== primary ? m.model : ""].filter(Boolean).join(" · ");
    return { primary, detail };
  }
  PR.modelCardName = cardName;

  function cardsHtml(s) {
    const list = s.chat.models, ti = transIndex(s);
    const rows = list.map((m, i) => {
      const { primary, detail } = cardName(s, m);
      const menu = ' data-cm="more" data-i="' + i + '" aria-haspopup="menu"';
      const status = m.ready === false ? '<small class="bad">' + PR.t("不可用") + '</small>' : '';
      return '<div class="mc model-entry" draggable="true" data-i="' + i + '">' +
        '<button type="button" class="model-identity"' + menu + '><b>' + PR.esc(primary) + '</b><small>' + PR.esc(detail) + '</small>' + status + '</button>' +
        '<div class="model-roles">' + roleButton(i, "translate", i === ti, PR.t("默认翻译"), PR.t("设为翻译")) +
        roleButton(i, "chat-default", m.id === s.chat.default, PR.t("问 AI 默认"), PR.t("设为问 AI")) + '</div>' +
        '<button type="button" class="btn icon" aria-label="' + PR.esc(PR.t("管理模型") + ' · ' + primary) + '"' + menu + '>' + PR.icon("more", "sm") + '</button></div>';
    });
    return '<div class="model-heading"><h4 class="set-h">' + PR.t("已配置的模型") + '</h4><button class="btn sm line" data-cm="add">' +
      PR.icon("plus", "sm") + PR.t("添加模型") + '</button></div><div class="mc-cards model-list">' + rows.join("") + '</div>';
  }

  /* 表单 → 卡片。能不能看图、有哪些档位先记在卡片上，下次打开由后端给 */
  function toModel(s, f, p) {
    const api = isApi(f.kind), call = f.call || {}, row = ((s.pick || {}).models || []).find((x) => x.id === f.model) || {};
    const base = call.base_url || f.base_url, format = call.api || f.api;
    const name = !f.model ? (api && p ? p.name : PR.cliName(f.kind)) : f.name || (api ? f.model : PR.modelName(s, f.kind, f.model));
    return { engine: api ? "openai" : f.kind, preset: api ? f.preset : "", connection: api && !p ? f.connection || "" : "",
      base_url: api && (!p || base !== p.base_url) ? base : "", api: api && (!p || format !== (p.api || "chat")) ? format || "chat" : "", model: f.model, name, label: name,
      source: api ? (p ? p.name : f.connection_name || PR.connections.hostName(base)) : PR.cliName(f.kind),
      reasoning_effort: f.reasoning_effort || "", service_tier: f.service_tier || "",
      vision: typeof row.vision === "boolean" ? row.vision : undefined, levels: row.levels, detail: f.model, ready: true };
  }

  /* ---------- 翻译自己的设置 ---------- */
  const translationHtml = (s) => PR.translationSettingsHtml(s);

  /* 页面上翻译那几项的值读回 cfg（存的时候 settings.js 从 cfg 取） */
  function readTranslation(s) {
    PR.$$("[data-k]", root()).forEach((el) => {
      const [a, b] = el.dataset.k.split(".");
      const v = el.type === "checkbox" ? el.checked : el.dataset.k === "openai.vision" ? el.value === "images" : el.value;
      if (b) (s.cfg[a] ||= {})[b] = v; else s.cfg[a] = ["batch_pages", "concurrency", "paper_concurrency", "page_cap"].includes(a) ? +v : v;
    });
  }

  function commitForm(s) {
    const list = s.chat.models;
    const f = s.form, api = isApi(f.kind), p = preset(s, f.preset);
    if (api && !PR.connections.valid(f.base_url)) { PR.toast(PR.t("填有效的 HTTP 或 HTTPS 接口地址")); return false; }
    const typed = f.key && !f.key.startsWith("••••") ? f.key : "";
    if (api && p && p.key && !PR.apiHasKey(s, f.preset) && !typed) { PR.toast(PR.t("这家要填 API Key")); return false; }
    if (api && !f.model) { PR.toast(PR.t("先选一个模型")); return false; }
    if (api && !p) PR.connections.save(s, f);
    if (api && typed) (s.chatKeys = s.chatKeys || {})[PR.apiKeyId(f.preset, f.base_url, f.connection)] = typed;
    const m = toModel(s, f, p);
    if (s.editing === "new") {
      list.push(Object.assign(m, { id: "m" + Date.now().toString(36) }));
      if (f.for_translation) useForTranslation(s, m);
      if (f.for_chat) s.chat.default = m.id;
    } else {
      const old = list.find((x) => x.id === s.editing), wasTr = sameAsTranslation(s, old);
      Object.assign(old, m);
      if (wasTr) useForTranslation(s, old);  // 改的是翻译用的那张：翻译跟着改
    }
    return true;
  }
  /* 修改已有的模型：改了就存。还没填完（比如换了地址还没选模型）就先不存 */
  function autoSave(s) {
    const f = s.form;
    if (!f || s.editing === "new" || (isApi(f.kind) && (!f.model || !PR.connections.valid(f.base_url)))) return;
    if (commitForm(s)) PR.saveModelSettings();
  }

  T.chat = {
    autoSave,
    input(e, s) { if (s.editing) PR.modelForm.input(e, s); },
    render(s) {
      if (!s.chat) return '<p class="hint">' + PR.t("读不到模型名单。") + "</p>";
      ensureTranslationCard(s);
      if (s.editing) return PR.modelForm.html(s);
      return cardsHtml(s) +
        '<div class="settings-sec">' + translationHtml(s) + "</div>" +
        (PR.studySettingsHtml ? PR.studySettingsHtml(s) : "");
    },
    sync(s) { PR.modelForm.read(s); readTranslation(s); },
    change(e, s) {
      if (e.target.dataset && e.target.dataset.studyRole) return PR.studySettingsChange(s, e.target);
      if (e.target.matches("[data-figure-output]")) {
        readTranslation(s);
        s.cfg.translate_figure_text = e.target.value !== "original";
        (s.cfg.figure_images ||= {}).enabled = e.target.value === "image";
        PR.saveModelSettings();
        return true;
      }
      if (s.editing && PR.modelForm.change(e, s) !== null) return false;
      if (e.target.dataset.k) {
        if (e.target.dataset.k === "figure_images.base_url" && e.target.value.trim().replace(/\/$/, '') !== (s.cfg.figure_images?.base_url || '').trim().replace(/\/$/, '')) {
          // A raw key typed earlier in this dialog belongs to the old endpoint.
          // Blank lets the backend restore only the new endpoint's saved key.
          const key = PR.$('[data-k="figure_images.api_key"]', root());
          if (key) key.value = '';
        }
        readTranslation(s); PR.saveModelSettings(); return e.target.dataset.k === "figure_images.provider";
      }
      return false;
    },
    async click(e, s) {
      if (e.target.closest('[data-edit-translation-prompt]')) { PR.editTranslationPrompt(); return false; }
      if (e.target.closest("[data-translation-reset]")) {  // 这页改了就存，所以先问；模型和 Key 不动
        if (!(await PR.confirm({ title: PR.t("恢复默认翻译设置？"), ok: PR.t("恢复默认"),
          body: PR.t("每批页数、并行数、整篇翻译确认阈值、图中文字的输出形式和翻译提示词都会恢复默认并立即保存。已添加的模型和 API Key 不变。") }))) return false;
        try { await PR.resetSettings("translation"); } catch (err) { PR.toast(PR.t("恢复失败：{msg}", { msg: PR.esc(err.message) })); return false; }
        PR.toast(PR.t("已恢复默认翻译设置"));
        PR.emit("settings-saved", s);
        return true;
      }
      if (e.target.closest("#testBtn")) {
        readTranslation(s);
        const res = PR.$("#testRes");
        res.className = "test-result"; res.innerHTML = '<span class="spin"></span> ' + PR.t("正在让模型回一句话…");
        try {
          await PR.api("/api/config", { method: "POST", body: T.engine.collect(s) });
          const r = await PR.api("/api/config/test", { method: "POST", body: { engine: s.cfg.engine } });
          res.className = "test-result " + (r.ok ? "ok" : "bad"); res.textContent = (r.ok ? "✓ " : "✗ ") + r.message;
        } catch (err) { res.className = "test-result bad"; res.textContent = err.message; }
        return false;
      }
      if (e.target.closest("[data-rescan]")) {
        e.target.disabled = true;
        const result = await PR.api("/api/engines?fresh=1").catch(() => null);
        s.scanError = !result;
        if (result) Object.assign(s, { sources: result.sources, found: result.found, models: result.models, locals: result.locals });
        return true;
      }
      if (s.editing) {
        const handled = PR.modelForm.click(e, s);
        if (handled !== null) return handled;
      }
      const b = e.target.closest("[data-cm]");
      if (!b) return false;
      const i = +b.dataset.i, list = s.chat.models, act = b.dataset.cm;
      if (act === "translate" || act === "chat-default") {
        if (b.getAttribute("aria-pressed") === "true") return false;
        assignRole(s, list[i], act);
        return true;
      }
      if (act === "more") {
        const m = list[i], tr = i === transIndex(s);
        readTranslation(s);
        PR.menu(b, [
          { label: PR.t("设为翻译"), icon: "sparkle", disabled: tr, fn: () => { assignRole(s, m, "translate"); PR.settingsRender(); } },
          { label: PR.t("设为问 AI"), icon: "note", disabled: s.chat.default === m.id, fn: () => { assignRole(s, m, "chat-default"); PR.settingsRender(); } },
          "-",
          { label: PR.t("修改"), icon: "edit", fn: () => { s.editing = m.id; PR.modelForm.start(s, m); PR.settingsRender(); } },
          "-",
          { label: PR.t("删除"), icon: "trash", disabled: tr, fn: async () => {
            if (list.length <= 1) return PR.toast(PR.t("至少留一个模型"));
            if (!(await PR.confirm({ title: PR.t("删除“{name}”？", { name: m.label || m.name }), body: PR.t("已有的对话不受影响。"), ok: PR.t("删除"), danger: true }))) return;
            const at = list.indexOf(m); if (at >= 0) list.splice(at, 1);
            if (s.chat.default === m.id) s.chat.default = list[0].id;
            if (s.editing === m.id) { s.editing = null; s.form = null; }
            PR.saveModelSettings(); PR.settingsRender();
          } },
        ]);
        return false;
      }
      if (act === "add") { s.editing = "new"; PR.modelForm.start(s, null); }
      if (act === "cancel") { if (s.editing !== "new") { PR.modelForm.read(s); autoSave(s); } PR.modelForm.start(s, null); s.editing = null; }
      if (act === "ok") {
        PR.modelForm.read(s);
        if (!commitForm(s)) return false;
        PR.saveModelSettings();
        s.editing = null; s.form = null;
      }
      return true;
    },
  };

  /* 拖动卡片排序 */
  let from = -1;
  const cardAt = (e) => e.target.closest && e.target.closest(".mc-cards .mc[data-i]");
  const clear = () => PR.$$(".mc-cards .mc", root()).forEach((c) => c.classList.remove("dragging", "drop-before", "drop-after"));
  root().addEventListener("dragstart", (e) => {
    const c = cardAt(e);
    if (!c) return;
    from = +c.dataset.i;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", "");
    c.classList.add("dragging");
  });
  root().addEventListener("dragover", (e) => {
    const c = cardAt(e);
    if (from < 0 || !c) return;
    e.preventDefault();
    const r = c.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    PR.$$(".mc-cards .mc", root()).forEach((x) => x.classList.remove("drop-before", "drop-after"));
    if (+c.dataset.i !== from) c.classList.add(after ? "drop-after" : "drop-before");
  });
  root().addEventListener("drop", (e) => {
    const c = cardAt(e), s = PR.settingsState;
    if (from < 0 || !c || !s.chat) return;
    e.preventDefault();
    const r = c.getBoundingClientRect(), list = s.chat.models;
    let to = +c.dataset.i + (e.clientY > r.top + r.height / 2 ? 1 : 0);
    const [m] = list.splice(from, 1);
    if (to > from) to--;
    list.splice(to, 0, m);
    from = -1;
    T.chat.sync(s);
    PR.saveModelSettings(); PR.settingsRender();
  });
  root().addEventListener("dragend", () => { from = -1; clear(); });
})(window.PR);
