/* AI drafts share the manual editor. Generating or repairing text never executes
   code. Verification and the single-use save ticket belong to the desktop. */
(function (PR) {
  "use strict";
  const { t, esc } = PR;
  const endpoint = "/api/study/tool-draft";
  const call = payload => PR.studyToolSettings.callTools(payload);
  function generation(say) {
    let active;
    function cancel() {
      if (!active || active.controller.signal.aborted) return;
      const { requestId, controller } = active;
      controller.abort();
      PR.api(endpoint + "-cancel", { method: "POST", body: { requestId }, keepalive: true }).catch(() => {});
    }
    async function send(path, payload, preflight) {
      const requestId = crypto.randomUUID(), controller = new AbortController();
      active = { requestId, controller };
      window.addEventListener("pagehide", cancel);
      try {
        if (preflight) await preflight();
        controller.signal.throwIfAborted();
        const response = await PR.api(path, { method: "POST", body: { requestId, ...payload }, signal: controller.signal });
        if (!controller.signal.aborted && !response.cancelled) return response;
      } catch (error) {
        if (!controller.signal.aborted) throw error;
      } finally { window.removeEventListener("pagehide", cancel); active = null; }
      say(t("已取消"));
      return null;
    }
    return { send, cancel };
  }

  function create({ $, page, say, task, button, actions, hint, back, policy, allowed, editor, readDraft, finish }) {
    let request = "", verified = null, failure = null, repairs = 0, step;
    const { send, cancel } = generation(say);
    const navigation = () => step ? button("planReturn", "‹ " + t("返回方案")) : back();
    function start(seed) {
      if (step && !seed) request = "";
      step = seed;
      if (step) request = step.request;
      repairs = 0;
      verified = failure = null;
      const canRun = allowed("python") || allowed("javascript");
      page(t("AI 制作工具"), actions(navigation()) + policy() +
        hint(t("描述用途、输入和预期结果。请求将发送给设置中的讲解模型，不会自动附带习题或文档。")) +
        '<label>' + esc(t("想做什么工具？")) +
        '<textarea rows="4" class="input" maxlength="1200" id="tlRequest" placeholder="' +
        esc(t("例如：输入距离（米）和时间（秒），计算平均速度。时间必须大于零。")) + '"></textarea></label>' +
        '<label>' + esc(t("语言")) + '<select id="tlDraftLanguage" class="input">' +
        [["python", "Python"], ["javascript", "JavaScript"]].map(([id, text]) =>
          '<option value="' + id + '"' + (allowed(id) ? "" : " disabled") + '>' + text + '</option>').join("") +
        '</select></label>' +
        (!canRun ? hint(t("请先在代码权限中启用运行模式和所选语言。")) : "") +
        actions(button("generate", t("生成草稿"), "accent", !canRun)));
      $("#tlRequest").value = request;
      $("#tlDraftLanguage").value = step?.language || (allowed("python") ? "python" : "javascript");
      $("#tlRequest").focus();
    }
    async function generate(repairing) {
      let language, repair;
      if (repairing) {
        if (!failure || repairs >= 2) return;
        const prior = failure.draft;
        language = prior.language;
        repair = { source: prior.source, cases: prior.cases, failedCase: failure.failedCase, reason: failure.reason };
      } else {
        request = $("#tlRequest").value.trim();
        language = $("#tlDraftLanguage").value;
        if (!request) throw Object.assign(new Error(t("请先描述要制作的工具。")), { field: $("#tlRequest") });
      }
      if (!allowed(language)) throw new Error(t("请先在代码权限中启用运行模式和所选语言。"));
      say(repairing ? t("正在修正代码…") : t("正在生成草稿…"));
      const response = await send(endpoint, { request, language, ...(repair ? { repair } : {}) });
      if (!response) return;
      if (response.language !== language || typeof response.source !== "string" || !response.source.trim())
        throw new Error(t("草稿格式不正确，请重试。"));
      let data;
      if (repairing) {
        // Keep the exact original tests even if the model offers replacements.
        data = { ...failure.draft, source: response.source };
        repairs++;
      } else {
        if (typeof response.name !== "string" || !Array.isArray(response.cases) ||
            !response.cases.length || response.cases.length > 5 ||
            response.cases.some(c => !c || c.input === undefined || c.expected === undefined))
          throw new Error(t("草稿格式不正确，请重试。"));
        data = { language, name: response.name, source: response.source, cases: response.cases };
        if (response.inputSchema) {
          try {
            const spec = PR.toolSchema.normalize(response.inputSchema);
            if (data.cases.every(c => PR.toolSchema.matches(spec, c.input))) data.inputSchema = spec;
          } catch { /* Optional suggestions may be invalid. Use inference instead. */ }
        }
      }
      verified = failure = null;
      editor(data, false, true);
      if (response.model) $("#tlModel").textContent = response.model;
      if (repairing) say(t("代码已修正 {n} 次。样例保持不变，请重新验证。", { n: repairs }));
      else if (response.inputSchema && !data.inputSchema) say(t("建议的表单不适用，将从样例生成。"));
    }

    function controls() {
      return '<div id="tlAuthor"><strong id="tlModel"></strong>' +
        hint(t("请核对代码和每个预期值。只有点击验证才会在离线工作区运行。")) +
        actions(button("checkDraft", t("验证并预览"), "accent") +
          button("reviseRequest", t("修改需求"), "line")) +
        '<div id="tlReview" hidden></div></div>';
    }
    function invalidate() {
      verified = failure = null;
      const review = $("#tlReview");
      if (review) { review.hidden = true; review.replaceChildren(); say(); }
    }
    async function check() {
      invalidate();
      const draft = readDraft();
      const response = await call({ action: "verifyDraft", ...draft });
      let report;
      try { report = JSON.parse(response.text); } catch { /* plain engine error */ }
      const review = $("#tlReview");
      if (!response.ok) {
        if (!report?.failedCase || response.blocked) throw new Error(response.text);
        failure = { draft, failedCase: report.failedCase, reason: report.reason };
        review.innerHTML = hint(t("第 {n} 个样例未通过。未保存。", { n: failure.failedCase })) +
          '<pre>' + esc(failure.reason) + '</pre>' +
          (repairs < 2 ? hint(t("修正时会将需求、当前代码、样例和失败原因发送给讲解模型。")) +
            button("repairDraft", t("请 AI 修正（剩余 {n} 次）", { n: 2 - repairs }), "line")
            : hint(t("已尝试两次，请手动修改代码或调整需求。")));
      } else {
        if (!response.ticket || report?.passed !== draft.cases.length) throw new Error(t("请重新验证。"));
        verified = { draft, ticket: response.ticket };
        const spec = draft.inputSchema || PR.toolSchema.infer(draft.cases.map(c => c.input));
        review.innerHTML = '<strong>' + esc(t("{n} 个样例通过（不保证正确）", { n: report.passed })) + '</strong>' +
          (spec ? '<fieldset disabled><legend>' + esc(t("输入表单预览")) + '</legend><div class="tl-fields"></div></fieldset>' : "") +
          hint(t("以下是通过验证的输入和预期值。保存不会重复运行。")) +
          '<pre>' + esc(draft.cases.map(c => JSON.stringify(c.input) + " → " + JSON.stringify(c.expected)).join("\n")) + '</pre>' +
          button("saveDraft", t("保存工具"), "accent");
        if (spec) PR.toolInput.form(review.querySelector(".tl-fields"), spec, draft.cases[0].input);
      }
      say();
      review.hidden = false;
      review.scrollIntoView({ block: "nearest" });
    }
    async function save() {
      if (!verified) throw new Error(t("请重新验证。"));
      const { draft, ticket } = verified;
      invalidate();
      const reply = await call({ action: "saveDraft", ...draft, ticket });
      if (!reply.ok) throw new Error(reply.text === "Verification expired" ? t("请重新验证。") : reply.text);
      const saved = JSON.parse(reply.text);
      if (step) await step.done(saved);
      else await finish(saved);
    }
    return { start, navigation, revise: () => start(step && { ...step, request, language: $("#tlLang").value }),
      controls, invalidate, check, save, cancel,
      generate: repair => task(() => generate(repair), cancel) };
  }

  PR.toolAuthor = { create, generation };
})(window.PR);
