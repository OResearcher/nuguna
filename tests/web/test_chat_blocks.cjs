const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load() {
  const window = { PR: { esc: (s) => String(s) } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../easyread/web/js/reader/chat-blocks.js"), "utf8"), { window });
  const B = window.PR.chatBlocks, seen = [];
  B.add("x-card", { render: (text, ctx) => { seen.push(ctx); return "<card>" + text + "</card>"; } });
  return { B, seen };
}
const md = (m) => "<md>" + m.content + "</md>";

test("닫힌 블록은 카드로, 앞뒤 글은 그대로", () => {
  const { B, seen } = load();
  const message = { id: "m1", content: "앞\n```x-card\n{1}\n```\n뒤" };
  assert.strictEqual(B.body(message, md), '<md>앞</md><div class="ch-block" data-block="m1:0"><card>{1}</card></div><md>뒤</md>');
  assert.deepStrictEqual([seen[0].done, seen[0].message, seen[0].key], [true, message, "m1:0"]);
});

test("흘러오는 중의 안 닫힌 블록은 done=false, 여러 블록은 차례대로", () => {
  const { B, seen } = load();
  B.body({ content: "```x-card\na\n```\n```x-card\nb" }, md, true);
  assert.deepStrictEqual(seen.map((c) => [c.key, c.text, c.done, c.live]), [["live:0", "a", true, true], ["live:1", "b", false, true]]);
});

test("등록하지 않은 lang 과 다른 코드 블록 안의 펜스는 코드 그대로", () => {
  const { B, seen } = load();
  for (const content of ["```python\nx\n```", "````text\n```x-card\na\n```\n````", "글만"]) {
    assert.strictEqual(B.body({ content }, md), "<md>" + content + "</md>");
  }
  assert.strictEqual(seen.length, 0);
});
