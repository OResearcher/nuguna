"use strict";
// Desktop half of study_eval.py: the app's real preview room and isolated
// experiment windows, with settings in the evaluation's temporary folder.
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { Module } = require("node:module");
const { app, BrowserWindow, ipcMain } = require("electron");

const { STUDY_EVAL_BASE: base, STUDY_EVAL_HOME: home, STUDY_EVAL_MODULES: modules, NUGUNA_ROOM_KEY: roomKey } = process.env;
delete process.env.NUGUNA_ROOM_KEY;
assert(roomKey && home && modules && new URL(base).hostname === "127.0.0.1");
// The bundled libraries may live in another checkout of this repository.
process.env.NODE_PATH = modules;
Module._initPaths();

const { start } = require("../electron/board-room.cjs");
const { registerStudyTools } = require("../electron/study-tools/index.cjs");
const { createStore } = require("../electron/study-tools/store.cjs");

app.setPath("userData", home);
app.on("window-all-closed", () => {}); // The preview room closes idle windows between lessons.

const alive = () => new Promise(resolve => {
  const req = http.get(new URL("/web/board-room.html", base), res => { res.resume(); resolve(true); });
  req.setTimeout(5000, () => req.destroy());
  req.on("error", () => resolve(false));
});

app.whenReady().then(async () => {
  // Nobody is here to approve, so only the offline workspace is open. "full", which
  // could start programs on this computer, is never set.
  const store = createStore(path.join(home, "study-tools"));
  if (process.env.STUDY_EVAL_LEARNING === "1") {
    await store.setLearning(true);
    const { createSkillStore } = require("../electron/study-tools/skill-store.cjs");
    await createSkillStore(path.join(home, "study-skills")).setEnabled(true);
  }
  await store.setPolicy({ mode: "workspace", approval: "auto", python: true, javascript: true });
  const shell = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  const studyTools = registerStudyTools({
    app, ipcMain, getWindow: () => shell,
    trustedWindow() { throw new Error("No reader in an evaluation"); },
  });
  const room = start({ BrowserWindow, base: () => base, roomKey, studyTools, log: console.error });
  // Leave with the server, even if the Python side was killed.
  let missed = 0;
  setInterval(async () => {
    missed = await alive() ? 0 : missed + 1;
    if (missed < 3) return;
    room.stop();
    studyTools.stop();
    app.exit(0);
  }, 5000);
}).catch(error => {
  console.error(error);
  app.exit(1);
});
