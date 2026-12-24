const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const answer = "## 结果\n误差为 2%。器件计算 $y=Wx$。\n\n## 局限\n测试采用室温和固定权重。";
const source = name => fs.readFileSync(path.join(__dirname, "../../easyread/web/js/reader/" + name + ".js"), "utf8");
const settled = () => new Promise(resolve => setImmediate(resolve));

async function reader(threads = [], options = {}) {
  const listeners = new Map(), events = new Map(), nodes = new Map(), requests = [], copied = [], confirmations = [], calls = [];
  let finish;
  const pendingReads = [];
  const panelEvents = new Map();
  const panel = { addEventListener(name, fn) { panelEvents.set(name, fn); }, classList: { add() {}, remove() {} } };
  Object.defineProperty(panel, "innerHTML", {
    get() { return this.html || ""; },
    set(html) {
      this.html = html;
      const ta = { value: (html.match(/<textarea[^>]*>(.*?)<\/textarea>/s) || [])[1] || "", focus() {} };
      nodes.set("#chatInput", ta);
      nodes.set("#chatList", { scrollHeight: 100, scrollTop: 0, clientHeight: 100 });
      // 回答方式按钮：按钮上的 data-style 就是当前选择（standard / brief / deep）
      nodes.set("#chatAnswerStyle", {
        value: (html.match(/data-style="([a-z0-9]+)"/) || [])[1] || "standard",
        disabled: /data-c="style"[^>]* disabled/.test(html),
      });
    },
  });
  nodes.set("#chatpanel", panel);
  nodes.set("#chatSources", { querySelector: () => ({}) });
  const PR = {
    t: (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s,
    state: {}, store: { mode: "server" }, pid: "test", token: "test-token", side: null,
    $: selector => nodes.get(selector) || null,
    on(name, fn) { events.set(name, fn); }, openSide(side) { this.side = side; },
    dockVisible(side) { return this.side === side; }, closeDockTab() { this.side = null; },
    readingBlock: () => null, blockById: {}, myNotes: () => [],
    api: async (url, opts) => { calls.push([url, opts?.body]); return options.api?.(url, opts?.body) || ({ threads: structuredClone(threads), models: [{ id: "m", label: "Model" }, { id: "m2", label: "Other model" }], default: "m", answer_prompts: options.prompts }); },
    confirm: async opts => { confirmations.push(opts); return true; },
    nowIso: () => "2026-01-01T00:00:00Z", shortTime: () => "today", autosize() {}, imageUrl: name => "/p/test/" + name,
    esc: text => String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), icon: () => "", logo: () => "", md: text => text, mdBlocks: text => text,
    throttle: fn => fn, debounce: fn => fn, usageChip: () => "", usagePop: () => "", toast() {},
  };
  // Input behavior is exercised with the real editor in the browser regression.
  PR.createChatComposer = st => ({
    read: () => nodes.get("#chatInput")?.value ?? st.draft,
    write(value) { st.draft = value; if (nodes.has("#chatInput")) nodes.get("#chatInput").value = value; },
    mount() { nodes.get("#chatInput").value = st.draft; }, focus() {},
  });
  if (options.markup) {
    const ctx = { window: { PR }, URL, katex: require("../../easyread/web/vendor/katex/katex.min.js") };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/vendor/markdown-it.js"), "utf8"), ctx);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/common/markup.js"), "utf8"), ctx);
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/common/settings-models.js"), "utf8"), { window: { PR } });
  vm.runInNewContext(source("chat-effort"), { window: { PR } });
  vm.runInNewContext(source("surfaces"), { window: { PR } });
  PR.surfaces.add({ id: "paper", cite: a => !!PR.blockById[a] || a === "head", go: a => PR.jumpTo("b-" + a) });
  vm.runInNewContext(source("chat-answer-styles") + "\n" + source("pick") + "\n" + source("chat-list") + "\n" + source("chat-images") + "\n" + source("chat-documents") + "\n" + source("chat-sources") + "\n" + source("chat-references") + "\n" + source("chat"), {
    window: { PR, addEventListener() {} },
    document: { addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); } },
    navigator: { clipboard: { async writeText(text) { copied.push(text); } } },
    setTimeout() {}, AbortController, TextDecoder,
    FileReader: class { readAsDataURL(file) { this.result = file.data; if (options.slowImages) pendingReads.push(() => this.onload()); else this.onload(); } },
    fetch: async (url, opts) => {
      requests.push(JSON.parse(opts.body));
      if (options.failFirst && requests.length === 1) return new Response(JSON.stringify({ error: "连接失败" }), { status: 400 });
      return new Response(new ReadableStream({
        start(ctrl) {
          opts.signal.addEventListener("abort", () => ctrl.error(Object.assign(new Error("Stopped"), { name: "AbortError" })));
          finish = () => {
            const events = [{ thread: "new", model: "Model", answer_style: requests.at(-1).answer_style },
              { t: answer }, { done: true, id: "answer" }];
            ctrl.enqueue(new TextEncoder().encode(events.map(e => JSON.stringify(e) + "\n").join("")));
            ctrl.close();
          };
        },
      }));
    },
  });
  const dispatch = async (name, target) => { for (const fn of listeners.get(name) || []) await fn({ target }); };
  const action = (name, card, row, data) => ({ dataset: Object.assign({ c: name, m: name === "model" ? "m2" : undefined }, data), closest: selector => {
    if (selector === "#chatpanel") return panel;
    if (selector === "[data-c]") return actionTarget;
    if (selector === ".cm.ai") return card;
    if (selector === ".ch-thread[data-t]") return row;
    return null;
  } });
  let actionTarget;
  const click = (name, card, row, data) => { actionTarget = action(name, card, row, data); return dispatch("click", actionTarget); };
  const selectThread = id => {
    const row = { dataset: { t: id } };
    return dispatch("click", { closest: selector => selector.includes(".ch-thread[data-t]") ? row : selector === "#chatpanel" ? panel : null });
  };
  PR.toggleChat(true);
  await settled();
  const setStyle = async value => {
    if (nodes.get("#chatAnswerStyle").value === value) return;
    await click("style");                                        // 打开回答方式菜单
    await click("style-pick", null, null, { s: value });          // 选一档
  };
  return { calls, PR, panel, nodes, requests, copied, confirmations, dispatch, click, selectThread, setStyle,
    drop: files => panelEvents.get("drop")({ dataTransfer: { files }, preventDefault() {}, stopPropagation() {} }),
    choose: files => panelEvents.get("change")({ target: { id: "chatFileInput", files } }),
    finishImages: () => pendingReads.splice(0).forEach(done => done()),
    paste: files => { let prevented = false; return Promise.resolve(panelEvents.get("paste")({ target: { id: "chatInput" }, clipboardData: { items: files.map(file => ({ kind: "file", type: file.type, getAsFile: () => file })) }, preventDefault: () => { prevented = true; } })).then(() => prevented); },
    emit: async name => { await events.get(name)(); await settled(); }, finish: () => finish() };
}

