/* 보드 원고 읽기（board-doc.js）: 진짜 그래프 엔진과 함께. 오류 글은 AI 가 읽고 고치는 것이라 줄 번호가 맞아야 한다 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance });
ctx.window = ctx.self = ctx.globalThis = ctx;
vm.runInContext(read("easyread/web/vendor/study-plot.js"), ctx);
vm.runInContext(read("easyread/web/js/study/board-symbols.js"), ctx);
vm.runInContext(read("easyread/web/js/study/board-pieces.js"), ctx);
vm.runInContext(read("easyread/web/js/study/board-dependencies.js"), ctx);
vm.runInContext(read("easyread/web/js/study/board-doc.js"), ctx);
const parse = (source) => ctx.StudyBoardDoc.parse(source);
const HEAD = "title 제목\n\n=== a 첫 단계\n";
test("result cells resolve only in board syntax, including nested rows", () => {
  const id = "a".repeat(64), other = "b".repeat(64);
  const data = { id, kind: "table", title: "A", columns: ["x"], rows: [["@{unknown}"]] };
  const doc = ctx.StudyBoardDoc.parse(HEAD + `code\n  result ${other}\nrow\n  result ${id}\nresult ${id}`, { [id]: data });
  assert.equal(doc.errors.length, 0, JSON.stringify(doc.errors));
  assert.deepEqual([...doc.steps[0].resultIds], [id]);
  assert.equal(ctx.StudyBoardDoc.cellsOf(doc.steps[0])[1].result, data);
  for (const line of ["result __proto__", "result " + id, "result " + other + "\n  text"]) {
    assert.equal(parse(HEAD + line).errors[0].line, 4);
  }
});
const errors = (body, head = HEAD) => Array.from(parse(head + body).errors, (e) => [e.line, e.message]);
const first = (body) => { const list = errors(body); assert.ok(list.length, "오류가 있어야 한다: " + body); return list[0]; };

test("예제 해설은 오류 없이 단계와 슬라이더로 나뉜다", () => {
  const doc = parse(read("tests/study/fixtures/rl.board"));
  assert.deepEqual(errors("", read("tests/study/fixtures/rl.board")), []);
  assert.deepEqual(Array.from(doc.steps, (s) => s.id), ["feel", "tau", "solve"]);
  assert.deepEqual(Array.from(doc.steps[0].env.params, (p) => [p.name, p.min, p.value, p.max].join()), ["R,10,50,100", "L,50,200,400"]);
});

test("도움 카드의 예는 그대로 돌아간다", () => {
  const dir = path.join(root, "easyread/study/board/cards");
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    for (const [, body] of fs.readFileSync(path.join(dir, f), "utf8").matchAll(/```(?:board)?\r?\n([\s\S]*?)```/g)) {
      if (!/^===/m.test(body)) continue;
      const source = /^title /.test(body) ? body : "title 예\n" + body;
      assert.deepEqual(errors("", source), [], f); n++;
      if (f === "board.md") assert.deepEqual(Array.from(parse(source).unclear), [], "문법 카드의 예는 글자마다 뜻이 있다");
    }
  }
  assert.ok(n >= 12, "예가 " + n + "개뿐이다");
});

test("오류는 원고의 줄 번호로 온다", () => {
  assert.equal(first("plot\n  y = sin(\n")[0], 5);
  assert.equal(first("text\n  여기 {{nope}} 가 있어요\n")[0], 5);
  assert.equal(first("text\n  @{zz} 는 없는 이름\n")[0], 5);
  assert.equal(first("table\n  가 | 나\n  다\n")[0], 6);
  assert.match(first("plot\n")[1], /empty/);
  assert.match(errors("", "=== a 제목\ntext 글\n")[0][1], /title/);
  assert.match(errors("text 글\n=== a 또\ntext 글\n").map((e) => e[1]).join(), /Two steps are called a/);
});

test("물음은 맞는 보기가 꼭 하나", () => {
  assert.deepEqual(errors("ask 왜? | *맞음 | 틀림\n"), []);
  assert.match(first("ask 왜? | 하나 | 둘\n")[1], /exactly one/);
  assert.match(first("ask 왜? | *하나\n")[1], /at least two/);
});

test("해 보기는 답이 정말 맞고, 처음 값과 틀린 생각은 안 맞아야 한다", () => {
  const goal = (done, right, wrong) => "p = 1 in [0, 5]\ngoal 맞춰 보세요\n  done " + done + "\n  right " + right + "\n" + (wrong ? "  wrong " + wrong + "\n" : "");
  assert.deepEqual(errors(goal("abs(p - 2) < 0.1", "p = 2", "p = 4 | 두 배")), []);
  assert.match(first(goal("p > 0", "p = 2"))[1], /already met/);
  assert.match(first(goal("abs(p - 2) < 0.1", "p = 3"))[1], /do not meet/);
  assert.match(first(goal("p > 1.5", "p = 2", "p = 4 | 두 배"))[1], /praised/);
  assert.match(first(goal("p > 1.5", "p = 9"))[1], /outside its range/);
});

test("슬라이더는 단계에 두고, 안 쓰는 것은 보이지 않는다", () => {
  assert.match(first("plot\n  k = 1 in [0, 2]\n  y = k x\n")[1], /belong to the step/);
  const step = parse("title 제목\nk = 1 in [0, 2]\nm = 1 in [0, 2]\n=== a 하나\nplot\n  y = k x\n").steps[0];
  assert.deepEqual(Array.from(step.uses), ["k"]);
});

test("audit checks slider corners and incomplete targets without changing old lessons", () => {
  vm.runInContext(read("easyread/web/js/study/board-audit.js"), ctx);
  const { audit } = ctx.StudyBoardAudit, { goalTarget } = ctx.StudyBoardDoc;
  const fixed = read("tests/study/fixtures/rl.board");
  const doc = parse(fixed);
  assert.equal(doc.steps.flatMap(audit).length, 0);
  const old = parse(fixed.replaceAll("[0, 45]", "[0, 20]").replace("right R = 100, L = 200", "right R = 100"));
  const warnings = old.steps.flatMap(audit);
  assert.ok(warnings.some(p => p.message.includes("Point leaves")));
  assert.ok(warnings.some(p => p.message.includes("misses the goal")));
  const goal = old.steps.at(-1).parts.flat().find(c => c.kind === "goal");
  assert.equal(goal.done(goalTarget(goal, { L: 300, R: 50 }, { L: 200, R: 50 })), true);
  assert.equal(goalTarget(goal, { L: 200, R: 50 }, {}), goal.right);
});
