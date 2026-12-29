const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const WEB = path.join(__dirname, "..", "..", "easyread", "web");
const COMMON = path.join(WEB, "js", "common");
const flush = () => new Promise((resolve) => setImmediate(resolve));

function makeBridge(initial, onCall) {
  const calls = [];
  let current = initial;
  const desktop = {
    studyTools: async (payload) => {
      calls.push(payload === undefined ? payload : JSON.parse(JSON.stringify(payload)));
      if (onCall) {
        const next = await onCall(payload, current);
        if (next !== undefined) current = next;
      }
      return current;
    },
  };
  return { desktop, calls, current: () => current };
}

function setup(desktop) {
  const saveds = [], toasts = [];
  let renders = 0;
  const PR = {
    settingsTabs: {}, settingsState: null,
    t: (key, vars = {}) => key.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : "{" + k + "}")),
    esc: (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;"),
    opt: (items, value) => items.map(([v, label]) => '<option value="' + v + '"' + (String(v) === String(value) ? " selected" : "") + ">" + label + "</option>").join(""),
    icon: () => "", $: () => ({ addEventListener() {} }), $$: () => [],
    toast: (msg) => toasts.push(msg),
    confirm: async () => true,
    saveModelSettings: () => saveds.push("save"),
    settingsRender: () => { renders += 1; },
  };
  const window = { PR };
  if (desktop !== undefined) window.easyreadDesktop = desktop;
  const context = { window, location: { protocol: "file:" }, setTimeout, clearTimeout, console };
  for (const name of ["settings-rows.js", "settings-chat.js", "settings-translation.js", "settings-tools.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(COMMON, name), "utf8"), context);
  }
  const state = {
    tab: "chat",
    cfg: { engine: "claude", claude: {}, openai: {}, figure_images: {}, batch_pages: 30, concurrency: 0, paper_concurrency: 1, page_cap: 60 },
    chat: { models: [], default: "" }, transChecked: true,
    codeTools: null, codeToolsLoading: false, codeToolsError: "", codeToolsBusy: false,
  };
  PR.settingsState = state;
  const render = () => PR.settingsTabs.chat.render(state);
  return { PR, state, render, saveds, toasts, renders: () => renders };
}

function actionTarget(action, id) {
  const el = {
    disabled: false,
    dataset: { toolAction: action },
    closest(selector) { return selector === "[data-tool-action]" ? el : null; },
  };
  if (id !== undefined) el.dataset.toolId = id;
  return { target: el };
}

function changeTarget(policy, fields = {}) {
  return { target: { type: "checkbox", value: "", checked: false, ...fields, dataset: { toolPolicy: policy } } };
}

const defaultSnapshot = () => ({
  mode: "off", python: false, javascript: false, approval: "always", tools: [], history: [], running: 0,
});

const toolsSnapshot = (tools, extra = {}) => ({ ...defaultSnapshot(), ...extra, tools });

function toolRows(html) {
  return (html.match(/<li class="tool-row"/g) || []).length;
}

function rowHtml(html, id) {
  const start = html.indexOf('data-tool-id="' + id + '"');
  if (start < 0) return "";
  const liStart = html.lastIndexOf("<li", start);
  const liEnd = html.indexOf("</li>", start);
  return liEnd < 0 ? "" : html.slice(liStart, liEnd + 5);
}

function searchTarget(value, selectionStart, selectionEnd) {
  return { target: { dataset: { toolSearch: "" }, value, selectionStart, selectionEnd } };
}

test("code permissions stay hidden in browser mode and without studyTools", async () => {
  for (const desktop of [undefined, {}, { studyTools: null }]) {
    const { PR, state, render } = setup(desktop);
    const html = render();
    assert.doesNotMatch(html, /data-tool-settings/);
    assert.doesNotMatch(html, /代码权限/);
    assert.equal(await PR.settingsTabs.chat.click(actionTarget("stop"), state), false);
    assert.equal(await PR.settingsTabs.chat.change(changeTarget("python", { checked: true }), state), false);
  }
});

