"use strict";
// The page an experiment runs in: what it may load, and this app's fixed code
// around it. Project text is only ever served as its own file or read as data.
const { randomUUID } = require("node:crypto");
const { typeset } = require("./artifact-math.cjs");

const shell = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nuguna</title>';
const types = { css: "text/css", js: "text/javascript", json: "application/json", html: "text/html" };

function headers(origin, type) {
  const site = origin.slice(0, -1);
  return {
    "Content-Type": types[type] + "; charset=utf-8",
    // The sandbox gives the page an origin of its own: no storage, dialogs, forms, popups or downloads.
    "Content-Security-Policy": [
      "sandbox allow-scripts", "default-src 'none'", "script-src " + site, "connect-src " + site,
      "style-src " + site + " 'unsafe-inline'", "img-src data: blob:", "media-src data: blob:", "font-src data:",
      "worker-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
    ].join("; "),
    // The policy above has no say over name lookups and WebRTC. This one does.
    "Connection-Allowlist": "(response-origin);redirects=block;webrtc=block",
    "X-DNS-Prefetch-Control": "off",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    // The sandboxed page is a stranger to its own address, so its files need this to load.
    "Access-Control-Allow-Origin": "*"
  };
}

// Every file has an address nobody can guess and is handed out once. A script
// can therefore not run again in a frame, out of reach of protect().
function createSite(origin, { files, actions }, libraries, math) {
  const waiting = new Map();
  const put = (path, body, type) => {
    waiting.set(origin + path, { body, type });
    return origin + path;
  };
  const file = name => put(randomUUID() + "/" + name, files.get(name), name.split(".")[1]);
  const names = [...files.keys()].sort();
  const styles = names.filter(name => name.endsWith(".css")).map(file);
  const scripts = [...names.filter(name => name.endsWith(".js") && name !== "main.js"), "main.js"].map(file);
  if (math) {
    styles.unshift(put(randomUUID() + "/katex.css", math.style, "css"));
    scripts.unshift(put(randomUUID() + "/katex.js", math.script, "js"),
      put(randomUUID() + "/formulas.js", "(" + typeset + ")();", "js"));
  }
  put("", shell, "html");
  put("project.json", JSON.stringify({
    body: files.get("index.html") ?? "",
    styles,
    modules: libraries.map(library => {
      const folder = randomUUID() + "/";
      for (const [name, text] of library.files) put(folder + name, text, "js");
      return origin + folder + library.entry;
    }),
    scripts,
    math: !!math,
    actions
  }), "json");
  return {
    allows: ({ method, url }) => method === "GET" && waiting.has(url),
    respond({ method, url }) {
      const item = method === "GET" && waiting.get(url);
      if (!item) return Response.error();
      waiting.delete(url);
      return new Response(item.body, { headers: headers(origin, item.type) });
    }
  };
}

// Runs in the page before any project code. Frames and workers cannot run
// scripts, so there is no other place to get these back from.
function protect() {
  for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection"]) delete globalThis[name];
  // Install before project scripts. Don't pass dropped or pasted files to a
  // lesson, or let the browser replace the page with a blocked download.
  const stop = event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of ["dragenter", "dragover", "drop", "paste"]) addEventListener(type, stop, true);
  for (const type of ["click", "auxclick"]) addEventListener(type, event => {
    if (event.composedPath().some(node => node instanceof HTMLAnchorElement || node instanceof HTMLAreaElement))
      event.preventDefault();
  }, true);
  globalThis.navigation?.addEventListener("navigate", event => {
    if (event.cancelable) event.preventDefault();
  });
}

/* Runs in a world of its own: it shares the document with the experiment but none
   of its variables. Builds the page, performs the actions and reads what is shown.
   Element methods come from prototypes because names in a page can cover them. */
async function play() {
  const sleep = ms => new Promise(done => setTimeout(done, ms));
  const frame = () => new Promise(done => requestAnimationFrame(done));
  // Two frames put a drawing on screen. The pause lets timers and promises report.
  const settle = () => Promise.race([frame().then(frame).then(() => sleep(150)), sleep(1500)]);
  const { head, body } = document;
  const load = (tag, url, attributes) => new Promise((resolve, reject) => {
    const element = document.createElement(tag);
    element.crossOrigin = "anonymous";
    element.addEventListener("load", resolve, { once: true });
    element.addEventListener("error", () => reject(new Error("Could not load " + url.split("/").pop())), { once: true });
    head.append(Object.assign(element, attributes));
  });

  function act({ type, id, value }) {
    const target = Document.prototype.getElementById.call(document, id);
    if (!target) throw new Error(`There is no element with the id "${id}"`);
    if (Element.prototype.matches.call(target, ":disabled")) throw new Error(`"${id}" is disabled`);
    if (type === "click") {
      if (target instanceof HTMLElement) HTMLElement.prototype.click.call(target);
      else target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true }));
      return;
    }
    const pressed = ["button", "checkbox", "file", "image", "radio", "reset", "submit"];
    if (![HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement].some(kind => target instanceof kind) || pressed.includes(target.type))
      throw new Error(`"${id}" does not take a value`);
    if (target.readOnly) throw new Error(`"${id}" is read-only`);
    target.value = value;
    const same = target.value.toLowerCase() === value.toLowerCase() ||
      (value.trim() !== "" && target.value !== "" && Number(target.value) === Number(value));
    if (!same) throw new Error(`"${id}" does not accept the value ${JSON.stringify(value)}`);
    target.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
  }

  try {
    const project = await (await fetch("/project.json")).json();
    for (const url of project.styles) await load("link", url, { rel: "stylesheet", href: url });
    body.innerHTML = project.body;
    for (const url of project.modules) await load("script", url, { type: "module", src: url });
    for (const url of project.scripts) await load("script", url, { src: url });
    if (project.math) await document.fonts.ready;
    await settle();
    for (const action of project.actions) {
      act(action);
      await settle();
    }
    return { text: (document.documentElement?.innerText ?? "").slice(0, 4000) };
  } catch (error) {
    return { problem: String(error.message).slice(0, 400) };
  }
}

module.exports = { createSite, protect, play };
