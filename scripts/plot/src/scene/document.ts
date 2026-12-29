import { isSolid, type Expr, type PlotDocument, type Statement } from '../language/types';
import type { Bindings } from './bindings';
import type { Ranges } from './stage2d';
import type { Palette, Swatch } from './theme';

function mentions(expr: Expr, test: (expr: Expr) => boolean): boolean {
  if (test(expr)) return true;
  switch (expr.kind) {
    case 'unary': case 'abs': return mentions(expr.arg, test);
    case 'binary': return mentions(expr.left, test) || mentions(expr.right, test);
    case 'call': return expr.args.some(arg => mentions(arg, test));
    case 'bind': return [expr.body, ...expr.args].some(arg => mentions(arg, test));
    default: return false;
  }
}

export function usesAngles(document: PlotDocument): boolean {
  return document.statements.some(statement => {
    if (statement.attributes.hidden) return false;
    // sin(2t) over seconds wants 1, 2, 3; ticks in pi are for ranges written in pi.
    const x = statement.type === 'view' ? statement.ranges.x : statement.type === 'explicit' || statement.type === 'function' ? statement.domains.x : undefined;
    return !!x && [x.min, x.max].some(end => mentions(end, expr => expr.kind === 'name' && expr.name === 'pi'));
  });
}

export function drawsInColor(statement: Statement, dimension: 2 | 3): boolean {
  switch (statement.type) {
    case 'explicit': return dimension === 3 || statement.axis !== 'z';
    case 'function': return statement.plotted && statement.params.length === dimension - 1;
    case 'polar': return dimension === 2;
    case 'parametric': {
      const { components, variables } = statement;
      if (variables.length === 1) return dimension === 3 || components.length === 2;
      return dimension === 3 && variables.length === 2 && components.length === 3;
    }
    case 'implicit': return statement.dimension === dimension && (dimension === 2 || statement.comparison === '=');
    case 'point': case 'segment': case 'vector': case 'circle': case 'arc': case 'polygon': case 'points': case 'area': case 'bars': return true;
    case 'sphere': case 'box': case 'cylinder': case 'cone': case 'prism': return dimension === 3;
    case 'label': case 'parameter': case 'motion': case 'view': return false;
  }
}

export function assignSwatches(document: PlotDocument, palette: Palette): (Swatch | null)[] {
  return document.statements.map(statement => drawsInColor(statement, document.dimension) ? palette.pick(statement.attributes.color) : null);
}

/** Circles, angles, shapes and solids only look right when one unit is as long across as it is up; graphs of functions should fill the frame. */
export function equalScale(document: PlotDocument): boolean {
  const asked = document.statements.reduce<'equal' | 'free' | undefined>((fit, statement) => statement.type === 'view' ? statement.fit ?? fit : fit, undefined);
  if (asked) return asked === 'equal';
  if (document.dimension === 3) return document.statements.some(statement => !statement.attributes.hidden && isSolid(statement));
  return document.statements.some(({ type, attributes }) => !attributes.hidden && ['circle', 'arc', 'polygon', 'polar', 'implicit', 'parametric'].includes(type));
}

export type AxisNames = Partial<Record<'x' | 'y' | 'z', string>>;

export function axisNames(document: PlotDocument): AxisNames {
  return Object.assign({}, ...document.statements.map(statement => statement.type === 'view' ? statement.names : {}));
}

export function cameraAngles(document: PlotDocument, bindings: Bindings): { turn?: number; tilt?: number } {
  const angles: { turn?: number; tilt?: number } = {};
  for (const statement of document.statements) {
    if (statement.type !== 'view') continue;
    for (const name of ['turn', 'tilt'] as const) {
      const expr = statement[name];
      const degrees = expr ? bindings.constant(expr)() : NaN;
      if (Number.isFinite(degrees)) angles[name] = degrees;
    }
  }
  return angles;
}

export function viewRanges(document: PlotDocument, bindings: Bindings): Ranges {
  const ranges: Ranges = {};
  for (const statement of document.statements) {
    if (statement.type !== 'view') continue;
    for (const axis of ['x', 'y', 'z'] as const) {
      const range = statement.ranges[axis];
      if (!range) continue;
      const bounds: [number, number] = [bindings.constant(range.min)(), bindings.constant(range.max)()];
      if (bounds.every(Number.isFinite) && bounds[1] > bounds[0]) ranges[axis] = bounds;
    }
  }
  return ranges;
}