test("desktop UI loads the default-off snapshot and exposes native controls", async () => {
  const bridge = makeBridge(defaultSnapshot());
  const { PR, state, render, saveds } = setup(bridge.desktop);
  const before = render();
  assert.match(before, /正在读取代码权限…/);
  await flush();
  const html = render();
  assert.deepEqual(bridge.calls, [{ action: "get" }]);
  assert.match(html, /<section class="settings-sec tool-settings"[^>]*data-tool-settings/);
  assert.match(html, /代码权限/);
  assert.match(html, /<fieldset class="tool-fieldset"><legend>运行模式<\/legend>/);
  assert.match(html, /<input type="radio" name="tool-mode" value="off" data-tool-policy="mode" checked>/);
  assert.match(html, /<input type="radio" name="tool-mode" value="workspace"/);
  assert.match(html, /<input type="radio" name="tool-mode" value="full"/);
  assert.match(html, /Pyodide/);
  assert.match(html, /不能访问本机文件/);
  assert.match(html, /本机 Python \/ Node/);
  assert.match(html, /可安装包、访问网络/);
  assert.match(html, /原生确认授权/);
  assert.match(html, /<input type="checkbox" class="switch" name="tool-python" data-tool-policy="python">/);
  assert.match(html, /<input type="checkbox" class="switch" name="tool-javascript" data-tool-policy="javascript">/);
  assert.match(html, /每次执行前询问/);
  assert.match(html, /自动允许/);
  assert.match(html, /还没有可复用的工具。/);
  assert.match(html, /还没有运行记录。/);
  assert.match(html, /没有任务在运行/);
  assert.match(html, /data-tool-action="stop" disabled/);
  assert.match(html, /data-tool-action="refresh"/);
  assert.equal(saveds.length, 0);
  assert.equal(state.codeToolsBusy, false);
  assert.equal(PR.settingsState.tab, "chat");
});

test("library uses metadata only, filters by category, confirms removal and restores via IPC", async () => {
  const item = { id: "t", name: "Demo", language: "javascript", favorite: true,
    disabled: true, category: "math <img>", source: "PRIVATE_CODE" };
  const bridge = makeBridge(toolsSnapshot([item]), payload => {
    if (payload.action === "remove") return toolsSnapshot([], { canUndoRemove: true });
    if (payload.action === "undoRemove") return toolsSnapshot([item]);
  });
  const { PR, state, render } = setup(bridge.desktop);
  await PR.studyToolSettings.load(state);
  assert.match(render(), /★ <b>Demo/);
  assert.match(render(), /math &lt;img&gt;/);
  assert.doesNotMatch(render(), /PRIVATE_CODE/);
  assert.equal(PR.studyToolSettings.filterTools(state.codeTools.tools, "math").length, 1);
  let opened;
  PR.toolLibrary = { open: id => { opened = id; } };
  await PR.settingsTabs.chat.click(actionTarget("library", "t"), state);
  assert.equal(opened, "t");
  PR.confirm = async () => false;
  await PR.settingsTabs.chat.click(actionTarget("remove", "t"), state);
  assert.equal(bridge.calls.length, 1);
  PR.confirm = async () => true;
  await PR.settingsTabs.chat.click(actionTarget("remove", "t"), state);
  assert.match(render(), /data-tool-action="undoRemove"/);
  await PR.settingsTabs.chat.click(actionTarget("undoRemove"), state);
  assert.equal(state.codeTools.tools[0].disabled, true);
  assert.doesNotMatch(render(), /data-tool-action="undoRemove"/);
});

