/* 设置 → 模型页的“习题集”一节：找题和讲解各用哪个模型、什么思考强度。
   值在 s.chat.study = {scan: {model, effort}, lesson: {model, effort}}；model 空着跟随“问 AI”默认，effort 空着用模型默认。 */
(function (PR) {
  "use strict";
  const ROLES = ["scan", "lesson"];

  /* 补齐两个角色；名单里没有的模型 id 当作跟随默认 */
  function normalize(study, models) {
    return Object.fromEntries(ROLES.map((role) => {
      const v = (study && study[role]) || {};
      const model = (models || []).some((m) => m.id === v.model) ? v.model : "";
      return [role, { model, effort: v.effort || "" }];
    }));
  }

  function levelsFor(modelId, models, dflt, catalog) {
    const m = (models || []).find((x) => x.id === modelId) || (models || []).find((x) => x.id === dflt);
    return m && PR.chatEffort ? PR.chatEffort.levels(m, catalog) : [];
  }

  /* 返回新的值；换了模型，思考强度回到模型默认 */
  function choose(study, role, field, value) {
    const next = Object.assign({}, study[role], { [field]: value });
    if (field === "model") next.effort = "";
    return Object.assign({}, study, { [role]: next });
  }

  PR.studySettings = { normalize, levelsFor, choose };

  PR.studySettingsHtml = function (s) {
    const models = s.chat.models, study = normalize(s.chat.study, models);
    const card = (m) => (PR.modelCardName ? PR.modelCardName(s, m) : { primary: m.label || m.name, detail: "" });
    const name = (m) => { const c = card(m); return c.detail ? c.primary + " · " + c.detail : c.primary; };
    const dflt = models.find((m) => m.id === s.chat.default);
    const follow = PR.t("跟随“问 AI”默认（{model}）", { model: dflt ? card(dflt).primary : "" });
    const rows = ROLES.map((role) => {
      const cur = study[role], title = role === "scan" ? PR.t("找题用的模型") : PR.t("讲解用的模型");
      const modelOptions = [["", follow]].concat(models.map((m) => [m.id, name(m) + (m.ready === false ? " · " + PR.t("不可用") : role === "lesson" && m.no_lesson ? " · " + PR.t("做不了讲解") : "")]));
      let levels = levelsFor(cur.model, models, s.chat.default, s.models);
      // 存着的档位不在名单里（名单还没读到）时也照实显示
      if (levels.length && cur.effort && !levels.includes(cur.effort)) levels = levels.concat(cur.effort);
      const effortOptions = [["", PR.t("模型默认")]].concat(levels.map((v) => [v, PR.chatEffort.label(v)]));
      const select = (field, label, options, off) => '<select class="input" data-study-role="' + role + '" data-study-field="' + field +
        '" aria-label="' + PR.esc(label) + '"' + (off ? " disabled" : "") + ">" + PR.opt(options, cur[field]) + "</select>";
      const used = models.find((m) => m.id === (cur.model || s.chat.default)), why = role === "lesson" && used && used.ready !== false ? used.no_lesson : "";
      return '<div class="field"><span>' + title + '</span><div class="study-row">' +
        select("model", title, modelOptions) +
        select("effort", title + " · " + PR.t("思考强度"), effortOptions, !levels.length) + "</div>" + (why ? '<p class="hint">' + PR.esc(why) + "</p>" : "") + "</div>";
    });
    return '<div class="settings-sec study-settings"><h4 class="set-h">' + PR.t("习题集") + "</h4>" + rows.join("") +
      '<p class="hint">' + PR.t("每个文档也可以在习题集页面里单独选。没单独选的文档用这里的设置。") + "</p></div>";
  };

  /* 是这一节的下拉框就存下来并返回 true */
  PR.studySettingsChange = function (s, el) {
    if (!el.dataset.studyRole) return false;
    s.chat.study = choose(normalize(s.chat.study, s.chat.models), el.dataset.studyRole, el.dataset.studyField, el.value);
    PR.saveModelSettings();
    return true;
  };
})(window.PR);
