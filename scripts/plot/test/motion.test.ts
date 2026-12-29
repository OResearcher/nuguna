import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scopeOf } from '../src/compile';
import { motionModel } from '../src/compile/motion';
import { liveText, liveValue } from '../src/live';
import { motionProblems } from '../src/motion/check';
import { parsePlot } from '../src/language/parse';
import type { Motion } from '../src/language/types';

/* Every expected number below comes from a known formula, never from the solver. */
const read = (source: string) => {
  const document = parsePlot(source);
  assert.deepEqual(document.errors, []);
  return { document, at: (expr: string, values?: Record<string, number>) => liveValue(expr, document)(values) };
};
const close = (actual: number, expected: number, tolerance: number, message = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message} ${actual} vs ${expected}`);
const errorsOf = (source: string) => parsePlot(source).errors.map(({ line, message }) => [line, message] as const);

test('a swinging spring follows cos, with its rate and the rate of its rate', () => {
  const { at } = read("t = 0 in [0, 10]\nw = 3\nmotion t\n  q = 2\n  q' = 0\n  q'' = -w^2 q");
  for (const t of [0, 0.37, 2, 5.5, 9.999, 10]) {
    close(at(`q(${t})`), 2 * Math.cos(3 * t), 2e-6, 'q');
    close(at(`q'(${t})`), -6 * Math.sin(3 * t), 6e-6, "q'");
    close(at(`q''(${t})`), -18 * Math.cos(3 * t), 2e-5, "q''");
  }
  close(at('q(t)', { t: 1.25 }), 2 * Math.cos(3.75), 2e-6, 'the clock');
  close(at('q(2)', { w: 1 }), 2 * Math.cos(2), 2e-6, 'another slider');
  close(at('q(2)'), 2 * Math.cos(6), 2e-6, 'and back');
});

test('a wide pendulum takes the longer time the exact formula gives', () => {
  const angle = 2.5, agm = (a: number, b: number): number => Math.abs(a - b) < 1e-15 ? a : agm((a + b) / 2, Math.sqrt(a * b));
  const period = 2 * Math.PI * Math.sqrt(2 / 9.8) / agm(1, Math.cos(angle / 2));
  const { at, document } = read(`g = 9.8\nL = 2\nmotion t in [0, 20]\n  q = ${angle}\n  q' = 0\n  q'' = -g/L sin(q)\n  keep q'^2 / 2 - g/L cos(q)`);
  close(at(`q(${period})`), angle, 1e-5);
  close(at(`q(${period / 4})`), 0, 1e-5);
  assert.ok(period > 2 * Math.PI * Math.sqrt(2 / 9.8) * 1.5, 'the small-angle formula would be far off here');
  assert.deepEqual(motionProblems(document), []);
});

test('first-order rules: drag with a top speed, and a switch in a circuit', () => {
  const fall = read("motion t in [0, 6]\n  v = 0\n  v' = 10 - 0.1 v^2");
  for (const t of [0.5, 2, 6]) close(fall.at(`v(${t})`), 10 * Math.tanh(t), 1e-6);
  const coil = read("motion t in [0, 5]\n  I = 0\n  I' = (12 heaviside(t - 1) - 4 I) / 2");
  close(coil.at('I(0.9)'), 0, 1e-9);
  for (const t of [1.5, 3, 5]) close(coil.at(`I(${t})`), 3 * (1 - Math.exp(-2 * (t - 1))), 1e-5);
});

test('quantities can use one another: an orbit closes after one period', () => {
  const { at, document } = read(`k = 1
motion t in [0, 20]
  px = 1
  px' = 0
  px'' = -k px / (px^2 + py^2)^1.5
  py = 0
  py' = 1.2
  py'' = -k py / (px^2 + py^2)^1.5
  keep (px'^2 + py'^2) / 2 - k / sqrt(px^2 + py^2)
  keep px py' - py px'`);
  const axis = 1 / (2 - 1.44), period = 2 * Math.PI * axis ** 1.5;
  close(at(`px(${period})`), 1, 2e-5);
  close(at(`py(${period})`), 0, 2e-5);
  close(at(`px(${period / 2})`), 1 - 2 * axis, 2e-5, 'the far end');
  assert.deepEqual(motionProblems(document), []);
});