test("tools, history, running count, refresh, stop and remove use bridge snapshots", async () => {
  const initial = {
    mode: "workspace", python: true, javascript: false, approval: "always", running: 1,
    tools: [{ id: "t1", name: "Extract <table>", language: "python" }, { id: "t2", name: "Plot", language: "javascript" }],
    history: [
      { time: "2026-02-03 10:00", language: "python", status: "ok", mode: "workspace" },
      { time: "2026-02-03 10:05", language: "javascript", status: "failed", mode: "full" },
    ],
  };
  let gets = 0;
  const bridge = makeBridge(initial, async (payload, current) => {
    if (payload && payload.action === "remove") return { ...current, tools: current.tools.filter((tool) => tool.id !== payload.id) };
    if (payload && payload.action === "stop") return { ...current, running: 0 };
    if (payload && payload.action === "get" && ++gets > 1) return { ...current, running: 2 };
    return current;
  });
  const { PR, state, render, saveds } = setup(bridge.desktop);
  render();
  await flush();
  let html = render();
  assert.match(html, /正在运行 1 个任务/);
  assert.match(html, /Extract &lt;table&gt;/);
  assert.match(html, /data-tool-id="t1"/);
  assert.match(html, /data-tool-id="t2"/);
  assert.match(html, /aria-label="移除 Extract &lt;table&gt;"/);
  assert.match(html, /2026-02-03 10:00/);
  assert.match(html, /data-language="python" data-status="ok" data-mode="workspace"/);
  assert.match(html, /data-language="javascript" data-status="failed" data-mode="full"/);
  assert.match(html, /成功/);
  assert.match(html, /失败/);
  assert.match(html, /工作区/);
  assert.match(html, /完整系统/);
  assert.match(html, /data-tool-action="stop">停止/);
  assert.doesNotMatch(html, /data-tool-action="stop" disabled/);

  await PR.settingsTabs.chat.click(actionTarget("remove", "t1"), state);
  assert.deepEqual(bridge.calls.at(-1), { action: "remove", id: "t1" });
  html = render();
  assert.doesNotMatch(html, /data-tool-id="t1"/);
  assert.match(html, /data-tool-id="t2"/);

  await PR.settingsTabs.chat.click(actionTarget("stop"), state);
  assert.deepEqual(bridge.calls.at(-1), { action: "stop" });
  html = render();
  assert.match(html, /没有任务在运行/);
  assert.match(html, /data-tool-action="stop" disabled/);

  await PR.settingsTabs.chat.click(actionTarget("refresh"), state);
  assert.deepEqual(bridge.calls.at(-1), { action: "get" });
  html = render();
  assert.match(html, /正在运行 2 个任务/);
  assert.equal(saveds.length, 0);
});

test("policy changes send the full policy and adopt cancelled elevation snapshots", async () => {
  const initial = {
    mode: "off", python: false, javascript: false, approval: "auto",
    tools: [], history: [], running: 0,
  };
  const bridge = makeBridge(initial, async (payload, current) => {
    if (!payload || payload.action !== "set") return current;
    if (payload.policy.mode === "full") return current;  // native elevation was cancelled
    return { ...current, ...payload.policy };
  });
  const { PR, state, render, saveds } = setup(bridge.desktop);
  render();
  await flush();
  render();

  await PR.settingsTabs.chat.change(changeTarget("mode", { type: "radio", value: "full", checked: true }), state);
  assert.deepEqual(bridge.calls.at(-1), {
    action: "set", policy: { mode: "full", python: false, javascript: false, approval: "auto" },
  });
  assert.equal(state.codeTools.mode, "off");
  let html = render();
  assert.match(html, /name="tool-mode" value="off" data-tool-policy="mode" checked/);
  assert.doesNotMatch(html, /name="tool-mode" value="full" data-tool-policy="mode" checked/);

  await PR.settingsTabs.chat.change(changeTarget("python", { checked: true }), state);
  assert.deepEqual(bridge.calls.at(-1), {
    action: "set", policy: { mode: "off", python: true, javascript: false, approval: "auto" },
  });
  assert.equal(state.codeTools.python, true);

  await PR.settingsTabs.chat.change(changeTarget("javascript", { checked: true }), state);
  assert.deepEqual(bridge.calls.at(-1), {
    action: "set", policy: { mode: "off", python: true, javascript: true, approval: "auto" },
  });
  assert.equal(state.codeTools.javascript, true);

  await PR.settingsTabs.chat.change(changeTarget("approval", { type: "radio", value: "always", checked: true }), state);
  assert.deepEqual(bridge.calls.at(-1), {
    action: "set", policy: { mode: "off", python: true, javascript: true, approval: "always" },
  });
  html = render();
  assert.match(html, /name="tool-approval" value="always" data-tool-policy="approval" checked/);
  assert.match(html, /name="tool-python" data-tool-policy="python" checked/);
  assert.match(html, /name="tool-javascript" data-tool-policy="javascript" checked/);
  assert.equal(saveds.length, 0);
});

