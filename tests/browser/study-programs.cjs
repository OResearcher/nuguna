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
  const timer = setTimeout(() => proc.kill(), 90000);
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
    proc.stdin.end("ready\n");
    const code = await finished;
    assert.equal(code, 0);
    assert.match(output, /PASS MCP/);
    console.log(output.trim());
    const view = await tools.settings();
    assert.equal(prompts, 5);
    assert.equal(view.history.length, 3);
    assert.equal(view.tools.length, 1);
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
