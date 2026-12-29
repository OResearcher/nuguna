// The fixture has three problems, two with saved explanations. All writes use the isolated library.
const assert = require("node:assert/strict");

module.exports = async function selection(browser, url) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });
  const drops = [], errors = [];
  page.setDefaultTimeout(9000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", request => {
    if (request.url().endsWith("/study/drop")) drops.push(request.postDataJSON());
  });
  await page.goto(url);
  await page.waitForFunction(() => !!window.PR?.study?.data);
  await page.evaluate(() => PR.study.go({ mode: "find" }));
  const pick = n => page.locator('[data-pickone="p012-0' + n + '"]');
  const drop = page.locator('.sf-bar [data-do="drop"]');
  const choose = action => page.locator('[data-cf="' + action + '"]').click();
  const state = () => page.evaluate(() => PR.study.data.problems.map(p => [p.id, p.lesson]));
  const before = await state();
  assert.equal(before.length, 3);
  await pick(3).check();
  assert.equal(await drop.count(), 0);
  await pick(1).check();
  await pick(2).check();
  assert.equal(await drop.textContent(), "해설 지우기 2");
  assert.ok(await page.locator(".sf-bar").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  const search = page.locator(".sf-search");
  await search.fill("no-matches-here");
  await drop.click();
  assert.match(await page.locator(".cf-body").innerText(), /보이지 않는 해설 2개/);
  await choose("no");
  assert.equal(drops.length, 0);
  await search.fill("");
  assert.equal(await page.locator("[data-pickone]:checked").count(), 3);
  await drop.click();
  assert.match(await page.locator(".cf-title").textContent(), /해설 2개/);
  await choose("ok");
  await page.locator("#toast.open button").waitFor();
  assert.deepEqual(drops, [{ problems: ["p012-01", "p012-02"], stop: false }]);
  assert.equal(await drop.count(), 0);
  assert.ok(await pick(3).isChecked());
  assert.deepEqual(await state(), before.map(([id]) => [id, false]));
  await page.locator("#toast.open button").click();
  await page.waitForFunction(() => PR.study.data.problems.filter(p => p.lesson).length === 2);
  assert.deepEqual(await state(), before);

  // Model a pending regeneration in the UI without dispatching a real job.
  await pick(1).check();
  await pick(2).check();
  await page.evaluate(() => PR.study.data.jobs.push({ kind: "lesson", key: "p012-01", state: "queued" }));
  await drop.click();
  assert.ok(await page.locator(".confirm[open]").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await choose("alt");
  await page.locator("#toast.open button").waitFor();
  assert.deepEqual(drops[1], { problems: ["p012-02"], stop: false });
  assert.ok(await pick(1).isChecked());
  assert.equal(await drop.textContent(), "해설 지우기 1");
  await page.evaluate(() => PR.study.data.jobs.push({ kind: "lesson", key: "p012-01", state: "running" }));
  await drop.click();
  assert.equal(await page.locator('[data-cf="alt"]').count(), 0);
  assert.equal(await page.locator('[data-cf="ok"]').textContent(), "멈추고 지우기");
  await choose("ok");
  await drop.waitFor({ state: "detached" });
  assert.deepEqual(drops[2], { problems: ["p012-01"], stop: true });
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS multi-select explanation deletion, undo and skip");
};