test("load and update failures surface status and preserve the last snapshot", async () => {
  let failGet = true;
  const loaded = { ...defaultSnapshot(), mode: "workspace", python: true };
  const bridge = makeBridge(loaded, async (payload) => {
    if (payload && payload.action === "get") {
      if (failGet) throw new Error("offline");
      return loaded;
    }
    if (payload && payload.action === "set") throw new Error("denied");
    return loaded;
  });
  const { PR, state, render } = setup(bridge.desktop);
  render();
  await flush();
  let html = render();
  assert.match(html, /role="alert">读取代码权限失败：offline/);
  assert.doesNotMatch(html, /<fieldset/);
  assert.match(html, /data-tool-action="refresh">刷新/);

  failGet = false;
  await PR.settingsTabs.chat.click(actionTarget("refresh"), state);
  html = render();
  assert.doesNotMatch(html, /role="alert"/);
  assert.match(html, /name="tool-mode" value="workspace" data-tool-policy="mode" checked/);

  await PR.settingsTabs.chat.change(changeTarget("javascript", { checked: true }), state);
  assert.equal(state.codeTools.javascript, false);
  assert.equal(state.codeToolsBusy, false);
  html = render();
  assert.match(html, /role="alert">更新代码权限失败：denied/);
  assert.match(html, /name="tool-mode" value="workspace" data-tool-policy="mode" checked/);
  assert.doesNotMatch(html, /name="tool-javascript" data-tool-policy="javascript" checked/);
});

