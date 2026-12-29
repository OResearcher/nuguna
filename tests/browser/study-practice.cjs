// Exercise the real reader assets with in-memory study data. No AI or user library.
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../../easyread/web");
const html = fs.readFileSync(path.join(root, "reader.html"), "utf8");
const source = fs.readFileSync(path.resolve(__dirname, "../study/fixtures/rl.board"), "utf8");
const ko = require("../../easyread/web/i18n/ko.json");
const stage = html.split('<template id="studyStageTpl">')[1].split("</template>")[0];

async function run(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", e => { errors.push(e); console.error(e.stack); });
  page.setDefaultTimeout(4500);
  await page.route("http://nuguna.test/**", route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/study/test") return route.fulfill({ contentType: "text/html",
      body: '<!doctype html><html lang="ko"><head><meta charset="utf-8">' + html.match(/<link rel="stylesheet" href="\/web\/css\/[^"]+">/g).join("") +
        '</head><body class="ng-study"><div id="stModes"></div>' + stage + '</body></html>' });
    const file = path.resolve(root, "." + url.pathname.slice(4));
    return file.startsWith(root + path.sep) && fs.existsSync(file) ? route.fulfill({ path: file }) : route.abort();
  });
  await page.goto("http://nuguna.test/study/test");
  await page.evaluate(({ source, ko, width }) => {
    document.documentElement.dataset.theme = width < 500 ? "dark" : "";
    const listeners = {}, store = new Map();
    window.PR = {
      mode: "study", surfaces: { add() {} }, store: { mode: "server" }, ls: { get: (k,v) => store.get(k) ?? v, set: (k,v) => store.set(k,v) },
      nowIso: () => new Date().toISOString(), icon: () => "", esc: s => String(s),
      t: (s, vars) => (ko[s] || s).replace(/\{(\w+)\}/g, (_, k) => vars[k]),
      on: (k,f) => (listeners[k] ||= []).push(f), emit: (k,v) => (listeners[k] || []).forEach(f => f(v)),
      $: s => document.querySelector(s), studyRecord: { who: () => "" }, canChat: () => true,
      chatAsk: opts => { window.draft = opts.draft; },
      api: async url => url.includes("/lesson/") ? { lesson: { source, steps: [{ id:"feel", title:"시정수" }] } } :
        { pages: [], jobs: [], state: { marks: {} }, problems: [{ id:"p1", page:1, no:1, lesson:true, text:"시정수를 구하세요.", choices:["2","4"], answer:{ no:2, text:"4 ms", from:"book" } }] }
    };
  }, { source, ko, width });
  for (const file of ["vendor/katex/katex.min", "vendor/study-plot", "js/reader/pick",
    ...["core","surface","mode","schedule","check","clip","board-symbols","board-pieces","board-dependencies","board-doc","board-comparison","practice","board-clock","board-presets","board-transport","board-simulation","board","lesson","recall","finder","finder-list"].map(f=>"js/study/"+f)]) {
    await page.addScriptTag({ url:"/web/"+file+".js" });
  }
  await page.evaluate(() => PR.studyMode.boot());
  const checkWidth = async selector => {
    const size = await page.locator(selector).evaluate(el => [el.scrollWidth, el.clientWidth]);
    assert.ok(size[0] <= size[1]+2, selector + " overflow " + size.join("/"));
  };
  const click = s => page.locator(s).first().click();
  await page.waitForSelector(".sf-main");
  await checkWidth("#stFind");
  assert.equal(await page.locator(".sf-ans").count(), 0);
  await click(".sf-start [data-st-answers]");
  await page.waitForSelector(".sf-ans");
  await click(".sf-main");
  await page.waitForSelector(".bd-slider input");
  await checkWidth(".st-scene");
  await click(".st-answer-toggle");
  assert.equal(await page.locator(".st-route .st-goal").count(), 0);
  await click("[data-guide='0']");
  assert.match(await page.evaluate(()=>window.draft), /정답/);
  await page.locator(".bd-slider input").first().press("ArrowRight");
  await page.waitForSelector(".bd-change:not([hidden])");
  await click(".bd-compare");
  assert.equal(await page.locator("dialog .plot-root").count(), 2);
  await checkWidth("dialog");
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog", { state: "detached" });
  await click('[data-st-mode="recall"]');
  await click("[data-st-all]");
  await checkWidth(".st-scene");
  await click(".st-go [data-st-move]");
  await click("[data-st-retry]");
  await click("[data-st-all]");
  await click('[data-st-grade="tri"]');
  await page.waitForSelector(".st-results");
  assert.equal(await page.locator("[data-st-retry]").count(), 0);
  await click("[data-st-undo]");
  await page.waitForSelector("[data-st-all]");
  await click("[data-st-all]");
  await click('[data-st-grade="o"]');
  await click('[data-st-mode="find"]');
  await click("[data-history]");
  await page.waitForSelector(".sf-history");
  assert.match(await page.locator(".sf-history").innerText(), /다음 복습/);
  await click("[data-resume]");
  await page.waitForSelector(".bd-compare");
  assert.deepEqual(errors, []);
  console.log(width, "study flow passed");
  await page.close();
}
(async () => {
  const browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel:process.env.BROWSER_CHANNEL } : {});
  try { for (const width of [1280, 390]) await run(browser, width); }
  finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode=1; });
