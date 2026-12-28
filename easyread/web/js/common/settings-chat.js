/* 设置 → AI 模型。
   上面“用在哪里”：翻译、问 AI、找题、讲解各选一个模型（后两行在 settings-study.js）。
   下面“我的模型”：能用的模型名单，点一行就修改；“⋯”里是移动和删除，也可以拖动排序。
   添加和修改的表单在 settings-model-form.js，API 连接和 Key 在 settings-connections.js，翻译自己的设置在 settings-translation.js。
   存的时候：翻译用的那个模型写进 config 的 engine 和对应配置（后台翻译读这些），整份名单写进 chat.models。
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

  function assignRole(s, m, role) {
    if (role === "translate") useForTranslation(s, m);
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

  /* 下拉框里的一行：名字 + 来源；有同名的才写全，免得太长 */
  PR.modelOptionName = function (s, m) {
    const c = cardName(s, m), twin = s.chat.models.some((x) => x !== m && cardName(s, x).primary === c.primary);
    return [c.primary, twin || !m.source || m.source === c.primary ? c.detail : m.source, m.ready === false ? PR.t("不可用") : ""].filter(Boolean).join(" · ");
  };
  PR.translationModel = (s) => { ensureTranslationCard(s); return s.chat.models[transIndex(s)]; };

  function rolesHtml(s) {
    const list = s.chat.models, options = list.map((m) => [m.id, PR.modelOptionName(s, m)]), tr = list[transIndex(s)];
    const row = (role, name, hint, value) => PR.setRow(name, hint, PR.setSelect('data-model-role="' + role + '"', options, value));
    return PR.setSection(PR.t("用在哪里"),
      row("translate", PR.t("翻译"), PR.t("翻译论文和文档"), tr ? tr.id : "") +
      row("chat", PR.t("问 AI"), PR.t("新对话先用它，对话里可以随时换"), s.chat.default) +
      (PR.studySettingsRows ? PR.studySettingsRows(s) : ""),
      { note: PR.studySettingsRows ? PR.t("习题集也可以在自己的页面里单独选。没单独选的用这里的设置。") : "" });
  }

  function usesOf(s, m, i) {
    const study = PR.studySettings ? PR.studySettings.normalize(s.chat.study, s.chat.models) : {}, on = (role) => study[role] && (study[role].model || s.chat.default) === m.id;
    return [i === transIndex(s) && PR.t("翻译"), m.id === s.chat.default && PR.t("问 AI"), on("scan") && PR.t("找题"), on("lesson") && PR.t("制作讲解")].filter(Boolean);
  }
  function listHtml(s) {
    const rows = s.chat.models.map((m, i) => {
      const { primary, detail } = cardName(s, m), uses = usesOf(s, m, i);
      const more = [detail, m.reasoning_effort ? PR.t("思考 {level}", { level: PR.effortLabel(m.reasoning_effort) }) : "", m.vision === false ? PR.t("只能读文字") : ""].filter(Boolean).join(" · ");
      return '<div class="mc model-entry" draggable="true" data-i="' + i + '"><span class="model-grip" aria-hidden="true" title="' + PR.t("拖动排序") + '"></span>' +
        '<button type="button" class="model-identity" data-cm="edit" data-i="' + i + '" title="' + PR.t("修改") + '"><b>' + PR.esc(primary) + "</b><small>" + PR.esc(more) + "</small>" +
        (m.ready === false ? '<small class="bad">' + PR.t("不可用") + "</small>" : "") + "</button>" +
        '<span class="model-uses">' + uses.map((u) => "<span>" + u + "</span>").join("") + "</span>" +
        '<button type="button" class="btn icon" data-cm="more" data-i="' + i + '" aria-haspopup="menu" aria-label="' + PR.esc(PR.t("管理模型") + " · " + primary) + '">' + PR.icon("more") + "</button></div>";
    });
    return PR.setSection(PR.t("我的模型"), '<div class="mc-cards">' + rows.join("") + "</div>", { cls: "model-list",
      action: '<button type="button" class="btn sm line" data-cm="add">' + PR.icon("plus", "sm") + PR.t("添加模型") + "</button>" });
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
    input(e, s) {
      if (s.editing) PR.modelForm.input(e, s);
      else if (e.target.dataset?.toolSearch !== undefined) PR.studyToolSettings.input(e, s);
    },
    render(s) {
      if (!s.chat) return '<p class="hint">' + PR.t("读不到模型名单。") + "</p>" + (PR.studyToolSettings?.html(s) || "");
      ensureTranslationCard(s);
      if (s.editing) return PR.modelForm.html(s);
      return rolesHtml(s) + (PR.studyToolSettings?.html(s) || "") + listHtml(s);
    },
    sync(s) { PR.modelForm.read(s); },
    change(e, s) {
      const d = e.target.dataset || {};
      if (d.toolPolicy) {
        // The permission controller paints the busy and confirmed snapshots.
        return Promise.resolve(PR.studyToolSettings.change(e, s)).then(() => false);
      }
      if (d.studyRole) return PR.studySettingsChange(s, e.target);
      if (d.modelRole) {
        const m = s.chat.models.find((x) => x.id === e.target.value);
        if (m) assignRole(s, m, d.modelRole);
        return true;
      }
      if (s.editing) PR.modelForm.change(e, s);
      return false;
    },
    async click(e, s) {
      if (e.target.closest("[data-tool-action]")) {
        await PR.studyToolSettings.click(e, s);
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
      const edit = (m) => { s.editing = m.id; PR.modelForm.start(s, m); };
      const move = (m, step) => { const at = list.indexOf(m); list.splice(at, 1); list.splice(at + step, 0, m); PR.saveModelSettings(); PR.settingsRender(); };
      if (act === "edit") { edit(list[i]); return true; }
      if (act === "more") {
        const m = list[i];
        PR.menu(b, [
          { label: PR.t("修改"), icon: "edit", fn: () => { edit(m); PR.settingsRender(); } },
          { label: PR.t("上移"), icon: "arrowUp", disabled: i === 0, fn: () => move(m, -1) },
          { label: PR.t("下移"), icon: "chevron", disabled: i === list.length - 1, fn: () => move(m, 1) },
          "-",
          { label: PR.t("删除"), icon: "trash", fn: async () => {
            if (list.length <= 1) return PR.toast(PR.t("至少留一个模型"));
            if (list.indexOf(m) === transIndex(s)) return PR.toast(PR.t("翻译正在用这个模型。先在“用在哪里”换一个，再删除。"));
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
