/* 실험 영상 저장（board-artifact.js）: 누를 때만 데스크톱에 맡기고, 진행·마치기·취소를 카드에서 보여 준다 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const read = (p) => fs.readFileSync(path.resolve(__dirname, "../..", p), "utf8");
const item = (id = "a") => ({ id: id.repeat(64), kind: "artifact", version: 1, title: "회전 자기장", description: "반대로 돌아요.",
  files: { "main.js": "1" }, libraries: [], image: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBD" });
const t = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((ok) => setImmediate(ok)); };

class El {
  constructor(tag, page) { Object.assign(this, { localName: tag, page, attrs: {}, children: [], on: {}, text: "", hidden: false, writes: 0 }); }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join("") : this.text; }
  set textContent(v) { this.children = []; this.text = String(v); this.writes++; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
  append(...nodes) { this.children.push(...nodes); }
  contains(n) { return n === this || this.children.some((c) => c.contains(n)); }
  focus() { this.page.activeElement = this; }
  addEventListener(k, f) { (this.on[k] ||= []).push(f); }
  click() { this.focus(); (this.on.click || []).forEach((f) => f({})); }
}
const walk = (n) => n.children.flatMap((c) => [c, ...walk(c)]);

/* 시계는 손으로 돌린다: tick() 한 번이 진행을 한 번 묻는 간격 */
function load(answer) {
  const page = { activeElement: null }, timers = new Map(), calls = [];
  Object.assign(page, { createElement: (tag) => new El(tag, page), createElementNS: (_, tag) => new El(tag, page) });
  let serial = 0;
  const ctx = vm.createContext({ document: page, setTimeout: (f) => { timers.set(++serial, f); return serial; }, clearTimeout: (id) => timers.delete(id) });
  ctx.window = ctx.self = ctx;
  if (answer) ctx.easyreadDesktop = { studyTools: (request) => { calls.push(request); return answer(request); } };
  vm.runInContext(read("easyread/web/js/study/board-artifact.js"), ctx);
  const show = (data = item(), opts) => {
    const host = new El("div", page);
    ctx.StudyBoardArtifact.mount(host, data, t, opts);
    const buttons = walk(host).filter((n) => n.localName === "button"), by = (cls) => walk(host).find((n) => (n.attrs.class || "").split(" ").includes(cls));
    const panel = by("ba-video"), status = panel?.children[0];
    return { host, panel, status, save: buttons[1], finish: buttons[2], cancel: buttons[3], buttons, row: by("ba-video-row"), bar: by("ba-progress"), time: by("ba-time") };
  };
  const tick = async () => { const list = [...timers.values()]; timers.clear(); list.forEach((f) => f()); await flush(); };
  return { page, calls, show, tick, timers };
}

function desktop() {
  const state = { view: { stage: "waiting", elapsed: 0, limit: 30000 } };
  return { state, answer: ({ action }) => action === "exportArtifact" ? new Promise((ok, no) => Object.assign(state, { ok, no })) : Promise.resolve(state.view) };
}

test("눌러야만 시작하고, 단계와 진행을 보여 준 뒤 저장을 알린다", async () => {
  const { state, answer } = desktop(), { calls, show, tick, timers } = load(answer), data = item(), card = show(data);
  await flush();
  assert.deepEqual([calls.length, card.panel.hidden, card.save.type, card.save.textContent], [0, true, "button", "保存视频"]);
  assert.equal(card.save.attrs["aria-describedby"], walk(card.host).find((n) => n.localName === "h2").id);
  card.save.click(); card.save.click(); await flush();
  const [{ action, ticket, artifact }] = calls;
  assert.deepEqual([calls.length, action, artifact === data, /^[A-Za-z0-9-]{8,64}$/.test(ticket)], [1, "exportArtifact", true, true]);
  assert.deepEqual([card.panel.hidden, card.save.attrs["aria-disabled"], card.save.disabled], [false, "true", undefined], "포커스를 잃지 않는다");
  assert.deepEqual([card.status.attrs.role, card.status.textContent, card.bar.attrs["aria-label"]], ["status", "请选择视频的保存位置。", "录制进度"]);
  assert.equal(card.finish.attrs["aria-disabled"], "true", "녹화 전에는 마칠 것이 없다");
  state.view = { stage: "recording", elapsed: 1900, limit: 30000 }; await tick();
  assert.deepEqual([card.bar.attrs.value, card.bar.attrs.max, card.time.textContent, card.finish.attrs["aria-disabled"]], ["1", "30", "已录制 1 秒，最长 30 秒", undefined]);
  const writes = card.status.writes;
  state.view = { stage: "recording", elapsed: 5000, limit: 30000 }; await tick(); await tick();
  assert.deepEqual([card.bar.attrs.value, card.status.writes], ["5", writes], "상태 글은 단계가 바뀔 때만 읽힌다");
  card.finish.click(); card.finish.click(); await flush();
  assert.equal(calls.filter((c) => c.action === "finishExport" && c.ticket === ticket).length, 1);
  state.view = { stage: "saving", elapsed: 5000, limit: 30000 }; await tick();
  assert.deepEqual([card.status.textContent, card.cancel.attrs["aria-disabled"]], ["正在保存视频…", "true"]);
  state.ok({ ok: true }); await flush();
  assert.deepEqual([card.status.textContent, card.row.hidden, card.save.attrs["aria-disabled"], timers.size], ["视频已保存。", true, undefined, 0]);
  assert.ok(calls.every((c) => Object.keys(c).every((k) => ["action", "ticket", "artifact"].includes(k))), "경로를 보내지 않는다");
});

