const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const web = path.join(__dirname, "..", "..", "easyread", "web", "js");

/* 모델 고르기: 목록과 단계는 "문서에 질문하기"와 같은 PR.chatEffort 를 쓴다 */
function load() {
  const sets = [];
  const PR = {
    t: (s) => s, esc: String, on() {},
    study: { set: (o) => sets.push(o), setting: (k, d) => d, roleSetting: () => ({ model: "", effort: "" }) },
  };
  const context = { PR, document: { getElementById: () => null }, console };
  context.window = context;
  vm.createContext(context);
  for (const f of ["common/settings-models.js", "reader/chat-effort.js", "study/engine.js"]) vm.runInContext(fs.readFileSync(path.join(web, f), "utf8"), context, { filename: f });
  return { PR, E: PR.studyEngine, sets };
}
const sonnet = { id: "sonnet", engine: "claude", model: "sonnet", label: "Claude Sonnet 5.5", ready: true };
const haiku = { id: "haiku", engine: "claude", model: "haiku", label: "Claude Haiku", ready: true };
const gpt = { id: "gpt", engine: "codex", model: "", label: "GPT-5.5", ready: true };
const grok = { id: "grok", engine: "grok", model: "", label: "Grok", ready: false, hint: "Grok Build 없음" };
const catalog = {
  claude: { default: "", default_reasoning: "high", models: [{ id: "sonnet", actual: "Claude Sonnet 5.5", default_reasoning: "medium" }] },
  codex: { default: "gpt-5.5", models: [{ id: "gpt-5.5", reasoning_levels: ["low", "medium", "high", "xhigh"], default_reasoning: "medium" }] },
};

test("추론 단계: claude 5단계, haiku 없음, codex 는 catalog", () => {
  const { E } = load();
  assert.deepEqual([...E.levels(sonnet, catalog)], ["low", "medium", "high", "xhigh", "max"]);
  assert.deepEqual([...E.levels(haiku, catalog)], []);
  assert.deepEqual([...E.levels(gpt, catalog)], ["low", "medium", "high", "xhigh"]);
  const narrow = { codex: { default: "gpt-5.5", models: [{ id: "gpt-5.5", reasoning_levels: ["low", "high"] }] } };
  assert.deepEqual([...E.levels(gpt, narrow)], ["low", "high"]);
  assert.deepEqual([...E.levels(null, catalog)], []);
});

test("기본 추론 강도와 버튼 글", () => {
  const { E } = load();
  assert.equal(E.fallback(sonnet, catalog), "medium");
  assert.equal(E.fallback(gpt, catalog), "medium");
  assert.equal(E.fallback({ engine: "claude", model: "" }, catalog), "high");
  assert.equal(E.fallback({ engine: "claude", model: "claude-new-9" }, catalog), "", "모르는 모델의 강도는 지어내지 않는다");
  assert.equal(E.text(sonnet, "", catalog), "Claude Sonnet 5.5 · 中");
  assert.equal(E.text(sonnet, "high", catalog), "Claude Sonnet 5.5 · 高");
  assert.equal(E.text(gpt, "xhigh", catalog), "GPT-5.5 · 很高");
  assert.equal(E.text(haiku, "high", catalog), "Claude Haiku");
});

test("모델이 받지 못하는 추론 강도는 기본으로 본다", () => {
  const { E } = load();
  assert.equal(E.effort(sonnet, "max", catalog), "max");
  assert.equal(E.effort(gpt, "max", catalog), "");
  assert.equal(E.effort(haiku, "low", catalog), "");
  assert.equal(E.text(gpt, "max", catalog), "GPT-5.5 · 中");
});

test("저장된 모델이 목록에 없거나 쓸 수 없으면 기본 모델", () => {
  const { E } = load(), list = [sonnet, gpt, grok];
  assert.equal(E.resolve(list, "sonnet", "gpt").id, "gpt");
  assert.equal(E.resolve(list, "sonnet", "").id, "sonnet");
  assert.equal(E.resolve(list, "sonnet", "fail").id, "sonnet");
  assert.equal(E.resolve(list, "sonnet", "grok").id, "sonnet");
  assert.equal(E.resolve(list, "grok", "").id, "sonnet");
  assert.equal(E.resolve([], "x", "y"), null);
});

