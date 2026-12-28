/* 수식 속 글자와 그 뜻（board-symbols.js, board-doc.js 의 symbols 칸）*/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const read = (p) => fs.readFileSync(path.resolve(__dirname, "..", "..", p), "utf8");
const ctx = vm.createContext({ console, setTimeout, clearTimeout, performance });
ctx.window = ctx.self = ctx.globalThis = ctx;
for (const f of ["vendor/study-plot.js", "vendor/katex/katex.min.js", "js/study/board-symbols.js", "js/study/board-pieces.js", "js/study/board-dependencies.js", "js/study/board-doc.js"]) vm.runInContext(read("easyread/web/" + f), ctx);
const Symbols = ctx.StudyBoardSymbols, parse = (source) => ctx.StudyBoardDoc.parse(source);
const keys = (tex) => Array.from(Symbols.letters(tex), (x) => x.key).join(" ");
const missing = (doc) => Array.from(doc.unclear, (m) => m.line + ":" + /what (.+?) means?\./.exec(m.message)[1]).join(" ");
const legends = (doc) => Array.from(doc.steps, (s) => Array.from(s.symbols).join("; "));

test("식에서 글자를 찾는다", () => {
  assert.equal(keys("Z = \\sqrt{R^2 + (X_L - X_C)^2}"), "Z R X_L X_C");
  assert.equal(keys("\\omega_n^2 + 2\\zeta\\omega_{n} s"), "\\omega_n \\zeta \\omega_n s");
  assert.equal(keys("V_{\\mathrm{out}} + v_\\text{in}"), "V_out v_in");
  assert.equal(keys("x^\\omega_n + x^{\\omega_n}"), "x_n \\omega x \\omega_n");
  assert.equal(keys("\\frac AB + x^\\alpha + f'(t)"), "A B x \\alpha f t");
  assert.equal(keys("\\begin{array}{cc} a & b \\\\[4pt] c \\end{array}"), "a b c");
});

test("단위와 말, 미분의 d, 지금 값은 글자가 아니다", () => {
  assert.equal(keys("5\\,\\mathrm{kV} \\times \\text{넓이 A} + \\sin 3 + 2\\,\\mu\\mathrm{F}"), "");
  assert.equal(keys("\\int_0^1 f\\,dx + \\frac{d}{dt} i + \\frac{dy}{dx}"), "f x t i y x");
  assert.equal(keys("d + d_1"), "d d_1");
  assert.equal(keys("{{R + 1}} = I"), "I");
});

const HEAD = "title 제목\nR = 5 in [1, 9] { color: orange, label: \"저항(Ω)\" }\nsymbols\n  V | 전압. 미는 힘 | V\n  X_L | 코일의 방해 | Ω\n  x | 재어 본 값들\n\n";

test("뜻은 그 글자가 처음 나오는 식 아래에 한 번 붙고, 식에 쓴 색을 따른다", () => {
  const doc = parse(HEAD + "=== a 첫째\neq V = I @{R}\neq\n  V = 3 // 다시\n  @{blue|X_L} = V\n\n=== b 둘째\neq x_1 + x_{n+1}\neq V\n");
  assert.deepEqual(Array.from(doc.errors), []);
  assert.deepEqual(legends(doc), ["V | 전압. 미는 힘 | V; R | 저항(Ω) | ; X_L | 코일의 방해 | Ω", "x | 재어 본 값들 | ; V | 전압. 미는 힘 | V"]);
  const cells = doc.steps[0].parts[0];
  assert.deepEqual(Array.from(cells[0].legend, (s) => s.key + s.color), ["V", "Rorange"]);
  assert.deepEqual(Array.from(cells[1].legend, (s) => s.key + s.color), ["X_Lblue"]);
});

test("뜻이 없는 글자는 줄 번호와 함께 따로 알린다", () => {
  const doc = parse(HEAD + "=== a 첫째\neq V = I R\neq\n  Z = R\n  Z = \\tau I\n");
  assert.deepEqual(Array.from(doc.errors), []);
  assert.equal(missing(doc), "9:I 11:Z 12:Z, \\tau, I");
});

test("한 단계의 symbols 는 그 단계에서만 뜻을 바꾼다", () => {
  const doc = parse(HEAD + "=== a 첫째\nsymbols\n  V | 부피 | L\neq V\n\n=== b 둘째\neq V\n");
  assert.deepEqual(Array.from(doc.errors), []);
  assert.deepEqual(legends(doc), ["V | 부피 | L", "V | 전압. 미는 힘 | V"]);
});

test("symbols 의 잘못된 줄", () => {
  const first = (rows) => Array.from(parse("title 제목\nsymbols\n" + rows + "\n=== a 첫째\ntext 글\n").errors, (e) => e.line + ": " + e.message)[0];
  assert.match(first("  저항 | 뜻"), /^3: Start with one letter/);
  assert.match(first("  R"), /^3: Say what R is/);
  assert.match(first("  R | 저항\n  R | 또"), /^4: R is explained twice/);
  assert.match(first("  R | 저항 | Ω | 5"), /^3: .*three parts/);
  assert.match(first("  R | 저항 {{nope}}"), /^3: /);
});

test("감싼 식도 그대로 그려진다", () => {
  const known = Symbols.read(["V", "R", "X_L", "\\omega_n", "\\omega", "x", "f"].map((k, n) => ({ n, cells: [k, "뜻"] })), new Map(), assert.fail);
  for (const tex of ["\\frac{V}{R} = \\frac VR", "x^\\omega_n + x^{X_L}", "\\sqrt[3]{x} + \\hat x + f'(x)", "\\begin{aligned} V &= R \\\\ x &= X_L^2 \\end{aligned}", "\\htmlClass{bd-ref bd-c-blue}{X_L}^2"]) {
    const draw = (s) => ctx.katex.renderToString(s, { throwOnError: true, strict: "ignore", trust: true }), out = draw(Symbols.mark(tex, known));
    const seen = (html) => html.replace(/<annotation[\s\S]*?<\/annotation>/g, "").replace(/<[^>]+>/g, "");
    assert.match(out, /bd-sym bd-y-/);
    assert.equal(seen(out), seen(draw(tex)), tex);
  }
});

test("단계마다 번호를 붙인 글자는 알리고, 한 단계의 R1 과 R2 는 그대로 둔다", () => {
  const step = (id, name) => "=== " + id + " 단계\n" + name + " = 1 in [0, 2] { label: \"코일\" }\ntext {{" + name + "}}\n\n";
  const lines = (source) => { const doc = parse("title 제목\nI(t, L, R) = t L R\n\n" + source); assert.deepEqual(Array.from(doc.errors), []); return Array.from(doc.unclear, (m) => m.line + ": " + m.message); };
  const found = lines(step("a", "L") + step("b", "L2") + step("c", "L5"));
  assert.deepEqual(found.map((x) => x.slice(0, 6)), ["9: L2 ", "13: L5"]);
  assert.match(found[0], /\(L, L2, L5\)\. Call it L in every step/);
  assert.deepEqual(lines(step("a", "L") + step("b", "L")), []);
  assert.deepEqual(lines("=== a 단계\nR1 = 1 in [0, 2]\nR2 = 1 in [0, 2]\ntext {{R1 + R2}}\n\n" + step("b", "R1")), []);
});

test("제 이름뿐인 이름표는 뜻이 아니다", () => {
  const doc = parse("title 제목\n\n=== a 단계\nL = 1 in [0, 2] { label: \"L(H)\" }\neq @{L} = 2\n");
  assert.equal(missing(doc), "5:L");
});
