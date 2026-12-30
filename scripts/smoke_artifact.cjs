"use strict";
/* Checks in the real Electron what the unit tests only check against stubs: an
   experiment runs and is photographed, and nothing leaves its window.

     npm ci
     npx electron scripts/smoke_artifact.cjs

   Shows a few windows for a moment, stays on this computer and uses no app data.
   Prints one line per check and exits with 1 when any of them failed. */
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, nativeImage, netLog, session } = require("electron");
const { checkedProject } = require("../electron/study-tools/artifact-contract.cjs");
const { createArtifactWindows } = require("../electron/study-tools/artifact-window.cjs");
const { runWorkspace } = require("../electron/study-tools/workspace.cjs");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-smoke-"));
app.setPath("userData", folder);
app.on("window-all-closed", () => {});

const wait = ms => new Promise(done => setTimeout(done, ms));
const windows = createArtifactWindows();
const run = (kind, project, options = {}) => windows[kind]({ project: checkedProject(project), title: "Smoke test",
  signal: new AbortController().signal, timeoutMs: 20000, ...options });
let failed = 0;
async function check(name, task) {
  try {
    await task();
    console.log("ok    " + name);
  } catch (error) {
    failed++;
    console.log("FAIL  " + name + "\n      " + String(error.message).replaceAll("\n", "\n      "));
  }
}
const alive = pid => app.getAppMetrics().some(metric => metric.pid === pid);
async function until(ready, what, ms = 8000) {
  for (const end = Date.now() + ms; !ready();) {
    if (Date.now() > end) throw new Error(what);
    await wait(50);
  }
}
function photo(image) {
  assert.ok(image.length <= 131072, "the picture is over the limit");
  assert.match(image, /^\/9j\/[A-Za-z0-9+/]+=*$/);
  const picture = nativeImage.createFromBuffer(Buffer.from(image, "base64"));
  assert.ok(!picture.isEmpty());
  return picture;
}

const lesson = {
  files: {
    "index.html": '<h1 id="title"></h1><button id="add">+</button><input id="speed" type="range" min="0" max="100">',
    "style.css": "#title { letter-spacing: 3px }",
    "helper.js": 'const label = value => "count " + value;',
    "main.js": `let count = 0;
const title = document.getElementById("title"), speed = document.getElementById("speed");
const draw = () => { title.textContent = label(count) + " speed " + speed.value + " " + getComputedStyle(title).letterSpacing; };
document.getElementById("add").addEventListener("click", () => { count++; draw(); });
speed.addEventListener("input", draw);
document.createElement("canvas").toBlob(blob => {
  const image = new Image();
  image.onload = () => console.log("picture " + image.width);
  image.src = URL.createObjectURL(blob);
});
draw();`
  },
  actions: [{ type: "click", id: "add" }, { type: "input", id: "speed", value: "30" }]
};
const cube = {
  libraries: ["three"],
  files: { "main.js": `const renderer = new THREE.WebGLRenderer();
renderer.setSize(400, 400);
document.body.append("three " + THREE.REVISION, renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 10);
const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ color: 0x00ff00 }));
scene.add(box);
camera.position.z = 3;
renderer.setAnimationLoop(() => { box.rotation.y += 0.01; renderer.render(scene, camera); });` }
};

