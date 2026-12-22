import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePlot } from '../src/language/parse';
import { formatValue, liveText, liveValue } from '../src/live';

const near = (actual: number, expected: number, within = 1e-6) => assert.ok(Math.abs(actual - expected) <= within, `${actual} is not ${expected}`);
const value = (source: string, definitions = '', values = {}) => liveValue(source, parsePlot(definitions))(values);

test('sums, products, integrals and slopes bind their own variable', () => {
  near(value('sum(k^2, k, 1, 4)'), 30);
  near(value('prod(k, k, 1, 5)'), 120);
  near(value('integral(sin(s), s, 0, pi)'), 2);
  near(value('integral(e^(-s), s, 0, 30)'), 1);
  near(value('diff(s^3, s, 2)'), 12, 1e-5);
  near(value('sum(f(k), k, 1, n)', 'n = 3\nf(t) = 2t'), 12);
  near(value('sum(a k, k, 1, 3)', 'a = 2 in [0, 5]', { a: 10 }), 60);
});

test('a bound variable never captures the argument of a function', () => {
  near(value('g(3)', 'g(k) = sum(k, j, 1, 4)'), 12);
  near(value('sum(g(k), k, 1, 2)', 'g(s) = sum(s, k, 1, 3)'), 9);
});

test('nested binders and an integral as a curve', () => {
  near(value('sum(sum(i j, j, 1, 2), i, 1, 2)'), 9);
  assert.deepEqual(parsePlot('y = integral(sin(s), s, 0, x)').errors, []);
  assert.match(parsePlot('y = sum(x)').errors[0].message, /Write sum\(f\(k\), k, 1, n\)/);
  assert.match(parsePlot('y = sum(k q, k, 1, 3)').errors[0].message, /Unknown name "q"/);
});

test('live text shows values and leaves the rest alone', () => {
  const document = parsePlot('a = 1 in [0, 4]\nf(t) = e^(-a t)');
  const text = liveText('a={{a}}, after 1 s {{f(1)}} ({{100 f(1):1}}%)', document);
  assert.equal(text(), 'a=1, after 1 s 0.368 (36.8%)');
  assert.equal(text({ a: 2 }), 'a=2, after 1 s 0.135 (13.5%)');
  assert.throws(() => liveText('{{q}}', document), /Unknown name "q"/);
});

test('numbers read well', () => {
  assert.deepEqual([0, 1, -2, 12.5, 1 / 3, 1234.56, 1e-7, 3e8, -0.0001, NaN, Infinity].map(v => formatValue(v)),
    ['0', '1', '−2', '12.5', '0.333', '1235', '1×10^-7', '3×10^8', '−0.0001', '?', '∞']);
  assert.equal(formatValue(-0.0004, 2), '0.00');
});

test('area, bars, stems, points and view options', () => {
  const document = parsePlot([
    'f(t) = t^2', 'area f(x) for x in [0, 2] { label: "S = {{integral(f(s), s, 0, 2)}}" }', 'area f(x) to x + 2 for x in [0, 1]',
    'bars f(x) for x in [0, 4] step 0.5', 'stems f(x) for x in [0, 4]', 'points (0, 1) (1, 2) (2, 4)', 'view x [0, 4] y [0, 9] free',
  ].join('\n'));
  assert.deepEqual(document.errors, []);
  assert.deepEqual(document.statements.map(statement => statement.type), ['function', 'area', 'area', 'bars', 'bars', 'points', 'view']);
  assert.match(parsePlot('area x^2').errors[0].message, /Give the range of x/);
  assert.deepEqual(parsePlot('z = x y\nview x [-1, 1] turn 30 tilt 20').errors, []);
  assert.match(parsePlot('z = x y\narea x for x in [0, 1]').errors[0].message, /only available in 2D/);
});
