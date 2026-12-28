const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const src = fs.readFileSync(path.resolve(__dirname, "../../easyread/web/js/study/record.js"), "utf8");
const PR = { lang: "zh", t: (zh, v) => String(zh).replace(/\{(\w+)\}/g, (_, k) => v[k]), effortLabel: (v) => "<" + v + ">", on() {} };
const context = vm.createContext({ PR });
context.window = context;
vm.runInContext(src, context);  // document 가 없으면 순수 함수만 놓인다
const R = PR.studyRecord, plain = (x) => JSON.parse(JSON.stringify(x));

test("권한 조회와 코드 실행, 도구 저장을 구분한다", () => {
  const label = action => R.doing({ do: "program", action, language: "python" }, []).text;
  assert.equal(label("list"), "查看可用工具");
  assert.equal(label("suggest"), "查找适合这道题的工具");
  assert.equal(R.doing({ do: "program", action: "repair", attempt: 1, failedCase: 2 }, []).text,
    "第 1 次修正并复查 · 第 2 个样例与预期不符");
  assert.equal(label("run"), "运行代码 · Python");
  assert.equal(label("save"), "保存工具");
  const check = { do: "program", action: "verify", caseCount: 3 };
  assert.equal(R.doing(check, []).text, "检查工具样例（3 个）");
  assert.equal(R.doing({ ...check, failedCase: 2 }, []).text, "第 2 个样例与预期不符");
});

test("만든 AI: 강도를 적지 않던 때의 해설은 이름만", () => {
  assert.equal(R.who({ model: "Claude Sonnet 5.6", effort: "xhigh" }), "Claude Sonnet 5.6 · <xhigh>");
  assert.equal(R.who({ model: "Claude Sonnet 5.6", effort: "" }), "Claude Sonnet 5.6");
  assert.equal(R.who({}), "");
  assert.equal(R.who(null), "");
});

test("단계 번호는 이어진 것끼리 묶는다", () => {
  assert.equal(R.ranges([3, 1, 2, 5, 5]), "1–3, 5");
  assert.equal(R.ranges([1, 2]), "1, 2");
  assert.equal(R.ranges([]), "");
});

test("생각한 시간은 도구와 도구 사이, 그리고 마지막 도구 뒤", () => {
  const log = [{ do: "problem", at: 2, took: 1 }, { do: "edit", at: 53, took: 2 }, { do: "finish", at: 60, took: 0, back: true }, { do: "edit", at: 70, took: 5 }];
  const s = plain(R.sum(log, 80));
  assert.deepEqual([s.think, s.tools, s.edits, s.backs], [72, 8, 2, 1]);
  assert.deepEqual(s.rows.map((r) => r.gap), [2, 50, 5, 10]);
});

test("하는 중인 일은 생각한 시간으로 세지 않는다", () => {
  const s = R.sum([{ do: "problem", at: 0, took: 1 }, { do: "look", at: 1 }], 9);
  assert.deepEqual([s.think, s.tools], [0, 9]);
});

test("한 일을 단계 번호와 함께 쓴다. 이제 없는 단계는 뺀다", () => {
  const steps = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(plain(R.doing({ do: "edit", steps: ["c", "a", "gone"] }, steps)), { text: "修改讲解", at: "第 1, 3 步" });
  assert.deepEqual(plain(R.doing({ do: "edit", whole: true }, steps)), { text: "写出讲解", at: "" });
  assert.equal(R.doing({ do: "finish", back: true }, steps).text, "想收尾，又被要求再看看");
  assert.equal(R.doing({ do: "calc", n: 3 }, steps).text, "验算 3 行");
});