test("answer quote chips preserve drafts, deduplicate, and mix with paper references", async () => {
  const r = await reader();
  const quote = "回答中的公式 $e^x$。";
  r.nodes.get("#chatInput").value = "为什么？";
  r.PR.chatQuote(quote); r.PR.chatQuote(quote);
  r.PR.chatQuote("另一条回答");
  assert.equal((r.panel.innerHTML.match(/class="chip-ctx"/g) || []).length, 2);
  assert.equal(r.nodes.get("#chatInput").value, "为什么？");
  await r.click("unref", null, null, { i: "1" });
  r.PR.blockById.p1 = { type: "para" };
  r.PR.chatAsk({ anchor: "p1", quote: "论文正文" });
  await settled();
  assert.equal((r.panel.innerHTML.match(/class="chip-ctx"/g) || []).length, 2);
  const sending = r.click("send"); await settled();
  assert.equal(r.requests[0].text, "为什么？\n\n引用 AI 回答：\n\n> " + quote);
  assert.deepEqual(r.requests[0].refs, [{ anchor: "p1", quote: "论文正文" }]);
  assert.equal(r.requests[0].anchor, "p1");
  assert.equal(r.requests[0].context_scope, "selection");
  r.finish(); await sending;
  assert.doesNotMatch(r.panel.innerHTML, /class="chip-ctx"/);
});

