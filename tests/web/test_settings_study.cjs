const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

function load() {
  let saved = 0;
  const PR = {
    esc: String, t: (key, args = {}) => key.replace("{model}", args.model),
    opt: (items, selected) => items.map(([v, l]) => '<option value="' + v + '"' + (v === selected ? " selected" : "") + ">" + l + "</option>").join(""),
    saveModelSettings: () => saved++, modelOptionName: (s, m) => (m.label || m.name) + (m.ready === false ? " · 不可用" : ""),
  };
  for (const file of ["reader/chat-effort.js", "common/settings-models.js", "common/settings-rows.js", "common/settings-study.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js", file), "utf8"), { window: { PR }, document: {} });
  }
  return { PR, saved: () => saved };
}

const models = [
  { id: "a", engine: "claude", model: "opus", label: "Opus" },
  { id: "b", engine: "claude", model: "haiku", name: "Haiku", ready: false },
];
const plain = (v) => JSON.parse(JSON.stringify(v));

test("normalize fills both roles and drops unknown model ids", () => {
  const { PR } = load();
  assert.deepEqual(plain(PR.studySettings.normalize({ scan: { model: "gone", effort: "high" }, x: {} }, models)),
    { scan: { model: "", effort: "high" }, lesson: { model: "", effort: "" } });
});

test("levelsFor uses the default card when following", () => {
  const { PR } = load();
  assert.deepEqual(plain(PR.studySettings.levelsFor("", models, "a")), ["low", "medium", "high", "xhigh", "max"]);
  assert.deepEqual(plain(PR.studySettings.levelsFor("", models, "b")), []);
  assert.deepEqual(plain(PR.studySettings.levelsFor("b", models, "a")), []);
});

test("choosing a model resets its effort only", () => {
  const { PR } = load();
  const study = { scan: { model: "a", effort: "max" }, lesson: { model: "a", effort: "low" } };
  assert.deepEqual(plain(PR.studySettings.choose(study, "scan", "model", "b")),
    { scan: { model: "b", effort: "" }, lesson: { model: "a", effort: "low" } });
  assert.equal(PR.studySettings.choose(study, "lesson", "effort", "high").lesson.effort, "high");
  assert.equal(study.scan.effort, "max");
});

test("section renders two rows and a change saves", () => {
  const { PR, saved } = load();
  const s = { chat: { models, default: "a", study: { lesson: { model: "b", effort: "" } } } };
  const html = PR.studySettingsRows(s);
  assert.equal((html.match(/<select /g) || []).length, 4);
  assert.equal((html.match(/aria-label=/g) || []).length, 4);
  assert.match(html, /和问 AI 用同一个/);
  assert.match(html, /Haiku · 不可用/);
  assert.match(html, /data-study-role="lesson" data-study-field="effort"[^>]* disabled/);
  assert.equal(PR.studySettingsChange(s, { dataset: { studyRole: "scan", studyField: "effort" }, value: "high" }), true);
  assert.equal(s.chat.study.scan.effort, "high");
  assert.equal(saved(), 1);
  assert.equal(PR.studySettingsChange(s, { dataset: {} }), false);
});

test("a model that cannot make lessons says so, only for lessons", () => {
  const { PR } = load();
  const s = { chat: { models: [{ id: "a", engine: "openai", label: "Pro", no_lesson: "사진 못 봄" }], default: "a", study: {} }, models: {} };
  const [scan, lesson] = PR.studySettingsRows(s).split("制作讲解</b>");
  assert.doesNotMatch(scan, /做不了讲解|사진 못 봄/);
  assert.match(lesson, /Pro · 做不了讲解/);
  assert.match(lesson, /class="set-warn">사진 못 봄<\/small>/);
  s.chat.models[0].no_lesson = "";
  assert.doesNotMatch(PR.studySettingsRows(s), /做不了讲解/);
});
