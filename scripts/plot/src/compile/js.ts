import { builtinConstants, type Expr } from '../language/types';
import { inlineFunctions } from './inline';
import type { Compiled, Scope } from './types';

type Factory = (parameters: Record<string, number>, mod: typeof floorMod, bind: typeof bindings, motion: NonNullable<Scope['motions']>) => (...values: number[]) => number;

const jsFunctions = new Map([
  ['sin', 'Math.sin'], ['cos', 'Math.cos'], ['tan', 'Math.tan'], ['asin', 'Math.asin'], ['acos', 'Math.acos'], ['atan', 'Math.atan'],
  ['atan2', 'Math.atan2'], ['sinh', 'Math.sinh'], ['cosh', 'Math.cosh'], ['tanh', 'Math.tanh'], ['exp', 'Math.exp'],
  ['ln', 'Math.log'], ['log', 'Math.log10'], ['log2', 'Math.log2'], ['log10', 'Math.log10'], ['sqrt', 'Math.sqrt'],
  ['abs', 'Math.abs'], ['floor', 'Math.floor'], ['ceil', 'Math.ceil'], ['round', 'Math.round'], ['sign', 'Math.sign'],
  ['min', 'Math.min'], ['max', 'Math.max'], ['mod', 'mod'], ['heaviside', 'bind.heaviside'],
]);

function floorMod(dividend: number, divisor: number): number {
  return dividend - divisor * Math.floor(dividend / divisor);
}

const maxTerms = 2000;
const nodes = [0, 0.5384693101056831, 0.906179845938664];
const weights = [0.5688888888888889, 0.47862867049936647, 0.23692688505618908];
const panels = 24;

function fold(from: number, to: number, start: number, join: (total: number, k: number) => number): number {
  const first = Math.ceil(from - 1e-9), last = Math.floor(to + 1e-9);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last - first >= maxTerms) return NaN;
  let total = start;
  for (let k = first; k <= last; k++) total = join(total, k);
  return total;
}

const bindings = {
  heaviside: (x: number) => x < 0 ? 0 : x > 0 ? 1 : x === 0 ? 0.5 : NaN,
  sum: (f: (k: number) => number, from: number, to: number) => fold(from, to, 0, (total, k) => total + f(k)),
  prod: (f: (k: number) => number, from: number, to: number) => fold(from, to, 1, (total, k) => total * f(k)),
  integral(f: (s: number) => number, from: number, to: number): number {
    if (from === to) return 0;
    if (!Number.isFinite(from) || !Number.isFinite(to)) return NaN;
    const half = (to - from) / panels / 2;
    let total = 0;
    for (let panel = 0; panel < panels; panel++) {
      const middle = from + half * (2 * panel + 1);
      total += weights[0] * f(middle);
      for (let i = 1; i < nodes.length; i++) total += weights[i] * (f(middle - half * nodes[i]) + f(middle + half * nodes[i]));
    }
    return total * half;
  },
  diff(f: (s: number) => number, at: number): number {
    const h = 1e-4 * Math.max(1, Math.abs(at));
    return (8 * (f(at + h) - f(at - h)) - (f(at + 2 * h) - f(at - 2 * h))) / (12 * h);
  },
};

export function toJs(expr: Expr, variables: string[], scope: Scope): Compiled {
  const parameters = Object.assign(Object.create(null) as Record<string, number>, scope.parameters);
  const args = variables.map((_, index) => `v${index}`);
  const code = emit(inlineFunctions(expr, scope.functions), new Map(variables.map((name, index) => [name, args[index]])), scope.motions ?? {});
  const factory = new Function('p', 'mod', 'bind', 'motion', `return (${args.join(', ')}) => ${code};`) as Factory;
  return {
    variables,
    evaluate: factory(parameters, floorMod, bindings, scope.motions ?? {}),
    update: next => { Object.assign(parameters, next); },
  };
}

function emit(expr: Expr, variables: ReadonlyMap<string, string>, motions: NonNullable<Scope['motions']>): string {
  const inner = (part: Expr) => emit(part, variables, motions);
  switch (expr.kind) {
    case 'number': return String(expr.value);
    case 'name': return variables.get(expr.name) ?? constant(expr.name) ?? `p[${JSON.stringify(expr.name)}]`;
    case 'unary': return `(- ${inner(expr.arg)})`;
    case 'abs': return `Math.abs(${inner(expr.arg)})`;
    case 'binary': {
      const left = inner(expr.left);
      const right = inner(expr.right);
      return expr.op === '^' ? `Math.pow(${left}, ${right})` : `(${left} ${expr.op} ${right})`;
    }
    case 'bind': {
      const local = `b${variables.size}`;
      const body = emit(expr.body, new Map([...variables, [expr.variable, local]]), motions);
      return `bind.${expr.op}(${local} => ${body}, ${expr.args.map(inner).join(', ')})`;
    }
    case 'call': {
      const name = jsFunctions.get(expr.name);
      if (name) return `${name}(${expr.args.map(inner).join(', ')})`;
      return Object.hasOwn(motions, expr.name) ? `motion[${JSON.stringify(expr.name)}].value(p, ${inner(expr.args[0])})` : 'NaN';
    }
  }
}

function constant(name: string): string | undefined {
  return Object.hasOwn(builtinConstants, name) ? String(builtinConstants[name]) : undefined;
}