test("failed sends retain answer quote chips without putting them into the draft or duplicating retries", async () => {
  const r = await reader([], { failFirst: true });
  r.nodes.get("#chatInput").value = "继续解释";
  r.PR.chatQuote("原回答 $x_i$。");
  await r.click("send");
  assert.equal(r.nodes.get("#chatInput").value, "继续解释");
  assert.match(r.panel.innerHTML, /class="chip-ctx"/);
  assert.deepEqual(r.requests[0].refs, []);
  assert.equal(r.requests[0].context_scope, "paper");
  const retry = r.click("send"); await settled();
  assert.equal(r.requests[1].text, r.requests[0].text);
  r.finish(); await retry;
  r.PR.chatQuote("下一条回答");
  await r.click("new");
  assert.doesNotMatch(r.panel.innerHTML, /class="chip-ctx"/);
});

test("dropped documents reach the request and a new thread clears picked attachments", async () => {
  const r = await reader();
  const file = { name: "notes.txt", size: 4, data: "data:text/plain;base64,bm90ZQ==" };
  await r.drop([file]);
  assert.match(r.panel.innerHTML, /notes\.txt/);
  const sending = r.click("send");
  await settled();
  assert.deepEqual(r.requests[0].documents, [{ name: "notes.txt", data: "bm90ZQ==" }]);
  r.finish(); await sending;
  r.choose([file]); await settled();
  await r.click("new");
  assert.doesNotMatch(r.panel.innerHTML, /notes\.txt/);
});

test("the answer-style button opens a menu and every mode reaches the request", async () => {
  const r = await reader();
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "standard");
  const modes = [["brief", "简短"], ["easy", "浅显讲解"], ["deep", "深入推敲"], ["standard", "基本说明"]];
  for (const [value, label] of modes) {
    await r.setStyle(value);
    assert.equal(r.nodes.get("#chatAnswerStyle").value, value);
    assert.ok(r.panel.innerHTML.includes("<span>" + label + "</span>"), "按钮上应显示 " + label);
  }
  // 菜单里都在，每项有一句说明，选中的那档打勾
  await r.click("style");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "standard");
  for (const [value, label] of modes) {
    assert.ok(r.panel.innerHTML.includes('data-s="' + value + '"'), "菜单里应有 " + label);
  }
  assert.ok(r.panel.innerHTML.includes('aria-pressed="true" data-s="standard"'));
  assert.ok(r.panel.innerHTML.includes("<small>只说结论和重要的数字、条件</small>"));
  assert.ok(!r.panel.innerHTML.includes('data-s="hint"'), "只给提示是习题集的方式");
  await r.setStyle("deep");
  r.nodes.get("#chatInput").value = "这个设计为什么长这样";
  const sending = r.click("send");
  await settled();
  assert.equal(r.requests[0].answer_style, "deep");
  r.finish();
  await sending;
  assert.ok(r.panel.innerHTML.includes('class="cm-style">深入推敲</span>'));
});

test("a picked style reaches the request, stays fixed during streaming, and copies the complete Chinese answer", async () => {
  const r = await reader();
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "standard");
  r.nodes.get("#chatInput").value = "总结论文";
  await r.setStyle("brief");
  assert.equal(r.nodes.get("#chatInput").value, "总结论文");
  const sending = r.click("send");
  await settled();
  assert.equal(r.requests[0].answer_style, "brief");
  assert.equal(r.nodes.get("#chatAnswerStyle").disabled, true);
  await r.setStyle("standard");
  r.finish();
  await sending;
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  assert.equal(r.nodes.get("#chatAnswerStyle").disabled, false);
  assert.ok(r.panel.innerHTML.includes('class="cm-style">简短</span>'));
  assert.match(r.panel.innerHTML, /<button class="[^"]*\bon\b[^"]*" data-c="style" data-style="brief"/);
  assert.ok(!r.panel.innerHTML.includes("英文在前"));
  assert.ok(r.panel.innerHTML.includes(answer));
  await r.click("copy", { dataset: { id: "answer" } });
  assert.deepEqual(r.copied, [answer]);
});

