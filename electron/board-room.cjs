"use strict";
/* 그려 보는 방: 문제집 해설（보드）을 쓰는 AI 에게 실제로 그려진 모습을 돌려준다.
   서버의 GET /api/board-room/next 를 길게 물어 일을 가져오고, 화면에 안 보이는 창 하나에서 그려 POST …/done 으로 결과를 준다.
   쪽은 web/board-room.html 과 js/study/board-room.js 다. 서버와 약속은 easyread/study/board/room.py 에 있다. */
const http = require("http");

const IDLE = 120000;  // 이만큼 일이 없으면 창을 닫는다
const LIMIT = 80000;  // 일 하나의 시간
const TALL = 1500;  // 사진 한 장의 높이. 더 길면 나눈다: 한 장으로 보내면 글자가 작아져 읽지 못한다
const FULL = 4500;

function request(base, method, path, token, body, signal, roomKey) {
  return new Promise((resolve, reject) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request(new URL(path, base), { method, signal, headers: { "X-Nuguna-Room": roomKey, ...(token ? { "X-Token": token } : {}), ...(data ? { "Content-Type": "application/json", "Content-Length": data.length } : {}) } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error("Board room HTTP " + res.statusCode)); return; }
      const parts = [];
      res.on("data", (d) => parts.push(d));
      res.on("end", () => { try { resolve(JSON.parse(Buffer.concat(parts).toString("utf8"))); } catch (e) { reject(e); } });
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(data);
  });
}

/* base() 는 지금 서버 주소（아직 없으면 ""）. 돌려주는 stop() 은 창과 기다림을 모두 끝낸다 */
function start({ BrowserWindow, base, roomKey, studyTools, log = () => {} }) {
  let win = null, loaded = "", closing = null, stopped = false, ask = null;
  const call = (url, method, path, token, data, signal) => request(url, method, path, token, data, signal, roomKey);

  async function program(url, { work, token }) {
    const monitor = new AbortController();
    const pending = async (watch = false) => {
      const path = "/api/board-room/pending?id=" + encodeURIComponent(work.id) + (watch ? "&watch=1" : "");
      const state = await call(url, "GET", path, "", null, monitor.signal);
      return state.pending === true && !stopped && base() === url;
    };
    const watch = async () => {
      try { while (await pending(true)) { /* long poll */ } }
      finally { monitor.abort(); }
    };
    try {
      if (!await pending()) return;
      watch().catch(() => monitor.abort());
      const result = await studyTools.execute(work, monitor.signal, pending);
      if (!monitor.signal.aborted) await call(url, "POST", "/api/board-room/done", token, { id: work.id, result });
    } finally { monitor.abort(); }
  }

  const shut = () => { clearTimeout(closing); if (win && !win.isDestroyed()) win.destroy(); win = null; loaded = ""; };
  async function room(url) {
    if (win && !win.isDestroyed() && loaded === url) return win;
    shut();
    win = new BrowserWindow({ show: false, width: 860, height: 900, useContentSize: true, skipTaskbar: true, focusable: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, partition: "board-room" } });
    win.setMenu(null);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.on("render-process-gone", shut);
    await win.loadURL(new URL("/board-room", url).href);
    loaded = url;
    return win;
  }
  const js = (w, code) => w.webContents.executeJavaScript(code, true);
  const lit = (value) => JSON.stringify(value).replace(/\u2028|\u2029/g, " ");

  async function picture(w, work, shot) {
    const width = shot.width || 860;
    w.setContentSize(width, 900);
    const got = await js(w, `BoardRoom.show(${lit(work)}, ${lit(shot)})`);
    if (!got) throw new Error("no such step");
    const height = Math.min(FULL, Math.max(160, got.height));
    w.setContentSize(width, height);
    await js(w, "BoardRoom.settle()");
    let img = await w.webContents.capturePage();
    if (img.getSize().width !== width) img = img.resize({ width, quality: "best" });
    const size = img.getSize(), n = Math.ceil(size.height / TALL), cut = Math.ceil(size.height / n), images = [];
    for (let i = 0; i < n; i++) images.push(img.crop({ x: 0, y: i * cut, width: size.width, height: Math.min(cut, size.height - i * cut) }).toJPEG(90).toString("base64"));
    return { ...got, images };
  }
  async function run(url, work) {
    const w = await room(url);
    if (work.kind === "check") return js(w, `BoardRoom.check(${lit(work)})`);
    const shots = [];
    for (const shot of work.shots || []) shots.push(await picture(w, work, shot));
    return { shots };
  }

  (async () => {
    while (!stopped) {
      const url = base();
      let next = null;
      try {
        if (!url) throw new Error("no server yet");
        ask = new AbortController();
        next = await call(url, "GET", "/api/board-room/next?wait=25", "", null, ask.signal);
      } catch (e) { if (!stopped) await new Promise((ok) => setTimeout(ok, 1500)); continue; }
      if (!next.work || stopped) continue;
      // Never send program source to the preview renderer or stall rendering for approval.
      if (next.work.kind === "program") {
        program(url, next).catch(e => { if (e.name !== "AbortError") log("program queue: " + e.message); });
        continue;
      }
      clearTimeout(closing);
      let timer, done;
      try {
        const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("the preview took too long")), LIMIT); });
        done = { id: next.work.id, result: await Promise.race([run(url, next.work), late]) };
      } catch (e) { log("board room: " + e.message); done = { id: next.work.id, error: e.message || "failed" }; shut(); }
      clearTimeout(timer);
      try { await call(url, "POST", "/api/board-room/done", next.token, done); } catch (e) { log("board room: " + e.message); }
      closing = setTimeout(shut, IDLE);
    }
  })();
  return { shut, stop() { stopped = true; if (ask) ask.abort(); shut(); } };
}
module.exports = { start };
