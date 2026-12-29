import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { scopeOf, toJs } from '../src/compile';
import { parsePlot } from '../src/language/parse';
import { isSolid, type Expr } from '../src/language/types';
import { equalScale } from '../src/scene/document';
import { normalOf, placementOf, solidBounds, triangulate } from '../src/scene/solidShape';

const errorsOf = (source: string) => parsePlot(source).errors.map(({ line, message }) => `${line}: ${message}`);
const solidOf = (source: string, values: Record<string, number> = {}) => {
  const document = parsePlot(source);
  assert.deepEqual(document.errors, []);
  assert.equal(document.dimension, 3);
  const solid = document.statements.find(isSolid)!, scope = scopeOf(document, values);
  return { document, solid, read: (expr: Expr) => toJs(expr, [], scope).evaluate() };
};
const near = (actual: number[][], expected: number[][], tolerance = 1e-9) => actual.forEach((pair, axis) => pair.forEach((value, end) =>
  assert.ok(Math.abs(value - expected[axis][end]) <= tolerance, `${'xyz'[axis]}: ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`)));

test('solids read their places, sizes and looks', () => {
  const document = parsePlot('a = 1 in [0, 3]\nsphere (0, 0, a) radius a/2 { color: blue, opacity: 0.4, label: "ball" }\nbox (0,0,1) size (2,1,0.5) rotate a about (0,1,0)\ncylinder (0,0,0) to (0,0,2) radius 0.1\ncone (0,0,2) to (0,0,3) radius 0.4\nprism (0,0,0) (3,0,0) (3,0,2) by (0,1,0)');
  assert.deepEqual(document.errors, []);
  assert.deepEqual(document.statements.map(({ type }) => type), ['parameter', 'sphere', 'box', 'cylinder', 'cone', 'prism']);
  assert.equal(document.statements[1].attributes.opacity, 0.4);
});

test('solid mistakes come back with an example', () => {
  assert.match(errorsOf('sphere (0, 0) radius 1')[0], /^1: A sphere stands in space and needs 3 coordinates, e\.g\. sphere/);
  assert.match(errorsOf('box (0,0,0) radius 1')[0], /A box needs "size"/);
  assert.match(errorsOf('box (0,0,0) size (1,1,1) rotate 2')[0], /A box needs "about"/);
  assert.match(errorsOf('prism (0,0,0) (1,0,0) by (0,0,1)')[0], /at least 3 points/);
  assert.match(errorsOf('sphere (0,0,0) radius 1 { opacity: 3 }')[0], /above 0 and up to 1/);
  assert.match(errorsOf('point (0,0,0) { opacity: 0.5 }')[0], /opacity belongs to solids/);
  assert.match(errorsOf('sphere (0,0,b) radius 1')[0], /Unknown name "b"/);
});

test('bounds hold every point of the body and touch it on all sides', () => {
  for (const source of ['sphere (1, 2, 3) radius 0.5', 'box (1, 0, -2) size (4, 2, 1) rotate 0.7 about (1, 2, 3)', 'cylinder (0, 0, 0) to (3, 1, 2) radius 0.8', 'cone (1, 1, 1) to (-2, 0, 4) radius 1.5']) {
    const { solid, read } = solidOf(source), bounds = solidBounds(solid, read)!;
    assert.ok(solid.type !== 'prism');
    const matrix = placementOf(solid, read)!, points: Vector3[] = [];
    for (let i = 0; i < 720; i++) {
      const angle = i * Math.PI / 360, [x, y] = [Math.cos(angle), Math.sin(angle)];
      if (solid.type === 'sphere') for (let j = 0; j <= 90; j++) { const up = j * Math.PI / 90; points.push(new Vector3(x * Math.sin(up), y * Math.sin(up), Math.cos(up))); }
      else if (solid.type === 'box') points.push(new Vector3(x < 0 ? -0.5 : 0.5, y < 0 ? -0.5 : 0.5, i % 2 ? 0.5 : -0.5));
      else points.push(new Vector3(x, y, 0), solid.type === 'cone' ? new Vector3(0, 0, 1) : new Vector3(x, y, 1));
    }
    points.forEach(point => point.applyMatrix4(matrix));
    near(bounds, [0, 1, 2].map(axis => { const values = points.map(point => point.getComponent(axis)); return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))]; }), 1e-3);
  }
  const { solid, read } = solidOf('prism (0,0,0) (3,0,0) (3,0,2) by (0,-1,0)');
  near(solidBounds(solid, read)!, [[0, 3], [-1, 0], [0, 2]]);
});

test('a body without size is no body', () => {
  for (const source of ['sphere (0,0,0) radius 0', 'sphere (0,0,1/0) radius 1', 'box (0,0,0) size (0,0,0)', 'box (0,0,0) size (1,1,1) rotate 1 about (0,0,0)', 'cylinder (1,1,1) to (1,1,1) radius 1', 'prism (0,0,0) (1,0,0) (0,1,0) by (1,1,0)']) {
    const { solid, read } = solidOf(source);
    assert.equal(solidBounds(solid, read), null, source);
  }
  const { solid, read } = solidOf('box (0,0,0) size (2,2,0)');
  near(solidBounds(solid, read)!, [[-1, 1], [-1, 1], [0, 0]], 1e-3);
});

test('a leaning face is filled where it leans, not flat on the floor', () => {
  const face = [[0, 0, 0], [2, 0, 0], [2, 1, 2], [0, 1, 2]].map(point => new Vector3().fromArray(point));
  const triangles = triangulate(face);
  assert.equal(triangles.length, 2);
  const area = triangles.reduce((sum, corners) => sum + normalOf(corners.map(index => face[index])).length() / 2, 0);
  assert.ok(Math.abs(area - 2 * Math.sqrt(5)) < 1e-12);
  const wall = [[1, 0, 0], [1, 2, 0], [1, 2, 3], [1, 1, 1], [1, 0, 3]].map(point => new Vector3().fromArray(point));
  assert.equal(triangulate(wall).length, 3, 'an upright, dented wall');
  const moved = wall.map(point => point.clone().applyMatrix4(new Matrix4().makeTranslation(1e5, -1e5, 1e5)));
  assert.deepEqual(triangulate(moved), triangulate(wall), 'the same face far away');
  assert.equal(triangulate([[0, 0, 0], [1, 1, 0], [1, 0, 0], [0, 1, 0]].map(point => new Vector3().fromArray(point))).length > 0, true, 'a crossing outline');
});

test('solids ask for one scale on all axes; graphs keep theirs', () => {
  const equal = (source: string) => equalScale(parsePlot(source));
  assert.equal(equal('sphere (0,0,0) radius 1'), true);
  assert.equal(equal('sphere (0,0,0) radius 1\nview free'), false);
  assert.equal(equal('z = x y\npoint (0,0,1)'), false);
  assert.equal(equal('(cos t, sin t, t) for t in [0, 9]'), false);
  assert.equal(equal('z = x y\nview equal'), true);
  assert.equal(equal('circle (0,0) radius 1'), true);
});
