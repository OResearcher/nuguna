/* One desktop dialog shared by settings and workbooks. Lists contain metadata only.
   The lesson menu supplies a draft callback, never a direct job submission. */
(function (PR) {
  "use strict";
  const api = PR.studyToolSettings;
  if (!api.hasBridge()) return;
  const { esc, t, toolLearning: learning } = PR;
  const button = (key, label, style = "", disabled = false) =>
    '<button type="button" class="btn sm ' + style + '" data-lib="' + key + '"' +
    (disabled ? " disabled" : "") + '>' + esc(label) + '</button>';
  const actions = html => '<div class="tl-actions">' + html + '</div>';
  const hint = text => '<p class="hint">' + esc(text) + '</p>';
  const sample = { python: "print(inputData * 2)", javascript: "console.log(inputData * 2);" };
  function parse(field) {
    try { return JSON.parse(field.value); }
    catch { throw Object.assign(new Error(t("请输入有效的 JSON。")), { field }); }
  }
  function result(response) {
    if (response.ok) return response.text;
    let report;
    try { report = JSON.parse(response.text); } catch { /* plain error */ }
    if (report?.failedCase) throw new Error(t("第 {n} 个样例未通过。未保存。", { n: report.failedCase }) + " " + report.reason);
    if (response.text === "Execution mode changed") throw new Error(t("运行模式已更改，请重新打开工具库。"));
    throw new Error(response.text);
  }

  function open(id, onClose, draft, problemText) {
    if (document.querySelector("dialog.tool-library[open]")) return;
    const dialog = PR.el("dialog", { class: "tool-library", "aria-labelledby": "tlTitle" },
      '<header><h2 id="tlTitle" tabindex="-1"></h2>' + button("close", t("关闭")) + '</header>' +
      '<section></section><footer><span role="status"></span>' + button("stop", t("停止所有程序"), "danger") + '</footer>');
    const $ = selector => dialog.querySelector(selector);
    const body = $("section"), status = $('[role="status"]'), stop = $('[data-lib="stop"]');
    let snap, tool, busy = false, dirty = false, query = "", favorites = false, previousId, inputs, editorSchema, cancelTask;
    let preview, liveRunning = false, formVisible = false;
    document.body.appendChild(dialog);
    dialog.showModal();
    function say(message = "", error = false) {
      status.textContent = message;
      status.classList.toggle("bad", error);
    }
    function page(title, html) {
      flows.reset();
      inputs = null;
      preview?.destroy();
      preview = null;
      liveRunning = false;
      if (!busy) stop.hidden = true;
      dirty = false;
      say();
      $("#tlTitle").textContent = title;
      body.innerHTML = html;
      body.scrollTop = 0;
      $("#tlTitle").focus();
    }
    async function task(fn, running = false) {
      if (busy) return;
      preview?.cancel();
      busy = true;
      cancelTask = typeof running === "function" ? running : null;
      stop.textContent = cancelTask ? t("取消生成") : t("停止所有程序");
      stop.hidden = !running;
      if (running) say(t("运行中…"));
      let focus = document.activeElement;
      body.inert = true;
      try { await fn(); }
      catch (error) { say(error.message, true); focus = error.field || focus; }
      finally {
        busy = false;
        cancelTask = null;
        stop.hidden = !liveRunning;
        body.inert = false;
        if (body.contains(focus)) focus.focus({ preventScroll: !status.classList.contains("bad") });
      }
    }
    async function leave(fn) {
      if (busy || ((dirty || inputs?.editing()) && !await PR.confirm({ title: t("放弃未保存的更改？"), ok: t("放弃"), danger: true }))) return;
      fn();
    }
    function close() {
      flows.reset();
      preview?.destroy();
      preview = null;
      dialog.close();
      dialog.remove();
      onClose?.();
    }
    function allowed(language) { return snap.mode !== "off" && snap[language]; }
    function policy(language) {
      return actions('<span>' + esc(t("运行模式")) + " · " + esc(api.modeLabel(snap.mode)) + '</span>' +
        button("settings", t("代码权限"), "line")) +
        (language && !allowed(language) ? hint(t("请先在代码权限中启用运行模式和所选语言。")) : "");
    }
    function rows() {
      const list = api.filterTools(snap.tools, query).filter(x => !favorites || x.favorite);
      list.sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
      $("#tlItems").innerHTML = list.map(x =>
        '<button type="button" class="tl-row" data-lib="detail" data-id="' + esc(x.id) + '"><b>' +
        (x.favorite ? "★ " : "") + esc(x.name) + '</b>' + api.toolMetaHtml(x) +
        '<code>' + esc(api.shortId(x.id)) + '</code></button>').join("") ||
        hint(snap.tools.length ? t("没有找到匹配的工具。") : t("还没有可复用的工具。"));
    }
    function list() {
      inputs = null;
      page(t("工具库"), policy() + actions(button("author", t("AI 制作工具"), "accent") +
        button("plan", t("AI 推荐工具"), "line") +
        button("new", t("新建工具"), "line") +
        button("flows", t("工具组合"), "line") +
        (skills ? button("skills", t("可复用技能"), "line") : "") +
        button("import", t("导入工具"), "line") + '<input type="file" hidden accept=".json" id="tlFile">' +
        (draft ? button("ask", t("在讲解中制作工具"), "line", !allowed("python") && !allowed("javascript")) : "") +
        (snap.canUndoRemove ? button("undoRemove", t("撤销移除"), "line") : "")) + learning.panel(snap) +
        (!draft ? hint(t("也可以在习题讲解的“更多”菜单中请 AI 制作工具。")) : "") +
        '<div class="tl-search"><input class="input" type="search" id="tlSearch" placeholder="' +
        esc(t("按名称、分类、语言或 ID 搜索")) + '" aria-label="' + esc(t("搜索工具")) +
        '" value="' + esc(query) + '"><button class="btn sm line" data-lib="favorites" aria-pressed="' +
        favorites + '">' + esc(t("只看收藏")) + '</button></div><div id="tlItems"></div>');
      rows();
    }
    const back = () => button("list", "‹ " + t("工具库"));
    async function detail(key) {
      tool = await api.callTools({ action: "detail", id: key });
      const enabled = allowed(tool.language) && !tool.disabled;
      page(tool.name, actions(back() + button("edit", t("创建修订版"), "line") + button("export", t("导出工具"), "line") +
        button("remove", t("移除"), "danger")) + api.toolMetaHtml(tool) + learning.detail(snap, tool) +
        '<details><summary>' + esc(t("查看源代码")) + '</summary><pre>' + esc(tool.source) + '</pre><code>' +
        esc(tool.id) + '</code></details>' +
        '<div id="tlOutputs"></div>' +
        actions('<label><input type="checkbox" id="tlFavorite"' + (tool.favorite ? " checked" : "") + '> ' + esc(t("收藏")) +
          '</label><label><input type="checkbox" id="tlDisabled"' + (tool.disabled ? " checked" : "") + '> ' +
          esc(t("停用工具")) + '</label><label class="tl-category">' + esc(t("分类")) +
          '<input class="input" id="tlCategory" maxlength="40" value="' + esc(tool.category) + '"></label>' +
          button("organize", t("保存设置"), "line")) +
        '<hr><div id="tlRunPolicy"></div>' +
        '<div id="tlInputs"></div>' +
        actions(button("try", t("试运行"), "accent", !enabled) +
          '<label hidden><input type="checkbox" id="tlLive"> ' + esc(t("输入变化时自动运行")) + '</label>' +
          (draft ? button("use", t("请 AI 使用此工具"), "line", !enabled || learning.paused(snap, tool)) : "")) +
        '<div id="tlPreview" hidden></div>');
      const current = preview = PR.toolPreview.live({
        host: $("#tlPreview"), say, read: () => inputs.read(),
        execute: input => execute(input, true),
        running(value) {
          if (current !== preview) return;
          liveRunning = value;
          if (!busy) stop.hidden = !value;
          updateTrial();
        },
      });
      formVisible = false;
      PR.toolLinks.outputs($("#tlOutputs"), tool);
      updateRunPolicy();
      inputs = PR.toolInput.mount($("#tlInputs"), tool, {
        task, say, parse,
        changed(editing, useForm) {
          formVisible = !editing && useForm;
          updateTrial(editing);
          $('[data-lib="organize"]').disabled = editing;
          preview.changed(false);
        },
        async saveSchema(inputSchema) {
          tool = await api.callTools({ action: "setInputSchema", id: tool.id, inputSchema });
          return tool;
        },
      });
    }
    function updateRunPolicy() {
      $("#tlRunPolicy").innerHTML = policy(tool.language) +
        (snap.mode === "full" ? hint(t("试运行会在本机执行，可读写文件和访问网络。")) : "");
      updateTrial(false);
    }
    function updateTrial(editing = inputs?.editing()) {
      const enabled = allowed(tool.language) && !tool.disabled;
      $('[data-lib="try"]').disabled = editing || !enabled || liveRunning;
      const toggle = $("#tlLive");
      toggle.parentElement.hidden = !enabled || !formVisible || snap.mode !== "workspace" || snap.approval !== "auto";
      if (toggle.parentElement.hidden) toggle.checked = false;
      if (draft) $('[data-lib="use"]').disabled = !enabled || learning.paused(snap, tool);
    }
    function example(input = "", expected = "") {
      const index = $("#tlExamples").childElementCount + 1;
      $("#tlExamples").insertAdjacentHTML("beforeend", '<fieldset><legend>' + esc(t("样例 {n}", { n: index })) +
        '</legend><label>' + esc(t("输入（JSON）")) + '<textarea class="input" spellcheck="false">' + input +
        '</textarea></label><label>' + esc(t("预期值（JSON）")) +
        '<textarea class="input" spellcheck="false">' + expected + '</textarea></label></fieldset>');
      updateExamples();
    }
    function updateExamples() {
      const n = $("#tlExamples").childElementCount;
      $('[data-lib="add"]').disabled = n >= 5;
      $('[data-lib="less"]').disabled = n <= 1;
    }
    function readCases() {
      return Array.from(body.querySelectorAll("#tlExamples fieldset"), row => {
        const [input, expected] = row.querySelectorAll("textarea");
        return { input: parse(input), expected: parse(expected) };
      });
    }
    const flows = PR.toolFlow.create({ $, page, say, task, leave, button, actions, hint, back, policy,
      parse, example, readCases, markDirty: () => { dirty = true; },
      async refresh() {
        const catalog = await api.callTools({ action: "flowCatalog" });
        snap = api.normalize(catalog);
        return catalog;
      } });
    const author = PR.toolAuthor.create({ $, page, say, task, button, actions, hint, back, policy, allowed, editor, readDraft, finish });
    const skills = PR.skillLibrary?.create({ $, page, say, task, button, actions, hint, back });
    const planner = PR.toolPlan.create({ $, page, say, task, leave, button, actions, hint, back, policy, allowed,
      example, readCases, problemText, author, flows, detail, markDirty: () => { dirty = true; } });
    function editor(data, revision = false, generated = false) {
      inputs = null;
      editorSchema = data?.inputSchema;
      previousId = revision ? data.id : null;
      const language = data?.language || (snap.python ? "python" : "javascript");
      page(generated ? t("检查 AI 草稿") : revision ? t("创建修订版") : data ? t("导入工具") : t("新建工具"),
        actions((generated ? author.navigation() : back()) + (revision ? button("original", t("返回原版")) : "")) +
        (data && !revision && !generated ? hint(t("请先检查来源和代码。导入不会自动运行，请自行填写样例。")) : "") +
        '<label>' + esc(t("工具名称")) + '<input class="input" id="tlName" maxlength="80" value="' +
        esc(data?.name || "") + '"></label><label>' + esc(t("语言")) + '<select class="input" id="tlLang"' +
        (data ? " disabled" : "") + '><option value="python">Python</option><option value="javascript">JavaScript</option></select></label>' +
        '<div id="tlPolicy"></div><label>' + esc(t("源代码")) + '<textarea class="input" id="tlSource" spellcheck="false"></textarea></label>' +
        hint(t("从 inputData 读取输入，用 print 或 console.log 输出一个 JSON 值。")) +
        (editorSchema ? '<label><input id="tlKeepForm" type="checkbox" checked> ' +
          esc(t("沿用输入表单（取消勾选可从样例重新生成）")) + '</label>' : "") +
        hint(t("输入为单个数字、文本、开关或简单对象时，会按样例自动创建表单。只保存字段名和类型。")) +
        '<div id="tlExamples"></div>' + actions(button("add", t("添加样例")) + button("less", t("移除最后一个样例"))) +
        (generated ? author.controls() :
          hint(t("在离线工作区验证 1–5 个样例。全部通过后保存，相同代码沿用已有工具。")) +
          button("save", t("验证并保存"), "accent")));
      $("#tlLang").value = language;
      $("#tlSource").value = data ? data.source : sample[language];
      if (generated) {
        for (const c of data.cases) example(esc(JSON.stringify(c.input)), esc(JSON.stringify(c.expected)));
        dirty = true;
      } else example(data ? "" : "3", data ? "" : "6");
      updateEditor();
    }
    function updateEditor() {
      const language = $("#tlLang").value;
      $("#tlPolicy").innerHTML = policy(language);
      $('[data-lib="save"], [data-lib="checkDraft"]').disabled = !allowed(language) ||
        !!(previousId && $("#tlSource").value === tool.source.replace(/\r\n?/g, "\n"));
    }
    function readDraft() {
      const name = $("#tlName").value.trim(), source = $("#tlSource").value;
      if (!name || !source.trim()) throw new Error(t("请填写工具名称和源代码。"));
      const cases = readCases();
      const inputSchema = $("#tlKeepForm")?.checked ? editorSchema : undefined;
      const mismatch = inputSchema ? cases.findIndex(c => !PR.toolSchema.matches(inputSchema, c.input)) : -1;
      if (mismatch >= 0) throw new Error(t("样例 {n} 与输入表单不符。请修改输入或取消沿用表单。", { n: mismatch + 1 }));
      return { name, source, cases, inputSchema, language: $("#tlLang").value, ...(previousId ? { baseId: previousId } : {}) };
    }
    async function save() {
      await finish(JSON.parse(result(await api.callTools({ action: "verifyAndSave", ...readDraft() }))));
    }
    async function finish(saved) {
      const existing = snap.tools.some(x => x.id === saved.id);
      dirty = false;
      snap = api.normalize(await api.callTools({ action: "get" }));
      await detail(saved.id);
      say(existing ? t("验证通过，已打开相同代码的工具。") : t("验证通过，工具已保存。"));
    }
    let offline;
    async function execute(input, live) {
      const response = await api.callTools({ action: "tryTool", id: tool.id, input, live, expectedMode: snap.mode });
      offline = response.offline;
      return result(response);
    }
    async function run() {
      preview.clear();
      preview.show(await execute(inputs.read(), false));
      $("#tlPreview").scrollIntoView({ block: "nearest" });
      say(offline ? t("此电脑上找不到 {name}，已在离线工作区运行。", { name: offline === "python" ? "Python" : "Node.js" }) : t("运行完成"));
    }
    async function setLearning(box) {
      try { snap = api.normalize(await api.callTools({ action: "setLearning", enabled: box.checked })); }
      finally { box.checked = snap.learning === true; }
      say(learning.status(snap));
    }
    async function manage(action) {
      if (action === "remove" && !await api.confirmRemoval(tool)) return;
      const fields = action === "organize" ? { favorite: $("#tlFavorite").checked,
        category: $("#tlCategory").value, disabled: $("#tlDisabled").checked,
        units: PR.toolLinks.units($("#tlOutputs"), tool) } : {};
      snap = api.normalize(await api.callTools({ action, ...(action === "undoRemove" ? {} : { id: tool.id }), ...fields }));
      if (action === "organize") {
        const meta = snap.tools.find(x => x.id === tool.id);
        if (!meta) return list();
        tool = { ...meta, source: tool.source, inputSchema: tool.inputSchema, outputSchema: tool.outputSchema };
        if (fields.units) {
          tool = await api.callTools({ action: "detail", id: tool.id });
          PR.toolLinks.outputs($("#tlOutputs"), tool);
        }
        $(".tool-meta").outerHTML = api.toolMetaHtml(tool);
        $("#tlCategory").value = tool.category || "";
        updateRunPolicy();
        dirty = false;
        say(t("已保存"));
      } else list();
    }
    dialog.addEventListener("cancel", e => { e.preventDefault(); if (cancelTask) cancelTask(); else leave(close); });
    dialog.addEventListener("keydown", e => e.stopPropagation());
    dialog.addEventListener("compositionend", e => {
      if (e.target.closest("#tlInputs") && $("#tlLive").checked) preview.changed(true);
    });
    dialog.addEventListener("input", e => {
      if (skills?.input(e.target) || e.target.closest("#tlFlowRun, #tlReplan")) return;
      if ($("#tlPlanReview")) planner.invalidate();
      if ($("#tlAuthor")) author.invalidate();
      if (e.target.id === "tlSearch") { query = e.target.value; rows(); }
      else if (e.target.id === "tlLive") {
        if (!e.target.checked) { preview.cancel(); say(); }
      }
      else if (e.target.closest("#tlInputs")) preview.changed($("#tlLive").checked && !e.isComposing);
      else if (!["tlFile", "tlLearning"].includes(e.target.id)) dirty = true;
      if (e.target.id === "tlSource" && previousId) updateEditor();
    });
    dialog.addEventListener("change", e => {
      if (skills?.change(e.target)) return;
      if (e.target.id === "tlLearning") task(() => setLearning(e.target));
      if (e.target.id === "tlLang") {
        const source = $("#tlSource");
        if (Object.values(sample).includes(source.value)) source.value = sample[e.target.value];
        updateEditor();
      }
      if (e.target.id === "tlFile" && e.target.files.length) {
        const file = e.target.files[0];
        e.target.value = "";
        task(async () => editor(await PR.toolFile.read(file)));
      }
    });
    dialog.addEventListener("click", e => {
      // A draft can open the lesson menu during this click. Its outside-click
      // handler must not immediately dismiss that newly opened form.
      e.stopPropagation();
      const b = e.target.closest("[data-lib]");
      if (!b || b.disabled) return;
      const key = b.dataset.lib;
      if (key === "stop") {
        if (cancelTask) return cancelTask();
        if (preview) { $("#tlLive").checked = false; preview.cancel(); say(); }
        return void api.callTools({ action: "stop" }).catch(err => say(err.message, true));
      }
      if (key === "close" && cancelTask) return cancelTask();
      if (busy) return;
      if (key.startsWith("flow")) return flows.click(key, b);
      if (key.startsWith("skill")) return skills.click(key, b);
      if (key.startsWith("plan")) return planner.click(key, b);
      switch (key) {
        case "close": return leave(close);
        case "list": return leave(list);
        case "settings": return leave(async () => {
          close();
          if (!onClose) {
            try { await PR.openSettings("chat"); }
            catch (error) { PR.toast(esc(error.message)); return; }
          }
          document.querySelector("[data-tool-settings]")?.scrollIntoView({ block: "start" });
        });
        case "favorites": favorites = !favorites; b.setAttribute("aria-pressed", favorites); return rows();
        case "detail": return task(() => detail(b.dataset.id));
        case "original": return leave(() => task(() => detail(previousId)));
        case "new": return editor();
        case "author": return author.start();
        case "reviseRequest": return leave(author.revise);
        case "generate": return author.generate(false);
        case "repairDraft": return author.generate(true);
        case "checkDraft": return task(author.check, true);
        case "saveDraft": return task(author.save);
        case "edit": return leave(() => editor(tool, true));
        case "add": dirty = true; author.invalidate(); planner.invalidate(); return example();
        case "less": dirty = true; author.invalidate(); planner.invalidate(); $("#tlExamples").lastElementChild.remove(); return updateExamples();
        case "save": return task(save, true);
        case "try": return task(run, true);
        case "import": return $("#tlFile").click();
        case "export": return task(async () => { if (await PR.toolFile.write(tool)) say(t("已导出")); });
        case "ask": case "use": return leave(() => {
          close();
          draft(key === "ask" ? t("请为这道题制作可复用工具，用独立样例验证后保存。我的要求：") :
            t("请使用已保存的工具（ID：{id}）核对这道题，并把结果画进图里讲解。", { id: tool.id }));
        });
        case "remove": case "undoRemove": case "organize": return task(() => manage(key));
      }
    });
    task(async () => {
      page(t("工具库"), hint(t("读取中…")));
      snap = api.normalize(await api.callTools({ action: "get" }));
      list();
      if (id) await detail(id);
    });
  }
  PR.toolLibrary = { open };
})(window.PR);
