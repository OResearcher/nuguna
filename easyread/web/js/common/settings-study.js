/* 设置 → AI 模型页里习题集的两行：找题和讲解各用哪个模型、什么思考强度。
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

  /* 只返回两行，和翻译、问 AI 放在同一节里（settings-chat.js） */
  PR.studySettingsRows = function (s) {
    const models = s.chat.models, study = normalize(s.chat.study, models);
    return ROLES.map((role) => {
      const cur = study[role], lesson = role === "lesson", title = lesson ? PR.t("制作讲解") : PR.t("找题");
      const modelOptions = [["", PR.t("和问 AI 用同一个")]].concat(models.map((m) => [m.id, PR.modelOptionName(s, m) + (lesson && m.ready !== false && m.no_lesson ? " · " + PR.t("做不了讲解") : "")]));
      let levels = levelsFor(cur.model, models, s.chat.default, s.models);
      // 存着的档位不在名单里（名单还没读到）时也照实显示
      if (levels.length && cur.effort && !levels.includes(cur.effort)) levels = levels.concat(cur.effort);
      const effortOptions = [["", PR.t("默认思考")]].concat(levels.map((v) => [v, PR.t("思考 {level}", { level: PR.chatEffort.label(v) })]));
      const select = (field, label, options, off) => PR.setSelect('data-study-role="' + role + '" data-study-field="' + field + '"', options, cur[field], { "aria-label": label, disabled: !!off });
      const used = models.find((m) => m.id === (cur.model || s.chat.default)), why = lesson && used && used.ready !== false ? used.no_lesson : "";
      return PR.setRow(title, lesson ? PR.t("给习题画图讲解") : PR.t("从习题集的页面里找出题目"),
        select("model", title, modelOptions) + select("effort", title + " · " + PR.t("思考强度"), effortOptions, !levels.length),
        { plain: true, cls: "two", warn: why ? PR.esc(why) : "" });
    }).join("");
  };

  /* 是这一节的下拉框就存下来并返回 true */
  PR.studySettingsChange = function (s, el) {
    if (!el.dataset.studyRole) return false;
    s.chat.study = choose(normalize(s.chat.study, s.chat.models), el.dataset.studyRole, el.dataset.studyField, el.value);
    PR.saveModelSettings();
    return true;
  };
})(window.PR);
