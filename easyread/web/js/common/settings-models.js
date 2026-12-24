/* 模型相关的小工具，设置页和对话共用：来源是不是本机工具、默认模型的写法、推理强度的名字和档位。
   名单和能力都来自后端（engines/catalog.py），页面不再自己记哪个工具有哪些模型、哪些档位。 */
(function (PR) {
  "use strict";
  PR.isCli = (k) => !!k && !["openai", "api", "none"].includes(k);
  PR.cliName = (k) => ((((PR.settingsState || {}).sources || []).find((x) => x.id === k)) || {}).name || k;
  const lists = (s) => s.models || {};

  PR.modelDefault = (s, engine) => {
    const catalog = lists(s)[engine];
    if (!catalog || !catalog.default) return "";
    const match = (catalog.models || []).find((m) => m.id === catalog.default);
    return (match && (match.actual || match.name)) || catalog.default;
  };
  PR.modelDefaultLabelText = (s, engine) => {
    const name = PR.modelDefault(s, engine);
    if (name) return PR.t("跟随默认（{model}）", { model: name });
    const last = (lists(s)[engine] || {}).last_used;
    return last ? PR.t("CLI 默认（上次使用 {model}）", { model: last }) : PR.t("跟随 CLI 默认（型号未确认）");
  };

  /* Claude 的别名带上实际版本，其余用名单里的名字 */
  PR.modelName = (s, engine, id) => {
    const m = ((lists(s)[engine] || {}).models || []).find((x) => x.id === id);
    if (engine === "claude") return m ? m.actual || PR.t("{name}（版本未确认）", { name: "Claude " + m.name }) : id;
    return m ? m.name : id;
  };

  const LEVELS = ["low", "medium", "high", "xhigh", "max"];
  const NAMES = () => ({ none: PR.t("不思考"), off: PR.t("不思考"), minimal: PR.t("最少"), low: PR.t("低"), medium: PR.t("中"), high: PR.t("高"),
    xhigh: PR.t("很高"), max: PR.t("最高"), ultra: PR.t("极限") });
  PR.effortLabel = (v) => NAMES()[v] || v;
  /* 不选思考强度时这个模型实际用的档位；catalog 是 /api/models 的回答。不知道就空 */
  PR.usualEffort = function (m, catalog) {
    const cat = (catalog || {})[m.engine] || {}, hit = (cat.models || []).find((x) => x.id === (m.model || cat.default));
    if (m.engine === "claude" && !m.model) return cat.default_reasoning || "";
    return cat.configured_reasoning || (hit && hit.default_reasoning) || "";
  };
  /* 模型能选的档位。levels 是后端给的；API 模型没人说得清有哪些时给常见的五档，本机工具说不清就不给 */
  PR.modelLevels = (m, catalog) => {
    if (m.engine === "claude") return /haiku/i.test(m.model || "") ? [] : LEVELS;
    if (m.engine === "codex") {
      const source = (catalog || {}).codex || {}, hit = (source.models || []).find((x) => x.id === (m.model || source.default));
      return (hit && hit.reasoning_levels && hit.reasoning_levels.length) ? hit.reasoning_levels : LEVELS;
    }
    if (Array.isArray(m.levels)) return m.levels;
    return PR.isCli(m.engine) ? [] : LEVELS;
  };
})(window.PR);
