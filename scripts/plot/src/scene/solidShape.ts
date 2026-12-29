import { Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Expr, Point, Solid } from '../language/types';

export type Read = (expr: Expr) => number;
export type Interval = [number, number];

const upward = new Vector3(0, 0, 1);

const vector = (point: Point, read: Read) => new Vector3(...point.coords.map(read) as [number, number, number]);
const finite = (...vectors: Vector3[]) => vectors.every(({ x, y, z }) => Number.isFinite(x + y + z));

/** Newell's normal: works for any flat outline, whichever way it leans. */
export function normalOf(points: readonly Vector3[]): Vector3 {
  const normal = new Vector3();
  points.forEach((point, index) => normal.add(new Vector3().crossVectors(point, points[(index + 1) % points.length])));
  return normal;
}

/** Triangles of a flat outline in space, all turned the same way as its normal. */
export function triangulate(points: readonly Vector3[]): [number, number, number][] {
  if (points.length < 3 || !finite(...points)) return [];
  /* Measured from its own corner: far from the origin the products would drown the small differences. */
  const own = points.map(point => point.clone().sub(points[0])), normal = normalOf(own);
  /* An outline that crosses itself can have no normal; then the axis it does not move along is the one to leave out. */
  const size = normal.length() > 0 ? normal.toArray().map(Math.abs) : spanOf(own).map(([low, high]) => low - high);
  const away = size.indexOf(Math.max(...size));
  const [u, v] = [0, 1, 2].filter(axis => axis !== away);
  const flat = own.map(point => new Vector2(point.getComponent(u), point.getComponent(v)));
  return ShapeUtils.triangulateShape(flat, []).map(([a, b, c]): [number, number, number] =>
    normalOf([own[a], own[b], own[c]]).dot(normal) < 0 ? [a, c, b] : [a, b, c]);
}

/** Puts the unit body of a solid in its place: a ball of radius 1, a cube of side 1, a round body of radius 1 standing from z = 0 to z = 1. */
export function placementOf(solid: Exclude<Solid, { type: 'prism' }>, read: Read): Matrix4 | null {
  if (solid.type === 'sphere') {
    const center = vector(solid.center, read), radius = read(solid.radius);
    return finite(center) && radius > 0 ? new Matrix4().compose(center, new Quaternion(), new Vector3(radius, radius, radius)) : null;
  }
  if (solid.type === 'box') {
    const center = vector(solid.center, read), size = vector(solid.size, read);
    const sides = size.toArray().map(Math.abs), largest = Math.max(...sides);
    const rotation = solid.turn ? rotationOf(vector(solid.turn.axis, read), read(solid.turn.angle)) : new Quaternion();
    if (!finite(center, size) || !(largest > 0) || !rotation) return null;
    const [x, y, z] = sides.map(side => Math.max(side, largest * 1e-4));  // a sheet still needs two faces
    return new Matrix4().compose(center, rotation, new Vector3(x, y, z));
  }
  const from = vector(solid.from, read), along = vector(solid.to, read).sub(from), radius = read(solid.radius), length = along.length();
  if (!finite(from, along) || !(radius > 0) || !(length > 0)) return null;
  return new Matrix4().compose(from, new Quaternion().setFromUnitVectors(upward, along.normalize()), new Vector3(radius, radius, length));
}

function rotationOf(axis: Vector3, angle: number): Quaternion | null {
  return finite(axis) && axis.length() > 0 && Number.isFinite(angle) ? new Quaternion().setFromAxisAngle(axis.normalize(), angle) : null;
}

/** The outline of a prism, ordered so that its normal looks along the way it is pushed. */
export function prismOf(solid: Extract<Solid, { type: 'prism' }>, read: Read): { outline: Vector3[]; by: Vector3 } | null {
  const points = solid.points.map(point => vector(point, read)), by = vector(solid.by, read);
  if (!finite(by, ...points)) return null;
  const facing = normalOf(points.map(point => point.clone().sub(points[0]))).dot(by);
  return facing === 0 ? null : { outline: facing > 0 ? points : points.reverse(), by };
}

/** How far a solid reaches along x, y and z. Null when it has no body: a missing number, no size, no radius. */
export function solidBounds(solid: Solid, read: Read): Interval[] | null {
  if (solid.type === 'prism') {
    const prism = prismOf(solid, read);
    if (!prism) return null;
    return spanOf([...prism.outline, ...prism.outline.map(point => point.clone().add(prism.by))]);
  }
  const matrix = placementOf(solid, read);
  if (!matrix) return null;
  /* Rows of the placement say how much each side of the unit body adds along an axis. */
  const rows = [0, 1, 2].map(axis => [0, 4, 8, 12].map(column => matrix.elements[column + axis]));
  return rows.map(([x, y, z, center]): Interval => {
    if (solid.type === 'sphere') { const reach = Math.hypot(x, y, z); return [center - reach, center + reach]; }
    if (solid.type === 'box') { const reach = (Math.abs(x) + Math.abs(y) + Math.abs(z)) / 2; return [center - reach, center + reach]; }
    const reach = Math.hypot(x, y), end = solid.type === 'cone' ? 0 : reach;
    return [Math.min(center - reach, center + z - end), Math.max(center + reach, center + z + end)];
  });
}

function spanOf(points: readonly Vector3[]): Interval[] {
  return [0, 1, 2].map((axis): Interval => {
    const values = points.map(point => point.getComponent(axis));
    return [Math.min(...values), Math.max(...values)];
  });
}
