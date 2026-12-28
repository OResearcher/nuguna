/* 수식을 덩어리로 나눠 읽기（board-pieces.js, eq 의 pieces）*/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const read = (p) => fs.readFileSync(path.resolve(__dirname, "..", "..", p), "utf8");
const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance });
ctx.window = ctx.self = ctx.globalThis = ctx;
for (const f of ["vendor/study-plot.js", "vendor/katex/katex.min.js", "js/study/board-symbols.js", "js/study/board-pieces.js", "js/study/board-dependencies.js", "js/study/board-doc.js"]) vm.runInContext(read("easyread/web/" + f), ctx);
const Pieces = ctx.StudyBoardPieces;
const HEAD = "title 제목\nR = 3 in [1, 6] { color: orange, label: \"저항\" }\n\n=== a 단계\neq\n";
const parse = (body) => ctx.StudyBoardDoc.parse(HEAD + body);
const cell = (body) => { const doc = parse(body); assert.deepEqual(Array.from(doc.errors, (e) => e.line + ": " + e.message), []); return doc.steps[0].parts[0][0]; };
const first = (body) => Array.from(parse(body).errors, (e) => e.line + ": " + e.message)[0] || "";
const slice = (tex, part, big) => { const at = Pieces.find(tex, part, big); return at && tex.slice(...at); };

test("식 속의 자리를 찾는다: 띄어쓰기는 무시하고, 글자와 명령의 가운데는 아니다", () => {
  assert.equal(slice("a + (M  - m)^2", "M-m"), "M  - m");
  assert.deepEqual(Array.from(Pieces.find("\\sqrt s", "s")), [6, 7]);
  assert.deepEqual(Array.from(Pieces.find("X_L + X", "X")), [6, 7]);
  assert.equal(Pieces.find("a + b", "a - b"), null);
});

test("지수 안보다 바깥 자리를 먼저 고른다", () => {
  const c = cell("  e^{-(s+1)t} = q\n  F = \\frac{1}{s+1}\n  pieces\n    s+1 | 합친 빠르기 | 더한 것\n");
  assert.equal(c.pieces.list[0].row, 1);
  assert.equal(cell("  e^{-(s+1)t} = q\n  pieces\n    s+1 | 합친 빠르기 | 더한 것\n").pieces.list[0].row, 0);
});

test("덩어리 안의 덩어리, 색, 전체를 읽는 문장", () => {
  const c = cell("  Z = \\sqrt{@{R}^2 + (@{blue|X_L} - @{green|X_C})^2} // 말\n  pieces\n    @{blue|X_L} - @{green|X_C} | @{red|남은 방해} | 지워요. {{R + 1}}\n    \\sqrt{@{R}^2 + (@{blue|X_L} - @{green|X_C})^2} | 비스듬한 변 | 한 변\n    whole | 한 문장이에요\n");
  assert.equal(c.rows.length, 1);
  assert.deepEqual(Array.from(c.pieces.list, (p) => [p.name, p.color, p.row].join()), ["남은 방해,red,0", "비스듬한 변,,0"]);
  assert.equal(c.pieces.sentence.text, "한 문장이에요");
  const env = parse("  1\n").steps[0].env, out = Pieces.wrap(ctx.StudyBoardDoc.texRefs(c.rows[0].tex, env), c.pieces.list);
  const html = ctx.katex.renderToString(out, { throwOnError: true, strict: "ignore", trust: true });
  assert.ok(html.indexOf("bd-k-1") < html.indexOf("bd-k-0"), "큰 덩어리가 바깥에 있다");
  assert.match(html, /bd-chunk bd-k-0 bd-c-red/);
  assert.match(html, /남은 방해/);
});

test("잘못된 덩어리는 줄 번호와 까닭으로 온다", () => {
  const eq = "  a + b - c\n  pieces\n    ";
  assert.match(first(eq + "a - c | 이름 | 풀이\n"), /^8: .*not in the equation/);
  assert.match(first(eq + "a + b | 이름\n"), /^8: A piece has three parts/);
  assert.match(first(eq + "a + b | 이름 | 풀이\n    b - c | 다른 이름 | 풀이\n"), /^9: .*overlap/);
  assert.match(first(eq + "a + b | 이 이름은 밑괄호 아래에 서기에는 너무 길어요 | 풀이\n"), /^8: .*within 14/);
  assert.match(first("  \\frac{a}{b}\n  pieces\n    \\frac{a}{ | 이름 | 풀이\n"), /^8: .*without its \}/);
  assert.match(first(eq + "a + b | 이름 | 지금 {{nope}}\n"), /^8: /);
  assert.match(first("  a\n  pieces\n"), /pieces is empty/);
  assert.match(first(eq + "whole\n"), /^8: Write whole/);
});

