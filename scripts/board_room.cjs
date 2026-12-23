/* 개발용: 데스크톱 앱 없이 보드를 그려 보는 방만 띄운다.  electron scripts/board_room.cjs http://127.0.0.1:8765 */
const { app, BrowserWindow } = require("electron");
const { start } = require("../electron/board-room.cjs");
const base = process.argv[process.argv.length - 1];
app.on("window-all-closed", () => {});
app.whenReady().then(() => { start({ BrowserWindow, base: () => base, log: console.log }); console.log("board room for " + base); });