test("모델을 바꾸면 추론은 기본으로, 추론만 바꿀 수도 있다", () => {
  const { E, sets } = load();
  E.chooseModel("scan", "gpt");
  E.chooseEffort("lesson", "high");
  E.chooseModel("lesson", "");
  assert.deepEqual(sets.map((o) => ({ ...o })), [{ scan_model: "gpt", scan_effort: "" }, { lesson_effort: "high" }, { lesson_model: "", lesson_effort: "" }]);
});

test("쓰일 AI: 문서 값, 없으면 설정 값, 그것도 없으면 기본 모델", () => {
  const { E } = load(), list = [sonnet, gpt, grok];
  const study = { scan: { model: "gpt", effort: "low" }, lesson: { model: "", effort: "high" } };
  const pick = (role, model, effort, cfg = study) => {
    const p = E.pick(role, { model, effort }, list, "sonnet", cfg);
    return [p.model.id, p.effort, p.from];
  };
  assert.deepEqual(pick("scan", "sonnet", "max"), ["sonnet", "max", "doc"]);
  assert.deepEqual(pick("scan", "sonnet", ""), ["sonnet", "", "doc"]);
  assert.deepEqual(pick("scan", "", ""), ["gpt", "low", "settings"]);
  assert.deepEqual(pick("scan", "", "xhigh"), ["gpt", "xhigh", "settings"]);
  assert.deepEqual(pick("lesson", "", ""), ["sonnet", "high", "default"]);
  assert.deepEqual(pick("lesson", "grok", ""), ["sonnet", "", "default"]);
  assert.deepEqual(pick("scan", "", "", { scan: { model: "없는 것", effort: "" } }), ["sonnet", "", "default"]);
  assert.deepEqual(pick("lesson", "", "", null), ["sonnet", "", "default"]);
  assert.equal(E.pick("scan", { model: "", effort: "" }, [], "", study).model, null);
  assert.equal(E.summary("lesson"), "");
});

test("E.short: Claude 접두는 Opus·Sonnet·Haiku·Fable 앞에서만 뗀다", () => {
  const { E } = load();
  assert.equal(E.short("Claude Opus 5.5"), "Opus 5.5");
  assert.equal(E.short("기본값 따름(Claude Opus 5.5)"), "기본값 따름(Opus 5.5)");
  assert.equal(E.short("Claude Sonnet 5.5 · 높음"), "Sonnet 5.5 · 높음");
  assert.equal(E.short("GPT-5.5"), "GPT-5.5");
  assert.equal(E.short("Claude Code"), "Claude Code");
});

test("E.groups: 출처별로 처음 나온 차례를 지켜 묶는다", () => {
  const { E } = load();
  const cc = (id) => ({ id, source: "Claude Code" });
  const g = E.groups([cc("a"), { id: "x", source: "Codex CLI" }, cc("b"), cc("c"), cc("d")]);
  assert.equal(g.length, 2);
  assert.deepEqual([...g.map((x) => x.source)], ["Claude Code", "Codex CLI"]);
  assert.deepEqual([...g[0].items.map((m) => m.id)], ["a", "b", "c", "d"]);
  assert.deepEqual([...E.groups([{ id: "n" }]).map((x) => x.source)], [""]);
});

test("E.block: 사진을 못 보는 모델은 해설에만 못 고르고 까닭을 준다", () => {
  const { E } = load();
  const blind = { id: "x", engine: "openai", label: "Pro", ready: true, no_lesson: "사진 못 봄" };
  assert.equal(E.block("lesson", blind), "사진 못 봄");
  assert.equal(E.block("scan", blind), "");
  assert.equal(E.block("lesson", sonnet), "");
  assert.equal(E.block("scan", grok), "Grok Build 없음");
});