test("each saved conversation restores its style; a new conversation starts in the remembered one", async () => {
  const r = await reader([
    { id: "ste", title: "STE", answer_style: "brief", messages: [{ id: "a", role: "assistant", content: answer, answer_style: "brief" }] },
    { id: "old", title: "Old", messages: [{ id: "b", role: "assistant", content: "旧回答" }] },
  ]);
  await r.selectThread("ste");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  assert.ok(r.panel.innerHTML.includes("cm-style"));
  await r.selectThread("old");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "standard");
  assert.ok(!r.panel.innerHTML.includes("cm-style"));
  await r.selectThread("ste");
  await r.click("new");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "standard");
});

test("saved formulas render in answers, questions and thread titles without rewriting copy content", async () => {
  const content = String.raw`积分：\[\frac{1}{L}\int_0^L e^{-(a+j\beta)z}\,dz\]`;
  const r = await reader([{ id: "formula", title: String.raw`$\alpha$ 的解释 <img src=x>`, answer_style: "brief", messages: [
    { id: "q", role: "user", content: String.raw`解释 \(\alpha\)。` },
    { id: "a", role: "assistant", content, answer_style: "brief" },
  ] }], { markup: true });
  await r.selectThread("formula");
  assert.equal((r.panel.innerHTML.match(/class="katex"/g) || []).length, 3);
  assert.ok(r.panel.innerHTML.includes('class="katex-display"'));
  assert.ok(r.panel.innerHTML.includes("&lt;img src=x&gt;"));
  assert.ok(!r.panel.innerHTML.includes("<img"));
  await r.click("list");
  assert.equal((r.panel.innerHTML.match(/class="katex"/g) || []).length, 4);
  await r.click("copy", { dataset: { id: "a" } });
  assert.deepEqual(r.copied, [content]);
});

test("switching conversation during a streamed answer cannot change the visible mode", async () => {
  const r = await reader([{ id: "old", title: "Old", messages: [] }]);
  await r.setStyle("brief");
  r.nodes.get("#chatInput").value = "question";
  const sending = r.click("send");
  await settled();
  await r.selectThread("old");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  r.finish();
  await sending;
  assert.ok(r.panel.innerHTML.includes(answer));
});

test("saving model settings keeps the chosen mode and unsent draft", async () => {
  const r = await reader([{ id: "old", title: "Old", answer_style: "standard", messages: [] }]);
  await r.selectThread("old");
  await r.setStyle("brief");
  r.nodes.get("#chatInput").value = "还没发送的问题";
  await r.emit("settings-saved");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  assert.equal(r.nodes.get("#chatInput").value, "还没发送的问题");
});

test("saving settings during an answer cannot discard the active conversation", async () => {
  const r = await reader();
  await r.setStyle("brief");
  r.nodes.get("#chatInput").value = "正在回答的问题";
  const sending = r.click("send");
  await settled();
  await r.emit("settings-saved");
  assert.ok(r.panel.innerHTML.includes("正在回答的问题"));
  assert.equal(r.nodes.get("#chatAnswerStyle").disabled, true);
  r.finish();
  await sending;
  assert.ok(r.panel.innerHTML.includes(answer));
});

test("the selected model and mode return together when switching back to a conversation", async () => {
  const r = await reader([
    { id: "first", title: "First", model: "m", messages: [] },
    { id: "second", title: "Second", model: "m", messages: [] },
  ]);
  await r.selectThread("first");
  await r.setStyle("brief");
  await r.click("model");
  r.nodes.get("#chatInput").value = "用另一模型回答";
  const sending = r.click("send");
  await settled();
  assert.equal(r.requests[0].model, "m2");
  r.finish();
  await sending;
  await r.selectThread("second");
  await r.selectThread("first");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  assert.ok(r.panel.innerHTML.includes('title="换模型和思考强度">Other model'));
});

