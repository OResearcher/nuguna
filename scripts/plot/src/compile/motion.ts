import { references } from '../language/expression';
import type { Expr, Motion } from '../language/types';
import { solve, type Solution, type System } from '../motion/solve';
import { inlineFunctions, mapChildren } from './inline';
import { toJs } from './js';
import type { Compiled, MotionFunction, Scope } from './types';

const rememberedSolutions = 4;
const rememberedModels = 64;

/** A motion with its expressions compiled. It is solved again only when a value it reads has changed; moving the clock just reads the result. */
export class MotionModel {
  private readonly compiled: Compiled[] = [];
  private readonly system: System;
  private readonly start: Compiled[];
  private readonly range: [Compiled, Compiled];
  private readonly keeps: { terms: Compiled[]; value: Compiled }[];
  private readonly solved: { values: number[]; solution: Solution }[] = [];
  /** The values the compiled expressions hold right now. */
  private loaded: Record<string, number> | null = null;

  constructor(private readonly motion: Motion, scope: Scope, readonly uses: readonly string[], private readonly key: string) {
    const compile = (expr: Expr, variables: string[]) => {
      const compiled = toJs(expr, variables, scope);
      this.compiled.push(compiled);
      return compiled;
    };
    const places = placesOf(motion);
    const inside = (expr: Expr) => compile(expr, [motion.variable, ...places]);
    const at = (compiled: Compiled) => (t: number, y: Float64Array) => compiled.evaluate(t, ...y);
    const rules = motion.states.map(({ rule }) => at(inside(rule)));
    const indexOf = (name: string) => motion.states.findIndex(state => state.name === name);
    let offset = 0;
    this.system = {
      size: places.length,
      quantities: motion.states.map(({ start }) => ({ offset: (offset += start.length) - start.length, order: start.length as 1 | 2 })),
      rule: (index, t, y) => rules[index](t, y),
      events: motion.events.map(({ left, right, comparison, changes, rest }) => {
        const first = at(inside(left)), second = at(inside(right)), sign = comparison.startsWith('<') ? 1 : -1;
        return {
          guard: (t, y) => sign * (first(t, y) - second(t, y)),
          changes: changes.map(({ name, value }) => ({ offset: places.indexOf(name), value: at(inside(value)) })),
          rest: rest.map(indexOf),
        };
      }),
    };
    this.start = motion.states.flatMap(({ start }) => start.map(expr => compile(expr, [])));
    this.range = [compile(motion.range.min, []), compile(motion.range.max, [])];
    this.keeps = motion.keeps.map(({ value }) => ({ value: inside(value), terms: termsOf(value).map(inside) }));
  }

  solution(parameters: Record<string, number>): Solution {
    const values = this.uses.map(name => parameters[name]);
    const index = this.solved.findIndex(entry => entry.values.every((value, i) => Object.is(value, values[i])));
    const [known] = index < 0 ? [] : this.solved.splice(index, 1);
    const entry = known ?? { values, solution: this.solve(parameters) };
    this.solved.unshift(entry);
    this.solved.length = Math.min(this.solved.length, rememberedSolutions);
    return entry.solution;
  }

  /** The functions q, q' (and q'') this motion gives to every expression. */
  functions(): Record<string, MotionFunction> {
    const functions: Record<string, MotionFunction> = {};
    this.motion.states.forEach(({ name, start }, index) => {
      for (let order = 0; order <= start.length; order++) {
        functions[name + "'".repeat(order)] = { uses: this.uses, key: this.key, value: (parameters, t) => this.solution(parameters).read(index, order, t) };
      }
    });
    return functions;
  }

  /** For each `keep`: its value along the way and the size of its largest term, which says what counts as a small change. */
  kept(parameters: Record<string, number>, times: readonly number[]): { values: number[]; scale: number }[] {
    const solution = this.solution(parameters);
    this.load({ ...parameters });
    const rows = times.map(t => [t, ...this.motion.states.flatMap(({ start }, index) => start.map((_, order) => solution.read(index, order, t)))]);
    return this.keeps.map(({ value, terms }) => ({
      values: rows.map(row => value.evaluate(...row)),
      scale: Math.max(...rows.flatMap(row => terms.map(term => Math.abs(term.evaluate(...row))))),
    }));
  }

  private load(parameters: Record<string, number>): void {
    if (this.loaded === parameters) return;
    this.loaded = parameters;
    for (const compiled of this.compiled) compiled.update(parameters);
  }

