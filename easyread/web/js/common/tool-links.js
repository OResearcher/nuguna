/* Display the same field summaries in the local editor and in an AI plan.
   No source or example data is needed to review a connection. */
(function (PR) {
  "use strict";
  const { el, t, toolContract: contract } = PR;
  const kind = type => ({ number: t("数字"), string: t("文本"), boolean: t("开关") })[type];
  const keyName = key => key === "" ? t("单个值") : JSON.stringify(key);
  const fieldText = field => keyName(field.key) + " (" + [kind(field.type), field.unit].filter(Boolean).join(", ") + ")";
  const problems = {
    ambiguous: () => t("多个输出都能匹配。请选择字段名相同的工具，或增加转换步骤。"),
    incompatible: () => t("字段、类型或单位不匹配。请更换工具或增加转换步骤。"),
  };
  function describe(tool) {
    return [tool.inputs && t("输入值") + " · " + tool.inputs.map(fieldText).join(", "),
      tool.outputs && t("输出字段") + " · " + tool.outputs.map(fieldText).join(", ")].filter(Boolean).join("\n");
  }

  function outputs(root, tool) {
    const fields = contract.describe(tool.outputSchema);
    if (!fields.length) { root.hidden = true; return; }
    const section = el("details");
    section.append(el("summary", { text: t("输出字段") + " · " + fields.map(fieldText).join(", ") }));
    const grid = el("div", { class: "tl-units" });
    for (const [i, field] of fields.entries()) {
      if (field.type !== "number") continue;
      const label = el("label", { text: keyName(field.key) + " · " + t("单位") });
      const input = el("input", { class: "input", type: "text", maxlength: 20, "data-unit": i });
      input.value = input.defaultValue = field.unit || "";
      label.append(input);
      grid.append(label);
    }
    if (grid.childElementCount) section.append(el("p", { class: "hint",
      text: t("按代码的实际输出填写单位，然后保存设置。连接工具时不会换算单位。") }), grid);
    root.replaceChildren(section);
  }
  function units(root, tool) {
    const inputs = Array.from(root.querySelectorAll("[data-unit]"));
    if (!inputs.some(input => input.defaultValue !== input.value)) return;
    const values = tool.outputSchema.fields.map(() => null);
    for (const input of inputs) values[input.dataset.unit] = input.value.trim() || null;
    try {
      const { kind, fields } = tool.outputSchema;
      PR.toolSchema.normalize({ kind, fields: fields.map(({ key, type }, i) =>
        ({ key, type, ...(values[i] && { unit: values[i] }) })) });
    } catch { throw new Error(t("请检查单位，最多 20 个字符。")); }
    return values;
  }
  function mapping(link) {
    if (!link) return t("传递完整 JSON 值。");
    return link.fields.map(f => keyName(f.source) + " → " + keyName(f.target) +
      " (" + [kind(f.type), f.unit].filter(Boolean).join(", ") + ")").join("\n");
  }
  function review(rows, tools, save) {
    const links = [], checks = [];
    let blocked;
    rows.forEach((row, i) => {
      row.querySelector(".tl-link")?.remove();
      const current = tools[i], previous = tools[i - 1];
      if (!current) return;
      const box = el("div", { class: "tl-link", "aria-live": "polite" });
      const info = describe(current);
      if (info) box.append(el("div", { text: info }));
      if (previous) {
        const { status, link } = contract.between(previous, current);
        links.push(link ?? null);
        if (problems[status]) {
          blocked ??= { step: i + 1, reason: status };
          box.append(el("strong", { class: "bad", text: problems[status]() }));
        } else {
          box.append(el("div", { class: "tl-mapping", text: mapping(link) }));
          if (link && (link.fields.length < previous.outputs.length || link.fields.some(f => f.source !== f.target))) {
            const label = el("label"), check = el("input", { type: "checkbox" });
            check.addEventListener("change", update);
            checks.push(check);
            label.append(check, " " + t("我已核对字段含义和单位，只传递以上字段。"));
            box.append(label);
          }
        }
      }
      if (box.childElementCount) row.append(box);
    });
    function update() {
      save.disabled = !!blocked || !tools.every(Boolean) || checks.some(c => !c.checked);
    }
    update();
    return { links, blocked };
  }
  PR.toolLinks = { outputs, units, mapping, review, describe, problems };
})(window.PR);
