/* Opt-in AI learning in the tool library: the switch, its disclosure, the learned
   badge and the skill text. The host owns the setting and what is saved. */
(function (PR) {
  "use strict";
  const { esc, t } = PR;
  const FIELDS = ["purpose", "method", "caution"];
  const LIMIT = 160;
  const labels = { purpose: () => t("用途"), method: () => t("做法"), caution: () => t("注意事项") };

  /* A tool counts as learned only with a complete skill; anything else is ignored. */
  function skill(raw) {
    if (!raw || typeof raw !== "object") return null;
    const out = {};
    for (const key of FIELDS) {
      const text = typeof raw[key] === "string" ? raw[key].trim() : "";
      if (!text || text.length > LIMIT) return null;
      out[key] = text;
    }
    return out;
  }
  const badge = () => '<span class="tool-tag tool-learned">' + esc(t("AI 学到的")) + '</span>';
  /* Learned tools stay in the library while learning is off, but the AI cannot use them. */
  const paused = (snap, tool) => !!skill(tool.skill) && snap.learning !== true;

  function panel(snap) {
    const on = snap.learning === true;
    return '<div class="tl-learn"><label><span><b id="tlLearningName">' + esc(t("让 AI 学习可复用工具")) +
      '</b><small id="tlLearningHint">' + esc(t("AI 用至少两组不同输入验证代码后，可自行把它存入工具库。")) +
      (snap.mode === "off" ? " " + esc(t("运行模式未启用时不会学习。")) : "") +
      '</small></span><input type="checkbox" role="switch" class="switch" id="tlLearning"' +
      ' aria-labelledby="tlLearningName" aria-describedby="tlLearningHint tlLearningPrivacy"' + (on ? " checked" : "") + '></label>' +
      // Open until people opt in, so the disclosure is read before the choice.
      '<details' + (on ? "" : " open") + '><summary>' + esc(t("保存和发送的内容")) + '</summary><ul id="tlLearningPrivacy">' +
      [t("工具名称、代码、字段类型和用法说明保存在这台电脑上。样例数值、对话、论文信息和运行结果不会另外保存。"),
        t("AI 查找工具时，工具名称、输入字段和用法说明会发送给你所选的 AI 模型。使用外部模型时，这些内容会离开这台电脑。"),
        t("学习不会增加代码权限。关闭后，AI 不再推荐或使用学到的工具，但它们仍留在你的工具库中。")]
        .map(text => '<li>' + esc(text) + '</li>').join("") + '</ul></details></div>';
  }

  function detail(snap, tool) {
    const text = skill(tool.skill);
    if (!text) return "";
    return '<div class="tl-skill"><h3>' + esc(t("AI 写的用法说明")) + '</h3><dl>' +
      FIELDS.map(key => '<div><dt>' + esc(labels[key]()) + '</dt><dd dir="auto">' + esc(text[key]) + '</dd></div>').join("") +
      '</dl><p class="hint">' + esc(paused(snap, tool)
        ? t("AI 学习已关闭，AI 不会推荐或使用此工具。你仍可自己运行。")
        : t("说明由 AI 撰写，请自行核对。停用或移除后，AI 不再使用此工具。")) + '</p></div>';
  }

  const status = snap => snap.learning === true ? t("已开启 AI 学习。") : t("已关闭 AI 学习。学到的工具仍在工具库中。");
  PR.toolLearning = { skill, badge, paused, panel, detail, status };
})(window.PR);
