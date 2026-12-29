/* The model sees numbered candidates. Only this dialog knows which saved
   version each number refers to. Planning, checking and running are separate. */
(function (PR) {
  "use strict";
  const { t, esc, el, studyToolSettings: api } = PR;
  const call = payload => api.callTools(payload);
  const label = tool => tool.name + " · " + tool.language + (tool.revision ? " · v" + tool.revision : "");
  const maxTools = 20;
  function describe({ name, language, checks, revision, inputs, outputs }, index) {
    return { key: index + 1, name, language, ...(checks ? { checks } : {}), ...(revision ? { revision } : {}),
      ...(inputs && { inputs }), ...(outputs && { outputs }) };
  }

  function create({ $, page, say, task, leave, button, actions, hint, back, policy, allowed,
    example, readCases, problemText, author, flows, detail, markDirty }) {
    const generation = PR.toolAuthor.generation(say);
    let query, candidates, selected, plan, failure, repairs, connections;
    const created = new Map();
    const signature = step => JSON.stringify([step.language, step.request]);
    const resolve = step => step.key ? selected[step.key - 1] : created.get(signature(step));
    function start() {
      query = candidates = selected = plan = failure = null;
      repairs = 0;
      created.clear();
      const enabled = allowed("python") || allowed("javascript");
      page(t("AI 推荐工具"), actions(back()) + policy() +
        hint(t("先在本机查找可用工具。确认后再请 AI 推荐步骤。")) +
        '<label>' + esc(t("想解决什么问题？")) +
        '<textarea id="tlGoal" class="input" maxlength="1200" rows="4" placeholder="' +
        esc(t("例如：输入距离（米）和时间（秒），计算平均速度。时间必须大于零。")) + '"></textarea></label>' +
        actions(button("planFind", t("查找本机工具"), "accent", !enabled) +
          (problemText ? button("planProblem", t("填入当前题目"), "line") : "")) +
        (!enabled ? hint(t("请先在代码权限中启用运行模式和所选语言。")) : "") +
        '<div id="tlCandidates" hidden></div>');
      $("#tlGoal").addEventListener("input", () => { $("#tlCandidates").hidden = true; say(); });
      $("#tlGoal").focus();
    }
    async function find() {
      const field = $("#tlGoal");
      query = field.value.trim();
      if (!query) throw Object.assign(new Error(t("请先描述要制作的工具。")), { field });
      if (Array.from(query).length > 1200)
        throw Object.assign(new Error(t("“{field}”太长，最多 {n} 个字", { field: t("想解决什么问题？"), n: 1200 })), { field });
      candidates = await call({ action: "planCandidates", task: query });
      if (!candidates.languages.length) throw new Error(t("请先在代码权限中启用运行模式和所选语言。"));
      const host = $("#tlCandidates");
      host.hidden = false;
      host.innerHTML = hint(t("AI 将收到问题、可用语言和所选工具的名称、语言、版本、样例通过数及输入输出字段名、类型和单位。不会附带代码或运行记录。")) +
        (!candidates.matches ? hint(t("没有名称匹配的工具。可以手动选择，也可以请 AI 设计新工具。")) : "") +
        '<div class="tl-candidates"></div>' + actions(button("planGenerate", t("请 AI 设计方案"), "accent") +
          '<span id="tlCount" role="status"></span>');
      const list = $(".tl-candidates");
      candidates.tools.forEach((tool, i) => {
        const box = el("input", { type: "checkbox", checked: i < candidates.matches, value: i });
        const row = el("label");
        const name = el("span", { text: label(tool) });
        const info = PR.toolLinks.describe(tool);
        if (info) name.append(el("small", { class: "tl-link", text: info }));
        row.append(box, name, el("code", { text: api.shortId(tool.id) }));
        list.append(row);
      });
      function update() {
        selected = Array.from(list.querySelectorAll("input:checked"), box => candidates.tools[box.value]);
        for (const box of list.querySelectorAll("input:not(:checked)")) box.disabled = selected.length >= maxTools;
        $("#tlCount").textContent = selected.length + " / " + maxTools;
      }
      list.addEventListener("change", update);
      update();
      host.scrollIntoView({ block: "nearest" });
    }
    async function generate(repairing) {
      if (!candidates || (!repairing && ($("#tlCandidates").hidden || query !== $("#tlGoal").value.trim()))) return;
      const payload = { request: query, languages: candidates.languages, tools: selected.map(describe) };
      if (repairing) {
        if (!failure || repairs >= 2) return;
        payload.repair = { ...failure, steps: plan.steps };
        if ($("#tlShareCases").checked) payload.repair.cases = plan.cases;
      }
      say(t("正在设计方案…"));
      const response = await generation.send("/api/study/tool-plan", payload, async () => {
        const latest = await call({ action: "planCandidates", task: query });
        if (selected.some((tool, i) => !latest.tools.some(item => item.id === tool.id &&
            JSON.stringify(describe(item, i)) === JSON.stringify(payload.tools[i]))) ||
            candidates.languages.some(lang => !latest.languages.includes(lang)))
          throw new Error(t("运行模式已更改，请重新打开工具库。"));
      });
      if (!response) return;
      const { steps, name, model } = response;
      const cases = repairing ? plan.cases : response.cases;
      if (!Array.isArray(steps) || !steps.length || steps.length > 8 ||
          steps.some(s => !s || (s.key !== undefined ? !Number.isInteger(s.key) || !selected[s.key - 1] :
            !candidates.languages.includes(s.language) || typeof s.request !== "string" || !s.request.trim())) ||
          !Array.isArray(cases) || !cases.length || cases.length > 5 || typeof name !== "string")
        throw new Error(t("草稿格式不正确，请重试。"));
      if (repairing) repairs++;
      plan = { steps, name, model, cases };
      review();
    }
    function invalidate() {
      if (connections?.blocked && $("#tlReplan")?.hidden === false) return;
      failure = null;
      const retry = $("#tlReplan");
      if (retry) { retry.hidden = true; say(); }
    }
    function review() {
      const single = plan.steps.length === 1;
      page(t("检查工具方案"), actions(back()) + hint(query) + hint(plan.model) +
        '<div id="tlPlanReview"></div>' +
        (single ? "" : '<label>' + esc(t("组合名称")) + '<input class="input" maxlength="80" id="tlPlanName"></label>') +
        hint(t("请独立核对输入和预期值。验证仅在离线工作区运行，实际使用时再确认运行。")) +
        '<div id="tlExamples"></div>' + actions(button("add", t("添加样例")) + button("less", t("移除最后一个样例"))) +
        button("planVerify", single ? t("验证并打开工具") : t("验证并保存组合"), "accent", !plan.steps.every(resolve)) +
        '<div id="tlReplan" hidden></div>');
      if (!single) $("#tlPlanName").value = plan.name;
      plan.steps.forEach((step, i) => {
        const tool = resolve(step);
        const row = el("div", { class: "tl-plan-step" });
        row.append(el("strong", { text: t("步骤 {n}", { n: i + 1 }) + " · " + (tool ? label(tool) : step.language) }));
        if (tool) {
          row.append(el("code", { text: api.shortId(tool.id) }));
          const details = el("details");
          details.append(el("summary", { text: t("查看源代码") }));
          details.addEventListener("toggle", async () => {
            if (!details.open || details.childElementCount > 1) return;
            const source = el("pre", { text: t("读取中…") });
            details.append(source);
            try { source.textContent = (await call({ action: "detail", id: tool.id })).source; }
            catch { source.textContent = t("工具已移除"); }
          });
          row.append(details);
        } else {
          row.append(el("p", { text: step.request }), el("button", { type: "button", class: "btn line sm",
            "data-lib": "planCreate", "data-index": i, text: t("制作缺少的工具") }));
        }
        $("#tlPlanReview").append(row);
      });
      for (const c of plan.cases) example(esc(JSON.stringify(c.input)), esc(JSON.stringify(c.expected)));
      connections = PR.toolLinks.review(Array.from($("#tlPlanReview").children), plan.steps.map(resolve), $('[data-lib="planVerify"]'));
      invalidate();
      if (connections.blocked && repairs < 2) offerRepair(connections.blocked);
      markDirty();
    }
    function capture() {
      plan.cases = readCases();
      if ($("#tlPlanName")) plan.name = $("#tlPlanName").value.trim();
    }
    function make(index) {
      capture();
      const step = plan.steps[index];
      author.start({ ...step, async done(saved) {
        const tool = await call({ action: "detail", id: saved.id });
        created.set(signature(step), { ...saved, ...PR.toolContract.summary(tool) });
        review();
        say(t("验证通过，工具已保存。"));
      } });
    }
    async function verify() {
      capture();
      invalidate();
      const ids = plan.steps.map(s => resolve(s).id);
      if (ids.length > 1 && !plan.name) throw new Error(t("请填写组合名称。"));
      say(t("运行中…"));
      const response = await call(ids.length === 1 ? { action: "verifyPlanTool", id: ids[0], cases: plan.cases } :
        { action: "verifyAndSaveFlow", name: plan.name, steps: ids, links: connections.links, cases: plan.cases });
      if (!response.ok && response.failedCase && response.step && repairs < 2 &&
          ["Flow mismatch", "Invalid flow output", "Flow step failed", "Program timed out",
            "Tool output does not fit the link"].includes(response.text)) {
        offerRepair({ failedCase: response.failedCase, step: response.step, reason: response.text });
      }
      PR.toolFlow.checked(response);
      if (ids.length === 1) await detail(ids[0]);
      else await flows.detail(response.flow.id);
      say(t("{n} 个样例通过（不保证正确）", { n: plan.cases.length }));
    }
    function offerRepair(problem) {
      failure = problem;
      const retry = $("#tlReplan");
      retry.innerHTML = hint(t("重新设计会发送原问题、候选工具资料、前一方案和失败位置与原因。原样例会保留。")) +
        '<label><input id="tlShareCases" type="checkbox"> ' + esc(t("同时发送输入和预期值")) + '</label>' +
        button("planRepair", t("请 AI 重新设计（剩余 {n} 次）", { n: 2 - repairs }), "line");
      retry.hidden = false;
      if (problem.failedCase) retry.scrollIntoView({ block: "nearest" });
    }
    function click(key, node) {
      switch (key) {
        case "plan": return start();
        case "planProblem": {
          const field = $("#tlGoal");
          field.value = problemText;
          field.dispatchEvent(new Event("input", { bubbles: true }));
          if (Array.from(field.value).length > 1200)
            say(t("“{field}”太长，最多 {n} 个字", { field: t("想解决什么问题？"), n: 1200 }), true);
          field.focus();
          return;
        }
        case "planFind": return task(find);
        case "planGenerate": case "planRepair": return task(() => {
          if (key === "planRepair") capture();
          return generate(key === "planRepair");
        }, generation.cancel);
        case "planVerify": return task(verify, true);
        case "planCreate": return task(() => make(Number(node.dataset.index)));
        case "planReturn": return leave(review);
      }
    }
    return { click, invalidate };
  }
  PR.toolPlan = { create };
})(window.PR);
