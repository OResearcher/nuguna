/* Saved sequences use tool ids, never embedded source. Results and examples
   belong to the current view and are discarded on navigation. */
(function (PR) {
  "use strict";
  const { el, esc, t, studyToolSettings: api } = PR;
  const call = request => api.callTools(request);
  const stage = n => t("步骤 {n}", { n });
  const title = tool => tool ? tool.name + " · " + tool.language + " · " + api.shortId(tool.id) : t("工具已移除");
  const intro = () => t("按顺序连接 2–8 个工具。请核对每一步的字段和单位。缺少字段信息时传递完整 JSON 值。");
  const reason = {
    "Invalid tool link": () => t("连接已变化，请重新打开并验证组合。"),
    "Tool link changed": () => t("连接已变化，请重新打开并验证组合。"),
    "Tool output does not fit the link": () => t("实际输出与连接的字段或类型不符，已停止运行。"),
    "Ambiguous tool link": PR.toolLinks.problems.ambiguous,
    "Incompatible tool link": PR.toolLinks.problems.incompatible,
    "Invalid flow input": () => t("请检查输入的大小、嵌套层数和数值范围。"),
    "Program capacity reached. Try again later.": () => t("已有两个程序在运行，请稍后再试。"),
    "Flow not found": () => t("组合已移除，请重新打开组合列表。"),
    "Invalid flow output": () => t("请检查工具是否只输出一个有效的 JSON 值。"),
    "Flow mismatch": () => t("最终输出与预期值不符。"),
    "Flow step failed": () => t("运行失败，请检查这一步的输入和代码。"),
    "Flow tool unavailable": () => t("工具已移除或停用。"),
    "Language disabled": () => t("请先在代码权限中启用运行模式和所选语言。"),
    "Execution mode changed": () => t("运行模式已更改，请重新打开工具库。"),
    "Programs disabled": () => t("请先在代码权限中启用运行模式和所选语言。"),
    "Permission declined": () => t("未获运行许可。"),
    "Program cancelled": () => t("组合运行已停止。"),
    "Program timed out": () => t("这一步运行超时。"),
    "Too many study flows": () => t("最多保存 100 个组合，请先移除不用的组合。"),
  };
  function checked(response) {
    if (response.ok) return response;
    const { text, step, failedCase } = response;
    const message = Object.hasOwn(reason, text) ? reason[text]() : text;
    throw new Error([failedCase && t("样例 {n}", { n: failedCase }), step && stage(step), message].filter(Boolean).join(" · "));
  }

  function create({ $, page, say, task, leave, button, actions, hint, back, policy, parse, example, readCases, markDirty, refresh }) {
    let snap, tools, current, input, preview, results, links;
    function reset() {
      preview?.clear();
      current = input = preview = results = links = null;
    }
    const available = tool => tool && !tool.disabled && snap.mode !== "off" && snap[tool.language];
    const nav = () => button("flows", "‹ " + t("工具组合"));
    async function list() {
      const [data, flows] = await Promise.all([refresh(), call({ action: "listFlows" })]);
      snap = data;
      tools = new Map(snap.tools.map(tool => [tool.id, tool]));
      const enabled = snap.tools.some(available);
      page(t("工具组合"), actions(back() + button("flowNew", t("新建组合"), "accent", !enabled) +
        button("plan", t("AI 推荐工具"), "line")) +
        hint(intro()) + (!enabled ? policy() + hint(t("请先保存并启用工具，再检查代码权限。")) : "") +
        '<div id="tlFlows"></div>');
      const host = $("#tlFlows");
      if (!flows.length) host.append(el("p", { class: "hint", text: t("还没有保存的组合。") }));
      for (const flow of flows) {
        const row = el("button", { type: "button", class: "tl-row", "data-lib": "flowDetail", "data-id": flow.id });
        const sequence = flow.steps.map(id => tools.get(id));
        row.append(el("b", { text: flow.name }), el("small", { text: sequence.map(x => x?.name || t("工具已移除")).join(" → ") }));
        if (!sequence.every(available)) row.append(el("small", { class: "bad", text: t("请检查工具和运行权限。") }));
        host.append(row);
      }
    }

    function editor(base) {
      page(t("新建组合"), actions(nav()) + hint(intro()) +
        '<label>' + esc(t("组合名称")) + '<input id="tlFlowName" class="input" maxlength="80"></label>' +
        '<div id="tlSteps"></div>' + button("flowAdd", t("添加步骤"), "line") +
        hint(t("用第一步的输入和最后一步的预期值，在离线工作区验证 1–5 个样例。")) +
        '<div id="tlExamples"></div>' + actions(button("add", t("添加样例")) + button("less", t("移除最后一个样例"))) +
        button("flowSave", t("验证并保存"), "accent"));
      if (base) $("#tlFlowName").placeholder = base.name;
      for (const id of base?.steps || ["", ""]) add(id);
      update();
      example();
    }
    function update() {
      const rows = Array.from($("#tlSteps").children);
      rows.forEach((row, i) => {
        row.querySelector("span").textContent = stage(i + 1);
        row.querySelector('[data-lib="flowUp"]').disabled = !i;
        row.querySelector('[data-lib="flowDown"]').disabled = i === rows.length - 1;
        row.querySelector('[data-lib="flowDrop"]').disabled = rows.length <= 2;
      });
      $('[data-lib="flowAdd"]').disabled = rows.length >= 8;
      const selected = rows.map(row => tools.get(row.querySelector("select").value));
      links = PR.toolLinks.review(rows, selected.map(tool => available(tool) ? tool : null), $('[data-lib="flowSave"]')).links;
    }
    function add(id) {
      const row = el("div", { class: "tl-step" }, '<label><span></span><select class="input"></select></label>' +
        actions(button("flowUp", t("上移")) + button("flowDown", t("下移")) + button("flowDrop", t("移除"))));
      const select = row.querySelector("select");
      select.add(new Option(t("选择工具"), ""));
      for (const tool of tools.values()) {
        const option = new Option(title(tool), tool.id);
        option.disabled = !available(tool);
        select.add(option);
      }
      select.value = tools.has(id) ? id : "";
      select.addEventListener("change", update);
      $("#tlSteps").append(row);
      return select;
    }
    function change(key, button) {
      markDirty();
      if (key === "flowAdd") {
        const select = add("");
        update();
        return select.focus();
      }
      const row = button.closest(".tl-step"), parent = row.parentElement;
      const next = row.nextElementSibling, prev = row.previousElementSibling;
      if (key === "flowDrop") row.remove();
      if (key === "flowUp") parent.insertBefore(row, prev);
      if (key === "flowDown") parent.insertBefore(next, row);
      update();
      (row.isConnected ? row : next || prev).querySelector("select").focus();
    }
    async function save() {
      const field = $("#tlFlowName"), name = field.value.trim();
      if (!name) throw Object.assign(new Error(t("请填写组合名称。")), { field });
      const steps = Array.from($("#tlSteps").querySelectorAll("select"), s => s.value);
      const { flow } = checked(await call({ action: "verifyAndSaveFlow", name, steps, links, cases: readCases() }));
      await detail(flow.id);
      say(t("验证通过，组合已保存。"));
    }
    function clear() {
      results = null;
      preview.clear();
      $("#tlOutputStep").parentElement.hidden = true;
      say();
    }
    async function detail(id) {
      const [data, flow] = await Promise.all([refresh(), call({ action: "flowDetail", id })]);
      snap = data;
      tools = new Map(snap.tools.map(tool => [tool.id, tool]));
      const ready = flow.tools.every(available);
      page(flow.name, actions(nav() + button("flowCopy", t("复制为新组合"), "line") +
        button("flowRemove", t("移除组合"), "danger")) +
        hint(t("{n} 个样例通过（不保证正确）", { n: flow.checks })) +
        '<div id="tlSequence"></div>' + policy() +
        (snap.mode === "full" ? hint(t("试运行会在本机执行，可读写文件和访问网络。")) : "") +
        (ready ? '<div id="tlFlowRun"><div id="tlFlowInputs"></div>' + button("flowTry", t("运行组合"), "accent") +
          '<label hidden>' + esc(t("查看步骤结果")) + '<select class="input" id="tlOutputStep"></select></label>' +
          '<div id="tlPreview" hidden></div></div>' : hint(t("请检查工具和运行权限。"))));
      current = flow;
      for (const [i, tool] of flow.tools.entries()) {
        const item = el(tool ? "details" : "p");
        const label = stage(i + 1) + " · " + title(tool) + (tool?.disabled ? " · " + t("停用工具") : "");
        if (tool) item.append(el("summary", { text: label }), el("pre", { text: tool.source }));
        else item.textContent = label;
        if (!available(tool)) item.className = "bad";
        if (i) $("#tlSequence").append(el("div", { class: "tl-link", text: PR.toolLinks.mapping(flow.links?.[i - 1]) }));
        $("#tlSequence").append(item);
      }
      if (!ready) return;
      preview = PR.toolPreview.mount($("#tlPreview"));
      const select = $("#tlOutputStep");
      flow.tools.forEach((tool, i) => select.add(new Option(stage(i + 1) + " · " + tool.name, String(i))));
      select.addEventListener("change", () => preview.show(results[select.selectedIndex]));
      input = PR.toolInput.mount($("#tlFlowInputs"), flow.tools[0], { task, say, parse, changed: clear });
      $("#tlFlowInputs").addEventListener("input", clear);
    }
    async function run() {
      clear();
      say(t("运行中…"));
      results = checked(await call({ action: "tryFlow", id: current.id, input: input.read(), expectedMode: snap.mode })).outputs;
      const select = $("#tlOutputStep");
      select.selectedIndex = results.length - 1;
      select.parentElement.hidden = false;
      preview.show(results.at(-1));
      $("#tlPreview").scrollIntoView({ block: "nearest" });
      say(t("运行完成"));
    }
    async function remove() {
      if (!await PR.confirm({ title: t("移除组合“{name}”？", { name: current.name }),
        body: t("组合无法恢复，原工具会保留。"), ok: t("移除"), danger: true })) return;
      await call({ action: "removeFlow", id: current.id });
      await list();
    }
    function click(key, node) {
      switch (key) {
        case "flows": return leave(() => task(list));
        case "flowNew": return editor();
        case "flowCopy": return editor(current);
        case "flowDetail": return task(() => detail(node.dataset.id));
        case "flowAdd": case "flowUp": case "flowDown": case "flowDrop": return change(key, node);
        case "flowSave": return task(save, true);
        case "flowTry": return task(run, true);
        case "flowRemove": return task(remove);
      }
    }
    return { click, reset, detail };
  }
  PR.toolFlow = { create, checked };
})(window.PR);
