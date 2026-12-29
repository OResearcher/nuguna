// Real workbook, HTTP state and browser. No API keys, live model, or user library.
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createInterface } = require("node:readline");
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const root = path.resolve(__dirname, "../..");
const python = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");

async function serve(env, run) {
  const proc = spawn(python, ["-u", "-m", "easyread", "serve", "--port", "0"],
    { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "inherit"] });
  const exited = new Promise((resolve, reject) => {
    proc.once("error", reject);
    proc.once("exit", resolve);
  });
  let timer;
  try {
    const lines = createInterface({ input: proc.stdout });
    const url = await Promise.race([
      new Promise(resolve => lines.on("line", line => {
        const match = line.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) resolve(match[0]);
      })),
      exited.then(code => { throw Error("Server exited " + code); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error("Server startup timeout")), 30000); }),
    ]);
    await run(url);
  } finally {
    clearTimeout(timer);
    if (proc.exitCode === null) proc.kill();
    await exited;
  }
}

/* The solver and the solids as the learner sees them: numbers in the text, which pictures are redrawn, and painted pixels. */
async function engines(page) {
  const example = (card, n) => fs.readFileSync(path.join(root, "easyread/study/board/cards", card + ".md"), "utf8").split("```board")[n].split("```")[0].trim();
  const show = (source, interactive = false) => page.evaluate(({ source, interactive }) => {
    const doc = StudyBoard.parse(source);
    if (doc.errors.length) throw Error(JSON.stringify(doc.errors));
    window.engineTest?.mounted.destroy();
    document.getElementById("engine-test")?.remove();
    const host = document.body.appendChild(document.createElement("div"));
    host.id = "engine-test";
    host.style.cssText = "position:fixed;inset:0;z-index:99999;background:#fff";
    window.engineTest = { mounted: StudyBoard.mount(host, doc.steps[0], {
      quiet: !interactive, askComparison: draft => { window.comparisonDraft = draft; },
    }) };
  }, { source, interactive });
  const set = values => page.evaluate(async values => {
    engineTest.mounted.set(values, false);
    engineTest.mounted.flush();
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, values);
  const text = () => page.locator("#engine-test .bd-text").first().innerText();
  /* Pixels of one hue inside the drawing. */
  const painted = async hue => {
    const shot = (await page.locator("#engine-test .bd-plot canvas").first().screenshot()).toString("base64");
    return page.evaluate(async ([shot, hue]) => {
      const image = await createImageBitmap(await (await fetch("data:image/png;base64," + shot)).blob());
      const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (hue === "blue" ? data[i + 2] - data[i] > 40 : data[i] - data[i + 2] > 40) count++;
      return count;
    }, [shot, hue]);
  };

  await show(example("motion", 1), true);
  await set({ A: 10 });
  await page.locator("#engine-test .bd-compare").click();
  const rows = page.locator(".st-measures tbody tr");
  await rows.first().waitFor();
  assert.deepEqual(await rows.first().locator("td").allTextContents(), ["120", "10", "−110"]);
  assert.equal(await rows.last().locator("th").textContent(), "주기");
  const periods = (await rows.last().locator("td").allTextContents()).map(Number);
  assert.ok(periods[0] > 2.7 && periods[0] < 2.8 && Math.abs(periods[1] - 2.011) < 0.002);
  assert.ok(await page.locator(".st-traces circle").count() > 0);
  await page.locator(".st-readings button").click();
  assert.match(await page.evaluate(() => window.comparisonDraft), /주기.*2\.01/);
  await page.waitForSelector(".st-comparison", { state: "detached" });
  await show(example("motion", 2));
  await set({ t: 0.5 });
  assert.match(await text(), /1\.75/, "3 m - 10 t^2 / 2 after half a second");
  await set({ t: 6 });
  assert.ok(Number((await text()).match(/([\d.]+)\s*m/)[1]) < 0.3, "bounces die out");

  await show(example("solids", 1));
  await set({ n: 0.5 });
  const [low, cone] = [await painted("blue"), await painted("orange")];
  await set({ n: 3 });
  const full = await painted("blue");
  assert.ok(cone > 2000, "cone painted: " + cone);
  assert.ok(low > 500 && full > 1.8 * low, "water rises: " + low + " -> " + full);
  await page.evaluate(() => { engineTest.mounted.destroy(); document.getElementById("engine-test").remove(); delete window.engineTest; });
}

async function main() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "nuguna-simulation-"));
  const library = path.join(home, "library");
  const env = { ...process.env, PYTHONUTF8: "1", EASYREAD_HOME: home, EASYREAD_LIBRARY: library };
  const errors = [];
  let browser;
  try {
    fs.writeFileSync(path.join(home, "config.json"), JSON.stringify({ engine: "none", check_updates: false, lang: "ko" }));
    const pid = execFileSync(python, ["-m", "tests.study.sample", library], { cwd: root, env, encoding: "utf8" }).trim();
    // A single exercise keeps prefetch from requesting an unrelated AI lesson.
    const sheet = path.join(library, pid, "study/pages/page-012.json");
    const book = JSON.parse(fs.readFileSync(sheet, "utf8"));
    const originalSheet = JSON.stringify(book);
    book.problems = book.problems.filter(p => p.id === "p012-01");
    fs.writeFileSync(sheet, JSON.stringify(book));
    const file = path.join(library, pid, "study/boards/p012-01/board.json");
    const card = fs.readFileSync(path.join(root, "easyread/study/board/cards/mechanics.md"), "utf8");
    const source = card.split("```board")[1].split("```")[0].trim();
    const board = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...board, source, steps: [{ id: "flight", title: "거리" }] }));
    browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
    async function open(url, width) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
      if (width === 1280) {
        // The vendor bundle exports read-only getters. Instrument a writable facade before board.js loads.
        await page.route("**/web/js/study/board.js*", async route => {
          const response = await route.fetch();
          await route.fulfill({ response, body: "window.StudyPlot = { ...window.StudyPlot };\n" + await response.text() });
        });
      }
      page.setDefaultTimeout(9500);
      page.on("pageerror", error => { errors.push(error.message); console.error(error); });
      page.on("response", response => {
        if (response.status() >= 400 && response.url().includes("/study/")) errors.push(response.url());
      });
      await page.goto(url + "/study/" + pid);
      await page.waitForFunction(() => !!window.PR?.study?.data);
      await page.evaluate(() => PR.study.go({ mode: "learn", problem: "p012-01", scene: "flight" }));
      await page.waitForSelector(".bd-slider.is-timeline");
      if (process.env.NUGUNA_SCREENSHOTS) {
        await page.evaluate(() => document.fonts.ready);
        await page.locator(".bd-sliders").screenshot({ path: path.join(process.env.NUGUNA_SCREENSHOTS, width + ".png") });
      }
      return page;
    }
    const state = page => page.evaluate(() => PR.studyLesson.state().board.values());
    const action = (page, name) => page.locator('[data-bt-action="' + name + '"]').click();
    const speed = page => page.locator('[data-bt-role="speed"]');
    const presets = page => page.locator('[data-bt-role="presets"]');
    const flush = async page => assert.equal(await page.evaluate(() => PR.study.flush()), true);
    async function compare(page) {
      const before = await state(page);
      await page.locator(".bd-compare").first().click();
      const dialog = page.locator(".st-comparison");
      await dialog.locator(".st-measures").waitFor();
      assert.equal(await dialog.locator(".plot-root").count(), 2);
      const menus = dialog.locator("figcaption select");
      assert.equal(await menus.first().locator("option").count(), 4);
      await menus.first().selectOption("3");
      await menus.last().selectOption("2");
      await dialog.locator(".st-quantity").selectOption("1");
      await dialog.locator(".st-quantity").selectOption("0");
      const maximum = dialog.locator("tbody tr").first();
      await maximum.waitFor();
      const [a, b, delta] = (await maximum.locator("td").allTextContents()).map(Number);
      assert.ok(a === 10 && Math.abs(b - 10.349) < 0.001 && Math.abs(delta - 0.349) < 0.001);
      assert.ok(await dialog.evaluate(el => el.scrollWidth - el.clientWidth <= 2));
      const toggle = dialog.locator('[data-bt-action="toggle"]');
      await dialog.locator(".st-seek").press("Home");
      await toggle.click();
      await page.waitForFunction(() => document.querySelector(".st-seek").valueAsNumber > 0.02);
      await toggle.click();
      if (process.env.NUGUNA_SCREENSHOTS) await dialog.screenshot({
        path: path.join(process.env.NUGUNA_SCREENSHOTS, "comparison-" + page.viewportSize().width + ".png"),
      });
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      assert.deepEqual(await state(page), before);
    }
    await serve(env, async url => {
      const page = await open(url, 1280);
      assert.equal((await state(page)).p, 0);
      await action(page, "save");
      await action(page, "toggle");
      await page.waitForFunction(() => PR.studyLesson.state().board.values().p > 0.02);
      await action(page, "toggle");
      await action(page, "reset");
      await action(page, "step-forward");
      assert.equal((await state(page)).p, 0.01);
      await action(page, "step-back");
      assert.equal((await state(page)).p, 0);
      await page.locator(".is-timeline input").press("End");
      assert.equal((await state(page)).p, 1);
      await page.locator(".is-timeline input").press("Home");
      assert.equal((await state(page)).p, 0);
      await page.evaluate(() => PR.studyLesson.state().board.set({ p: 0.5 }));
      const numbers = await page.locator(".bd-text .bd-live").allTextContents();
      assert.equal(Number(numbers[1]), 10);
      assert.equal(Number(numbers[2]), 40);
      await page.locator(".bd-n-a input").press("ArrowRight");
      assert.equal((await state(page)).a, 46);
      await speed(page).selectOption("0.5");
      await action(page, "save");
      assert.equal(await presets(page).locator("option").count(), 3);
      assert.ok(await presets(page).inputValue());
      await action(page, "reset");
      assert.equal((await state(page)).a, 45);
      assert.equal(await speed(page).inputValue(), "1");
      await compare(page);
      await action(page, "reset");
      assert.deepEqual(await state(page), { a: 45, v: 20, g: 10, p: 0 });
      await flush(page);
      // Count submissions at the actual renderer boundary, not just dependency predictions.
      const draws = await page.evaluate(() => {
        const plot = window.StudyPlot, original = plot.mountPlot;
        const host = document.body.appendChild(document.createElement("div"));
        const calls = [[], []];
        let next = 0, mounted;
        plot.mountPlot = (...args) => {
          const handle = original(...args), i = next++;
          return { ...handle, setValues(values) { calls[i].push(values); handle.setValues(values); } };
        };
        try {
          const doc = StudyBoard.parse("title 실험\n=== one 비교\nt = 0 in [0, 1] step 0.1 { play }\na = 1 in [0, 2]\nplot\n  y = t x\nplot\n  y = a x\n");
          if (doc.errors.length) throw Error(JSON.stringify(doc.errors));
          mounted = StudyBoard.mount(host, doc.steps[0], { quiet: true });
          if (next !== 2) throw Error("Both plot handles must be instrumented");
          for (let i = 1; i <= 30; i++) mounted.set({ t: i / 30 }, false);
          mounted.flush();
          return calls.map(frames => [frames.length, new Set(frames).size]);
        } finally {
          mounted?.destroy();
          plot.mountPlot = original;
          host.remove();
        }
      });
      assert.deepEqual(draws, [[30, 2], [0, 0]]);
      await engines(page);
      await page.close();
    });
    await serve(env, async url => {
      const page = await open(url, 320);
      const overflow = await page.locator(".bd-sliders").evaluate(el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 2, "slider overflow " + overflow);
      await presets(page).selectOption({ index: 1 });
      await action(page, "load");
      assert.deepEqual(await state(page), { a: 46, v: 20, g: 10, p: 0.5 });
      assert.equal(await speed(page).inputValue(), "0.5");
      assert.equal(await page.locator('[data-bt-action="toggle"]').getAttribute("data-bt-state"), "paused");
      await compare(page);
      await action(page, "remove");
      assert.equal(await presets(page).locator("option").count(), 2);
      await presets(page).selectOption({ index: 1 });
      await action(page, "remove");
      assert.equal(await presets(page).locator("option").count(), 1);
      await flush(page);
      await page.close();
      // Reuse the isolated workbook and running server after playback tests finish.
      fs.writeFileSync(sheet, originalSheet);
      const second = path.join(library, pid, "study/boards/p012-02");
      fs.mkdirSync(second);
      fs.writeFileSync(path.join(second, "board.json"), JSON.stringify({ ...board, id: "p012-02" }));
      await require("./study-selection.cjs")(browser, url + "/study/" + pid);
    });
    assert.deepEqual(errors, []);
    console.log("PASS workbook simulation and restart");
  } finally {
    await browser?.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
