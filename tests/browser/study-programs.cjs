// Run with Electron from the repository root. Only the test instance uses
// a simulated native approval. No live model, credentials or user library.
"use strict";
const { app, BrowserWindow, ipcMain } = require("electron");
const { shellUrl } = require("../../electron/desktop-tabs.cjs");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { registerStudyTools } = require("../../electron/study-tools/index.cjs");
const { runWorkspace } = require("../../electron/study-tools/workspace.cjs");
const board = require("../../electron/board-room.cjs");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-e2e-"));
app.setPath("userData", home);
app.on("window-all-closed", () => {});
async function main() {
  const roomKey = randomUUID();
  ipcMain.handle("easyread:interactive-display", () => {});
  ipcMain.handle("easyread:update-state", () => ({}));
  const win = new BrowserWindow({ show: false, webPreferences: {
    preload: path.resolve(__dirname, "../../electron/preload.cjs"), backgroundThrottling: false,
  } });
  let prompts = 0;
  const tools = registerStudyTools({ app, ipcMain, trustedWindow(event) {
    assert.ok(event.senderFrame === win.webContents.mainFrame);
    assert.equal(new URL(event.senderFrame.url).origin, url);
  }, dialog: { showMessageBox: async () => ({ response: ++prompts === 1 ? 0 : 1 }) }, getWindow: () => win });
  let room, url;
  const proc = spawn(process.env.PYTHON || (process.platform === "win32" ? "python" : "python3"),
    ["-B", path.join(__dirname, "study-programs.py")], {
      windowsHide: true, stdio: ["pipe", "pipe", "inherit"],
      env: { ...process.env, PYTHONUTF8: "1", NUGUNA_STUDY_PROGRAMS: "1", NUGUNA_ROOM_KEY: roomKey,
        EASYREAD_HOME: home, EASYREAD_LIBRARY: path.join(home, "library") }
    });
  let output = "";
  const timer = setTimeout(() => proc.kill(), 150000);
  try {
    const finished = new Promise((resolve, reject) => { proc.once("error", reject); proc.once("close", resolve); });
    const ready = new Promise(resolve => {
      proc.stdout.on("data", chunk => {
        output += chunk.toString();
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+(?=\s)/);
        if (match) resolve(match[0]);
      });
    });
    url = await Promise.race([ready, finished]);
    assert.match(url, /^http:/);
    await win.loadURL(shellUrl(url));
    const modes = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const wait = async predicate => {
        for (let i = 0; i < 250; i++) {
          if (predicate()) return;
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        throw Error(lib.document.querySelector(".tool-error")?.textContent || "Settings not ready");
      };
      await wait(() => lib.PR?.openSettings);
      await lib.PR.openSettings("chat");
      const radio = value => lib.document.querySelector('[data-tool-policy="mode"][value="' + value + '"]');
      await wait(() => radio("off")?.checked);
      const result = [];
      for (const mode of ["full", "workspace"]) {
        radio(mode).click();
        await wait(() => !lib.PR.settingsState.codeToolsBusy);
        result.push(lib.document.querySelector('[data-tool-policy="mode"]:checked').value);
      }
      return result;
    })()`);
    assert.deepEqual(modes, ["off", "workspace"]);
    assert.equal(prompts, 2);
    console.log("PASS desktop settings, denied full access, workspace approval");
    room = board.start({ BrowserWindow, base: () => url, roomKey, studyTools: tools, log: console.warn });
    const replay = new Promise(resolve => proc.stdout.on("data", () => {
      if (output.includes("REPLAY")) resolve(true);
    }));
    proc.stdin.write("ready\n");
    assert.equal(await Promise.race([replay, finished]), true, output);
    assert.match(output, /PASS MCP/);
    console.log(output.trim());
    const view = await tools.settings();
    assert.equal(prompts, 16);
    assert.equal(view.history.length, 14);
    assert.equal(view.history.filter(r => r.status === "verified").length, 5);
    assert.equal(view.history.filter(r => r.status === "mismatch").length, 2);
    assert.equal(view.tools.length, 2);
    const search = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const doc = lib.document;
      doc.querySelector('[data-tool-action="refresh"]').click();
      for (let i = 0; i < 200 && !doc.querySelector("#studyToolsSearch"); i++)
        await new Promise(done => setTimeout(done, 20));
      const field = doc.querySelector("#studyToolsSearch");
      field.focus();
      const counts = ["없는 도구", "rl", "v2"].map(value => {
        field.value = value;
        field.dispatchEvent(new lib.InputEvent("input", { bubbles: true, isComposing: true }));
        return doc.querySelectorAll("#studyToolsList .tool-row").length;
      });
      const list = doc.querySelector("#studyToolsList");
      list.style.width = "280px";
      const fits = list.clientWidth > 0 && list.scrollWidth <= list.clientWidth + 1;
      return [...counts, doc.activeElement === field, field.isConnected,
        !!list.querySelector('[data-tool-checks="1"]'), fits];
    })()`);
    assert.deepEqual(search, [0, 1, 1, true, true, true, true]);
    console.log("PASS search with an active IME and narrow revision rows");
    win.setContentSize(370, 720);
    const library = await win.webContents.executeJavaScript(`(async () => {
      const doc = document.querySelector("#panes iframe").contentDocument;
      const get = selector => doc.querySelector(selector);
      const until = async test => {
        for (let i = 0; i < 500; i++) {
          if (test()) return;
          await new Promise(done => setTimeout(done, 25));
        }
        throw Error("Tool form timeout " + test + " " + get(".tool-library footer")?.textContent);
      };
      doc.querySelector(".tool-open").click();
      await until(() => get("#tlInput"));
      const source = doc.querySelector(".tool-library details pre").textContent;
      const output = get("#tlOutputs [data-unit]");
      output.closest("details").open = true;
      output.value = "m/s";
      output.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
      get('[data-lib="organize"]').click();
      await until(() => get("#tlOutputs summary")?.textContent.includes("m/s") && !get(".tool-library section").inert);
      const keys = [...doc.querySelectorAll("[data-field]")].map(el => el.dataset.field);
      get('[data-field="L"]').value = "12";
      get('[data-field="R"]').value = "3";
      get("[data-form-mode]").click();
      const values = JSON.parse(get("#tlInput").value);
      get("[data-form-mode]").click();
      get("[data-form-edit]").click();
      const row = get(".tl-schema-row");
      row.querySelectorAll("input")[1].value = "Length <L>";
      const [unit,min,max,step] = row.querySelectorAll(".tl-limits input");
      unit.value = "m"; min.value = "0"; max.value = "20"; step.value = "2";
      get("[data-save-form]").click();
      await until(() => get(".tl-slider"));
      const slider = get(".tl-slider");
      slider.value = "18";
      slider.dispatchEvent(new doc.defaultView.Event("input", { bubbles:true }));
      const field = get('[data-field="L"]');
      const fits = get(".tool-library section").scrollWidth <= get(".tool-library section").clientWidth + 1;
      const labeled = field.parentElement.textContent.includes("Length <L> (m)");
      const run = get('[data-lib="try"]');
      field.value = "19";
      run.click();
      await until(() => get(".tool-library footer .bad"));
      field.value = "18";
      run.click();
      await until(() => get("#tlResult") && !get("#tlResult").hidden);
      const result = get("#tlResult").textContent.trim();
      doc.querySelector('[data-lib="close"]').click();
      return [source.length > 0, !!doc.querySelector("dialog.tool-library"), keys, values, labeled, fits, result];
    })()`);
    assert.deepEqual(library, [true, false, ["L", "R"], { L: 12, R: 3 }, true, true, "6.0"]);
    assert.equal(prompts, 17);
    const updated = await tools.settings();
    assert.equal(updated.history.length, view.history.length + 1);
    console.log("PASS inferred input form, narrow layout, JSON round trip, slider, step validation and Python run");
    const author = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const get = s => lib.document.querySelector(s);
      const click = key => get('[data-lib="' + key + '"]').click();
      const wait = async predicate => {
        for (let i = 0; i < 500; i++) {
          if (predicate() && !get(".tool-library section")?.inert) return;
          await new Promise(done => setTimeout(done, 25));
        }
        throw Error("Author timeout " + predicate + " " + get(".tool-library footer")?.textContent);
      };
      const count = async () => (await lib.easyreadDesktop.studyTools({action:"get"})).tools.length;
      lib.PR.toolLibrary.open();
      await wait(() => get('[data-lib="author"]'));
      click("author");
      get("#tlDraftLanguage").value = "javascript";
      get("#tlRequest").value = "triple cancel-this";
      click("generate");
      click("stop");
      await wait(() => get("#tlRequest"));
      get("#tlRequest").value = "triple";
      click("generate");
      await wait(() => get("#tlAuthor"));
      const before = await count();
      click("checkDraft");
      await wait(() => get('[data-lib="repairDraft"]'));
      click("repairDraft");
      await wait(() => get("#tlSource").value.includes("* 3"));
      const expected = get("#tlExamples label:last-child textarea").value;
      click("checkDraft");
      await wait(() => get('[data-lib="saveDraft"]'));
      const preview = get("#tlReview [data-field]").value;
      const pending = await count();
      click("saveDraft");
      await wait(() => get("#tlInputs"));
      const after = await count();
      const manual = get("#tlLive").parentElement.hidden;
      click("close");
      return [before, pending, after, expected, preview, manual];
    })()`);
    assert.deepEqual(author, [2, 2, 3, "12", "4", true]);
    assert.equal(prompts, 19);
    const created = await tools.settings();
    assert.equal(created.history.length, updated.history.length + 2);
    console.log("PASS cancel, generate, mismatch, repair with fixed cases, preview and save without rerunning");
    win.setContentSize(900, 720);
    await win.loadURL(shellUrl(url, "/study/demo0study01"));
    const draft = await win.webContents.executeJavaScript(`(async () => {
      const until = async predicate => {
        for (let i = 0; i < 500; i++) {
          if (predicate()) return;
          await new Promise(done => setTimeout(done, 20));
        }
        throw Error("Workbook tool library timed out at " + predicate);
      };
      const workbook = () => document.querySelector('#panes iframe[src*="/study/"]')?.contentWindow;
      await until(() => workbook()?.PR?.study?.data);
      const { document: doc, PR } = workbook(), get = s => doc.querySelector(s);
      PR.study.go({ mode: "find" });
      await until(() => get("[data-tool-library]"));
      get("[data-tool-library]").click();
      await until(() => get(".tl-row"));
      get('[data-lib="close"]').click();
      PR.study.go({ mode: "learn", problem: "p012-02" });
      await until(() => get("#stLesson [data-st-more]"));
      get("#stLesson [data-st-more]").click();
      get('[data-more="tools"]').click();
      await until(() => get(".tl-row"));
      const row = get(".tl-row"), id = row.dataset.id;
      row.click();
      await until(() => get('[data-lib="use"]'));
      get('[data-lib="use"]').click();
      await until(() => get("#stRedo"));
      const prefilled = get("#stRedo").value.includes(id);
      get('[data-more="close"]').click();
      get("#stLesson [data-st-more]").click();
      await until(() => get('[data-more="tools"]'));
      get('[data-more="tools"]').click();
      await until(() => get('[data-lib="plan"]') && !get(".tool-library > section").inert);
      get('[data-lib="plan"]').click();
      const blank = get("#tlGoal").value === "";
      get('[data-lib="planProblem"]').click();
      const copied = get("#tlGoal").value === PR.study.problem("p012-02").text;
      if (!await PR.flushProgress()) throw Error("Workbook progress was not saved");
      return [prefilled, !PR.study.jobFor("lesson", "p012-02"), blank, copied];
    })()`);
    assert.deepEqual(draft, [true, true, true, true]);
    assert.equal(prompts, 19);
    console.log("PASS tool details, finder, and lesson draft without automatic execution");
    await tools.settings({ action: "set", policy: { mode: "off", approval: "always", python: false, javascript: false } });
    await win.loadURL(url + "/study/demo0study01");
    const played = await win.webContents.executeJavaScript(`(async () => {
      const until = async test => {
        for (let i = 0; i < 300; i++) {
          if (test()) return;
          await new Promise(done => setTimeout(done, 20));
        }
        throw Error("Playback did not load: " + document.body.innerText.slice(0, 300));
      };
      await until(() => window.PR?.study?.data);
      PR.study.go({ mode: "learn", problem: "p012-02", scene: "data" });
      await until(() => document.querySelector(".st-board [data-result-id] polyline"));
      if (!await PR.flushProgress()) throw Error("Playback progress was not saved");
      const first = document.querySelector(".st-board [data-result-id] td");
      const table = [first.textContent, first.childElementCount, document.querySelectorAll(".st-board [data-result-id]").length];
      PR.study.go({ mode: "learn", problem: "p012-02", scene: "loop" });
      await until(() => document.querySelector(".st-board .bd-drawn svg"));
      const loop = document.querySelector(".st-board .bd-drawn"), svg = loop.querySelector("svg");
      return [...table, svg.getAttribute("role"), loop.querySelector("figcaption").textContent,
        [...svg.querySelectorAll("text")].some(el => el.textContent === "b: 8 V"), svg.getBoundingClientRect().width > 200];
    })()`);
    assert.deepEqual(played, ["<b>raw</b>", 0, 2, "img", "회로도: 직류", true, true]);
    assert.equal((await tools.settings()).history.length, created.history.length);
    assert.equal(prompts, 19);
    console.log("PASS saved table and chart playback with execution disabled");
    await tools.settings({ action: "set", policy: { mode: "workspace", approval: "auto", javascript: true, python: false } });
    const saved = await tools.settings({ action: "verifyAndSave", language: "javascript", name: "Plot",
      source: "const x = inputData; console.log(JSON.stringify(x < 0 ? [[0,0,0],[1,2,3]] : [[0,0],[1,x],[2,4*x]]));",
      cases: [{ input: 2, expected: [[0,0],[1,2],[2,8]] }] });
    assert.ok(saved.ok, saved.text);
    const baseline = (await tools.settings()).history.length;
    win.setContentSize(370, 720);
    await win.loadURL(shellUrl(url));
    const chart = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const get = s => lib.document.querySelector(s);
      const wait = async predicate => {
        for (let i = 0; i < 400; i++) {
          if (predicate()) return;
          await new Promise(done => setTimeout(done, 25));
        }
        throw Error("Chart timeout " + predicate + " " + get(".tool-library footer")?.textContent);
      };
      await wait(() => lib.PR?.toolLibrary);
      lib.PR.toolLibrary.open(${JSON.stringify(JSON.parse(saved.text).id)});
      await wait(() => get("#tlLive") && !get(".tool-library > section").inert);
      const field = get("#tlInputs [data-field]");
      const edit = value => {
        field.value = value;
        field.dispatchEvent(new lib.Event("input", { bubbles: true }));
      };
      edit(1);
      get('[data-lib="try"]').click();
      await wait(() => get("#tlPreview polyline"));
      await wait(() => get("#tlPreview svg").viewBox.baseVal.width < 370);
      const fits = () => {
        const area = get(".tool-library > section");
        return area.clientWidth > 0 && area.scrollWidth <= area.clientWidth + 1;
      };
      const narrow = fits();
      const view = key => get('[data-view="' + key + '"]').click();
      view("scatter");
      const dots = get("#tlPreview svg").querySelectorAll(".br-dot").length;
      view("bar");
      const bars = get("#tlPreview svg").querySelectorAll(".br-bar").length;
      view("table");
      const last = () => get("#tlPreview tbody tr:last-child td:last-child")?.textContent;
      const original = last();
      view("raw");
      const raw = get("#tlResult").textContent.trim();
      view("table");
      if (get("#tlLive").parentElement.hidden) throw Error("Missing live switch");
      get("#tlLive").click();
      edit(2); edit(3); edit(4);
      await wait(() => last() === "16");
      edit(-1);
      await wait(() => get('[data-view="space"]'));
      view("space");
      await wait(() => get("#tlPreview .plot-stage canvas"));
      const spaceFits = fits();
      view("table");
      const disposed = !get("#tlPreview .plot-root");
      edit(42);
      get('[data-lib="close"]').click();
      const closed = !get("dialog.tool-library");

      // Resolve a slow run only after a newer edit has already settled.
      const host = lib.document.createElement("div");
      host.hidden = true;
      const requests = [];
      let input = 0;
      const slow = lib.PR.toolPreview.live({ host, read: () => ++input, say() {}, running() {},
        execute: () => new Promise(done => requests.push(done)) });
      slow.changed(true);
      await wait(() => requests.length === 1);
      slow.changed(true);
      await new Promise(done => setTimeout(done, 450));
      const serial = requests.length === 1;
      requests[0]("1");
      await wait(() => requests.length === 2);
      const stale = host.hidden;
      requests[1]("2");
      await wait(() => !host.hidden && host.textContent === "2");
      slow.destroy();
      return [narrow, dots, bars, original, raw, spaceFits, disposed, closed, serial, stale];
    })()`);
    assert.deepEqual(chart, [true, 3, 3, "4", "[[0,0],[1,1],[2,4]]", true, true, true, true, true]);
    assert.equal((await tools.settings()).history.length, baseline + 3);
    console.log("PASS narrow line, scatter, bar, table, raw, live coalescing, lazy 3D and close");
    await tools.settings({ action: "set", policy: { mode: "workspace", approval: "auto", javascript: true, python: true } });
    const circuit = await tools.settings({ action: "verifyAndSave", language: "python", name: "Circuit",
      source: fs.readFileSync(path.join(__dirname, "../fixtures/circuit_tool.py"), "utf8"),
      cases: [{ input: { circuit: "V1 a 0 9; R1 a 0 3k", frequency: 0 }, expected: { "V(a)": 9, "I(V1)": 0.003, "I(R1)": 0.003 } }] });
    assert.ok(circuit.ok, circuit.text);
    const drawn = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const get = s => lib.document.querySelector(s);
      const wait = async predicate => {
        for (let i = 0; i < 400; i++) {
          if (predicate()) return;
          await new Promise(done => setTimeout(done, 25));
        }
        throw Error("Picture timeout " + predicate + " " + get(".tool-library footer")?.textContent + get("#tlResult")?.textContent);
      };
      const run = async (circuit, done) => {
        get('#tlInputs [data-field="circuit"]').value = circuit;
        get('#tlInputs [data-field="frequency"]').value = "0";
        get('[data-lib="try"]').click();
        await wait(done);
      };
      lib.PR.toolLibrary.open(${JSON.stringify(JSON.parse(circuit.text).id)});
      await wait(() => get('#tlInputs [data-field="circuit"]') && !get(".tool-library > section").inert);
      await run("V1 a 0 12; L1 a b 1m; R1 b c 2k; R2 c 0 4k", () => get("#tlPreview .bd-drawn svg"));
      const svg = get("#tlPreview .bd-drawn svg"), area = get(".tool-library > section");
      const words = [...svg.querySelectorAll("text")].map(el => el.textContent);
      const look = [words.includes("c: 8 V"), svg.getBoundingClientRect().width > 100, area.scrollWidth <= area.clientWidth + 1,
        lib.getComputedStyle(svg.querySelector("text")).fill !== "rgb(0, 0, 0)", !!get("#tlPreview .tl-picture .hint")];
      const views = [...lib.document.querySelectorAll("#tlPreview [data-view]")].map(el => el.dataset.view);
      get('[data-view="table"]').click();
      const row = get("#tlPreview tbody tr").textContent;
      await run("R1 a 0 5", () => get("#tlPreview tbody tr")?.textContent.startsWith("error전원"));
      const cleared = !get("#tlPreview .bd-drawn");
      get('[data-lib="close"]').click();
      return [look, views, row, cleared];
    })()`);
    assert.deepEqual(drawn, [[true, true, true, true, false], ["picture", "bar", "table", "raw"], "V(a)12", true]);
    await tools.settings({ action: "remove", id: JSON.parse(circuit.text).id });
    console.log("PASS circuit tool draws in the library on a narrow window and explains a circuit it cannot solve");
    await tools.settings({ action: "set", policy: { mode: "workspace", approval: "auto", javascript: true, python: true } });
    // The IME search above selected v2. Use that same annotated revision.
    const first = view.tools.find(tool => tool.language === "python" && tool.revision === 2);
    const flow = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const get = s => lib.document.querySelector(s);
      const click = key => get('[data-lib="' + key + '"]').click();
      const wait = async predicate => {
        for (let i = 0; i < 600; i++) {
          if (predicate() && !get(".tool-library > section")?.inert) return;
          await new Promise(done => setTimeout(done, 30));
        }
        throw Error("Flow timeout " + predicate + " " + get(".tool-library footer")?.textContent);
      };
      const change = (node, value) => {
        node.value = value;
        for (const type of ["input", "change"]) node.dispatchEvent(new lib.Event(type, { bubbles: true }));
      };
      lib.PR.toolLibrary.open();
      await wait(() => get('[data-lib="flows"]'));
      click("flows");
      await wait(() => get("#tlFlows"));
      click("flowNew");
      change(get("#tlFlowName"), "Ratio → Plot");
      click("flowAdd");
      click("flowDrop");
      const [a,b] = get("#tlSteps").querySelectorAll("select");
      change(a, ${JSON.stringify(JSON.parse(saved.text).id)});
      change(b, ${JSON.stringify(first.id)});
      click("flowDown");
      if (!get("#tlSteps .tl-mapping")?.textContent.includes("m/s")) throw Error("Missing link unit");
      const [input, expected] = get("#tlExamples").querySelectorAll("textarea");
      change(input, JSON.stringify({ L: 6, R: 2 }));
      change(expected, "[[0,0],[1,3],[2,12]]");
      click("flowSave");
      await wait(() => get("#tlFlowRun"));
      click("flows");
      await wait(() => get('[data-lib="flowDetail"]'));
      click("flowDetail");
      await wait(() => get("#tlFlowRun"));
      change(get('[data-field="L"]'), 12);
      change(get('[data-field="R"]'), 3);
      click("flowTry");
      await wait(() => get("#tlPreview polyline"));
      const area = get(".tool-library > section");
      const fits = area.scrollWidth <= area.clientWidth + 1;
      change(get("#tlOutputStep"), "0");
      const ratio = get("#tlResult").textContent.trim();
      change(get("#tlOutputStep"), "1");
      const plot = !!get("#tlPreview polyline");
      change(get('[data-field="L"]'), 14);
      const cleared = get("#tlPreview").hidden;
      click("close");
      return [fits, ratio, plot, cleared, !get("dialog.tool-library")];
    })()`);
    assert.deepEqual(flow, [true, "4.0", true, true, true]);
    assert.equal((await tools.settings()).history.length, baseline + 10);
    console.log("PASS Python to JS flow, reorder, verification, reopen, intermediate result and chart");
    const planned = await win.webContents.executeJavaScript(`(async () => {
      const lib = document.querySelector("#panes iframe").contentWindow;
      const get = s => lib.document.querySelector(s);
      const click = key => get('[data-lib="' + key + '"]').click();
      const wait = async predicate => {
        for (let i = 0; i < 500; i++) {
          if (predicate() && !get(".tool-library > section")?.inert) return;
          await new Promise(done => setTimeout(done, 25));
        }
        throw Error("Plan timeout " + predicate + " " + get(".tool-library footer")?.textContent);
      };
      const history = async () => (await lib.easyreadDesktop.studyTools({ action: "get" })).history.length;
      lib.PR.toolLibrary.open();
      await wait(() => get('[data-lib="plan"]'));
      const before = await history();
      click("plan");
      get("#tlGoal").value = "triple";
      click("planFind");
      await wait(() => get(".tl-candidates input:checked"));
      click("planGenerate");
      await wait(() => get("#tlPlanReview"));
      const noRun = before === await history();
      click("planVerify");
      await wait(() => get("#tlShareCases"));
      if (get("#tlShareCases").checked) throw Error("Example sharing should be off");
      click("planRepair");
      await wait(() => get('[data-lib="planCreate"]'));
      click("planCreate");
      await wait(() => get("#tlRequest"));
      const seed = get("#tlRequest").value;
      click("generate");
      await wait(() => get("#tlAuthor"));
      click("checkDraft");
      await wait(() => get('[data-lib="saveDraft"]'));
      click("saveDraft");
      await wait(() => get("#tlPlanReview"));
      const expected = get("#tlExamples label:last-child textarea").value;
      const mapping = get("#tlPlanReview .tl-mapping");
      if (!mapping?.textContent.includes("amount") || !get('[data-lib="planVerify"]').disabled)
        throw Error("An input wrapper must be reviewed before verification");
      get("#tlPlanReview .tl-link input").click();
      const area = get(".tool-library > section");
      const fits = area.scrollWidth <= area.clientWidth + 1;
      click("planVerify");
      await wait(() => get("#tlFlowRun"));
      const manual = get("#tlPreview").hidden && await history() === before + 4;
      get("#tlFlowInputs [data-field]").value = "4";
      click("flowTry");
      await wait(() => !get("#tlResult").hidden);
      const final = get("#tlResult").textContent.trim();
      click("close");
      return [noRun, seed, expected, fits, manual, final];
    })()`);
    assert.deepEqual(planned, [true, "increment after triple", "7", true, true, "13"]);
    console.log("PASS local selection, AI plan, mismatch, replan, new tool, reviewed mapping and manual run");
    proc.stdin.end("done\n");
    assert.equal(await finished, 0);
    const js = (source, timeoutMs = 5000) => runWorkspace({ language: "javascript", source,
      signal: new AbortController().signal, timeoutMs });
    assert.equal(await js("console.log(typeof process,typeof require)"), "undefined undefined");
    for (const uri of ["https://example.invalid/", "file:///", "/secret", url]) {
      await assert.rejects(js("await fetch(" + JSON.stringify(uri) + ")"), /fetch/i);
    }
    await assert.rejects(js("while(true){}", 1000), /timed out/);
    console.log("PASS isolation and timeout");
  } finally {
    clearTimeout(timer);
    room?.stop();
    tools.stop();
    win.destroy();
    if (proc.exitCode === null && !proc.killed) proc.kill();
  }
}
app.whenReady().then(main).then(() => app.exit(0), e => { console.error(e); app.exit(1); });
