"use strict";
// The isolated window that experiments and programs share, with Electron replaced
// by stubs. scripts/smoke_artifact.cjs checks the same promises in the real one.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const { openIsolated } = require("../../electron/study-tools/isolation.cjs");
const { createArtifactWindows } = require("../../electron/study-tools/artifact-window.cjs");
const { runWorkspace } = require("../../electron/study-tools/workspace.cjs");
const { checkedProject } = require("../../electron/study-tools/artifact-contract.cjs");

class Session extends EventEmitter {
  handlers = {};
  cleared = 0;
  webRequest = { onBeforeRequest: fn => { this.filter = fn; } };
  protocol = { handle: (scheme, fn) => { assert.ok(!this.handlers[scheme]); this.handlers[scheme] = fn; } };
  setPermissionRequestHandler(fn) { this.ask = fn; }
  setPermissionCheckHandler(fn) { this.check = fn; }
  setDevicePermissionHandler(fn) { this.device = fn; }
  enableNetworkEmulation(options) { this.network = options; }
  async setProxy(config) { this.proxy = config; }
  async clearStorageData() { this.cleared++; if (this.stuck) throw new Error("busy"); }
  // As the browser does it: the filter first, then whoever answers for the scheme.
  // Without either, the request leaves the app.
  async request(url, method = "GET") {
    let cancel;
    this.filter({ url, method }, answer => { cancel = answer.cancel; });
    if (cancel) return Response.error();
    const handler = this.handlers[new URL(url).protocol.slice(0, -1)];
    return handler ? handler({ url, method }) : new Response("from the network");
  }
}

const picture = (width = 1920, bytes = () => 900) => ({
  isEmpty: () => width === 0, getSize: () => ({ width, height: width * 2 / 3 }),
  resize: options => picture(options.width, bytes), toJPEG: quality => Buffer.alloc(bytes(width, quality), 7)
});