test('a ball bounces at the right moments and finally rests', () => {
  const { at, document } = read("t = 0 in [0, 12]\nmotion t\n  h = 5\n  h' = 0\n  h'' = -10\n  when h < 0 then h' = -0.8 h'\n  keep h'^2 / 2 + 10 h");
  close(at('h(0.5)'), 3.75, 1e-9);
  close(at("h'(1.0001)"), 8 - 10 * 0.0001, 1e-6, 'just after the first bounce');
  close(at('h(1.8)'), 3.2, 1e-7, 'top of the first bounce: 0.8^2 of 5');
  close(at('h(2.6 + 0.64)'), 5 * 0.8 ** 4, 1e-6, 'top of the second');
  const rest = 1 + 2 * 0.8 / (1 - 0.8);  // 1 + 2(0.8 + 0.64 + …)
  close(at(`h(${rest + 0.5})`), 0, 1e-3);
  close(at("h'(11)"), 0, 1e-9);
  close(at("h''(11)"), 0, 1e-9);
  for (let t = 0; t <= 12; t += 0.013) assert.ok(at(`h(${t})`) > -1e-6, `under the floor at ${t}`);
  assert.deepEqual(motionProblems(document), [], 'the loss at a bounce is not a broken rule');
});

test('then stop holds everything, then stop q holds one, and a dead stop stays on the floor', () => {
  const slide = read("motion t in [0, 10]\n  s = 0\n  s' = 10\n  s'' = -2\n  when s' < 0 then stop");
  close(slide.at('s(4)'), 24, 1e-7);
  close(slide.at('s(9)'), 25, 1e-7);
  close(slide.at("s''(9)"), 0, 0);
  const two = read("motion t in [0, 4]\n  a = 0\n  a' = 1\n  b = 0\n  b' = 1\n  when a > 1 then stop a");
  close(two.at('a(3)'), 1, 1e-9);
  close(two.at('b(3)'), 3, 1e-9);
  const thud = read("motion t in [0, 4]\n  h = 5\n  h' = 0\n  h'' = -10\n  when h < 0 then h' = 0");
  close(thud.at('h(3)'), 0, 1e-9);
  const friction = read("motion t in [0, 10]\n  v = 6\n  v' = -2\n  when v < 0 then v = 0");
  close(friction.at('v(9)'), 0, 1e-9);
  const floor = read("motion t in [0, 2]\n  h = 0\n  h' = 0\n  h'' = -10\n  when h < 0 then h' = -0.5 h'");
  close(floor.at('h(2)'), 0, 1e-9, 'starts on the floor and stays');
});

test('a change of rule, a jump, and an event that must not repeat', () => {
  const { at } = read("motion t in [0, 6]\n  s = 0\n  s' = k\n  k = 1\n  k' = 0\n  when s > 2 then k = 3");
  close(at('s(2)'), 2, 1e-9);
  close(at('s(4)'), 8, 1e-8);
  const car = read("motion t in [0, 6]\n  s = 0\n  s' = v\n  v = 1\n  v' = -0.1\n  when s > 2 then v = 3");
  const when = 10 - Math.sqrt(60);  // t - t^2 / 20 = 2
  close(car.at('v(5)'), 3 - 0.1 * (5 - when), 1e-7, 'a new speed on the way is not a stop');
  const saw = read("motion t in [0, 5]\n  u = 0\n  u' = 1\n  when u > 1 then u = 0");
  close(saw.at('u(3.25)'), 0.25, 1e-8);
});

test('derived values, functions and other motions reach into a motion and out of it', () => {
  const { at } = read("a = 2\nf(s) = a s\ntop = q(1)\nmotion t in [0, 3]\n  q = 1\n  q' = f(q)\nmotion s in [0, 3]\n  p = 0\n  p' = q(s)");
  close(at('top'), Math.exp(2), 1e-6);
  close(at('top', { a: 1 }), Math.E, 1e-6);
  close(at('p(1)'), (Math.exp(2) - 1) / 2, 1e-6);
  close(at('diff(q(s), s, 1)'), 2 * Math.exp(2), 1e-4);
  close(at('integral(q(s), s, 0, 1)'), (Math.exp(2) - 1) / 2, 1e-6);
});

test('the highest rate of an older result keeps its own values', () => {
  const { at } = read("k = 1 in [0, 9]\nmotion t in [0, 1]\n  q = 1\n  q' = 0\n  q'' = -k q");
  close(at("q''(0)", { k: 1 }), -1, 1e-12);
  close(at("q''(0)", { k: 4 }), -4, 1e-12);
  close(at("q''(0)", { k: 1 }), -1, 1e-12);
});

test('moving the clock never solves again, and equal motions share one result', () => {
  const source = "t = 0 in [0, 5]\nk = 1 in [0, 9]\nmotion t\n  q = 1\n  q' = -k q";
  const [one, two] = [parsePlot(source), parsePlot(source + '\ny = q(x)')];
  const solution = (document: typeof one, values: Record<string, number>) => {
    const scope = scopeOf(document, values);
    return motionModel(document.statements.find((s): s is Motion => s.type === 'motion')!, scope).solution(scope.parameters);
  };
  const first = solution(one, { t: 0 });
  assert.equal(solution(one, { t: 3 }), first);
  assert.equal(solution(two, { t: 4 }), first);
  assert.notEqual(solution(one, { k: 2 }), first);
  assert.equal(solution(one, { k: 1 }), first, 'going back to an earlier value');
});

