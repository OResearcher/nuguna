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
    assert.equal(prompts, 13);
    assert.equal(view.history.length, 11);
    assert.equal(view.history.filter(r => r.status === "verified").length, 4);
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
    assert.equal(prompts, 14);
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
      click("close");
      return [before, pending, after, expected, preview];
    })()`);
    assert.deepEqual(author, [2, 2, 3, "12", "4"]);
    assert.equal(prompts, 16);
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
      return [get("#stRedo").value.includes(id), !PR.study.jobFor("lesson", "p012-02")];
    })()`);
    assert.deepEqual(draft, [true, true]);
    assert.equal(prompts, 16);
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
      const first = document.querySelector(".st-board [data-result-id] td");
      return [first.textContent, first.childElementCount, document.querySelectorAll(".st-board [data-result-id]").length];
    })()`);
    assert.deepEqual(played, ["<b>raw</b>", 0, 2]);
    assert.equal((await tools.settings()).history.length, created.history.length);
    assert.equal(prompts, 16);
    console.log("PASS saved table and chart playback with execution disabled");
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
