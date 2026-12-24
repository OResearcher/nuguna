/* 设置里的三页：阅读（排版、画面布置、工具开关）、通用（主题、语言、日志）、快捷键（总开关、改键）。 */
(function (PR) {
  "use strict";
  const T = PR.settingsTabs;

  /* ---------- 阅读 ---------- */
  /* 排版：和阅读页 Aa 面板是同一份设置，改了马上生效 */
  function typeHtml(s) {
    if (!s.type) {
      const saved = PR.ls.get("easyread-prefs", {}) || {};
      s.type = Object.assign({}, PR.TYPE_DEFAULTS);
      s.type.dockSide = PR.savedDockSide(saved);
      for (const key of [...Object.keys(PR.TYPE_DEFAULTS), "mode", "lead", "biOrder"]) {
        if (key in saved) s.type[key] = saved[key];
      }
    }
    const t = Object.assign({ view: s.type.mode === "bi" ? "both" : s.type.lead === "original" ? "original" : "translation" }, s.type);
    const sel = (key, label, list, hint, o) => PR.setRow(label, hint, PR.setSelect('data-type="' + key + '"', list, t[key], o));
    return PR.setSection(PR.t("排版"),
      sel("fs", PR.t("字号"), PR.typeValues("fs").map(v => [v, PR.t("{n} px", { n: v })])) +
      PR.setRow(PR.t("字体"), "", PR.readingFontField(t), { plain: true }) +
      sel("lh", PR.t("行距"), PR.typeValues("lh").map(v => [v, v])) +
      sel("measureFit", PR.t("正文宽度"), [[false, PR.t("固定宽度")], [true, PR.t("适合窗口")]]) +
      sel("measure", PR.t("每行字数"), PR.typeValues("measure").map(v => [v, PR.t("{n} 字", { n: v })]), PR.t("只在固定宽度时有用"), { disabled: String(t.measureFit) === "true" })) +
    PR.setSection(PR.t("画面布置"),
      sel("view", PR.t("打开论文时先显示"), [["translation", PR.t("译文")], ["original", PR.t("原文")], ["both", PR.t("双语")]]) +
      sel("margin", PR.t("边注"), [["true", PR.t("显示")], ["false", PR.t("收起")]], PR.t("正文旁边显示你的笔记")) +
      sel("dockSide", PR.t("笔记和对话面板的位置"), [["left", PR.t("左侧")], ["right", PR.t("右侧")]]));
  }
  T.reading = {
    render(s) {
      return typeHtml(s) + PR.setSection(PR.t("阅读工具"),
        PR.FEATURES.map(([id, name, , desc]) => PR.setSwitch(name, desc, 'data-feat="' + id + '"', s.ui.features[id] !== false)).join("")) +
        PR.setReset("data-tab-reset", PR.t("恢复本页默认"));
    },
    async click(e, s) {
      if (!e.target.closest("[data-tab-reset]")) return false;
      if (!(await PR.confirm({ title: PR.t("恢复阅读页默认设置？"), body: PR.t("排版、画面布置和阅读工具都会恢复默认。论文和笔记不受影响。"), ok: PR.t("恢复默认") }))) return false;
      s.type = Object.assign({}, PR.TYPE_DEFAULTS, { mode: "zh", lead: "translation", biOrder: "translation", dockSide: "right" });
      s.ui.features = Object.fromEntries(PR.FEATURES.map(([id, , on]) => [id, on]));
      PR.saveTypeSettings(); PR.saveUiSettings();
      return true;
    },
    change(e, s) {
      if (e.detail && e.target.matches(".reading-font")) Object.assign(s.type, e.detail);
      const t = e.target.dataset.type;
      if (t === "view") { s.type.mode = e.target.value === "both" ? "bi" : "zh"; if (e.target.value !== "both") s.type.lead = e.target.value; }  // 和阅读页顶栏一样：mode + lead
      else if (t) {
        if (t === "measure") s.type.measureFit = false;
        s.type[t] = ["margin", "measureFit"].includes(t) ? e.target.value === "true" : ["fs", "measure", "lh"].includes(t) ? +e.target.value : e.target.value;
        const fitSelect = t === "measure" ? e.target.closest?.(".dialog")?.querySelector('[data-type="measureFit"]') : null;
        if (fitSelect) fitSelect.value = "false";
      }
      if (t || (e.detail && e.target.matches(".reading-font"))) PR.saveTypeSettings();
      if (e.target.dataset.feat) { s.ui.features[e.target.dataset.feat] = e.target.checked; PR.saveUiSettings(); }
      return t === "measureFit";
    },
  };

  /* ---------- 通用：主题、语言、日志 ---------- */
  T.general = {
    render(s) {
      const web = location.protocol !== "file:";
      return PR.setSection(PR.t("外观和语言"),
        PR.setRow(PR.t("界面主题"), "", PR.setSelect('id="themeSel"', [["auto", PR.t("跟随系统")], ["light", PR.t("浅色")], ["dark", PR.t("深色")]], s.theme)) +
        (web ? PR.setRow(PR.t("界面语言"), PR.t("更换后页面会刷新一次"), PR.setSelect('id="langSel"',
          [["auto", PR.t("跟随系统")], ["zh", PR.t("简体中文")], ["zh-Hant", PR.t("繁体中文")], ["en", PR.t("英文")], ["ko", PR.t("韩文")]], s.lang || PR.langChoice)) +
        PR.setRow(PR.t("译成哪种语言"), PR.t("论文翻译成这种语言。更换后页面会刷新一次"), PR.setSelect('id="targetSel"',
          [["auto", PR.t("跟随界面语言（{lang}）", { lang: PR.targetName(PR.lang) })]].concat(PR.TARGETS), s.target || PR.targetChoice)) : "")) +
        PR.setSection(PR.t("出问题时"),
          PR.setRow(PR.t("运行日志"), PR.t("看看最近发生了什么，报告问题时也用得到"), '<button type="button" class="btn sm line" id="showLog">' + PR.t("查看") + "</button>", { plain: true, cls: "inline" }) +
          (web ? PR.setRow(PR.t("恢复所有设置"), PR.t("已添加的模型、API Key、论文和笔记都会保留"), '<button type="button" class="btn sm line danger" id="setResetAll">' + PR.t("恢复默认") + "</button>", { plain: true, cls: "inline" }) : ""));
    },
    change(e, s) {
      const v = e.target.value;
      if (e.target.id === "themeSel") { s.theme = v; PR.saveTheme(); }
      if (e.target.id === "langSel" && v !== PR.langChoice) PR.saveLanguage("/api/prefs", { ui: { lang: v } });
      if (e.target.id === "targetSel" && v !== PR.targetChoice) PR.saveLanguage("/api/config", { target: v });
      return false;
    },
  };

  /* ---------- 快捷键 ---------- */
  T.keys = {
    render(s) {
      const groups = new Map();
      for (const [id, label, , group, need] of PR.KEY_ACTIONS) {
        const k = s.ui.keys[id], rec = s.recording === id, off = need && s.ui.features[need] === false;
        const row = PR.setRow(label, off ? PR.t("这个功能已在“阅读”里关闭") : "",
          '<button type="button" class="kcap' + (rec ? " rec" : k ? "" : " off") + '" data-krec="' + id + '" aria-label="' + PR.esc(label + " · " + (k ? PR.keyName(k) : PR.t("未设置"))) + '">' +
          (rec ? PR.t("请按键") : k ? PR.esc(PR.keyName(k)) : PR.t("未设置")) + "</button>" +
          '<button type="button" class="btn icon kx" data-koff="' + id + '" title="' + PR.t("不用这个快捷键") + '" aria-label="' + PR.esc(PR.t("不用这个快捷键") + " · " + label) + '"' + (k ? "" : " hidden") + ">" + PR.icon("x", "sm") + "</button>",
          { plain: true, cls: "inline" });
        groups.set(group, (groups.get(group) || "") + row);
      }
      return PR.setSection("", PR.setSwitch(PR.t("启用快捷键"), PR.t("关闭后仍可使用 Esc。"), 'id="keysOn"', s.ui.keys_on)) +
        '<div class="keys-groups"' + (s.ui.keys_on ? "" : " inert") + ">" + [...groups].map(([g, rows]) => PR.setSection(g, rows)).join("") + "</div>" +
        '<p class="set-note">' + PR.t("选中文字后 1–4 四色划线、N 笔记、Q 提问，跟着总开关。") + "</p>" + PR.setReset("data-kreset", PR.t("恢复本页默认"));
    },
    async click(e, s) {
      const r = e.target.closest("[data-krec]"), off = e.target.closest("[data-koff]");
      if (r) { s.recording = s.recording === r.dataset.krec ? null : r.dataset.krec; return true; }
      if (off) { s.ui.keys[off.dataset.koff] = ""; s.recording = null; PR.saveUiSettings(); return true; }
      if (!e.target.closest("[data-kreset]")) return false;
      if (!(await PR.confirm({ title: PR.t("恢复默认快捷键？"), body: PR.t("你改过的键位会全部换回默认。"), ok: PR.t("恢复默认") }))) return false;
      s.ui.keys = PR.defaultKeys(); s.ui.keys_on = true; s.recording = null;
      PR.saveUiSettings();
      return true;
    },
    change(e, s) { if (e.target.id !== "keysOn") return false; s.ui.keys_on = e.target.checked; PR.saveUiSettings(); return true; },
    key(e, s) {
      if (e.key === "Escape") { s.recording = null; return true; }
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return false;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (/^[1-4]$/.test(k)) { PR.toast(PR.t("1–4 留给选中文字后的划线")); return false; }
      const taken = Object.keys(s.ui.keys).find((id) => s.ui.keys[id] === k && id !== s.recording);
      if (taken) { s.ui.keys[taken] = ""; PR.toast(PR.t("「{name}」原来的键让给了这个操作", { name: PR.KEY_ACTIONS.find((a) => a[0] === taken)[1] })); }
      s.ui.keys[s.recording] = k;
      s.recording = null;
      PR.saveUiSettings();
      return true;
    },
  };
})(window.PR);
