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
const { createSkillStore } = require("../electron/study-tools/skill-store.cjs");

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

// A real saved lesson, including the consent dialog and the reader's token.
// Only the native destination picker is replaced. Never write outside the temporary library.
async function savedLesson(book) {
  const frame = document.createElement("iframe");
  frame.width = "760";
  frame.height = "850";
  frame.src = "/study/" + encodeURIComponent(book);
  document.body.append(frame);
  const until = async (check, description) => {
    for (let i = 0; i < 200; i++) {
      if (check()) return;
      await new Promise(done => setTimeout(done, 60));
    }
    throw new Error("Timed out: " + description + " " + frame.contentDocument.body.innerText.slice(-350));
  };
  const find = selector => frame.contentDocument.querySelector(selector);
  await until(() => frame.contentWindow.PR?.study?.data, "book");
  frame.contentWindow.PR.study.go({ mode: "learn", problem: "p012-02", scene: "field" });
  await until(() => find(".st-share"), "copy permission");
  const shared = () => find(".st-share").getAttribute("aria-checked");
  if (shared() !== "false") throw new Error("The saved experiment was already shared");
  find(".st-share").click();
  await until(() => find("dialog[open] [data-cf=ok]"), "consent");
  find("dialog[open] [data-cf=ok]").click();
  await until(() => shared() === "true", "allow copying");
  find(".st-share").click();
  await until(() => shared() === "false", "withdraw copying");
  // The actual reader bridge owns consent. A model tool request cannot enable it.
  const library = frame.contentWindow.PR.toolLibrary;
  const ready = () => find("#tlLearning") && !find("dialog.tool-library section").inert;
  for (const [step, expected] of [false, true, false].entries()) {
    library.open();
    await until(ready, "tool library");
    const box = find("#tlLearning");
    if (box.checked !== expected) throw new Error("Wrong persisted learning preference");
    if (step === 2) {
      find('dialog.tool-library [data-lib="close"]').click();
      break;
    }
    box.click();
    await until(() => ready() && box.checked !== expected, "change learning preference");
    find('dialog.tool-library [data-lib="close"]').click();
  }
  const save = find(".br-head .ba-film");
  if (!save) throw new Error("Missing save action");
  save.click();
  await until(() => find(".ba-progress")?.value >= 1, "video");
  find(".ba-video-row button").click();
  await until(() => !save.hasAttribute("aria-disabled"), "save");
  if (find(".ba-error")) throw new Error(find(".ba-error").textContent);
  library.open();
  await until(ready, "reopen library");
  find('[data-lib="skills"]').click();
  const idle = () => !find("dialog.tool-library section").inert;
  await until(() => find("#tlSkillEnabled") && idle(), "skill list");
  const box = find("#tlSkillEnabled");
  if (!box.checked || frame.contentDocument.querySelectorAll('[data-lib="skillDetail"]').length !== 2)
    throw new Error("Expected the 3D and video skills");
  box.click();
  await until(() => idle() && !box.checked, "withdraw skill consent");
  find('[data-lib="skillDetail"]').click();
  await until(() => idle() && find("#tlSkillDisabled"), "inspect retained skill");
  find('[data-lib="skillExport"]').click();
  await until(idle, "export retained skill");
  frame.remove();
}

async function exercise() {
  await createStore(path.join(tmp, "study-tools")).setPolicy(policy);
  const skills = createSkillStore(path.join(tmp, "study-skills"));
  assert.equal((await skills.snapshot()).enabled, false);
  await skills.setEnabled(true);
  const shell = new BrowserWindow({ show: false, webPreferences: {
    sandbox: true, contextIsolation: true, nodeIntegration: false,
    preload: path.resolve(__dirname, "../electron/preload.cjs"),
  } });
  const filePath = path.join(tmp, "lesson.webm");
  const studyTools = registerStudyTools({
    dialog: { showSaveDialog: async (_, options) => ({
      filePath: options.defaultPath.endsWith(".md") ? path.join(tmp, "SKILL.md") : filePath, canceled: false }) },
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
    assert.equal(await experiment.webContents.executeJavaScript(
      "!!document.querySelector('[data-tex] .katex-mathml math mfrac') && document.fonts.check('16px KaTeX_Main')"), true);
    const replay = await experiment.webContents.executeJavaScript(`(() => {
      const rpm = document.getElementById("rpm"), start = rpm.textContent;
      const frequency = document.getElementById("frequency");
      frequency.value = "30";
      frequency.dispatchEvent(new Event("input", { bubbles: true }));
      return [start, rpm.textContent, THREE.REVISION, document.getElementById("noview").hidden];
    })()`);
    assert.deepEqual(replay, ["1800 rpm", "900 rpm", "188", true]);
    experiment.destroy();
    await shell.webContents.executeJavaScript(`(${savedLesson})(${JSON.stringify(process.env.SMOKE_BOOK)})`);
    const video = await fs.readFile(filePath);
    assert.equal(video.readUInt32BE(), 0x1a45dfa3);
    assert.ok(video.length > 1000);
    const state = await skills.snapshot();
    assert.equal(state.enabled, false);
    assert.deepEqual(state.skills.map(s => s.kind), ["3d", "video"]);
    const exported = await fs.readFile(path.join(tmp, "SKILL.md"), "utf8");
    assert.ok((await Promise.all(state.skills.map(s => skills.markdown(s.id)))).includes(exported));
    const lookup = await studyTools.execute({ kind: "skill", action: "search", paper: "demo", session: "new" },
      new AbortController().signal);
    assert.deepEqual(JSON.parse(lookup.text), { enabled: false, skills: [] });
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