test("@{색|말} 안의 | 는 칸을 나누지 않는다", () => {
  const doc = ctx.StudyBoardDoc.parse("title 제목\n\n=== a 단계\ntable\n  @{red|빨간 것} | 둘\n  셋 | 넷\n");
  assert.deepEqual(Array.from(doc.errors), []);
  assert.equal(doc.steps[0].parts[0][0].rows[0].cells.length, 2);
});

test("문법 카드의 예", () => {
  const body = Array.from(read("easyread/study/board/cards/board.md").matchAll(/```(?:board)?\r?\n([\s\S]*?)```/g), (m) => m[1]).find((x) => /^ *pieces$/m.test(x));
  const doc = ctx.StudyBoardDoc.parse("title 제목\n" + body);
  assert.deepEqual(Array.from([...doc.errors, ...doc.unclear], (e) => e.message), []);
});

test("글자 식이 있는 새 해설은 핵심 식을 덩어리로 나눠야 한다", () => {
  const unread = (body) => { const doc = ctx.StudyBoardDoc.parse("title 제목\nsymbols\n  a | 하나\n  b | 둘\n  c | 셋\n\n=== s 단계\n" + body); assert.deepEqual(Array.from(doc.errors), []); return Array.from(doc.unclear, (m) => m.line + (m.making ? "!" : "") + " " + m.message.slice(0, 22)); };
  assert.deepEqual(unread("text 글\neq a = \\frac{b}{c}\n"), ["9! No equation is read in"]);
  assert.deepEqual(unread("eq\n  a = \\frac{b}{c}\n  pieces\n    \\frac{b}{c} | 나눈 것 | 풀이\n"), ["8! These pieces never com"]);
  assert.deepEqual(unread("eq\n  a = \\frac{b}{c}\n  pieces\n    \\frac{b}{c} | 나눈 것 | 풀이\n    whole | 문장\n"), []);
  const once = (body) => Array.from(ctx.StudyBoardDoc.parse("title 제목\nsymbols\n  a | 하나\n  b | 둘\n  c | 셋\nb = 1 in [1, 4] { color: blue }\n\n=== s 단계\neq\n" + body).unclear, (m) => !!m.once);
  const pieces = (one, two) => `  pieces\n    ${one} | 이름 | 풀이\n    ${two} | 다른 이름 | 풀이\n    whole | 문장\n`;
  assert.deepEqual(once("  a = \\frac{@{b}}{c_1}\n" + pieces("@{b}", "c_1")).filter(Boolean), [true]);  // 한 글자씩만 나눈 것은 되묻는다
  assert.deepEqual(once("  a = \\frac{@{b}}{2\\,c}\n" + pieces("@{b}", "2\\,c")), []);
  assert.deepEqual(once("  a = \\frac{b - c}{c}\n" + pieces("b - c", "c")), []);
  assert.deepEqual(unread("eq 25 = 5 \\times 5\neq a = 3 + 4\neq \\text{넓이} = 2 \\times 3\n"), []);  // 숫자뿐인 식은 조르지 않는다
});

test("기준으로 삼는 두 해설: 오류도, 뜻이 빠진 글자도, 나누지 않은 핵심 식도 없다", () => {
  for (const [name, count] of [["circuit", 1], ["laplace", 2]]) {
    const doc = ctx.StudyBoardDoc.parse(read(`tests/study/fixtures/${name}.board`));
    assert.deepEqual(Array.from([...doc.errors, ...doc.unclear], (e) => e.line + ": " + e.message), [], name);
    assert.equal(doc.steps.flatMap((s) => s.parts.flat()).flatMap((c) => c.kind === "row" ? c.cells : [c]).filter((c) => c.pieces).length, count, name);
  }
});
