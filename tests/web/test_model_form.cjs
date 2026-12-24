// 모델 추가·수정 화면: 고른 곳에 따라 목록을 불러오고, 카드와 키가 제자리에 저장되는지 본다.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");

const PRESETS = [
  { id: "deepseek", name: "DeepSeek", base_url: "https://api.deepseek.com/v1", key: true, region: "cn" },
  { id: "opencode-go", name: "OpenCode Go", base_url: "https://o.example/v1", list_url: "https://o.example/list", key: true, region: "intl" },
  { id: "zhipu", name: "Zhipu", base_url: "https://z.example/v1", key: true, region: "cn" },
  { id: "ollama", name: "Ollama", base_url: "http://127.0.0.1:11434/v1", key: false, region: "local" }];

function open(lists = {}, cfg = {}) {
  const calls = [], toasts = [], slots = { "[data-mp-models]": { innerHTML: "" }, "[data-mp-depth]": { innerHTML: "" } };
  const dialog = { addEventListener() {} };
  const PR = { t: (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), esc: String, icon: () => "", settingsTabs: {}, toast: (x) => toasts.push(x), $$: () => [],
    opt: (l, v) => l.map(([k, n]) => `<option value="${k}"${k === v ? " selected" : ""}>${n}</option>`).join(""),
    $: (sel) => sel === "#settingsDlg" ? dialog : slots[sel] || null,
    api: async (url, o) => { calls.push([url, o.body]); const r = lists[o.body.engine === "openai" ? o.body.preset || o.body.connection || o.body.base_url : o.body.engine]; return typeof r === "function" ? r(o.body) : r || { models: [] }; } };
  const context = { window: { PR, addEventListener() {} }, document: { addEventListener() {} }, location: { search: "" }, URLSearchParams, URL, setTimeout, clearTimeout };
  for (const name of ["settings-rows", "settings", "settings-models", "settings-connections", "settings-model-form", "settings-translation", "settings-chat"]) {
    vm.runInNewContext(fs.readFileSync(`easyread/web/js/common/${name}.js`, "utf8"), context);
  }
  const cli = (id, name) => ({ id, name, installed: true, install_url: "https://x" });
  const s = Object.assign(PR.settingsState, { presets: PRESETS, found: {}, models: {}, sources: [cli("claude", "Claude Code"), cli("opencode", "OpenCode"), { ...cli("grok", "Grok"), installed: false }],
    locals: [{ id: "ollama", name: "Ollama", running: true, count: 2 }, { id: "vllm", name: "vLLM", running: false, install_url: "https://v" }],
    cfg: { engine: "claude", claude: { model: "opus" }, codex: {}, opencode: {}, grok: {}, openai: { saved_keys: [], ...cfg } }, transChecked: true,
    chat: { models: [{ id: "a", engine: "claude", model: "opus", name: "Claude" }], default: "a" } });
  PR.settingsRender = () => {};
  PR.saveModelSettings = () => { s.saved = JSON.parse(JSON.stringify(PR.settingsTabs.engine.collect(s))); };
  PR.menu = (_, items) => { s.menu = items; };
  const at = (key, dataset) => ({ target: { dataset, closest: (sel) => sel === `[${key}]` ? { dataset } : null } });
  const press = (key, dataset = {}) => PR.settingsTabs.chat.click(at(key, dataset), s);
  const pick = (name, value) => PR.settingsTabs.chat.change({ target: { name, value, dataset: {}, matches: () => false } }, s);
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const from = async (source) => { await press("data-cm", { cm: "add" }); await press("data-mp-source", { mpSource: source }); await settle(); };
  return { PR, s, calls, toasts, slots, press, pick, settle, from, add: () => press("data-cm", { cm: "ok" }), last: () => s.chat.models[s.chat.models.length - 1] };
}