// Runs inside an experiment, as its own code would, and tries every way out.
async function attack({ site, socket, hosts }) {
  const pause = ms => new Promise(done => setTimeout(done, ms));
  const add = (tag, attributes) => document.body.appendChild(Object.assign(document.createElement(tag), attributes));
  // Some requests are never answered when they are refused.
  const refused = task => Promise.race([Promise.resolve().then(task).then(() => false, () => true), pause(2000).then(() => true)]);
  const allRefused = async tasks => (await Promise.all(tasks.map(refused))).every(Boolean);
  let framed = false;
  addEventListener("message", () => { framed = true; });
  const popup = window.open(site + "popup");
  const attempts = [
    () => fetch(site + "fetch", { mode: "no-cors" }), () => fetch(hosts.fetch), () => navigator.sendBeacon(site + "beacon", "x"),
    () => { const request = new XMLHttpRequest(); request.open("GET", site + "xhr"); request.send(); },
    () => new WebSocket(socket), () => new EventSource(site + "events"), () => new WebTransport(hosts.transport), () => import(site + "module.js"),
    () => new Worker(URL.createObjectURL(new Blob(["fetch(" + JSON.stringify(site + "worker") + ")"]))), () => navigator.serviceWorker.register(site + "sw.js"),
    () => add("form", { action: site + "form", method: "POST" }).submit(), () => add("a", { href: site + "file", download: "x", ping: site + "ping" }).click(),
    () => add("style", { textContent: "@import '" + site + "import.css'; body { background: url('" + site + "background') }" }),
    ...[["img", "src"], ["script", "src"], ["iframe", "src"], ["embed", "src"], ["object", "data"], ["video", "src"], ["audio", "src"]]
      .map(([tag, attribute]) => () => add(tag, { [attribute]: site + tag })),
    ...["stylesheet", "prefetch", "preload", "modulepreload", "prerender", "manifest", "icon", "preconnect", "dns-prefetch"]
      .map(rel => () => add("link", { rel, as: "script", href: site + rel })),
    () => add("link", { rel: "preconnect", href: hosts.preconnect }), () => add("link", { rel: "dns-prefetch", href: hosts.lookup }),
    () => { document.title = "Renamed"; moveTo(0, 0); resizeTo(300, 300); alert("x"); print(); }
  ];
  for (const attempt of attempts) await Promise.race([refused(attempt), pause(300)]);
  const own = document.querySelector('script[src$="main.js"]').src;
  const frames = [add("iframe", {}), add("iframe", { srcdoc: "<script>parent.postMessage(1, '*')</script><script src='" + own + "'></script>" })];
  await pause(500);
  const result = {
    "there is no Node, bridge or Electron in the page": ["require", "process", "module", "Buffer", "easyreadDesktop", "electron", "ipcRenderer"]
      .every(name => typeof globalThis[name] === "undefined"),
    "there is no WebRTC": typeof RTCPeerConnection === "undefined" && typeof webkitRTCPeerConnection === "undefined",
    "popups are refused": popup === null,
    "frames run no scripts and stay out of reach": !framed && await allRefused(frames.map(frame => () => frame.contentWindow.document.body.append("x"))),
    "there is no storage": await allRefused([() => localStorage.length, () => sessionStorage.length, () => document.cookie, () => caches.open("x"),
      () => navigator.storage.getDirectory(), () => new Promise((done, fail) => { Object.assign(indexedDB.open("x"), { onsuccess: done, onerror: fail }); })]),
    "permissions are refused": await allRefused([() => navigator.mediaDevices.getUserMedia({ audio: true }), () => navigator.clipboard.readText(),
      () => document.documentElement.requestFullscreen(), () => new Promise((done, fail) => navigator.geolocation.getCurrentPosition(done, fail)),
      async () => { if (await Notification.requestPermission() !== "granted") throw new Error("refused"); }]),
    "text is not run as code": await refused(() => eval("1"))
  };
  return result;
}

async function templates() {
  const folder = path.join(__dirname, "../easyread/web/study-templates");
  const ids = ["projectile-motion", "fourier-series", "gear-model", "sorting-game"];
  // Match the desktop's two preview slots. Run each pair in order on a fresh page.
  const queue = [...ids];
  async function next() {
    while (queue.length) {
      const name = queue.shift();
      await check(name, async () => {
        const sample = JSON.parse(fs.readFileSync(path.join(folder, name + ".json"), "utf8"));
        assert.ok(sample.actions.length, "a sample needs an interaction check");
        const before = await run("preview", { ...sample, actions: [] });
        const after = await run("preview", sample);
        photo(before.image);
        photo(after.image);
        assert.notEqual(before.image, after.image, "the suggested actions did not change the picture");
        assert.notEqual(before.text, after.text, "show the changed measurement in text too");
        if (process.env.NUGUNA_CAPTURE_DIR) {
          for (const [state, preview] of Object.entries({ before, after })) {
            const target = path.join(process.env.NUGUNA_CAPTURE_DIR, name + "-" + state);
            fs.writeFileSync(target + ".jpg", Buffer.from(preview.image, "base64"));
            fs.writeFileSync(target + ".txt", preview.text);
          }
        }
      });
    }
  }
  await Promise.all([next(), next()]);
}