test("취소하면 포커스를 시작 단추로 돌려주고, 다시 그린 카드가 이어받는다", async () => {
  const { state, answer } = desktop(), { page, calls, show, tick } = load(answer), first = show();
  first.save.click(); await flush();
  state.view = { stage: "recording", elapsed: 3000, limit: 30000 }; await tick();
  const second = show(), other = show(item("b"));
  assert.deepEqual([second.panel.hidden, second.save.attrs["aria-disabled"], second.time.textContent, other.panel.hidden], [false, "true", "已录制 3 秒，最长 30 秒", true]);
  second.save.click(); second.cancel.click(); second.cancel.click(); await flush();
  assert.deepEqual(calls.map((c) => c.action).filter((a) => a !== "exportProgress"), ["exportArtifact", "cancelExport"]);
  assert.equal(page.activeElement, second.cancel);
  state.ok({ ok: false, text: "Program cancelled" }); await flush();
  assert.equal(page.activeElement, second.save);
  for (const card of [first, second]) assert.deepEqual([card.status.textContent, card.status.attrs.class, card.save.attrs["aria-disabled"]], ["已取消保存视频。", "ba-video-status", undefined]);
  first.save.click(); await flush();
  assert.equal(new Set(calls.filter((c) => c.action === "exportArtifact").map((c) => c.ticket)).size, 2);
});

test("실패한 까닭을 화면에 보이고, 모르는 글과 IPC 오류는 보이지 않는다", async () => {
  const fallback = "没能录制实验。请重试或让 AI 检查实验。";
  for (const [text, shown] of [["Programs disabled", "保存实验视频需要在代码权限中允许 JavaScript。"], ["Permission declined", "未获运行许可。"], ["Video export in progress", "另一个视频正在保存，请稍后再试。"],
    ["The experiment closed its window", "录制窗口已关闭，视频没有保存。"], ["Unsupported video file name", "请使用以 .webm 结尾的文件名。"],
    ["The video could not be saved", "没能保存视频。请检查磁盘空间和文件夹权限后重试。"], ["C:/Users/secret", fallback], [null, fallback]]) {
    const { state, answer } = desktop(), { show } = load(answer), card = show();
    card.save.click(); await flush();
    if (text === null) state.no(new Error("Error invoking remote method")); else state.ok({ ok: false, text });
    await flush();
    assert.deepEqual([card.status.textContent, card.status.attrs.class, card.save.attrs["aria-disabled"]], [shown, "br-issue ba-error", undefined]);
  }
});

test("데스크톱이 아니면 단추가 없고, 숨은 보드 검사에서는 눌러도 시작하지 않는다", async () => {
  assert.equal(load().show().buttons.length, 0);
  const { calls, show } = load(async () => ({ ok: true })), card = show(item(), { live: false });
  assert.deepEqual([card.buttons.length, card.panel.hidden], [2, true], "배치는 배우기 화면과 같다");
  card.save.click(); await flush();
  assert.equal(calls.length, 0);
});

test("카드에 보이는 모든 글이 세 언어로 번역되어 있다", () => {
  const source = read("easyread/web/js/study/board-artifact.js"), keys = [...source.matchAll(/\bt\("([^"]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 25);
  for (const lang of ["ko", "en", "zh-Hant"]) {
    const words = JSON.parse(read(`easyread/web/i18n/${lang}.json`));
    for (const key of keys) {
      assert.ok(words[key], `${lang}: ${key}`);
      assert.deepEqual(words[key].match(/\{\w+\}/g)?.sort(), key.match(/\{\w+\}/g)?.sort(), `${lang}: ${key}`);
    }
  }
});