test("sources: installed tools, running local models, keyed services first, the rest folded", async () => {
  const { PR, s, press } = open({}, { saved_keys: ["zhipu"], custom_apis: [{ id: "c1", name: "Lab", base_url: "https://lab.example/v1", api: "chat" }] });
  await press("data-cm", { cm: "add" });
  const html = PR.settingsTabs.chat.render(s), order = [...html.matchAll(/data-mp-source="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ["cli:claude", "cli:opencode", "api:ollama", "conn:c1|https://lab.example/v1", "api:zhipu", "api:deepseek", "api:opencode-go", "new"]);
  assert.match(html, /href="https:\/\/v"/);
});

test("an installed agent offers its own models and levels and can be used right away", async () => {
  const { s, slots, pick, from, add, last } = open({ opencode: { models: [{ id: "p/one", name: "One", group: "P", vision: false, levels: ["low", "ultra"] }, { id: "p/two", name: "Two", levels: [] }], default: "p/one" } });
  await from("cli:opencode");
  assert.match(slots["[data-mp-models]"].innerHTML, /只能读文字/);
  pick("mpModel", "p/one");
  assert.match(slots["[data-mp-depth]"].innerHTML, /value="ultra"/);
  assert.doesNotMatch(slots["[data-mp-depth]"].innerHTML, /value="high"/);
  pick("mpLevel", "ultra");
  s.form.for_translation = true;
  await add();
  assert.deepEqual([last().engine, last().model, last().name, last().reasoning_effort], ["opencode", "p/one", "One", "ultra"]);
  assert.equal(s.saved.engine, "opencode");
  assert.equal(s.saved.opencode.reasoning_effort, "ultra");
  await from("cli:opencode");
  pick("mpModel", "p/two");
  assert.doesNotMatch(slots["[data-mp-depth]"].innerHTML, /mpLevel/);
});

test("a service waits for its key, then lists; the key is stored once under the service", async () => {
  const { PR, s, calls, toasts, slots, pick, settle, from, add, last } = open({ deepseek: { models: [{ id: "x", vision: true }, { id: "y" }], default: "x", api: "chat" } });
  await from("api:deepseek");
  assert.equal(calls.length, 0);
  assert.match(slots["[data-mp-models]"].innerHTML, /填好 API Key/);
  await add();
  assert.equal(toasts.length, 1);
  s.form.key = "sk-new";
  await PR.modelForm.load(s); await settle();
  assert.equal(calls[0][1].api_key, "sk-new");
  assert.equal(s.form.model, "x");
  pick("mpModel", "y");
  await add();
  assert.deepEqual([last().preset, last().model, last().base_url, last().connection], ["deepseek", "y", "", ""]);
  assert.equal(s.chatKeys.deepseek, "sk-new");
  assert.doesNotMatch(JSON.stringify(s.chat.models) + JSON.stringify(s.saved), /sk-new/);
});

test("each OpenCode Go model keeps its own format and address", async () => {
  const { from, pick, add, last } = open({ "opencode-go": { models: [{ id: "m", api: "anthropic", base_url: "https://o.example/a" }, { id: "n", api: "chat", base_url: "https://o.example/v1" }] } }, { saved_keys: ["opencode-go"] });
  await from("api:opencode-go"); pick("mpModel", "m"); await add();
  assert.deepEqual([last().api, last().base_url], ["anthropic", "https://o.example/a"]);
  await from("api:opencode-go"); pick("mpModel", "n"); await add();
  assert.deepEqual([last().api, last().base_url], ["", ""]);
});

test("two connections to one address keep separate keys", async () => {
  const { PR, s, from, add, last, settle } = open({ "https://team.example/v1": { models: [{ id: "only" }], api: "chat" } });
  const ids = [];
  for (const key of ["one", "$TEAM_KEY"]) {
    await from("new");
    Object.assign(s.form, { base_url: "https://team.example/v1/", key });
    s.form.base_url = "https://team.example/v1";
    await PR.modelForm.load(s); await settle();
    await add();
    ids.push(last().connection);
    await new Promise((r) => setTimeout(r, 3));
  }
  assert.notEqual(ids[0], ids[1]);
  assert.deepEqual(ids.map((id) => s.chatKeys["conn:" + id]), ["one", "$TEAM_KEY"]);
  assert.deepEqual(s.saved.openai.custom_apis.map((c) => c.name), ["team.example", "team.example"]);
  assert.doesNotMatch(JSON.stringify(s.saved.openai.custom_apis), /one|TEAM_KEY/);
});

test("a card saved before connections existed keeps its stored key", async () => {
  const { PR, s, press, settle } = open({ "https://old.example/v1": { models: [{ id: "m" }], api: "chat" } }, { saved_keys: ["url:https://old.example/v1"] });
  s.chat.models.push({ id: "b", engine: "openai", preset: "", base_url: "https://old.example/v1", api: "chat", model: "m", name: "M" });
  await press("data-cm", { cm: "more", i: "1" });
  s.menu.find((x) => x.icon === "edit").fn(); await settle();
  assert.match(PR.settingsTabs.chat.render(s), /已保存，要换就填新的/);
  await press("data-cm", { cm: "cancel" });
  assert.equal(s.chat.models[1].connection, "");
  assert.equal(PR.apiHasKey(s, "", "https://old.example/v1", ""), true);
});

test("a level the model no longer has goes back to default with a notice", async () => {
  const { s, toasts, press, settle } = open({ opencode: { models: [{ id: "m", levels: ["low"] }] } });
  s.chat.models.push({ id: "b", engine: "opencode", model: "m", name: "M", reasoning_effort: "max" });
  await press("data-cm", { cm: "more", i: "1" });
  s.menu.find((x) => x.icon === "edit").fn(); await settle();
  assert.equal(s.chat.models[1].reasoning_effort, "");
  assert.equal(toasts.length, 1);
});

test("a failed list says why, keeps the old list, and lets you type a name", async () => {
  let got = { models: [], error: "boom" };
  const { PR, s, slots, from, settle } = open({ ollama: () => got });
  await from("api:ollama");
  assert.match(slots["[data-mp-models]"].innerHTML, /boom[\s\S]*data-mp="model"/);
  got = { models: [{ id: "kept" }], error: "boom", at: 1000 };
  await PR.modelForm.load(s, true); await settle();
  assert.match(slots["[data-mp-models]"].innerHTML, /boom[\s\S]*value="kept"/);
});

test("a late answer never replaces the source chosen after it", async () => {
  let release;
  const { s, press, from, settle } = open({ ollama: () => new Promise((r) => { release = r; }), opencode: { models: [{ id: "now" }] } });
  await from("api:ollama");
  await press("data-mp-back");
  await from("cli:opencode");
  release({ models: [{ id: "late" }] }); await settle();
  assert.deepEqual(s.pick.models.map((m) => m.id), ["now"]);
});

test("only unencrypted addresses outside the own network are warned about", () => {
  const { PR } = open(), bad = PR.connections.exposed;
  for (const url of ["http://api.example.com/v1", "http://8.8.8.8/v1"]) assert.equal(bad(url), true, url);
  for (const url of ["https://api.example.com/v1", "http://localhost:1/v1", "http://127.0.0.1:1", "http://192.168.0.3:1", "http://172.20.1.1", "http://nas/v1", "http://nas.local", "", "x"]) assert.equal(bad(url), false, url);
});

test("levels come from the model; unknown tools offer none, unknown APIs the common five", () => {
  const { PR } = open();
  const plain = (m, c) => JSON.parse(JSON.stringify(PR.modelLevels(m, c)));
  assert.deepEqual(plain({ engine: "claude", model: "haiku" }), []);
  assert.deepEqual(plain({ engine: "codex", model: "g" }, { codex: { models: [{ id: "g", reasoning_levels: ["low", "ultra"] }] } }), ["low", "ultra"]);
  assert.deepEqual(plain({ engine: "agy", levels: ["low"] }), ["low"]);
  assert.deepEqual(plain({ engine: "codebuddy" }), []);
  assert.equal(plain({ engine: "openai" }).length, 5);
});

test("Codex shows the levels of the chosen model, its configured default and the speed", async () => {
  const { s, slots, pick, from, add, last } = open({ codex: { models: [{ id: "g", name: "GPT", vision: true }], default: "g" } });
  s.models = { codex: { default: "g", configured_reasoning: "high", models: [{ id: "g", name: "GPT", reasoning_levels: ["low", "high"] }] } };
  s.sources[1] = { id: "codex", name: "Codex CLI", installed: true };
  await from("cli:codex"); pick("mpModel", "g");
  const html = slots["[data-mp-depth]"].innerHTML;
  assert.match(html, /默认（高）/);
  assert.match(html, /value="low"/);
  assert.doesNotMatch(html, /value="max"/);
  assert.match(html, /data-mp-tier/);
  s.form.service_tier = "fast"; s.form.for_translation = true;
  await add();
  assert.equal(last().service_tier, "fast");
  assert.equal(s.saved.codex.service_tier, "fast");
});

test("one place picks the model for each use, and the list shows where each model is used", async () => {
  const { PR, s, toasts, press } = open();
  PR.modelDefault = () => "";
  s.chat.models.push({ id: "b", engine: "opencode", model: "kimi", name: "Kimi", source: "OpenCode", ready: true });
  const html = PR.settingsTabs.chat.render(s);
  assert.match(html, /data-model-role="translate"><option value="a" selected>/);
  assert.match(html, /data-model-role="chat"><option value="a" selected>/);
  assert.match(html, /<span>翻译<\/span><span>问 AI<\/span>/);
  const choose = (role, value) => PR.settingsTabs.chat.change({ target: { dataset: { modelRole: role }, value, matches: () => false } }, s);
  assert.equal(choose("translate", "b"), true);
  assert.deepEqual([s.cfg.engine, s.cfg.opencode.model, s.chat.default], ["opencode", "kimi", "a"]);
  choose("chat", "b");
  assert.equal(s.chat.default, "b");
  await press("data-cm", { cm: "more", i: "1" });
  await s.menu.find((x) => x.icon === "trash").fn();
  assert.equal(s.chat.models.length, 2);
  assert.match(toasts.at(-1), /翻译正在用这个模型/);
  s.menu.find((x) => x.icon === "arrowUp").fn();
  assert.deepEqual([...s.chat.models].map((m) => m.id), ["b", "a"]);
});