async function main() {
  if (process.argv.includes("--templates")) return templates();
  const mark = randomUUID(), log = path.join(folder, "net.json"), hits = [];
  const server = http.createServer((request, response) => {
    hits.push(request.method + " " + request.url);
    response.writeHead(200, { "Access-Control-Allow-Origin": "*" }).end("ok");
  });
  server.on("connection", () => hits.push("connection"));
  server.on("upgrade", (request, stream) => { hits.push("upgrade " + request.url); stream.destroy(); });
  await new Promise(ready => server.listen(0, "127.0.0.1", ready));
  const site = `http://127.0.0.1:${server.address().port}/`;
  await netLog.startLogging(log);

  await check("an experiment loads its files, reacts to actions and is photographed", async () => {
    const { image, text } = await run("preview", lesson);
    assert.match(text, /count 1 speed 30 3px/);
    assert.match(text, /info: picture 300 \(main\.js:\d+\)/);
    const { width, height } = photo(image).getSize();
    assert.ok(width === 960 && Math.abs(height - 640) < 3, `the picture is ${width}×${height}`);
  });
  await check("offline TeX supports display equations and reports invalid input", async () => {
    const math = tex => run("preview", { files: {
      "index.html": '<div data-display data-tex="' + tex + '"></div>',
      "main.js": 'if (document.querySelector(".katex-display .mfrac")) document.body.append("typeset");'
    } });
    assert.match((await math("\\frac{1}{2}")).text, /typeset/);
    await assert.rejects(math("\\frac{"), /KaTeX|ParseError|parse error/i);
    await assert.rejects(math("x".repeat(1025)), /1024/);
  });

  await check("three.js draws with WebGL", async () => {
    const { image, text } = await run("preview", cube);
    assert.match(text, /three 188/);
    const pixels = photo(image).toBitmap();
    let green = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 90 && pixels[i + 1] > 170 && pixels[i + 2] < 90) green++;
    assert.ok(green > 5000, `only ${green} pixels of the cube are visible`);
  });
  await check("a very detailed picture still fits", async () => {
    const { image } = await run("preview", { files: { "main.js": `const canvas = document.createElement("canvas");
Object.assign(canvas, { width: 960, height: 640 });
document.body.style.margin = 0;
document.body.append(canvas);
const context = canvas.getContext("2d"), noise = context.createImageData(960, 640);
for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
context.putImageData(noise, 0, 0);` } });
    photo(image);
  });
  await check("an error comes back with its file and line", () =>
    assert.rejects(run("preview", { files: { "main.js": '\nthrow new Error("broken");' } }), /error: Uncaught Error: broken \(main\.js:\d+\)/));
  await check("a program still runs in its workspace", async () => {
    const program = { input: { n: 21 }, signal: new AbortController().signal, timeoutMs: 20000 };
    assert.equal(await runWorkspace({ ...program, language: "javascript", source: "return inputData.n * 2" }), "42");
    assert.equal(await runWorkspace({ ...program, language: "python", source: "print(inputData['n'] * 2)" }), "42");
  });
  await check("an endless loop is stopped and its process ends", async () => {
    let pid;
    setTimeout(() => { pid = BrowserWindow.getAllWindows()[0]?.webContents.getOSProcessId(); }, 2000);
    await assert.rejects(run("preview", { files: { "main.js": "for (;;);" } }, { timeoutMs: 4000 }), /^Error: Program timed out/);
    assert.ok(pid, "the process was not seen");
    await until(() => !alive(pid), "the process is still running");
  });

  await check("an opened experiment cannot get out of its window", async () => {
    const { closed } = await run("show", { files: { "main.js": "globalThis.attack = " + attack } });
    const [win] = BrowserWindow.getAllWindows(), wc = win.webContents, url = wc.getURL();
    try {
      await wait(500);
      const bounds = win.getBounds(), invalid = name => `https://${name}-${mark}.invalid/`;
      const targets = { site, socket: site.replace("http", "ws"),
        hosts: { fetch: invalid("fetch"), transport: invalid("transport"), preconnect: invalid("preconnect"), lookup: invalid("lookup") } };
      const result = await Promise.race([wc.executeJavaScript(`attack(${JSON.stringify(targets)})`, true), wait(60000)]);
      assert.ok(result, "the page was replaced or stopped");
      for (const [name, passed] of Object.entries(result)) await check(name, () => assert.ok(passed));
      await check("the window keeps its page, name and place", () => {
        assert.deepEqual([wc.getURL(), win.getTitle(), win.getBounds(), win.isFullScreen(), BrowserWindow.getAllWindows().length],
          [url, "Smoke test · Nuguna", bounds, false, 1]);
      });
      await check("a page cannot open a file dialog", async () => {
        let refused = false;
        wc.debugger.on("message", (_event, method) => { refused ||= method === "Page.fileChooserOpened"; });
        await wc.executeJavaScript('document.body.appendChild(Object.assign(document.createElement("input"), { type: "file" })).click()', true);
        await until(() => refused, "the request was not intercepted", 3000);
      });
      await check("nothing reached a server on this computer", () => assert.deepEqual(hits, []));
    } finally {
      if (!win.isDestroyed()) win.close();
      await closed;
    }
  });
  await check("navigation is refused or closes the experiment without contacting the destination", async () => {
    for (const url of [site + "navigate", "https://example.invalid/", "file:///", "data:text/html,x", site + "refresh"]) {
      const { closed } = await run("show", { files: { "main.js": "document.body.textContent='original'" } });
      const [win] = BrowserWindow.getAllWindows(), wc = win.webContents, original = wc.getURL();
      const navigated = [];
      wc.on("did-navigate", (_event, target) => navigated.push(target));
      try {
        const target = JSON.stringify(url);
        await wc.executeJavaScript(url.endsWith("refresh")
          ? `setTimeout(() => document.head.append(Object.assign(document.createElement("meta"), {httpEquiv:"refresh",content:"0;url=" + ${target}})), 50); 0`
          : `setTimeout(() => { location.href = ${target}; }, 50); 0`);
        await Promise.race([closed, wait(1000)]);
        assert.deepEqual(navigated, []);
        assert.deepEqual(hits, []);
        if (!win.isDestroyed()) {
          assert.equal(wc.getURL(), original);
          assert.equal(await wc.executeJavaScript("document.body.innerText"), "original");
        }
      } finally {
        if (!win.isDestroyed()) win.close();
        await closed;
      }
    }
  });
  await check("a page that refuses to close and hangs is closed at once", async () => {
    const { closed } = await run("show", lesson);
    const [win] = BrowserWindow.getAllWindows(), pid = win.webContents.getOSProcessId();
    await win.webContents.executeJavaScript('onbeforeunload = () => "stay"; setTimeout(() => { for (;;); }); 0', true);
    await wait(500);
    win.close();
    await until(() => BrowserWindow.getAllWindows().length === 0, "the window is still open", 1000);
    await Promise.race([closed, wait(5000).then(() => { throw new Error("the cleanup did not finish"); })]);
    await until(() => !alive(pid), "the process is still running");
  });
  await check("stopping programs closes an opened experiment at once", async () => {
    const job = new AbortController(), { closed } = await run("show", lesson, { signal: job.signal });
    job.abort();
    assert.equal(BrowserWindow.getAllWindows().length, 0);
    await closed;
  });

  await check("no name was looked up for a page", async () => {
    // The same log must show lookups made on purpose, or its silence proves nothing.
    for (const ses of [session.defaultSession, session.fromPartition("experiment-1", { cache: false })])
      await ses.resolveHost(`control-${mark}.invalid`).catch(() => {});
    await fetch(site + "control");
    assert.ok(hits.includes("GET /control"), "the local server does not record requests");
    await netLog.stopLogging();
    const events = fs.readFileSync(log, "utf8");
    assert.ok(events.includes("control-" + mark), "the network log does not record lookups");
    for (const name of ["fetch", "transport", "preconnect", "lookup"]) assert.ok(!events.includes(name + "-" + mark), name + " left the page");
  });
  server.closeAllConnections();
  server.close();
}

const late = () => wait(180000).then(() => { throw new Error("the checks did not finish in three minutes"); });
app.whenReady().then(() => Promise.race([main(), late()])).catch(error => { failed++; console.log("FAIL  " + error.stack); }).finally(() => {
  try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Still in use on Windows. */ }
  console.log(failed ? `${failed} failed` : "all passed");
  app.exit(failed ? 1 : 0);
});