test("both HTML pages load the tools settings scripts and all literal keys are translated", () => {
  for (const page of ["library.html", "reader.html"]) {
    const html = fs.readFileSync(path.join(WEB, page), "utf8");
    assert.match(html, /<link rel="stylesheet" href="\/web\/css\/settings-tools\.css">/);
    assert.match(html, /<script src="\/web\/js\/common\/settings-tools\.js"><\/script>/);
    assert.ok(html.indexOf("settings-chat.js") < html.indexOf("settings-tools.js"));
  }
  const source = fs.readFileSync(path.join(COMMON, "settings-tools.js"), "utf8");
  const keys = new Set([...source.matchAll(/PR\.t\("([^"]+)"/g)].map((match) => match[1]).filter((key) => /[\u4e00-\u9fff]/.test(key)));
  assert.ok(keys.size > 0);
  for (const locale of ["en", "ko", "zh-Hant"]) {
    const dict = JSON.parse(fs.readFileSync(path.join(WEB, "i18n", locale + ".json"), "utf8"));
    for (const key of keys) assert.ok(dict[key], locale + " missing " + key);
  }
});

test("empty saved tools show a calm empty state without search controls", async () => {
  const bridge = makeBridge(defaultSnapshot());
  const { PR, state, render } = setup(bridge.desktop);
  render();
  await flush();
  const html = render();
  assert.match(html, /data-tool-empty="none"/);
  assert.match(html, /还没有可复用的工具。/);
  assert.doesNotMatch(html, /id="studyToolsSearch"/);
  assert.doesNotMatch(html, /data-tool-action="more"/);
  assert.equal(state.codeToolsVisible, 20);
});

test("saved tool search filters locally by name, language and id", async () => {
  const bridge = makeBridge(toolsSnapshot([
    { id: "extract-table", name: "Extract table", language: "python" },
    { id: "plot-trend", name: "Plot trend", language: "javascript" },
    { id: "helper", name: "Helper", language: "py" },
  ]));
  const { PR, state, render } = setup(bridge.desktop);
  render();
  await flush();
  let html = render();
  assert.deepEqual(bridge.calls, [{ action: "get" }]);
  assert.match(html, /<input type="search" class="input tool-search" id="studyToolsSearch" data-tool-search value=""/);
  assert.match(html, /placeholder="搜索工具"/);
  assert.match(html, /aria-label="按名称、语言、修订或 ID 搜索工具"/);
  assert.match(html, /aria-controls="studyToolsList" aria-describedby="studyToolsStatus"/);
  assert.doesNotMatch(html, /oninput=|oncompositionend=/);
  assert.match(html, /role="status" aria-live="polite">显示 3 \/ 3 个工具/);
  assert.match(html, /<ul class="tool-list" id="studyToolsList" aria-label="可复用工具">/);
  assert.equal(toolRows(html), 3);
  assert.doesNotMatch(html, /data-tool-action="more"/);

  assert.equal(PR.studyToolSettings.input(searchTarget("EXTRACT"), state), true);
  html = render();
  assert.equal(toolRows(html), 1);
  assert.match(html, /Extract table/);
  assert.match(html, /value="EXTRACT"/);
  assert.match(html, /显示 1 \/ 1 个匹配工具/);
  assert.doesNotMatch(html, /Plot trend|Helper/);

  PR.studyToolSettings.input(searchTarget("javascript"), state);
  html = render();
  assert.equal(toolRows(html), 1);
  assert.match(html, /Plot trend/);
  assert.match(html, /显示 1 \/ 1 个匹配工具/);

  PR.studyToolSettings.input(searchTarget("py"), state);
  html = render();
  assert.equal(toolRows(html), 2);
  assert.match(html, /Extract table/);
  assert.match(html, /Helper/);

  PR.studyToolSettings.input(searchTarget("plot-trend"), state);
  html = render();
  assert.equal(toolRows(html), 1);
  assert.match(html, /Plot trend/);

  PR.studyToolSettings.input(searchTarget("does-not-exist"), state);
  html = render();
  assert.equal(toolRows(html), 0);
  assert.match(html, /data-tool-empty="no-match"/);
  assert.match(html, /没有找到匹配的工具。/);
  assert.match(html, /data-tool-action="clear-search"/);
  assert.match(html, /显示 0 \/ 0 个匹配工具/);
  assert.equal(PR.studyToolSettings.input(searchTarget("does-not-exist"), state), false);
  assert.equal(bridge.calls.length, 1);

  await PR.settingsTabs.chat.click(actionTarget("clear-search"), state);
  html = render();
  assert.equal(toolRows(html), 3);
  assert.match(html, /value=""/);
  assert.match(html, /显示 3 \/ 3 个工具/);
  assert.equal(bridge.calls.length, 1);
});

test("saved tools load 20 at a time, cap at 200 and search the full list", async () => {
  const many = Array.from({ length: 205 }, (_, i) => ({
    id: "tool-" + String(i + 1).padStart(3, "0"),
    name: "Workbook helper " + (i + 1),
    language: i % 2 ? "javascript" : "python",
  }));
  const bridge = makeBridge(toolsSnapshot(many));
  const { PR, state, render } = setup(bridge.desktop);
  render();
  await flush();
  let html = render();
  assert.equal(toolRows(html), 20);
  assert.match(html, /显示 20 \/ 205 个工具/);
  assert.match(html, /data-tool-action="more" aria-controls="studyToolsList">显示更多（还有 180 个）/);
  assert.match(html, /最多显示前 200 个工具，可用搜索缩小范围。/);
  assert.deepEqual(bridge.calls, [{ action: "get" }]);

  await PR.settingsTabs.chat.click(actionTarget("more"), state);
  html = render();
  assert.equal(toolRows(html), 40);
  assert.equal(state.codeToolsVisible, 40);
  assert.match(html, /显示 40 \/ 205 个工具/);
  assert.match(html, /显示更多（还有 160 个）/);

  for (let i = 0; i < 8; i += 1) await PR.settingsTabs.chat.click(actionTarget("more"), state);
  html = render();
  assert.equal(toolRows(html), 200);
  assert.equal(state.codeToolsVisible, 200);
  assert.match(html, /显示 200 \/ 205 个工具/);
  assert.doesNotMatch(html, /data-tool-action="more"/);
  assert.match(html, /最多显示前 200 个工具，可用搜索缩小范围。/);
  assert.deepEqual(bridge.calls, [{ action: "get" }]);

  PR.studyToolSettings.input(searchTarget("tool-205"), state);
  html = render();
  assert.equal(toolRows(html), 1);
  assert.match(html, /Workbook helper 205/);
  assert.match(html, /显示 1 \/ 1 个匹配工具/);
  assert.equal(state.codeToolsVisible, 20);
  assert.doesNotMatch(html, /最多显示前 200 个工具/);

  await PR.settingsTabs.chat.click(actionTarget("clear-search"), state);
  html = render();
  assert.equal(toolRows(html), 20);
  assert.equal(state.codeToolsVisible, 20);
  assert.match(html, /显示 20 \/ 205 个工具/);
});

test("filter query and expanded batch survive remove and refresh", async () => {
  const tools = Array.from({ length: 25 }, (_, i) => ({
    id: "py-" + String(i + 1).padStart(2, "0"),
    name: "Py helper " + (i + 1),
    language: "python",
  }));
  tools.push({ id: "js-1", name: "JS helper", language: "javascript" });
  let gets = 0;
  const bridge = makeBridge(toolsSnapshot(tools), async (payload, current) => {
    if (payload && payload.action === "remove") {
      return { ...current, tools: current.tools.filter((tool) => tool.id !== payload.id) };
    }
    if (payload && payload.action === "get" && ++gets > 1) {
      return { ...current, tools: current.tools.concat({ id: "py-26", name: "Py helper 26", language: "python" }) };
    }
    return current;
  });
  const { PR, state, render } = setup(bridge.desktop);
  render();
  await flush();
  PR.studyToolSettings.input(searchTarget("python"), state);
  let html = render();
  assert.equal(toolRows(html), 20);
  assert.match(html, /显示 20 \/ 25 个匹配工具/);
  assert.match(html, /显示更多（还有 5 个）/);

  await PR.settingsTabs.chat.click(actionTarget("more"), state);
  html = render();
  assert.equal(toolRows(html), 25);
  assert.equal(state.codeToolsVisible, 40);
  assert.doesNotMatch(html, /data-tool-action="more"/);

  await PR.settingsTabs.chat.click(actionTarget("remove", "py-01"), state);
  assert.deepEqual(bridge.calls.at(-1), { action: "remove", id: "py-01" });
  html = render();
  assert.match(html, /value="python"/);
  assert.equal(toolRows(html), 24);
  assert.doesNotMatch(html, /Py helper 1</);
  assert.match(html, /显示 24 \/ 24 个匹配工具/);
  assert.equal(state.codeToolsVisible, 40);

  await PR.settingsTabs.chat.click(actionTarget("refresh"), state);
  assert.deepEqual(bridge.calls.at(-1), { action: "get" });
  html = render();
  assert.match(html, /value="python"/);
  assert.equal(toolRows(html), 25);
  assert.match(html, /Py helper 26/);
  assert.match(html, /显示 25 \/ 25 个匹配工具/);
  assert.equal(state.codeToolsVisible, 40);
  assert.equal(bridge.calls.length, 3);
});

test("the chat tab updates only the tool list during IME composition", async () => {
  const bridge = makeBridge(toolsSnapshot([
    { id: "a", name: "Alpha", language: "python" },
    { id: "b", name: "Beta", language: "python" },
  ]));
  const { PR, state, render, renders } = setup(bridge.desktop);
  render();
  await flush();
  const results = {}, status = {};
  PR.$ = selector => selector === "#studyToolsResults" ? results : status;
  const before = renders();
  PR.settingsTabs.chat.input({ ...searchTarget("Al"), isComposing: true }, state);
  assert.equal(renders(), before);
  assert.match(results.innerHTML, /Alpha/);
  assert.doesNotMatch(results.innerHTML, /Beta|<input/);
  assert.match(status.textContent, /1 \/ 1/);
  const html = render();
  assert.match(html, /id="studyToolsSearch"[^>]*value="Al"/);
  assert.equal(toolRows(html), 1);
  assert.match(html, /Alpha/);
});

test("saved tools expose only metadata and escape the active query", async () => {
  const raw = toolsSnapshot([
    { id: "safe", name: "Safe <tool>", language: "python", source: "print('secret-source')", code: "print(1)" },
  ]);
  const bridge = makeBridge(raw);
  const { PR, state, render } = setup(bridge.desktop);
  render();
  await flush();
  assert.deepEqual(
    JSON.parse(JSON.stringify(PR.studyToolSettings.normalize(raw).tools)),
    [{ id: "safe", name: "Safe <tool>", language: "python" }],
  );
  PR.studyToolSettings.input(searchTarget('"><img src=x onerror=1>'), state);
  const html = render();
  assert.doesNotMatch(html, /secret-source/);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /"><img/);
  assert.match(html, /value="&quot;&gt;&lt;img src=x onerror=1&gt;"/);
  assert.match(html, /data-tool-empty="no-match"/);
});

test("optional tool metadata is normalized strictly and keeps legacy tools intact", () => {
  const { PR } = setup();
  const parent = "b".repeat(64);
  const raw = toolsSnapshot([
    {
      id: "a".repeat(64), name: "Verified stats", language: "python",
      checks: 3, revision: 2, baseId: parent,
      source: "SECRET_SOURCE", tests: ["SECRET_TEST_INPUT"], input: "SECRET_INPUT",
    },
    { id: "legacy", name: "Legacy", language: "javascript" },
    { id: "bounds-min", name: "Min", language: "python", checks: 1, revision: 1 },
    { id: "bounds-max", name: "Max", language: "python", checks: 5, revision: 999, baseId: "  " + parent + "  " },
  ]);
  const normalized = JSON.parse(JSON.stringify(PR.studyToolSettings.normalize(raw)));
  assert.deepEqual(normalized.tools, [
    { id: "a".repeat(64), name: "Verified stats", language: "python", checks: 3, revision: 2, baseId: parent },
    { id: "legacy", name: "Legacy", language: "javascript" },
    { id: "bounds-min", name: "Min", language: "python", checks: 1, revision: 1 },
    { id: "bounds-max", name: "Max", language: "python", checks: 5, revision: 999, baseId: parent },
  ]);
  assert.doesNotMatch(JSON.stringify(normalized), /SECRET_/);

  const invalid = [
    { checks: 0 }, { checks: 6 }, { checks: 2.5 }, { checks: "3" }, { checks: null },
    { revision: 0 }, { revision: -1 }, { revision: 1.5 }, { revision: "2" },
    { baseId: "" }, { baseId: "   " }, { baseId: 123 }, { baseId: null },
  ].map((extra, i) => ({ id: "bad-" + i, name: "Bad " + i, language: "python", ...extra }));
  const cleaned = JSON.parse(JSON.stringify(PR.studyToolSettings.normalize(toolsSnapshot(invalid)).tools));
  assert.equal(cleaned.length, invalid.length);
  for (let i = 0; i < cleaned.length; i += 1) {
    assert.deepEqual(cleaned[i], { id: "bad-" + i, name: "Bad " + i, language: "python" });
  }
});

test("tool rows show compact verification metadata, revisions and accessible full ids", async () => {
  const parent = "0123456789abcdef".repeat(4);
  const idA = "11111111aaaaaaaabbbbbbbbcccccccc".repeat(2);
  const idB = "fedcba9876543210".repeat(4);
  const bridge = makeBridge(toolsSnapshot([
    {
      id: idA, name: "Regression", language: "python", checks: 3, revision: 2, baseId: parent,
      source: "SECRET_SOURCE", tests: "SECRET_TEST_INPUT",
    },
    { id: idB, name: "Regression", language: "python", checks: 5, revision: 3 },
    { id: "legacy", name: "Legacy", language: "javascript" },
    { id: "bad-meta", name: "Bad meta", language: "python", checks: 6, revision: 0, baseId: " " },
  ]));
  const { render } = setup(bridge.desktop);
  render();
  await flush();
  const html = render();
  assert.equal(toolRows(html), 4);
  assert.doesNotMatch(html, /SECRET_/);

  const rowA = rowHtml(html, idA);
  assert.match(rowA, /<b>Regression<\/b>/);
  assert.match(rowA, /<span class="tool-lang">Python<\/span>/);
  assert.ok(rowA.includes('data-tool-revision="2" data-tool-checks="3" data-tool-base-id="' + parent + '"'));
  assert.ok(rowA.includes('title="完整 ID：' + idA + '"'));
  assert.ok(rowA.includes('aria-label="完整 ID：' + idA + '"'));
  assert.ok(rowA.includes(">" + idA.slice(0, 8) + "…</code>"));
  assert.match(rowA, />修订 2<\/span>/);
  assert.match(rowA, />3 个样例通过（不保证正确）<\/span>/);
  assert.ok(rowA.includes('title="3 个样例通过，不代表已认证或保证正确。"'));
  assert.ok(rowA.includes('aria-label="3 个样例通过，不代表已认证或保证正确。"'));
  assert.ok(rowA.includes(">基于 " + parent.slice(0, 8) + "…</span>"));
  assert.ok(rowA.includes('title="完整 ID：' + parent + '"'));

  const rowB = rowHtml(html, idB);
  assert.ok(rowB.includes(">" + idB.slice(0, 8) + "…</code>"));
  assert.match(rowB, />修订 3<\/span>/);
  assert.match(rowB, />5 个样例通过（不保证正确）<\/span>/);
  assert.doesNotMatch(rowB, /tool-base|基于/);

  const legacy = rowHtml(html, "legacy");
  assert.match(legacy, /<b>Legacy<\/b>/);
  assert.match(legacy, /<span class="tool-lang">JavaScript<\/span>/);
  assert.ok(legacy.includes('title="完整 ID：legacy"'));
  assert.ok(legacy.includes(">legacy</code>"));
  assert.doesNotMatch(legacy, /修订|样例通过|基于|tool-revision|tool-checks|tool-base|data-tool-revision|data-tool-checks|data-tool-base-id/);

  const bad = rowHtml(html, "bad-meta");
  assert.match(bad, /<b>Bad meta<\/b>/);
  assert.match(bad, /<span class="tool-lang">Python<\/span>/);
  assert.doesNotMatch(bad, /修订|样例通过|基于|tool-revision|tool-checks|tool-base|data-tool-revision|data-tool-checks|data-tool-base-id/);
});

test("local search matches revisions and ordinary or short ids without re-rendering the input", async () => {
  const id2 = "22222222" + "a".repeat(56);
  const id3 = "33333333" + "b".repeat(56);
  const bridge = makeBridge(toolsSnapshot([
    { id: id2, name: "Shared name", language: "python", revision: 2, checks: 3 },
    { id: id3, name: "Shared name", language: "python", revision: 3, checks: 4, baseId: id2 },
    { id: "legacy", name: "Legacy tool", language: "javascript" },
  ]));
  const { PR, state, render, renders } = setup(bridge.desktop);
  render();
  await flush();

  for (const [query, id] of [
    ["revision 3", id3], ["v2", id2], ["rev3", id3], ["r2", id2],
    [id2.slice(0, 8), id2], [id3, id3], ["legacy", "legacy"],
  ]) {
    PR.studyToolSettings.input(searchTarget(query), state);
    const html = render();
    assert.equal(toolRows(html), 1, query);
    assert.ok(html.includes('data-tool-id="' + id + '"'), query);
  }

  // The parent id matches only its own row, not child revisions that store it as baseId.
  PR.studyToolSettings.input(searchTarget(id2), state);
  let html = render();
  assert.equal(toolRows(html), 1);
  assert.ok(html.includes('data-tool-id="' + id2 + '"'));
  assert.ok(!html.includes('data-tool-id="' + id3 + '"'));

  const results = {}, status = {};
  PR.$ = (selector) => (selector === "#studyToolsResults" ? results : status);
  const event = searchTarget("revision 2", 4, 6);
  const before = renders();
  assert.equal(PR.studyToolSettings.input(event, state), true);
  assert.equal(renders(), before);
  assert.equal(event.target.selectionStart, 4);
  assert.equal(event.target.selectionEnd, 6);
  assert.equal(event.target.value, "revision 2");
  assert.match(results.innerHTML, /Shared name/);
  assert.match(results.innerHTML, /修订 2/);
  assert.doesNotMatch(results.innerHTML, /<input/);
  assert.match(status.textContent, /1 \/ 1/);
  assert.equal(bridge.calls.length, 1);
});

test("verification history statuses verified and mismatch are localized and marked", async () => {
  const bridge = makeBridge(toolsSnapshot([], {
    history: [
      { time: "2026-12-29 10:00", language: "python", status: "verified", mode: "workspace" },
      { time: "2026-12-29 10:05", language: "javascript", status: "mismatch", mode: "full" },
    ],
  }));
  const { render } = setup(bridge.desktop);
  render();
  await flush();
  const html = render();
  assert.match(html, /data-language="python" data-status="verified" data-mode="workspace"/);
  assert.match(html, /data-language="javascript" data-status="mismatch" data-mode="full"/);
  assert.match(html, /class="tool-tag tool-status" data-status="verified">已验证<\/span>/);
  assert.match(html, /class="tool-tag tool-status" data-status="mismatch">不一致<\/span>/);
});

test("settings tools CSS keeps metadata narrow-safe and uses theme tokens for verification", () => {
  const css = fs.readFileSync(path.join(WEB, "css", "settings-tools.css"), "utf8");
  assert.match(css, /\.tool-title\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(css, /\.tool-meta\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(css, /\.tool-short-id\s*\{[^}]*font:[^;]*var\(--mono\)/);
  assert.match(css, /\.tool-meta \.tool-tag\s*\{[^}]*white-space:\s*normal/);
  assert.match(css, /\.tool-revision\s*\{[^}]*color:\s*var\(--accent\)/);
  assert.match(css, /\.tool-checks\s*\{[^}]*color:\s*var\(--ok\)/);
  assert.match(css, /\[data-status="verified"\][^{]*\{[^}]*color:\s*var\(--ok\)/);
  assert.match(css, /\[data-status="mismatch"\][^{]*\{[^}]*color:\s*var\(--danger\)/);
  assert.match(css, /@media \(max-width: 600px\) \{[\s\S]*?\.tool-row \.btn \{ align-self: flex-start; \}/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/);
});