test('problems name the line and the moment', () => {
  const problems = (source: string) => motionProblems(parsePlot(source)).map(({ line, message }) => [line, message] as const);
  const wrong = problems("motion t in [0, 5]\n  q = 1\n  q' = 0\n  q'' = 4 q\n  keep q'^2 / 2 + 2 q^2");
  assert.equal(wrong.length, 1);
  assert.equal(wrong[0][0], 5);
  assert.match(wrong[0][1], /should stay the same but goes from 2 at t = 0/);
  const [[line, message]] = problems("a = 1\nmotion t in [0, 3]\n  q = 1\n  q' = q^2");
  assert.equal(line, 2);
  assert.match(message, /infinity near t = (1|0\.99\d*)\b/);
  const { at } = read("motion t in [0, 3]\n  q = 1\n  q' = q^2");
  close(at('q(0.5)'), 2, 1e-6);
  assert.ok(Number.isNaN(at('q(2)')));
  assert.match(problems("motion t in [0, 3]\n  q = 0\n  q' = 1 / q")[0][1], /cannot start/);
  assert.match(problems("motion t in [0, 3]\n  q = 1\n  q' = -1000 sign(q)")[0][1], /too fast/);
});

test('syntax errors stand on their own line', () => {
  assert.deepEqual(errorsOf("motion t in [0, 1]\n  q = 1\n  q'' = -q"), [[3, "Give q' at the start, e.g. q' = 0"]]);
  assert.match(errorsOf("motion t in [0, 1]\n  q = 1")[0][1], /"q" has no rule/);
  assert.match(errorsOf("motion t\n  q = 1\n  q' = 2")[0][1], /How long does it run/);
  assert.match(errorsOf("motion t in [0, 1]")[0][1], /has no quantities/);
  assert.match(errorsOf("motion t in [0, 1]\n  x = 1\n  x' = 2")[0][1], /"x" is an axis/);
  assert.deepEqual(errorsOf("motion t in [0, 1]\n  q = 1\n  q' = m q")[0], [3, 'Unknown name "m"; define it with a line like m = 1']);
  assert.match(errorsOf("motion t in [0, 1]\n  q = 1\n  q' = 0\n  q'' = -q\n  p = 0\n  p' = q''")[0][1], /q'' is what the rule gives/);
  assert.match(errorsOf("motion t in [0, 1]\n  q = 1\n  q' = 2\n  when q = 0 then stop")[0][1], /needs < or >/);
  assert.match(errorsOf("motion t in [0, 1]\n  q = 1\n  q' = 2\n  when q < 0")[0][1], /Say what happens then/);
  assert.match(errorsOf("motion t in [0, 1]\n  q = 1\n  q' = 2\n  when q < 0 then q' = 1")[0][1], /can set q$/);
  assert.match(errorsOf("motion t in [0, 1]\n  q = 1\n  q' = 2\n  bounce q")[0][1], /Inside a motion write/);
  assert.match(errorsOf("q = 1\nmotion t in [0, 1]\n  q = 1\n  q' = 2")[0][1], /already defined on line 1/);
  assert.match(errorsOf("q' = 3")[0][1], /belongs under a motion line/);
  assert.match(errorsOf("a = q(1)\nmotion t in [0, 1]\n  q = a\n  q' = 1")[0][1], /defined in terms of itself/);
});

test('q(t) inside the motion is q, not q times t', () => {
  const { at } = read("motion t in [0, 2]\n  q = 1\n  q' = 0\n  q'' = -4 q(t)\n  when q(t) < -5 then stop");
  close(at('q(1.5)'), Math.cos(3), 1e-6);
});

test('text shows a motion like any other function', () => {
  const { document } = read("t = 0 in [0, 3]\nmotion t\n  h = 5\n  h' = 0\n  h'' = -10");
  assert.equal(liveText("{{h(t):2}} m, {{h'(t):1}} m/s", document)({ t: 0.5 }), '3.75 m, −5.0 m/s');
});

test('words of the motion language stay free as names', () => {
  const { at } = read('motion = 2\nwhen = 3\nkeep = 4\nstop = 5\nthen = 6\nsize = 7\nabout = 8\nbox = 9\ncone(q) = 2q\ny = motion x + size');
  assert.equal(at('motion + when + keep + stop + then + size + about + box + cone(1)'), 46);
});