test("a streamed conversation cannot be deleted; stopping enables a new conversation", async () => {
  const r = await reader([{ id: "old", title: "Old", messages: [] }]);
  await r.selectThread("old");
  await r.setStyle("brief");
  r.nodes.get("#chatInput").value = "正在回答的问题";
  const sending = r.click("send");
  await settled();
  await r.click("del", null, { dataset: { t: "old" } });
  assert.ok(!r.calls.some(([url]) => url.endsWith("/chat/delete")));
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  await r.click("stop");
  await sending;
  assert.equal(r.nodes.get("#chatAnswerStyle").disabled, false);
  assert.ok(r.panel.innerHTML.includes("已停止"));
  await r.click("new");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
});

test("a failed first question can be left for a new conversation and retried without leaking a local ID", async () => {
  const r = await reader([], { failFirst: true });
  await r.setStyle("brief");
  r.nodes.get("#chatInput").value = "失败的问题";
  await r.click("send");
  assert.ok(r.panel.innerHTML.includes("连接失败"));
  await r.click("list");
  const localId = r.panel.innerHTML.match(/data-t="([^"]*)"/)[1];
  await r.click("new");
  assert.ok(!r.panel.innerHTML.includes("失败的问题"));
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  await r.selectThread(localId);
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "brief");
  r.nodes.get("#chatInput").value = "重试问题";
  const sending = r.click("send");
  await settled();
  assert.equal(r.requests[1].thread, null);
  r.finish();
  await sending;
  assert.ok(r.panel.innerHTML.includes(answer));
});

