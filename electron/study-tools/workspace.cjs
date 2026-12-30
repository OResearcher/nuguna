"use strict";
// The only resources visible to a program are the in-memory launcher and
// these bundled files. No file: URL, app origin, preload or Node bridge.
const fs = require("node:fs/promises");
const path = require("node:path");
const { openIsolated } = require("./isolation.cjs");

const assets = new Map([
  ["pyodide.js", "text/javascript"], ["pyodide.asm.js", "text/javascript"],
  ["pyodide.asm.wasm", "application/wasm"], ["python_stdlib.zip", "application/zip"],
  ["pyodide-lock.json", "application/json"]
]);

const reasons = { cancelled: "Program cancelled", closed: "Program cancelled", late: "Program timed out",
  gone: "Program renderer stopped" };

function programSite(origin) {
  return {
    allows: details => details.url.startsWith(origin),
    async respond(request) {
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
    }
  };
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

async function runWorkspace({ language, source, input, signal, timeoutMs }, open = openIsolated) {
  const room = await open({ kind: "program", window: { skipTaskbar: true, focusable: false }, signal, timeoutMs, reasons });
  try {
    room.serve(programSite(room.origin));
    await room.race(room.win.loadURL(room.origin));
    // Preserve JSON keys such as "__proto__" as data across the renderer boundary.
    const json = JSON.stringify({ language, source, input });
    const result = await room.race(room.wc.executeJavaScript("(" + launch.toString() + ")(JSON.parse(" + JSON.stringify(json) + "))"));
    if (!result.ok) throw new Error(result.text);
    return result.text;
  } finally {
    await room.close();
  }
}
module.exports = { runWorkspace };
