"use strict";
// The only resources visible to a program are the in-memory launcher and
// these bundled files. No file: URL, app origin, preload or Node bridge.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const assets = new Map([
  ["pyodide.js", "text/javascript"], ["pyodide.asm.js", "text/javascript"],
  ["pyodide.asm.wasm", "application/wasm"], ["python_stdlib.zip", "application/zip"],
  ["pyodide-lock.json", "application/json"]
]);

function configure(ses, origin) {
  ses.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on("will-download", e => e.preventDefault());
  ses.enableNetworkEmulation({ offline: true });
  ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !details.url.startsWith(origin) }));
  ses.protocol.handle("https", async request => {
    if (request.method !== "GET" || !request.url.startsWith(origin)) return Response.error();
    const name = request.url.slice(origin.length);
    const headers = {
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; script-src 'self' 'unsafe-eval'; worker-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff"
    };
    if (!name) return new Response("<!doctype html><title>Nuguna</title>", { headers: { ...headers, "Content-Type": "text/html" } });
    const worker = name === "program.js";
    if (!worker && !assets.has(name)) return Response.error();
    const file = worker ? path.join(__dirname, name) : path.join(path.dirname(require.resolve("pyodide")), name);
    return new Response(await fs.readFile(file), { headers: { ...headers, "Content-Type": assets.get(name) || "text/javascript" } });
  });
}

// Serialized into an empty trusted renderer. Guest code runs only in a
// dedicated worker with its own global scope, including for Python's JS FFI.
function launch(data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/program.js");
    worker.onerror = e => { worker.terminate(); reject(new Error(e.message || "Worker failed")); };
    worker.onmessage = ({ data: result }) => {
      worker.terminate();
      if (typeof result?.text !== "string" || new TextEncoder().encode(result.text).length > 65536) {
        reject(new Error("Invalid or oversized program output"));
      } else resolve({ ok: result.ok === true, text: result.text });
    };
    worker.postMessage(data);
  });
}

async function runWorkspace({ language, source, input, signal, timeoutMs }) {
  const { session, BrowserWindow } = require("electron");
  signal.throwIfAborted();
  const id = randomUUID(), origin = "https://" + id + ".invalid/";
  const ses = session.fromPartition("program-" + id, { cache: false });
  configure(ses, origin);
  const win = new BrowserWindow({ show: false, skipTaskbar: true, focusable: false,
    webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false,
      nodeIntegrationInWorker: false, backgroundThrottling: false, devTools: false } });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.on("will-navigate", e => e.preventDefault());
  let timer, abort;
  try {
    const interrupted = new Promise((_, reject) => {
      abort = () => reject(new Error("Program cancelled"));
      signal.addEventListener("abort", abort, { once: true });
      timer = setTimeout(() => reject(new Error("Program timed out")), timeoutMs);
      wc.once("render-process-gone", () => reject(new Error("Program renderer stopped")));
      win.once("closed", abort);
    });
    const execute = async () => {
      await win.loadURL(origin);
      signal.throwIfAborted();
      // Preserve JSON keys such as "__proto__" as data across the renderer boundary.
      const json = JSON.stringify({ language, source, input });
      return wc.executeJavaScript("(" + launch.toString() + ")(JSON.parse(" + JSON.stringify(json) + "))");
    };
    const result = await Promise.race([execute(), interrupted]);
    if (!result.ok) throw new Error(result.text);
    return result.text;
  } finally {
    signal.removeEventListener("abort", abort);
    clearTimeout(timer);
    if (!win.isDestroyed()) win.destroy();
    ses.protocol.unhandle("https");
    // Keep the network deny rule active while the renderer shuts down.
    await ses.clearStorageData();
  }
}
module.exports = { runWorkspace };
