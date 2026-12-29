/* A form is a local view of inputData. Its owner controls execution. */
(function (PR) {
  "use strict";
  const { t, el, toolSchema: schema } = PR;
  const fail = (field, message) => { throw Object.assign(new Error(message), { field }); };
  const button = (label, click) => el("button", { type: "button", class: "btn sm line", text: label, onclick: click });
  const label = (title, control) => {
    const node = el("label", { text: title });
    node.append(control);
    return node;
  };
  function input(type, value, attrs = {}) {
    const node = el("input", { class: "input", type, ...attrs });
    node.value = value ?? "";
    return node;
  }
  function select(options) {
    const node = el("select", { class: "input" });
    for (const [value, title] of options) node.add(new Option(title, value));
    return node;
  }
  function numberValue(node, title) {
    if (node.value === "" || node.validity.badInput || !Number.isFinite(node.valueAsNumber))
      fail(node, t("请为“{name}”填写数字。", { name: title }));
    return node.valueAsNumber;
  }
  function control(field, value) {
    const title = field.label || field.key || t("输入值");
    const name = field.unit ? title + " (" + field.unit + ")" : title;
    const group = el("div", { class: "tl-control" });
    let node, range;
    if (field.type === "number") {
      node = input("number", value, { min: field.min, max: field.max, step: field.step ?? "any" });
      if (field.min !== undefined && field.max !== undefined) {
        range = input("range", value, { min: field.min, max: field.max, step: field.step ?? "any",
          class: "tl-slider", "aria-label": name });
        if (value === undefined) node.value = range.value;
        range.addEventListener("input", () => { node.value = range.value; });
        node.addEventListener("input", () => { if (node.value !== "") range.value = node.value; });
      }
    } else if (field.type === "boolean") {
      node = el("input", { type: "checkbox", checked: value === true });
    } else if (field.options) {
      node = select(field.options.map(x => [x, x]));
      if (value !== undefined) node.value = value;
    } else {
      node = el("textarea", { class: "input", rows: 1 });
      node.value = value ?? "";
    }
    node.dataset.field = field.key;
    const wrap = label(name, node);
    if (field.type === "boolean") wrap.className = "tl-check";
    group.append(wrap);
    if (range) group.append(range);
    if (field.label && field.key) group.append(el("code", { text: field.key }));
    function read() {
      if (field.type === "boolean") return node.checked;
      const current = field.type === "number" ? numberValue(node, title) : node.value;
      if (!schema.accepts(field, current)) {
        const bounds = [field.min != null && t("下限 {n}", { n: field.min }), field.max != null && t("上限 {n}", { n: field.max }),
          field.step != null && t("步长 {n}", { n: field.step })].filter(Boolean);
        fail(node, t("请检查“{name}”的值。", { name: title }) + " " + bounds.join(" · "));
      }
      return current;
    }
    return { group, read };
  }
  function form(root, spec, value) {
    root.replaceChildren();
    const controls = spec.fields.map(f => {
      const c = control(f, spec.kind === "scalar" ? value : value?.[f.key]);
      root.append(c.group);
      return c;
    });
    return () => spec.kind === "scalar" ? controls[0].read() :
      Object.fromEntries(spec.fields.map((f, i) => [f.key, controls[i].read()]));
  }

  // A blank key means one primitive input. Named rows build a flat object.
  function designer(root, spec, save, cancel) {
    const rows = el("div"), add = button(t("添加输入项"), () => append({ type: "number" }));
    function refresh() {
      add.disabled = rows.children.length >= schema.MAX_FIELDS;
      for (const row of rows.children) row.querySelector("button").disabled = rows.children.length === 1;
    }
    const fields = new Map();
    function append(f) {
      const row = el("fieldset", { class: "tl-schema-row" });
      const key = input("text", f.key, { maxlength: 64, spellcheck: false });
      const title = input("text", f.label, { maxlength: 80 });
      const type = select([["number", t("数字")], ["string", t("文本")], ["boolean", t("开关")]]);
      type.value = f.type;
      const unit = input("text", f.unit, { maxlength: 20 });
      const limits = ["min", "max", "step"].map(k => input("number", f[k], { step: "any" }));
      const choices = el("textarea", { class: "input", rows: 3 });
      choices.value = (f.options || []).join("\n");
      const extra = el("div", { class: "tl-limits" });
      function typed() {
        extra.replaceChildren();
        if (type.value === "number") extra.append(label(t("单位"), unit), label(t("最小值"), limits[0]),
          label(t("最大值"), limits[1]), label(t("步长"), limits[2]));
        if (type.value === "string") extra.append(label(t("选项（每行一个，留空可自由输入）"), choices));
        extra.hidden = type.value === "boolean";
      }
      type.addEventListener("change", typed);
      typed();
      const remove = button(t("移除"), () => { fields.delete(row); row.remove(); refresh(); });
      row.append(label(t("变量名"), key), label(t("显示名称"), title), label(t("输入类型"), type), extra, remove);
      rows.append(row);
      fields.set(row, () => {
        const field = { key: key.value.trim(), type: type.value };
        if (title.value.trim()) field.label = title.value.trim();
        if (field.type === "number") {
          if (unit.value.trim()) field.unit = unit.value.trim();
          limits.forEach((node, i) => {
            if (node.value !== "" || node.validity.badInput)
              field[["min", "max", "step"][i]] = numberValue(node, node.parentNode.textContent);
          });
          if (field.min >= field.max) fail(limits[1], t("最大值必须大于最小值。"));
          if (field.step <= 0) fail(limits[2], t("步长必须大于零。"));
        }
        if (field.type === "string" && choices.value.trim())
          field.options = choices.value.split("\n").map(x => x.trim()).filter(Boolean);
        return field;
      });
      refresh();
      return key;
    }
    function collect() {
      const fieldsList = Array.from(fields.values(), read => read());
      const scalar = fieldsList.length === 1 && !fieldsList[0].key;
      try { return schema.normalize({ kind: scalar ? "scalar" : "object", fields: fieldsList }); }
      catch { throw new Error(t("请检查变量名、选项和长度。名称和选项不能重复。")); }
    }
    const buttons = el("div", { class: "tl-actions" });
    const apply = button(t("保存输入表单"), () => save(collect));
    apply.className = "btn sm accent";
    apply.dataset.saveForm = "";
    buttons.append(add, apply, button(t("取消"), cancel));
    root.replaceChildren(el("p", { class: "hint", text: t("单个值请留空变量名。对象请使用代码中的键名。填写上下限即可显示滑块。") }), rows, buttons);
    for (const f of spec?.fields || [{ type: "number" }]) append(f);
    rows.querySelector("input").focus();
  }

  function mount(root, tool, { task, say, changed, saveSchema, parse }) {
    let spec = tool.inputSchema, readForm, editing = false, useForm = !!spec, partial = false;
    const bar = el("div", { class: "tl-actions" });
    const grid = el("div", { class: "tl-fields" });
    const json = el("textarea", { class: "input", id: "tlInput", spellcheck: false });
    json.value = "null";
    const raw = label(t("输入（JSON）"), json);
    const edit = el("div", { class: "tl-designer" });
    const toggle = button("JSON", () => {
      try {
        if (useForm) {
          json.value = JSON.stringify(readForm(), null, 2);
          partial = false;
        } else if (!partial) {
          const value = parse(json);
          if (!schema.matches(spec, value)) fail(json, t("输入与表单不符。可以直接运行 JSON，或修改输入。"));
          readForm = form(grid, spec, value);
        }
        useForm = !useForm;
        display();
        say();
      } catch (error) {
        if (useForm) {
          // Keep partially filled fields when opening advanced JSON for the first time.
          partial = true;
          useForm = false;
          display();
          say(t("表单尚未填完，JSON 保留上次的内容。"));
        } else { say(error.message, true); error.field?.focus(); }
      }
    });
    json.addEventListener("input", () => { partial = false; });
    toggle.dataset.formMode = "";
    const configure = button("", () => {
      let seed = spec;
      if (!seed) {
        try { seed = schema.infer([parse(json)]); } catch { /* permit manual entry */ }
      }
      editing = true;
      say();
      display();
      designer(edit, seed, collect => task(async () => {
        const next = collect();
        await persist(next);
      }), () => { editing = false; display(); say(); });
    });
    configure.dataset.formEdit = "";
    const clear = button(t("移除表单"), () => task(async () => {
      if (await PR.confirm({ title: t("移除输入表单并改用 JSON？"), ok: t("移除"), danger: true }))
        await persist(null);
    }));
    clear.dataset.formRemove = "";
    const title = el("strong", { text: t("输入值") });
    bar.append(title, toggle);
    if (saveSchema) bar.append(configure, clear);
    root.replaceChildren(bar, grid, raw, edit);
    function display() {
      edit.hidden = !editing;
      toggle.hidden = !spec || editing;
      toggle.textContent = useForm ? "JSON" : t("使用表单");
      configure.hidden = editing;
      configure.textContent = spec ? t("编辑表单") : t("创建表单");
      clear.hidden = !spec || editing;
      grid.hidden = editing || !useForm;
      raw.hidden = editing || useForm;
      changed(editing, useForm);
    }
    const read = () => useForm ? readForm() : parse(json);
    async function persist(next) {
      let current;
      try { current = read(); } catch { /* incomplete or invalid input */ }
      const saved = await saveSchema(next);
      spec = saved.inputSchema;
      editing = false;
      partial = false;
      useForm = !!spec;
      if (current !== undefined) json.value = JSON.stringify(current, null, 2);
      if (spec) readForm = form(grid, spec, schema.matches(spec, current) ? current : undefined);
      else grid.replaceChildren();
      display();
      say(t("已保存"));
    }
    if (spec) readForm = form(grid, spec);
    display();
    return { read, editing: () => editing };
  }
  PR.toolInput = { mount, form };
})(window.PR);
