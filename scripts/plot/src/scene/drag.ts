import { references } from '../language/expression';
import type { PlotDocument } from '../language/types';
import type { Bindings, Evaluate } from './bindings';

export interface SliderRange { min: number; max: number; step: number; }

/** A point whose coordinates follow a slider can be pulled by hand: the slider takes the value that brings it closest. */
export interface Handle {
  statement: number;
  /** Values of the sliders that put the point nearest to (x, y), measured with `distance`. */
  pull(x: number, y: number, distance: (x: number, y: number) => number, values: Record<string, number>): Record<string, number>;
}

const maximumSteps = 2000;

function candidates({ min, max, step }: SliderRange): number[] {
  const count = Math.min(maximumSteps, Math.round((max - min) / step));
  if (!(count > 0)) return [min];
  const size = count === maximumSteps ? (max - min) / count : step;
  return Array.from({ length: count + 1 }, (_, k) => Math.min(max, Number((min + k * size).toPrecision(12))));
}

export function handlesOf(document: PlotDocument, sliders: Record<string, SliderRange>, bindings: Bindings): Handle[] {
  if (document.dimension !== 2) return [];
  return document.statements.flatMap((statement, index): Handle[] => {
    if (statement.type !== 'point' || statement.attributes.hidden) return [];
    const [first, second] = statement.point.coords;
    const namesIn = (expr: typeof first) => [...references(expr).names].filter(name => Object.hasOwn(sliders, name));
    const across = namesIn(first), up = namesIn(second);
    const names = [...new Set([...across, ...up])];
    if (names.length === 1) {
      const [name] = names, grid = candidates(sliders[name]);
      const x = bindings.function(first, names), y = bindings.function(second, names);
      return [{ statement: index, pull: (_x, _y, distance) => ({ [name]: best(grid, value => distance(x(value), y(value))) }) }];
    }
    if (across.length === 1 && up.length === 1) {
      const pullAxis = (name: string, at: Evaluate, axis: 'x' | 'y', px: number, py: number, distance: (x: number, y: number) => number) =>
        best(candidates(sliders[name]), value => axis === 'x' ? distance(at(value), py) : distance(px, at(value)));
      const x = bindings.function(first, across), y = bindings.function(second, up);
      return [{
        statement: index,
        pull: (px, py, distance) => ({ [across[0]]: pullAxis(across[0], x, 'x', px, py, distance), [up[0]]: pullAxis(up[0], y, 'y', px, py, distance) }),
      }];
    }
    return [];
  });
}

function best(grid: number[], cost: (value: number) => number): number {
  let chosen = grid[0], least = Infinity;
  for (const value of grid) {
    const found = cost(value);
    if (found < least) { least = found; chosen = value; }
  }
  return chosen;
}