test("thinking effort lives in the model menu and shows on the model button once chosen", async () => {
  const r = await reader([], {});
  r.PR.state.models = null;
  await r.click("menu");
  assert.ok(r.panel.innerHTML.includes('class="ch-effort-sec"'));
  assert.ok(!r.panel.innerHTML.includes("ch-effort-pop"));
  assert.ok(!r.panel.innerHTML.includes("ch-model-effort"));
  const b = { dataset: { c: "effort-level", effort: "high" }, closest: (sel) => sel === "[data-c]" ? b : sel === "#chatpanel" ? r.panel : null };
  await r.dispatch("click", b);
  assert.ok(r.panel.innerHTML.includes('class="ch-effort-sec"'), "menu stays open");
  assert.match(r.panel.innerHTML, /ch-model-effort"> · 高/);
  r.nodes.get("#chatInput").value = "问题";
  const sending = r.click("send");
  await settled();
  assert.equal(r.requests[0].chat_options.reasoning_effort, "high");
  r.finish(); await sending;
});

const pastedImage = { type: "image/png", size: 20, data: "data:image/png;base64,aW1hZ2U=" };
test("pending image reads cannot enter a new or different conversation", async () => {
  for (const switchThread of [false, true]) {
    const r = await reader([{ id: "saved", title: "Saved", messages: [] }], { slowImages: true });
    const pending = r.paste([pastedImage]);
    if (switchThread) await r.selectThread("saved"); else await r.click("new");
    r.finishImages(); await pending;
    assert.ok(!r.panel.innerHTML.includes(pastedImage.data));
    const next = r.paste([pastedImage]);
    r.finishImages(); await next;
    assert.ok(r.panel.innerHTML.includes(pastedImage.data));
  }
});

test("clipboard images preview, can be removed, and travel with an image-only question", async () => {
  const r = await reader();
  assert.ok(!r.panel.innerHTML.includes('class="ch-images"'));
  assert.equal(await r.paste([pastedImage]), true);
  assert.ok(r.panel.innerHTML.includes(pastedImage.data));
  assert.ok(r.panel.innerHTML.includes('aria-label="移除图片 1"'));
  await r.click("unimage", null, null, { i: "0" });
  assert.ok(!r.panel.innerHTML.includes(pastedImage.data));
  await r.paste([pastedImage]);
  const sending = r.click("send"); await settled();
  assert.equal(r.requests[0].text, "请解释这张图片。");
  assert.deepEqual(r.requests[0].images, [pastedImage.data]);
  r.finish(); await sending;
});

test("paste validation retains text and failed sends retain images until a new conversation", async () => {
  const r = await reader([], { failFirst: true });
  r.nodes.get("#chatInput").value = "Keep this question";
  assert.equal(await r.paste([]), false, "plain text stays with the browser");
  await r.paste(Array(5).fill(pastedImage));
  assert.ok(r.panel.innerHTML.includes('role="alert"'));
  assert.ok(r.panel.innerHTML.includes("最多添加 4 张"));
  assert.equal(r.nodes.get("#chatInput").value, "Keep this question");
  await r.paste([{ ...pastedImage, type: "image/svg+xml" }]);
  assert.ok(r.panel.innerHTML.includes("仅支持 PNG"));
  await r.paste([{ ...pastedImage, size: 9 * 1024 * 1024 }]);
  assert.ok(r.panel.innerHTML.includes("单张最多 8 MB"));
  await r.paste([pastedImage]); await r.click("send");
  assert.equal(r.nodes.get("#chatInput").value, "Keep this question");
  assert.ok(r.panel.innerHTML.includes('data-c="unimage"'));
  await r.click("new");
  assert.equal(r.nodes.get("#chatInput").value, "");
  assert.ok(!r.panel.innerHTML.includes('data-c="unimage"'));
});

test("saved attachments use scoped URLs and malformed image paths are ignored", async () => {
  const image = "chat-media/" + "a".repeat(32) + ".png";
  const r = await reader([{ id: "saved", title: "With image", messages: [{ role: "user", content: "Look", images: [image, "../../config.json", "javascript:alert(1)"] }] }]);
  await r.selectThread("saved");
  assert.ok(r.panel.innerHTML.includes('/p/test/' + image));
  assert.ok(!r.panel.innerHTML.includes("../../config.json"));
  assert.ok(!r.panel.innerHTML.includes("javascript:alert"));
});

test("the picked style is remembered for this mode only, and templates show where they belong", async () => {
  const prompts = { templates: [{ id: "custom-a", name: "表格", prompt: "p", where: "both" }, { id: "custom-b", name: "习题用", prompt: "p", where: "study" }], defaults: { paper: "easy", study: "hint" } };
  const r = await reader([], { prompts });
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "easy");
  await r.click("style");
  assert.ok(r.panel.innerHTML.includes('data-s="custom-a"') && !r.panel.innerHTML.includes('data-s="custom-b"'));
  await r.setStyle("deep");
  assert.deepEqual(JSON.parse(JSON.stringify(r.calls.at(-1))), ["/api/chat/templates", { action: "default", mode: "paper", id: "deep" }]);
  await r.click("new");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "deep");
});

test("deleting the open conversation leaves a new one and offers undo", async () => {
  const thread = { id: "old", title: "Old", updated: "2026-01-01", answer_style: "deep", messages: [] };
  const r = await reader([thread], { api: (url, body) => url.endsWith("/delete") ? { deleted: body.threads, busy: [], batch: "b1", threads: [], trash: [{ id: "old", title: "Old", count: 0 }] }
    : url.endsWith("/restore") ? { restored: ["old"], threads: [thread], trash: [] } : null });
  const toasts = []; r.PR.toast = (text, action) => toasts.push([text, action]);
  await r.selectThread("old");
  await r.click("del", null, { dataset: { t: "old" } });
  await settled();
  assert.equal(r.confirmations.length, 0);
  assert.deepEqual([toasts[0][0], toasts[0][1].label, r.nodes.get("#chatAnswerStyle").value], ["已删除 1 个对话", "撤销", "standard"]);
  toasts[0][1].fn(); await settled();
  assert.equal(toasts[1][0], "已恢复 1 个对话");
  await r.selectThread("old");
  assert.equal(r.nodes.get("#chatAnswerStyle").value, "deep");
});
