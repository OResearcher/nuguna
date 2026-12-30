"use strict";
// Desktop counterpart of smoke_study_workspace.py. Run through that script.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const { setTimeout: delay } = require("node:timers/promises");
const { app, BrowserWindow, ipcMain } = require("electron");
const { start } = require("../electron/board-room.cjs");
const { registerStudyTools } = require("../electron/study-tools/index.cjs");
const { createStore } = require("../electron/study-tools/store.cjs");

const { SMOKE_BASE: base, EASYREAD_HOME: tmp } = process.env;
const roomKey = process.env.NUGUNA_ROOM_KEY;
delete process.env.NUGUNA_ROOM_KEY;
assert(roomKey && tmp && new URL(base).hostname === "127.0.0.1");
app.setPath("userData", tmp);
const policy = { mode: "workspace", approval: "auto", javascript: true, python: false };

// Exercise the same-origin bridge, focus and click handling used by the reader.
async function mountCard(artifact) {
  const frame = document.querySelector("iframe").contentWindow;
  const doc = frame.document;
  await new Promise((resolve, reject) => {
    const bridge = doc.createElement("script");
    bridge.onload = resolve;
    bridge.onerror = () => reject(new Error("Cannot load desktop bridge"));
    bridge.src = "/web/js/common/desktop-bridge.js";
    doc.head.append(bridge);
  });
  const host = doc.getElementById("room");
  const model = frame.StudyBoard.parse("title Test\n=== field Speed\nresult " + artifact.id, { [artifact.id]: artifact });
  frame.StudyBoard.mount(host, model.steps[0], { open: 1 });
  await host.querySelector("img").decode();
  const button = host.querySelector(".ba-open");
  button.focus();
  if (doc.activeElement !== button || host.scrollWidth > host.clientWidth) throw new Error("Focus or layout failed");
  window.openExperiment = async () => {
    button.click();
    if (!button.hasAttribute("aria-busy")) throw new Error("No busy state");
    await new Promise(resolve => {
      const watcher = new MutationObserver(() => {
        if (!button.hasAttribute("aria-busy")) { watcher.disconnect(); resolve(); }
      });
      watcher.observe(button, { attributes: true });
    });
    return host.querySelector(".ba-error")?.textContent || "";
  };
}

async function exercise() {
  await createStore(path.join(tmp, "study-tools")).setPolicy(policy);
  const shell = new BrowserWindow({ show: false, webPreferences: {
    sandbox: true, contextIsolation: true, nodeIntegration: false,
    preload: path.resolve(__dirname, "../electron/preload.cjs"),
  } });
  const studyTools = registerStudyTools({
    app, ipcMain, getWindow: () => shell,
    trustedWindow(event) {
      assert.equal(event.senderFrame, shell.webContents.mainFrame);
      assert.equal(new URL(event.senderFrame.url).origin, base);
    },
  });
  await shell.loadURL(base + "/web/tabs.html");
  const room = start({ BrowserWindow, base: () => base, roomKey, studyTools, log: console.error });
  try {
    // Electron on Windows may have no stdin. Python publishes this file by rename.
    const file = path.join(tmp, "result.json");
    while (true) {
      try { await fs.access(file); break; }
      catch (error) {
        if (error.code !== "ENOENT") throw error;
        await delay(150);
      }
    }
    const artifact = JSON.parse(await fs.readFile(file, "utf8"));
    const before = new Set(BrowserWindow.getAllWindows());
    await shell.webContents.executeJavaScript(`(${mountCard})(${JSON.stringify(artifact)})`);
    assert.deepEqual(new Set(BrowserWindow.getAllWindows()), before);
    const open = () => shell.webContents.executeJavaScript("window.openExperiment()");
    assert.equal(await open(), "");
    const experiment = BrowserWindow.getAllWindows().find(w => !before.has(w));
    assert(experiment, "No experiment window");
    assert.equal(await experiment.webContents.executeJavaScript(
      "typeof window.easyreadDesktop === 'undefined' && typeof require === 'undefined'"), true);
    const replay = await experiment.webContents.executeJavaScript(`(() => {
      const rpm = document.getElementById("rpm"), start = rpm.textContent;
      const frequency = document.getElementById("frequency");
      frequency.value = "30";
      frequency.dispatchEvent(new Event("input", { bubbles: true }));
      return [start, rpm.textContent, THREE.REVISION, document.getElementById("noview").hidden];
    })()`);
    assert.deepEqual(replay, ["1800 rpm", "900 rpm", "188", true]);
    experiment.destroy();
    await studyTools.settings({ action: "set", policy: { ...policy, mode: "off" } });
    assert.match(await open(), /JavaScript/, "Disabled policy must block replay");
  } finally {
    room.stop();
    studyTools.stop();
  }
}

app.whenReady().then(exercise).then(() => app.exit(0), error => {
  console.error(error);
  app.exit(1);
});
