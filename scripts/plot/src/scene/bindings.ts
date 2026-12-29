import type { CompileApi, Compiled, GlslExpression, Scope } from '../compile/types';
import { liftMotions } from '../compile/motion';
import type { Expr } from '../language/types';

export interface SceneCompiler extends CompileApi {
  derivative?(expr: Expr, variable: string, scope: Scope): Expr;
  evenPowerRoot?(expr: Expr): Expr;
}

export type Evaluate = (...values: number[]) => number;
export type UniformValues = Record<string, { value: unknown }>;

export interface GlslField {
  value: GlslExpression;
  gradient: GlslExpression[] | null;
}

export class Bindings {
  private readonly compiled: Compiled[] = [];
  private readonly uniformSets: UniformValues[] = [];
  /** One number per frame that a shader reads but cannot work out: q(t) of a motion. */
  private readonly lifted: { name: string; evaluate: Evaluate }[] = [];

  constructor(private readonly compiler: SceneCompiler, private scope: Scope) {}

  function(expr: Expr, variables: string[]): Evaluate {
    const compiled = this.compiler.toJs(expr, variables, this.scope);
    this.compiled.push(compiled);
    return (...values) => compiled.evaluate(...values);
  }

  constant(expr: Expr): () => number {
    const evaluate = this.function(expr, []);
    return () => evaluate();
  }

  difference(left: Expr, right: Expr): Expr {
    const isZero = (expr: Expr) => expr.kind === 'number' && expr.value === 0;
    const root = (expr: Expr) => this.compiler.evenPowerRoot?.(expr) ?? expr;
    if (isZero(right)) return root(left);
    if (isZero(left)) return root(right);
    return { kind: 'binary', op: '-', left, right };
  }

  field(expr: Expr, variables: string[]): GlslField {
    const flat = liftMotions(expr, variables, this.scope, () => `lifted_${this.lifted.length}`);
    const own = flat.lifted.map(({ name, expr: part }) => ({ name, evaluate: this.function(part, []) }));
    this.lifted.push(...own);
    const scope = { ...this.scope, parameters: { ...this.scope.parameters, ...Object.fromEntries(own.map(({ name, evaluate }) => [name, evaluate()])) } };
    const value = this.compiler.toGlsl(flat.expr, variables, scope);
    const derivative = this.compiler.derivative?.bind(this.compiler);
    const gradient = derivative
      ? variables.map(variable => this.compiler.toGlsl(derivative(flat.expr, variable, scope), variables, scope))
      : null;
    return { value, gradient };
  }

  track(uniforms: UniformValues): void {
    this.uniformSets.push(uniforms);
  }

  update(scope: Scope): void {
    this.scope = scope;
    for (const compiled of this.compiled) compiled.update(scope.parameters);
    const values = Object.entries(scope.parameters).concat(this.lifted.map(({ name, evaluate }) => [name, evaluate()]));
    for (const uniforms of this.uniformSets) {
      for (const [name, value] of values) {
        const uniform = uniforms[`u_${name}`];
        if (uniform) uniform.value = value;
      }
    }
  }
}

export function uniformsOf(...expressions: GlslExpression[]): Record<string, { value: number }> {
  const uniforms: Record<string, { value: number }> = {};
  for (const expression of expressions) {
    for (const [name, value] of Object.entries(expression.uniforms)) uniforms[name] = { value };
  }
  return uniforms;
}

export function glslDeclarations(...expressions: GlslExpression[]): string {
  const names = new Set(expressions.flatMap(expression => Object.keys(expression.uniforms)));
  const preludes = new Set(expressions.flatMap(expression => expression.prelude.split(/\n(?=float )/)).filter(Boolean));
  return [...[...names].map(name => `uniform float ${name};`), ...preludes].join('\n');
}