  private solve(parameters: Record<string, number>): Solution {
    /* Reading the highest rate runs the rules again, long after other values were loaded: each solution brings back its own. */
    const own = { ...parameters }, { system } = this;
    this.load(own);
    return solve({ ...system, rule: (index, t, y) => { this.load(own); return system.rule(index, t, y); } }, this.start.map(compiled => compiled.evaluate()), this.range[0].evaluate(), this.range[1].evaluate());
  }
}

function placesOf(motion: Motion): string[] {
  return motion.states.flatMap(({ name, start }) => start.map((_, order) => name + "'".repeat(order)));
}

/** a + b - c → a, b, c */
function termsOf(expr: Expr): Expr[] {
  if (expr.kind === 'unary') return termsOf(expr.arg);
  if (expr.kind === 'binary' && (expr.op === '+' || expr.op === '-')) return [...termsOf(expr.left), ...termsOf(expr.right)];
  return [expr];
}

const byStatement = new WeakMap<Motion, MotionModel>();
/* Every plot of a step reads the same lines into its own document. Equal motions share one model, so they are solved once. */
const byContent = new Map<string, MotionModel>();

export function motionModel(motion: Motion, scope: Scope): MotionModel {
  const known = byStatement.get(motion);
  if (known) return known;
  const flat = flatten(motion, scope), bound = new Set([motion.variable, ...placesOf(motion)]);
  const uses = new Set<string>(), nested: string[] = [];
  const collect = (exprs: readonly Expr[], skip: ReadonlySet<string>) => {
    for (const expr of exprs) {
      const { names, calls } = references(expr);
      names.forEach(name => { if (!skip.has(name)) uses.add(name); });
      calls.forEach(name => {
        const other = scope.motions?.[name];
        if (!other) return;
        other.uses.forEach(use => uses.add(use));
        nested.push(name + ':' + other.key);
      });
    }
  };
  collect([...flat.states.map(state => state.rule), ...flat.keeps.map(keep => keep.value),
    ...flat.events.flatMap(event => [event.left, event.right, ...event.changes.map(change => change.value)])], bound);
  collect([...flat.states.flatMap(state => state.start), flat.range.min, flat.range.max], new Set());
  const key = JSON.stringify([flat.variable, flat.range, flat.states.map(({ name, start, rule }) => [name, start, rule]),
    flat.events.map(({ left, right, comparison, changes, rest }) => [left, right, comparison, changes, rest]), flat.keeps.map(keep => keep.value), nested]);
  const model = byContent.get(key) ?? new MotionModel(flat, scope, [...uses], key);
  byContent.delete(key);
  byContent.set(key, model);
  if (byContent.size > rememberedModels) byContent.delete(byContent.keys().next().value as string);
  byStatement.set(motion, model);
  return model;
}

export function motionFunctions(motion: Motion, scope: Scope): Record<string, MotionFunction> {
  return motionModel(motion, scope).functions();
}

/** The same motion with the document's own functions written out, so equal motions look equal. */
function flatten(motion: Motion, scope: Scope): Motion {
  const flat = (expr: Expr) => inlineFunctions(expr, scope.functions);
  return {
    ...motion,
    range: { min: flat(motion.range.min), max: flat(motion.range.max) },
    states: motion.states.map(state => ({ ...state, start: state.start.map(flat), rule: flat(state.rule) })),
    events: motion.events.map(event => ({ ...event, left: flat(event.left), right: flat(event.right), changes: event.changes.map(change => ({ ...change, value: flat(change.value) })) })),
    keeps: motion.keeps.map(keep => ({ ...keep, value: flat(keep.value) })),
  };
}

/**
 * A shader cannot follow a motion, but q(t) is one number per frame. Replaces such calls by names whose values the caller supplies.
 */
export function liftMotions(expr: Expr, variables: readonly string[], scope: Scope, name: () => string): { expr: Expr; lifted: { name: string; expr: Expr }[] } {
  const lifted: { name: string; expr: Expr }[] = [];
  if (!scope.motions) return { expr, lifted };
  const visit = (part: Expr): Expr => {
    if (part.kind !== 'call' || !scope.motions?.[part.name]) return mapChildren(part, visit);
    if (part.args.some(arg => [...references(arg).names].some(used => variables.includes(used)))) {
      throw new Error(`${part.name}(…) can follow the clock in this line, but not ${variables.join(', ')}`);
    }
    const own = name();
    lifted.push({ name: own, expr: part });
    return { kind: 'name', name: own };
  };
  return { expr: visit(inlineFunctions(expr, scope.functions)), lifted };
}