// Just enough of a page to run the code that is sent into it.
function openPage(session, contents, html) {
  const loads = [], seen = [];
  class Element extends EventTarget {
    matches(selector) { return selector === ":disabled" && this.disabled === true; }
  }
  class HTMLElement extends Element { click() { this.dispatchEvent(new Event("click")); } }
  class HTMLInputElement extends HTMLElement {
    type = "text"; readOnly = false; #value = "";
    get value() { return this.#value; }
    set value(text) { this.#value = this.type === "range" ? String(Math.min(100, Number(text) || 50)) : text; }
  }
  class HTMLSelectElement extends HTMLElement {
    #value = "one";
    get value() { return this.#value; }
    set value(text) { this.#value = ["one", "two"].includes(text) ? text : ""; }
  }
  class HTMLTextAreaElement extends HTMLElement { value = ""; }
  const elements = new Map(Object.entries({ swap: new HTMLElement(), frequency: new HTMLInputElement(), range: new HTMLInputElement(),
    phase: new HTMLSelectElement(), note: new HTMLTextAreaElement(), check: new HTMLInputElement(), off: new HTMLElement(),
    fixed: new HTMLInputElement(), shape: new Element() }));
  elements.get("range").type = "range";
  elements.get("check").type = "checkbox";
  elements.get("off").disabled = true;
  elements.get("fixed").readOnly = true;
  for (const [id, element] of elements) for (const type of ["click", "input", "change"])
    element.addEventListener(type, () => seen.push([type, id, element.value].filter(part => part !== undefined).join(" ")));
  class Document { getElementById(id) { return elements.get(id) ?? null; } }
  const document = Object.assign(new Document(), {
    createElement: tag => Object.assign(new HTMLElement(), { tag }),
    body: { set innerHTML(text) { loads.push("body " + text); } },
    documentElement: { get innerText() { return contents.electron.text; } },
    head: { async append(element) {
      const url = element.src ?? element.href, name = url.split("/").pop();
      const response = await session.request(url);
      if (response.type === "error") return element.dispatchEvent(new Event("error"));
      assert.equal(element.crossOrigin, "anonymous");
      loads.push([element.tag, element.type, name].filter(Boolean).join(" "));
      const text = await response.text();
      if (element.tag === "script" && !element.type) vm.runInContext(text, context);
      element.dispatchEvent(new Event("load"));
    } }
  });
  const events = new EventTarget();
  const context = vm.createContext({ document, Document, Element, HTMLElement, HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement,
    Event, MouseEvent: Event, RTCPeerConnection: class {}, addEventListener: events.addEventListener.bind(events),
    // The page waits for things to settle. A test need not.
    setTimeout: (done, ms) => setTimeout(done, ms / 50), requestAnimationFrame: setImmediate,
    webkitRTCPeerConnection: class {}, fetch: path => session.request(contents.url + path.slice(1)),
    log: (level, message, sourceId = "", lineNumber = 0) => contents.emit("console-message", { level, message, sourceId, lineNumber }) });
  return { html, loads, seen, context, events };
}

class Contents extends EventEmitter {
  commands = [];
  debugger = { attach: version => this.commands.push("attach " + version),
    sendCommand: async (name, options) => { this.commands.push([name, JSON.stringify(options)].filter(Boolean).join(" ")); } };
  constructor(electron, session) { super(); Object.assign(this, { electron, session }); }
  setWindowOpenHandler(fn) { this.popup = fn; }
  setWebRTCIPHandlingPolicy(policy) { this.webrtc = policy; }
  setBackgroundThrottling(on) { this.throttled = on; }
  async executeJavaScript(code) { return (this.electron.main ?? vm.runInContext)(code, this.page.context); }
  async executeJavaScriptInIsolatedWorld(world, [{ code }]) {
    assert.ok(![0, 999].includes(world));
    return this.electron.play ? this.electron.play(this) : vm.runInContext(code, this.page.context);
  }
  async capturePage() { return this.electron.pictures.length > 1 ? this.electron.pictures.shift() : this.electron.pictures[0]; }
}

function fakeElectron(options = {}) {
  const sessions = new Map(), windows = [];
  const electron = { text: "", pictures: [picture()], sessions, windows, ...options,
    session: { fromPartition(name, settings) {
      assert.deepEqual(settings, { cache: false });
      assert.doesNotMatch(name, /^persist:/);
      if (!sessions.has(name)) sessions.set(name, new Session());
      return sessions.get(name);
    } },
    BrowserWindow: class extends EventEmitter {
      shown = false; destroyed = false;
      constructor(settings) {
        super();
        this.settings = settings;
        this.session = settings.webPreferences.session;
        this.webContents = new Contents(electron, this.session);
        windows.push(this);
      }
      async loadURL(url) {
        if (options.load) await options.load(this);
        const response = await this.session.request(url);
        if (response.type === "error") throw new Error("ERR_FAILED");
        this.webContents.url = url;
        this.webContents.headers = response.headers;
        this.webContents.page = openPage(this.session, this.webContents, await response.text());
      }
      show() { assert.ok(!this.destroyed); this.shown = true; }
      isDestroyed() { return this.destroyed; }
      destroy() { if (this.destroyed) return; this.destroyed = true; this.emit("closed"); }
      // What the close button does.
      close() {
        const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
        this.emit("close", event);
        return event.defaultPrevented;
      }
    } };
  return electron;
}

const files = { "main.js": "" };
const three = { entry: "three-global.js", files: new Map([["three-global.js", "entry"], ["three.module.js", "library"]]) };
function setup(options, libraries = { load: async () => three }) {
  const electron = fakeElectron(options);
  const windows = createArtifactWindows({ open: settings => openIsolated(settings, electron), libraries });
  const start = (kind, project = {}, settings = {}) => windows[kind]({ project: checkedProject({ files, ...project }), title: "회전 자기장",
    signal: new AbortController().signal, timeoutMs: 5000, ...settings });
  return { electron, preview: (project, settings) => start("preview", project, settings), show: (project, settings) => start("show", project, settings) };
}
const prevented = (target, name) => {
  let stopped = false;
  target.emit(name, { preventDefault() { stopped = true; } });
  return stopped;
};

test("a preview loads files in the agreed order, performs the actions and returns one picture with a summary", async () => {
  const { electron, preview } = setup({ text: "  Speed\n\n\n 1500   rpm " });
  const result = await preview({ libraries: ["three"],
    files: { "main.js": 'log("info", "ready", document.main, 3)', "z.css": "", "b.js": "", "a.css": "", "B.js": "", "index.html": "<p>hi</p>", "note.html": "x" },
    actions: [{ type: "click", id: "swap" }, { type: "input", id: "frequency", value: "30" }, { type: "input", id: "range", value: "42.0" },
      { type: "input", id: "phase", value: "two" }, { type: "input", id: "note", value: "" }, { type: "click", id: "shape" }] });
  const [win] = electron.windows, { page } = win.webContents;
  assert.deepEqual(page.loads, ["link a.css", "link z.css", "body <p>hi</p>", "script module three-global.js", "script B.js", "script b.js", "script main.js"]);
  assert.deepEqual(page.seen, ["click swap", "input frequency 30", "change frequency 30", "input range 42", "change range 42", "input phase two", "change phase two",
    "input note ", "change note ", "click shape"]);
  assert.equal(result.image, Buffer.alloc(900, 7).toString("base64"));
  assert.equal(result.text, "Visible text:\nSpeed\n1500 rpm\n\nConsole:\ninfo: ready");
  assert.equal(win.shown, false);
  assert.equal(win.destroyed, true);
  assert.equal(win.session.cleared, 1);
});

test("the window has no way out: every request, permission, popup, download and navigation is refused", async () => {
  let win, answers;
  const { electron, preview } = setup({ play: async contents => {
    win = electron.windows[0];
    const ask = url => contents.session.request(url).then(response => response.type !== "error");
    const own = contents.url;
    answers = await Promise.all([own, own + "project.json", own + "main.js", "http://localhost:80/", "http://127.0.0.1/", "https://example.com/",
      "wss://example.com/", "file:///C:/secret.txt", "http://" + new URL(own).host + "/project.json"].map(ask));
    return { text: "" };
  } });
  await preview();
  // The page itself was already handed out, so even its own address answers only once.
  assert.deepEqual(answers, [false, true, false, false, false, false, false, false, false]);
  const { session, webContents: wc } = win, preferences = win.settings.webPreferences;
  assert.deepEqual({ ...preferences, session: null, autoplayPolicy: null }, { session: null, autoplayPolicy: null, sandbox: true, contextIsolation: true,
    nodeIntegration: false, nodeIntegrationInWorker: false, backgroundThrottling: false, devTools: false, spellcheck: false, disableDialogs: true });
  assert.deepEqual(session.network, { offline: true });
  assert.deepEqual(session.proxy, { proxyRules: "127.0.0.1:1", proxyBypassRules: "<-loopback>" });
  let allowed;
  session.ask(null, "clipboard-read", answer => { allowed = answer; });
  assert.deepEqual([allowed, session.check(null, "media"), session.device({})], [false, false, false]);
  assert.ok(prevented(session, "will-download"));
  assert.deepEqual(wc.popup({ url: "https://example.com" }), { action: "deny" });
  assert.equal(wc.webrtc, "disable_non_proxied_udp");
  for (const name of ["will-navigate", "will-frame-navigate", "will-attach-webview", "content-bounds-updated"]) assert.ok(prevented(wc, name), name);
  assert.ok(prevented(win, "page-title-updated"));
});

test("a file is handed out once, only when asked for with GET, and never after the window closed", async () => {
  let main, answers;
  const { electron, preview } = setup({ play: async contents => {
    const ask = async (url, method) => (await contents.session.request(url, method)).type !== "error";
    const project = await (await contents.session.request(contents.url + "project.json")).json();
    [main] = project.scripts;
    answers = [await ask(project.styles[0], "POST"), await ask(project.styles[0]), await ask(project.styles[0]), await ask(main + "?"), await ask(contents.url + "main.js")];
    return { text: "" };
  } });
  await preview({ files: { ...files, "style.css": "" } });
  assert.deepEqual(answers, [false, true, false, false, false]);
  assert.equal((await electron.sessions.get("experiment-1").request(main)).type, "error");
});

test("the page is sandboxed, may load only its own files and has no WebRTC or file dialogs", async () => {
  const { electron, preview } = setup();
  await preview();
  const { headers, page, url, commands } = electron.windows[0].webContents, site = url.slice(0, -1);
  const policy = headers.get("content-security-policy").split("; ");
  for (const rule of ["sandbox allow-scripts", "default-src 'none'", "script-src " + site, "connect-src " + site, "worker-src 'none'",
    "base-uri 'none'", "form-action 'none'", "img-src data: blob:"]) assert.ok(policy.includes(rule), rule);
  assert.doesNotMatch(policy.join("; "), /unsafe-eval|script-src[^;]*unsafe-inline|allow-same-origin|\*/);
  assert.equal(headers.get("connection-allowlist"), "(response-origin);redirects=block;webrtc=block");
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.doesNotMatch(page.html, /<script/);
  assert.equal(page.context.RTCPeerConnection, undefined);
  assert.equal(page.context.webkitRTCPeerConnection, undefined);
  for (const type of ["drop", "dragenter", "dragover", "paste"]) {
    let delivered = false;
    page.events.addEventListener(type, () => { delivered = true; });
    assert.equal(page.events.dispatchEvent(new Event(type, { cancelable: true })), false);
    assert.equal(delivered, false, type);
  }
  assert.deepEqual(commands, ["attach 1.3", "Page.enable", 'Page.setInterceptFileChooserDialog {"enabled":true,"cancel":true}']);
});

test("project text never becomes part of the code this app runs", async () => {
  const hostile = "</script>`${globalThis.stolen = 1}\");//\u2028";
  const codes = [];
  const { electron, preview } = setup({ main: (code, context) => { codes.push(code); return vm.runInContext(code, context); } });
  await preview({ files: { "main.js": "/*" + hostile.replace("*/", "") + "*/", "index.html": hostile }, actions: [{ type: "input", id: "note", value: hostile }] });
  const { page } = electron.windows[0].webContents;
  assert.ok(page.loads.includes("body " + hostile));
  assert.ok(page.seen.includes("input note " + hostile));
  assert.equal(page.context.stolen, undefined);
  assert.ok(codes.every(code => !code.includes("stolen")));
});

test("the AI gets the reason and the console when an experiment does not work", async () => {
  const action = (id, value) => ({ actions: [value === undefined ? { type: "click", id } : { type: "input", id, value }] });
  for (const [project, reason] of [[action("gone"), /no element with the id "gone"/], [action("off"), /"off" is disabled/],
    [action("swap", "1"), /"swap" does not take a value/], [action("check", "on"), /"check" does not take a value/], [action("fixed", "1"), /"fixed" is read-only/],
    [action("range", "300"), /"range" does not accept the value "300"/], [action("phase", "three"), /"phase" does not accept/]]) {
    const { electron, preview } = setup();
    await assert.rejects(preview(project), reason);
    assert.equal(electron.windows[0].destroyed, true);
  }
  const { electron, preview } = setup();
  await assert.rejects(preview({ files: { "main.js":
    'const at = "https://" + "x"; for (let i = 0; i < 3; i++) log("error", "Uncaught TypeError: x is not a function", at, 7); log("warning", "slow");' } }), error => {
    assert.equal(error.message, "The experiment reported errors\n\nConsole:\nerror: Uncaught TypeError: x is not a function (https://x:7) ×3\nwarning: slow");
    return true;
  });
  assert.equal(electron.windows[0].destroyed, true);
});

test("a summary hides the page's address, stays short and is always valid text", async () => {
  const { electron, preview } = setup({ text: "😀".repeat(3000), play: async contents => {
    const { scripts: [main] } = await (await contents.session.request(contents.url + "project.json")).json();
    for (let i = 0; i < 60; i++) contents.emit("console-message", { level: "info", message: i + " \u0000\u001b[31m " + main + ":1 " + "😀".repeat(400), sourceId: main, lineNumber: i });
    return { text: electron.text.slice(1) };
  } });
  const { text } = await preview();
  assert.ok(text.length <= 2000);
  assert.ok(text.isWellFormed());
  assert.match(text, /info: 0 {1,3}\[31m main\.js:1 /);
  assert.doesNotMatch(text, /invalid|\u0000|\u001b/);
});

test("a picture is always sent at the page's size or smaller and fits the limit", async () => {
  const sizes = [];
  const bytes = limit => (width, quality) => { sizes.push([width, quality]); return width * quality > limit ? 98305 : 98304; };
  let { preview } = setup({ pictures: [picture(0), picture(0), picture(1920, bytes(60000))] });
  assert.equal((await preview()).image.length, 131072);
  assert.deepEqual(sizes, [[960, 90], [960, 75], [960, 60]]);
  ({ preview } = setup({ pictures: [picture(1920, () => 98305)] }));
  await assert.rejects(preview(), /too large/);
  ({ preview } = setup({ pictures: [picture(0)] }));
  await assert.rejects(preview(), /could not be drawn/);
});

const hang = () => new Promise(() => {});

test("cancelling destroys the window at once, before anything is awaited", async () => {
  const { electron, preview, show } = setup({ play: hang });
  const job = new AbortController(), running = preview({}, { signal: job.signal });
  while (!electron.windows[0]?.webContents.page) await new Promise(setImmediate);
  job.abort();
  assert.equal(electron.windows[0].destroyed, true);
  await assert.rejects(running, /^Error: Program cancelled$/);
  assert.equal(electron.windows[0].session.cleared, 1);
  await assert.rejects(show({}, { signal: AbortSignal.abort() }));
  assert.equal(electron.windows.length, 1);
});

test("a run that is late, crashes, floods the console or closes itself is ended and cleaned up", async () => {
  const cases = [
    [hang, /Program timed out/, 40],
    [contents => { contents.emit("render-process-gone", {}, { reason: "oom" }); return hang(); }, /Program renderer stopped/],
    [contents => { for (let i = 0; i < 3001; i++) contents.emit("console-message", { level: "info", message: "x", lineNumber: 1 }); return hang(); }, /too much/],
    [contents => { contents.electron.windows[0].destroy(); return hang(); }, /closed its window/],
    [async () => undefined, /could not be read/]
  ];
  for (const [play, reason, timeoutMs = 5000] of cases) {
    const { electron, preview } = setup({ play });
    await assert.rejects(preview({}, { timeoutMs }), reason);
    const [win] = electron.windows;
    assert.equal(win.destroyed, true);
    assert.equal(win.session.cleared, 1);
  }
  const { electron, preview } = setup({ load: hang });
  await assert.rejects(preview({}, { timeoutMs: 20 }), /Program timed out/);
  assert.equal(electron.windows[0].destroyed, true);
});

test("finished sessions are used again, one that could not be emptied never is", async () => {
  const { electron, preview } = setup();
  for (let i = 0; i < 5; i++) await preview();
  assert.deepEqual([...electron.sessions.keys()], ["experiment-1"]);
  await Promise.all([preview(), preview(), preview()]);
  assert.equal(electron.sessions.size, 3);
  assert.equal(new Set(electron.windows.map(win => win.webContents.url)).size, 8);
  electron.sessions.get("experiment-1").stuck = true;
  await preview();
  const used = electron.windows.length;
  await preview();
  assert.equal(electron.windows[used].session, electron.sessions.get("experiment-2"));
});

test("a session that could not be locked never gets a window", async () => {
  const { electron, preview } = setup();
  const locked = new Session();
  locked.setProxy = async () => { throw new Error("proxy failed"); };
  electron.sessions.set("experiment-1", locked);
  await assert.rejects(preview(), /proxy failed/);
  assert.equal(electron.windows.length, 0);
  await preview();
  assert.equal(electron.windows[0].session, electron.sessions.get("experiment-2"));
});

test("an opened experiment appears once it is ready and lives until it is closed", async () => {
  const { electron, show } = setup({ play: async contents => {
    assert.equal(contents.electron.windows.at(-1).shown, false);
    contents.emit("console-message", { level: "error", message: "logged by the experiment" });
    return { text: "" };
  } });
  const { closed } = await show({}, { timeoutMs: 30 });
  const [win] = electron.windows;
  assert.equal(win.shown, true);
  assert.equal(win.settings.title, "회전 자기장 · Nuguna");
  assert.equal(win.webContents.throttled, true);
  assert.equal(win.webContents.listenerCount("console-message"), 0, "an open experiment may log without costing the app time");
  await new Promise(done => setTimeout(done, 60));
  assert.equal(win.destroyed, false, "the time limit ends once the window is ready");
  // The page is not asked, so it can neither refuse nor stall.
  assert.equal(win.close(), true);
  assert.equal(win.destroyed, true);
  await closed;
  assert.equal(win.session.cleared, 1);

  const job = new AbortController(), second = await show({}, { signal: job.signal });
  job.abort();
  assert.equal(electron.windows[1].destroyed, true);
  await second.closed;
  const third = await show();
  electron.windows[2].webContents.emit("render-process-gone", {}, { reason: "crashed" });
  await third.closed;
  assert.equal(electron.windows[2].destroyed, true);
});

test("an experiment that fails to start is not shown, and the reader gets one plain sentence", async () => {
  const { electron, show } = setup({ play: async contents => {
    contents.emit("console-message", { level: "error", message: "Uncaught Error: no WebGL", sourceId: contents.url + "x/main.js", lineNumber: 1 });
    return { text: "" };
  } });
  await assert.rejects(show(), /^Error: The experiment could not start$/);
  assert.deepEqual([electron.windows[0].shown, electron.windows[0].destroyed], [false, true]);
  const missing = setup({}, { load: async () => { throw new Error("The built-in library three@0.188.0 could not be loaded"); } });
  await assert.rejects(missing.show({ libraries: ["three"] }), /^Error: The built-in library three@0.188.0 could not be loaded$/);
  assert.equal(missing.electron.windows[0].destroyed, true);
});

test("programs run in the same kind of window with their own files and messages", async () => {
  const run = (options, settings = {}) => {
    const electron = fakeElectron(options);
    const result = runWorkspace({ language: "javascript", source: "return 1", input: JSON.parse('{"__proto__":1}'), signal: new AbortController().signal,
      timeoutMs: 5000, ...settings }, open => openIsolated(open, electron));
    return { electron, result };
  };
  let code, reachable;
  const { electron, result } = run({ main: async (text, context) => {
    code = text;
    const { session, url } = electron.windows[0].webContents;
    reachable = [];
    for (const name of ["program.js", "program.js", "secret.js", "../index.cjs"]) reachable.push((await session.request(url + name)).type !== "error");
    reachable.push((await session.request("http://localhost/")).type !== "error");
    return { ok: true, text: "42" };
  } });
  assert.equal(await result, "42");
  assert.deepEqual(reachable, [true, true, false, false, false]);
  assert.match(code, /__proto__/);
  const [win] = electron.windows;
  assert.deepEqual([...electron.sessions.keys()], ["program-1"]);
  assert.deepEqual([win.settings.show, win.settings.focusable, win.settings.webPreferences.sandbox, win.destroyed], [false, false, true, true]);
  assert.match(win.webContents.headers.get("content-security-policy"), /default-src 'none'; script-src 'self' 'unsafe-eval'/);
  await assert.rejects(run({ main: async () => ({ ok: false, text: "SyntaxError" }) }).result, /^Error: SyntaxError$/);
  await assert.rejects(run({ main: hang }, { timeoutMs: 20 }).result, /^Error: Program timed out$/);
  const job = new AbortController(), stopped = run({ main: hang }, { signal: job.signal });
  setTimeout(() => job.abort(), 20);
  await assert.rejects(stopped.result, /^Error: Program cancelled$/);
  const crashed = run({ main: () => { crashed.electron.windows[0].webContents.emit("render-process-gone"); return hang(); } });
  await assert.rejects(crashed.result, /^Error: Program renderer stopped$/);
});
