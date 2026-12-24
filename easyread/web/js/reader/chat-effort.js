/* 思考强度：不单独占按钮，放进模型菜单里一排小按钮；选了以后模型按钮上显示“Opus 5.5 · 高”。只对当前对话生效。 */
(function (PR) {
  "use strict";
  const name = (v) => PR.effortLabel(v);
  PR.chatEffort = {
    levels(m, catalog) { return PR.modelLevels(m, catalog); },
    value(st, m) { return st.chatOptions.reasoning_effort || m.reasoning_effort || ""; },
    /* 不传 --effort 时模型实际用的档位，由服务器查好（app/cli_models.py 的 effort_of）；不知道就空，不猜 */
    fallback(st, m) { return PR.usualEffort(m, st.catalog); },
    effective(st, m) { return this.value(st, m) || this.fallback(st, m); },
    /* 模型按钮上的后缀：显示实际生效的档位 */
    suffix(st, m) {
      const v = this.levels(m, st.catalog).length ? this.effective(st, m) : "";
      return v ? '<span class="ch-model-effort"> · ' + PR.esc(name(v)) + "</span>" : "";
    },
    /* 模型菜单最下面的一段 */
    section(st, m) {
      const levels = this.levels(m, st.catalog);
      if (!levels.length) return "";
      const cur = this.effective(st, m);
      return '<div class="ch-effort-sec"><div class="ch-effort-title"><span>' + PR.t("思考强度") + "</span><small>" + PR.t("越高想得越久，只对这个对话生效") + "</small></div>" +
        '<div class="ch-effort-seg" role="radiogroup" aria-label="' + PR.t("思考强度") + '">' + levels.map((v) =>
          '<button data-c="effort-level" data-effort="' + v + '" role="radio" aria-checked="' + (v === cur) + '" class="' + (v === cur ? "on" : "") + '"' + (st.streaming ? " disabled" : "") + ">" + PR.esc(name(v)) + "</button>").join("") +
        "</div></div>";
    },
    label: name,
  };
})(window.PR);
