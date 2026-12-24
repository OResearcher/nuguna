/* 设置 → 翻译：一次翻多少、图里的文字、提示词。用哪个模型在“AI 模型”页选，这里只显示名字。改了就存。 */
(function (PR) {
  "use strict";
  const root = () => PR.$("#settingsDlg");
  const NUMBERS = ["batch_pages", "concurrency", "paper_concurrency", "page_cap"];

  /* 页面上的值读回 cfg（存的时候 settings.js 从 cfg 取） */
  function read(s) {
    PR.$$("[data-k]", root()).forEach((el) => {
      const [a, b] = el.dataset.k.split(".");
      const v = el.type === "checkbox" ? el.checked : el.dataset.k === "openai.vision" ? el.value === "images" : el.value;
      if (b) (s.cfg[a] ||= {})[b] = v; else s.cfg[a] = NUMBERS.includes(a) ? +v : v;
    });
  }

  function amountHtml(c) {
    const select = (key, name, hint, options, value) => PR.setRow(name, hint, PR.setSelect('data-k="' + key + '"', options, value));
    const pages = (n) => [n, PR.t("{n} 页", { n })];
    return PR.setSection(PR.t("速度和用量"),
      select("batch_pages", PR.t("一次翻译几页"), PR.t("多一些更快，少一些更稳"), [1, 2, 3, 4].map(pages), c.batch_pages) +
      select("concurrency", PR.t("一篇论文分几份同时翻译"), PR.t("自动时最多同时翻译 4 份"), [[0, PR.t("自动")]].concat([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, PR.t("{n} 份", { n })])), c.concurrency || 0) +
      select("paper_concurrency", PR.t("同时翻译几篇论文"), PR.t("重启后生效。太多时 AI 服务可能会限制使用"), [1, 2, 3, 4].map((n) => [n, PR.t("{n} 篇", { n })]), c.paper_concurrency || 1) +
      select("page_cap", PR.t("长论文先问一下"), PR.t("超过这个页数，开始翻译前会先确认"), [30, 60, 100, 200].map(pages).concat([[0, PR.t("不问")]]), c.page_cap ?? 60));
  }

  function figureHtml(c) {
    const images = c.figure_images || {};
    const output = c.translate_figure_text === false ? "original" : images.enabled ? "image" : "text";
    const text = (key, name, holder, type) => PR.setRow(name, "", '<input class="input" type="' + (type || "text") + '" data-k="figure_images.' + key + '" value="' + PR.esc(images[key] || "") + '" placeholder="' + PR.esc(holder) + '" autocomplete="off">');
    return PR.setSection(PR.t("图"),
      (c.engine === "openai" ? PR.setRow(PR.t("交给 AI 的内容"), PR.t("一起给原页图片，公式和表格更准，费用也更高"), PR.setSelect('data-k="openai.vision"', [["text", PR.t("只给文字")], ["images", PR.t("文字和原页图片")]], c.openai.vision ? "images" : "text")) : "") +
      PR.setRow(PR.t("图里的文字"), "", PR.setSelect("data-figure-output", [["original", PR.t("保留原文")], ["text", PR.t("在图下面给出译文")], ["image", PR.t("译文，再加一张翻译好的图")]], output)) +
      (output !== "image" ? "" : PR.setRow(PR.t("用什么画翻译好的图"), "", PR.setSelect('data-k="figure_images.provider"', [["codex", PR.t("Codex 订阅")], ["api", PR.t("图片 API（单独计费）")]], images.provider || "codex")) +
        (images.provider !== "api" ? "" : text("base_url", PR.t("译图接口地址"), "https://api.openai.com/v1") + text("model", PR.t("图片编辑模型"), PR.t("输入模型 ID")) + text("api_key", "API Key", PR.t("留空保留已存密钥"), "password"))));
  }

  PR.settingsTabs.translate = {
    render(s) {
      if (!s.chat) return '<p class="hint">' + PR.t("读不到模型名单。") + "</p>";
      const m = PR.translationModel(s), name = m ? PR.modelCardName(s, m) : { primary: "", detail: "" };
      return PR.setSection("", PR.setRow(PR.esc(name.primary), PR.t("翻译用的模型") + (name.detail ? " · " + PR.esc(name.detail) : ""),
          '<button type="button" class="btn sm line" id="testBtn">' + PR.t("测试连接") + '</button><button type="button" class="btn sm line" data-pick-model>' + PR.t("更换") + "</button>", { plain: true, cls: "inline" }) +
          '<div class="test-result" id="testRes" role="status"></div>') +
        amountHtml(s.cfg) + figureHtml(s.cfg) +
        PR.setSection(PR.t("译法"), PR.setRow(PR.t("翻译提示词"), PR.t("告诉 AI 用什么语气、怎么处理术语"), '<button type="button" class="btn sm line" data-edit-translation-prompt>' + PR.t("编辑提示词") + "</button>", { plain: true, cls: "inline" })) +
        PR.setReset("data-translation-reset", PR.t("恢复本页默认"));
    },
    sync(s) { if (s.chat) read(s); },
    change(e, s) {
      if (e.target.matches("[data-figure-output]")) {
        read(s);
        s.cfg.translate_figure_text = e.target.value !== "original";
        (s.cfg.figure_images ||= {}).enabled = e.target.value === "image";
        PR.saveModelSettings();
        return true;
      }
      const k = e.target.dataset.k;
      if (!k) return false;
      if (k === "figure_images.base_url" && e.target.value.trim().replace(/\/$/, "") !== (s.cfg.figure_images?.base_url || "").trim().replace(/\/$/, "")) {
        // 刚才填的 Key 属于旧地址；留空后由后端找回新地址存过的那个
        const key = PR.$('[data-k="figure_images.api_key"]', root());
        if (key) key.value = "";
      }
      read(s);
      PR.saveModelSettings();
      return k === "figure_images.provider";
    },
    async click(e, s) {
      if (e.target.closest("[data-edit-translation-prompt]")) { PR.editTranslationPrompt(); return false; }
      if (e.target.closest("[data-pick-model]")) { PR.settingsGo("chat"); return false; }
      if (e.target.closest("[data-translation-reset]")) {  // 改了就存，所以先问；模型和 Key 不动
        if (!(await PR.confirm({ title: PR.t("恢复默认翻译设置？"), ok: PR.t("恢复默认"),
          body: PR.t("这一页的设置和翻译提示词都会恢复默认并立即保存。已添加的模型和 API Key 不变。") }))) return false;
        try { await PR.resetSettings("translation"); } catch (err) { PR.toast(PR.t("恢复失败：{msg}", { msg: PR.esc(err.message) })); return false; }
        PR.toast(PR.t("已恢复默认翻译设置"));
        PR.emit("settings-saved", s);
        return true;
      }
      if (e.target.closest("#testBtn")) {
        read(s);
        const show = (cls, text) => { const el = PR.$("#testRes"); if (el) { el.className = "test-result " + cls; el.textContent = text; } };
        PR.$("#testRes").innerHTML = '<span class="spin"></span> ' + PR.t("正在让模型回一句话…");
        try {
          await PR.api("/api/config", { method: "POST", body: PR.settingsTabs.engine.collect(s) });
          const r = await PR.api("/api/config/test", { method: "POST", body: { engine: s.cfg.engine } });
          show(r.ok ? "ok" : "bad", (r.ok ? "✓ " : "✗ ") + r.message);
        } catch (err) { show("bad", err.message); }
      }
      return false;
    },
  };
})(window.PR);
