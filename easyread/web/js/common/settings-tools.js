/* 设置 → 模型：桌面端代码权限（window.easyreadDesktop.studyTools）。
   只在桌面桥存在时显示；策略由桌面主进程保存和确认，不写入 HTTP 配置。
   每次修改都以桥返回的生效快照为准（包括取消授权后的原设置）。
   可复用工具只展示元数据，在本地搜索并分批显示；查询和已显示数量记在设置 state 上，
   重画后由 settings.js 按稳定的 id / data-* 恢复焦点与滚动位置。 */
(function (PR) {
  "use strict";
  const MODES = ["off", "workspace", "full"];
  const APPROVALS = ["always", "auto"];
  const TOOL_BATCH = 20;
  const TOOL_MAX = 200;
  const SHORT_ID = 8;
  const hasBridge = () => {
    const desktop = window.easyreadDesktop;
    return !!(desktop && typeof desktop.studyTools === "function");
  };
  const callTools = (payload) => window.easyreadDesktop.studyTools(payload);
  const errorText = (err) => (err && err.message ? String(err.message) : String(err || ""));
  const escape = (value) => PR.esc(String(value ?? ""));
  const paint = (s) => {
    if (typeof PR.settingsRender !== "function") return;
    const current = PR.settingsState;
    if (current && current !== s) return;
    if (s && s.tab && s.tab !== "chat") return;
    PR.settingsRender();
  };
  function ensureSearch(s) {
    if (!s || typeof s !== "object") return;
    if (typeof s.codeToolsQuery !== "string") s.codeToolsQuery = "";
    const visible = Number(s.codeToolsVisible);
    s.codeToolsVisible = Number.isFinite(visible) && visible >= TOOL_BATCH
      ? Math.min(TOOL_MAX, Math.floor(visible)) : TOOL_BATCH;
  }
  function queryOf(s) {
    return s && typeof s.codeToolsQuery === "string" ? s.codeToolsQuery : "";
  }
  function visibleCount(s) {
    const visible = Number(s && s.codeToolsVisible);
    return Number.isFinite(visible) && visible >= TOOL_BATCH
      ? Math.min(TOOL_MAX, Math.floor(visible)) : TOOL_BATCH;
  }
  function focusSearch() {
    if (typeof PR.$ !== "function") return null;
    const el = PR.$("#studyToolsSearch");
    if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
    return el || null;
  }
  function input(e, s) {
    const el = e && e.target;
    if (!el || !el.dataset || !Object.prototype.hasOwnProperty.call(el.dataset, "toolSearch") || !s) return false;
    const next = String(el.value ?? "");
    if (queryOf(s) === next) return false;
    s.codeToolsQuery = next;
    s.codeToolsVisible = TOOL_BATCH;
    // Keep the live input and its IME composition, selection and focus intact.
    const results = PR.$?.("#studyToolsResults");
    if (results && s.codeTools) {
      const page = toolPage(s, s.codeTools, s.codeToolsBusy);
      PR.$("#studyToolsStatus").textContent = page.status;
      results.innerHTML = page.html;
    }
    return true;
  }

  function normalizeTool(t) {
    const tool = { id: String(t.id ?? ""), name: String(t.name ?? ""), language: String(t.language ?? "") };
    if (Number.isInteger(t.checks) && t.checks >= 1 && t.checks <= 5) tool.checks = t.checks;
    if (Number.isSafeInteger(t.revision) && t.revision >= 1) tool.revision = t.revision;
    if (typeof t.baseId === "string" && t.baseId.trim()) tool.baseId = t.baseId.trim();
    if (t.favorite === true) tool.favorite = true;
    if (t.disabled === true) tool.disabled = true;
    if (typeof t.category === "string" && t.category.trim()) tool.category = t.category.trim();
    const skill = PR.toolLearning?.skill(t.skill);
    if (skill) tool.skill = skill;
    return tool;
  }

  function normalize(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const tools = Array.isArray(r.tools) ? r.tools.filter((t) => t && typeof t === "object").map(normalizeTool) : [];
    const history = Array.isArray(r.history) ? r.history.filter((h) => h && typeof h === "object").map((h) => ({
      time: h.time ?? "", language: h.language ?? "", status: h.status ?? "", mode: h.mode ?? "",
    })) : [];
    const running = Number(r.running);
    return {
      mode: MODES.includes(r.mode) ? r.mode : "off",
      python: !!r.python,
      javascript: !!r.javascript,
      approval: APPROVALS.includes(r.approval) ? r.approval : "always",
      tools, history, canUndoRemove: r.canUndoRemove === true,
      ...(r.learning === true && { learning: true }),
      running: Number.isFinite(running) && running > 0 ? Math.floor(running) : 0,
    };
  }

  async function load(s) {
    if (!hasBridge() || s.codeToolsLoading) return false;
    s.codeToolsLoading = true;
    s.codeToolsError = "";
    try {
      s.codeTools = normalize(await callTools({ action: "get" }));
      return true;
    } catch (err) {
      s.codeToolsError = PR.t("读取代码权限失败：{msg}", { msg: errorText(err) });
      return false;
    } finally {
      s.codeToolsLoading = false;
      paint(s);
    }
  }

  async function mutate(s, payload, kind) {
    if (!hasBridge()) return false;
    if (s.codeToolsBusy) return true;
    s.codeToolsBusy = true;
    s.codeToolsError = "";
    paint(s);
    try {
      s.codeTools = normalize(await callTools(payload));
    } catch (err) {
      const msg = errorText(err);
      s.codeToolsError = kind === "get"
        ? PR.t("读取代码权限失败：{msg}", { msg })
        : PR.t("更新代码权限失败：{msg}", { msg });
      if (typeof PR.toast === "function") PR.toast(escape(s.codeToolsError));
    } finally {
      s.codeToolsBusy = false;
      paint(s);
    }
    return true;
  }

  function languageLabel(value) {
    const key = String(value ?? "").toLowerCase();
    if (key === "python" || key === "py") return "Python";
    if (key === "javascript" || key === "js" || key === "node") return "JavaScript";
    return String(value ?? "");
  }

  function shortId(value) {
    const text = String(value ?? "");
    return text.length > SHORT_ID ? text.slice(0, SHORT_ID) + "…" : text;
  }

  function revisionSearch(revision) {
    if (!Number.isSafeInteger(revision) || revision < 1) return "";
    return PR.t("修订 {n}", { n: revision }).toLowerCase() + " revision " + revision + " revision" + revision + " rev " + revision +
      " rev" + revision + " v" + revision + " r" + revision + " " + revision;
  }

  function filterTools(tools, query) {
    const list = Array.isArray(tools) ? tools : [];
    const terms = String(query ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return list.slice();
    return list.filter((tool) => {
      const text = [tool.name, tool.category, tool.language, languageLabel(tool.language), tool.id,
        revisionSearch(tool.revision)]
        .filter(Boolean).join(" ").toLowerCase();
      return terms.every((term) => text.includes(term));
    });
  }

  function modeLabel(value) {
    if (value === "workspace") return PR.t("工作区");
    if (value === "full") return PR.t("完整系统");
    if (value === "off") return PR.t("不启用");
    return String(value ?? "");
  }

  function statusLabel(value) {
    switch (String(value ?? "").toLowerCase()) {
      case "ok": case "success": return PR.t("成功");
      case "completed": case "done": return PR.t("完成");
      case "error": case "failed": return PR.t("失败");
      case "denied": return PR.t("已拒绝");
      case "cancelled": case "canceled": return PR.t("已取消");
      case "stopped": return PR.t("已停止");
      case "running": return PR.t("运行中");
      case "timeout": return PR.t("超时");
      case "pending": return PR.t("等待中");
      case "verified": return PR.t("已验证");
      case "mismatch": return PR.t("不一致");
      default: return String(value ?? "");
    }
  }

  function modeOption(value, current, busy, title, desc) {
    return '<label class="tool-card"><input type="radio" name="tool-mode" value="' + value + '" data-tool-policy="mode"' +
      (current === value ? " checked" : "") + (busy ? " disabled" : "") + '>' +
      '<span class="tool-card-body"><b>' + escape(title) + '</b><small>' + escape(desc) + '</small></span></label>';
  }

  function approvalOption(value, current, busy, title, desc) {
    return '<label class="tool-card"><input type="radio" name="tool-approval" value="' + value + '" data-tool-policy="approval"' +
      (current === value ? " checked" : "") + (busy ? " disabled" : "") + '>' +
      '<span class="tool-card-body"><b>' + escape(title) + '</b><small>' + escape(desc) + '</small></span></label>';
  }

  function languageRow(field, checked, busy, title, desc) {
    return '<label class="switch-row tool-lang-row"><span><b>' + escape(title) + '</b><small>' + escape(desc) + '</small></span>' +
      '<input type="checkbox" class="switch" name="tool-' + field + '" data-tool-policy="' + field + '"' +
      (checked ? " checked" : "") + (busy ? " disabled" : "") + '></label>';
  }

  function toolsHtml(s, snap, busy) {
    if (!snap.tools.length) {
      return '<div class="tool-empty" data-tool-empty="none"><p class="hint">' + PR.t("还没有可复用的工具。") + "</p></div>";
    }
    ensureSearch(s);
    const rawQuery = queryOf(s);
    const page = toolPage(s, snap, busy);
    return '<div class="tool-filter">' +
      '<input type="search" class="input tool-search" id="studyToolsSearch" data-tool-search value="' + escape(rawQuery) + '"' +
      ' placeholder="' + escape(PR.t("搜索工具")) + '" aria-label="' + escape(PR.t("按名称、语言、修订或 ID 搜索工具")) + '"' +
      ' aria-controls="studyToolsList" aria-describedby="studyToolsStatus" autocomplete="off" spellcheck="false">' +
      '<p class="hint tool-filter-status" id="studyToolsStatus" role="status" aria-live="polite">' + escape(page.status) + "</p></div>" +
      '<div id="studyToolsResults">' + page.html + "</div>";
  }

  function toolMetaHtml(tool) {
    const parts = ['<span class="tool-lang">' + escape(languageLabel(tool.language)) + "</span>"];
    if (PR.toolLearning?.skill(tool.skill)) parts.push(PR.toolLearning.badge());
    if (tool.category) parts.push('<span class="tool-tag">' + escape(tool.category) + '</span>');
    if (tool.disabled) parts.push('<span class="tool-tag">' + escape(PR.t("已停用")) + '</span>');
    if (tool.revision) {
      parts.push('<span class="tool-tag tool-revision" data-tool-revision="' + escape(tool.revision) + '">' +
        escape(PR.t("修订 {n}", { n: tool.revision })) + "</span>");
    }
    if (tool.checks) {
      const caveat = PR.t("{n} 个样例通过，不代表已认证或保证正确。", { n: tool.checks });
      parts.push('<span class="tool-tag tool-checks" data-tool-checks="' + escape(tool.checks) +
        '" title="' + escape(caveat) + '" aria-label="' + escape(caveat) + '">' +
        escape(PR.t("{n} 个样例通过（不保证正确）", { n: tool.checks })) + "</span>");
    }
    if (tool.baseId) {
      const full = PR.t("完整 ID：{id}", { id: tool.baseId });
      parts.push('<span class="tool-tag tool-base" data-tool-base-id="' + escape(tool.baseId) +
        '" title="' + escape(full) + '">' + escape(PR.t("基于 {id}", { id: shortId(tool.baseId) })) + "</span>");
    }
    return '<small class="tool-meta">' + parts.join("") + "</small>";
  }

  function toolPage(s, snap, busy) {
    const query = queryOf(s).trim();
    const matched = filterTools(snap.tools, query);
    const limit = Math.min(matched.length, TOOL_MAX);
    const shown = Math.min(visibleCount(s), limit);
    const visible = matched.slice(0, shown);
    const remaining = limit - shown;
    const status = query
      ? PR.t("显示 {shown} / {n} 个匹配工具", { shown, n: matched.length })
      : PR.t("显示 {shown} / {n} 个工具", { shown, n: snap.tools.length });
    const cap = matched.length > TOOL_MAX
      ? '<p class="hint tool-cap-note">' + escape(PR.t("最多显示前 {n} 个工具，可用搜索缩小范围。", { n: TOOL_MAX })) + "</p>"
      : "";
    if (!matched.length) {
      return { status, html:
        '<div class="tool-empty" id="studyToolsList" data-tool-empty="no-match">' +
        '<p class="tool-empty-title">' + PR.t("没有找到匹配的工具。") + "</p>" +
        '<p class="hint">' + PR.t("换个关键词，或清除搜索查看全部工具。") + "</p>" +
        '<button type="button" class="btn sm line" data-tool-action="clear-search">' + PR.t("清除搜索") + "</button></div>" };
    }
    const rows = visible.map((tool) => {
      const label = tool.name || tool.id;
      const fullId = PR.t("完整 ID：{id}", { id: tool.id });
      const attrs = ' data-tool-id="' + escape(tool.id) + '"' +
        (tool.revision ? ' data-tool-revision="' + escape(tool.revision) + '"' : "") +
        (tool.checks ? ' data-tool-checks="' + escape(tool.checks) + '"' : "") +
        (tool.baseId ? ' data-tool-base-id="' + escape(tool.baseId) + '"' : "");
      return '<li class="tool-row"' + attrs + '>' +
        '<span class="tool-main"><span class="tool-title"><button type="button" class="tool-open" data-tool-action="library" data-tool-id="' + escape(tool.id) + '">' +
        (tool.favorite ? "★ " : "") + '<b>' + escape(label) + '</b></button>' +
        '<code class="tool-short-id" title="' + escape(fullId) + '" aria-label="' + escape(fullId) + '">' +
        escape(shortId(tool.id)) + '</code></span>' + toolMetaHtml(tool) + '</span>' +
        '<button type="button" class="btn sm line danger" data-tool-action="remove" data-tool-id="' + escape(tool.id) + '"' +
        ' aria-label="' + escape(PR.t("移除 {name}", { name: label })) + '"' + (busy ? " disabled" : "") + '>' +
        PR.t("移除") + '</button></li>';
    }).join("");
    const list = '<ul class="tool-list" id="studyToolsList" aria-label="' + escape(PR.t("可复用工具")) + '">' + rows + "</ul>";
    const more = remaining > 0
      ? '<div class="tool-more-row"><button type="button" class="btn sm line tool-more" data-tool-action="more" aria-controls="studyToolsList">' +
        PR.t("显示更多（还有 {n} 个）", { n: remaining }) + "</button></div>"
      : "";
    return { status, html: cap + list + more };
  }

  function historyHtml(snap) {
    if (!snap.history.length) return '<p class="hint">' + PR.t("还没有运行记录。") + "</p>";
    return '<ul class="tool-history">' + snap.history.map((row) => {
      const lang = escape(row.language), status = escape(row.status), mode = escape(row.mode);
      return '<li class="tool-history-row" data-language="' + lang + '" data-status="' + status + '" data-mode="' + mode + '">' +
        '<time class="tool-time">' + escape(typeof row.time === "number" ? new Date(row.time).toLocaleString() : row.time) + '</time>' +
        '<span class="tool-tag">' + escape(languageLabel(row.language)) + '</span>' +
        '<span class="tool-tag tool-status" data-status="' + status + '">' + escape(statusLabel(row.status)) + '</span>' +
        '<span class="tool-tag tool-mode-tag" data-mode="' + mode + '">' + escape(modeLabel(row.mode)) + '</span></li>';
    }).join("") + "</ul>";
  }

  function html(s) {
    if (!hasBridge()) return "";
    if (s) ensureSearch(s);
    if (!s.codeTools && !s.codeToolsLoading && !s.codeToolsError) load(s);
    const snap = s.codeTools;
    const busy = !!s.codeToolsBusy;
    const loading = !snap && !!s.codeToolsLoading;
    const error = s.codeToolsError || "";
    let statusText = "";
    if (loading) statusText = PR.t("正在读取代码权限…");
    else if (busy) statusText = PR.t("正在更新…");
    else if (snap) statusText = snap.running > 0 ? PR.t("正在运行 {n} 个任务", { n: snap.running }) : PR.t("没有任务在运行");
    const head = '<div class="tool-heading"><h4 class="set-h" id="studyToolsTitle">' + PR.t("代码权限") + '</h4>' +
      '<div class="tool-actions">' +
      '<button type="button" class="btn sm line" data-tool-action="refresh"' + (busy || loading ? " disabled" : "") + '>' + PR.t("刷新") + '</button>' +
      '<button type="button" class="btn sm line danger" data-tool-action="stop"' + (busy || !snap || snap.running <= 0 ? " disabled" : "") + '>' + PR.t("停止") + '</button>' +
      '</div></div>';
    const status = statusText ? '<p class="tool-running hint" role="status" aria-live="polite">' + escape(statusText) + '</p>' : "";
    const alert = error ? '<p class="bad tool-error" role="alert">' + escape(error) + '</p>' : "";
    const opening = '<section class="settings-sec tool-settings" aria-labelledby="studyToolsTitle" data-tool-settings' +
      (busy || loading ? ' aria-busy="true"' : "") + '>' + head +
      '<p class="hint tool-lead">' + PR.t("仅在这台电脑上生效。AI 可在制作或修改习题讲解时运行代码。") + '</p>';
    if (!snap) return opening + status + alert + '</section>';
    return opening + status + alert +
      '<fieldset class="tool-fieldset"><legend>' + PR.t("运行模式") + '</legend><div class="tool-mode-grid">' +
      modeOption("off", snap.mode, busy, modeLabel("off"), PR.t("不运行任何代码。")) +
      modeOption("workspace", snap.mode, busy, PR.t("工作区（离线临时）"), PR.t("使用 Pyodide 运行 Python 或浏览器 JavaScript；离线、临时，不能访问本机文件。")) +
      modeOption("full", snap.mode, busy, PR.t("完整系统（本机）"), PR.t("调用本机 Python / Node，以你的用户权限运行；可安装包、访问网络，不受工作区限制。")) +
      '</div><p class="hint tool-note">' + PR.t("切换到完整系统时由桌面应用原生确认授权；取消后保留当前生效的设置。") + '</p></fieldset>' +
      '<fieldset class="tool-fieldset"><legend>' + PR.t("可用语言") + '</legend><div class="tool-lang-list">' +
      languageRow("python", snap.python, busy, "Python", PR.t("工作区用 Pyodide，完整系统用本机 python。")) +
      languageRow("javascript", snap.javascript, busy, "JavaScript", PR.t("工作区用浏览器 JavaScript，完整系统用本机 node。")) +
      '</div></fieldset>' +
      '<fieldset class="tool-fieldset"><legend>' + PR.t("执行确认") + '</legend><div class="tool-approval-grid">' +
      approvalOption("always", snap.approval, busy, PR.t("每次执行前询问"), PR.t("每次运行代码前由桌面应用原生确认。")) +
      approvalOption("auto", snap.approval, busy, PR.t("自动允许"), PR.t("不逐次确认，直接运行代码。")) +
      '</div></fieldset>' +
      '<div class="tool-subhead"><h5>' + PR.t("可复用工具") + '</h5>' +
      (snap.canUndoRemove ? '<button type="button" class="btn sm" data-tool-action="undoRemove">' + PR.t("撤销移除") + '</button>' : "") +
      '<button type="button" class="btn sm line" data-tool-action="library">' + PR.t("工具库") + '</button></div>' + toolsHtml(s, snap, busy) +
      '<div class="tool-subhead"><h5>' + PR.t("运行记录") + '</h5></div>' + historyHtml(snap) +
      '</section>';
  }

  async function click(e, s) {
    if (!hasBridge()) return false;
    const button = e.target && e.target.closest ? e.target.closest("[data-tool-action]") : null;
    if (!button) return false;
    if (button.disabled) return true;
    const action = button.dataset.toolAction;
    if (action === "more") {
      if (!s || !s.codeTools) return true;
      ensureSearch(s);
      s.codeToolsVisible = Math.min(TOOL_MAX, visibleCount(s) + TOOL_BATCH);
      paint(s);
      const matched = filterTools(s.codeTools.tools, queryOf(s)).length;
      if (visibleCount(s) >= Math.min(matched, TOOL_MAX)) focusSearch();
      return true;
    }
    if (action === "clear-search") {
      if (!s) return false;
      ensureSearch(s);
      s.codeToolsQuery = "";
      s.codeToolsVisible = TOOL_BATCH;
      paint(s);
      focusSearch();
      return true;
    }
    if (s.codeToolsBusy) return true;
    if (action === "library") {
      PR.toolLibrary.open(button.dataset.toolId, () => load(s));
      return true;
    }
    if (action === "undoRemove") return mutate(s, { action }, "update");
    if (action === "refresh") return mutate(s, { action: "get" }, "get");
    if (action === "stop") return mutate(s, { action: "stop" }, "update");
    if (action === "remove") {
      const id = button.dataset.toolId;
      const tool = s.codeTools?.tools.find(tool => tool.id === id);
      if (!tool || !await confirmRemoval(tool)) return true;
      return mutate(s, { action: "remove", id }, "update");
    }
    return false;
  }

  function change(e, s) {
    if (!hasBridge()) return false;
    const el = e.target;
    const field = el && el.dataset ? el.dataset.toolPolicy : "";
    if (!field) return false;
    if (s.codeToolsBusy || !s.codeTools) return false;
    const current = s.codeTools;
    const policy = { mode: current.mode, python: current.python, javascript: current.javascript, approval: current.approval };
    if (field === "mode" || field === "approval") {
      if (el.type === "radio" && !el.checked) return false;
      const valid = field === "mode" ? MODES.includes(el.value) : APPROVALS.includes(el.value);
      if (!valid) return false;
      policy[field] = el.value;
    } else if (field === "python" || field === "javascript") {
      policy[field] = !!el.checked;
    } else {
      return false;
    }
    return mutate(s, { action: "set", policy }, "update");
  }

  function confirmRemoval(tool) {
    return PR.confirm({ title: PR.t("移除工具“{name}”？", { name: tool.name }),
      body: PR.t("已保存的讲解和结果会保留。关闭应用前可以撤销最近一次移除。"),
      ok: PR.t("移除"), danger: true });
  }
  PR.studyToolSettings = { html, click, change, input, load, normalize, filterTools, shortId, toolMetaHtml,
    confirmRemoval, modeLabel, hasBridge, callTools, TOOL_BATCH, TOOL_MAX };
})(window.PR);
