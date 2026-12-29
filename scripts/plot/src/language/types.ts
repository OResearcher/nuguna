/** Expression AST shared by the parser and the three compilers. */
export type Expr =
  | { kind: 'number'; value: number }
  | { kind: 'name'; name: string }
  | { kind: 'unary'; op: '-'; arg: Expr }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: Expr; right: Expr }
  | { kind: 'call'; name: string; args: Expr[] }
  | { kind: 'abs'; arg: Expr }
  /** sum(k^2, k, 1, n), prod(...), integral(f(s), s, 0, x), diff(f(s), s, x): `variable` is bound inside `body` only. */
  | { kind: 'bind'; op: BindOp; variable: string; body: Expr; args: Expr[] };

export const bindOps = ['sum', 'prod', 'integral', 'diff'] as const;
export type BindOp = typeof bindOps[number];

export type Comparison = '=' | '<' | '<=' | '>' | '>=';

export interface Range { min: Expr; max: Expr; }

export const namedColors = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'gray'] as const;
export type Color = typeof namedColors[number] | `#${string}`;

export interface Attributes { label?: string; color?: Color; dashed?: boolean; hidden?: boolean;
  /** Parameters only: the board runs this value by itself, like a clock. */
  play?: boolean;
  /** Solids only: 1 hides what is behind, 0.3 lets it show. */
  opacity?: number; }

export interface Point { coords: Expr[]; }

/** One quantity of a motion. `start` holds its value and, for a second-order rule, its rate at the start; `rule` is the highest rate. */
export interface MotionState { line: number; name: string; start: Expr[]; rule: Expr; attributes: Attributes; }

/** When `left comparison right` becomes true, the listed quantities (`q` or `q'`) take new values or come to rest. */
export interface MotionEvent { line: number; left: Expr; right: Expr; comparison: Comparison; changes: { name: string; value: Expr }[]; rest: string[]; }

/** A quantity that the rules must leave unchanged, e.g. the energy. */
export interface MotionKeep { line: number; value: Expr; }

export interface Turn { angle: Expr; axis: Point; }

/** A statement carries its source line so errors and edits map back to the text. */
export interface StatementBase { line: number; source: string; attributes: Attributes; }

export type StatementBody =
  | { type: 'explicit'; axis: 'x' | 'y' | 'z'; body: Expr; domains: Record<string, Range> }
  | { type: 'function'; name: string; params: string[]; body: Expr; plotted: boolean; domains: Record<string, Range> }
  | { type: 'polar'; body: Expr; domains: Record<string, Range> }
  | { type: 'implicit'; left: Expr; right: Expr; comparison: Comparison; dimension: 2 | 3 }
  | { type: 'parametric'; components: Expr[]; variables: string[]; domains: Record<string, Range> }
  | { type: 'parameter'; name: string; value: Expr; range?: Range; step?: Expr }
  | { type: 'motion'; variable: string; range: Range; states: MotionState[]; events: MotionEvent[]; keeps: MotionKeep[] }
  | { type: 'point'; point: Point }
  | { type: 'points'; points: Point[] }
  | { type: 'area'; body: Expr; base?: Expr; domain: Range }
  | { type: 'bars'; body: Expr; domain: Range; step: Expr; stems: boolean }
  | { type: 'segment'; from: Point; to: Point }
  | { type: 'vector'; from: Point; to: Point }
  | { type: 'circle'; center: Point; radius: Expr }
  | { type: 'arc'; center: Point; radius: Expr; from: Expr; to: Expr }
  | { type: 'polygon'; points: Point[] }
  | { type: 'sphere'; center: Point; radius: Expr }
  | { type: 'box'; center: Point; size: Point; turn?: Turn }
  | { type: 'cylinder' | 'cone'; from: Point; to: Point; radius: Expr }
  | { type: 'prism'; points: Point[]; by: Point }
  | { type: 'label'; text: string; at: Point }
  | { type: 'view'; ranges: Partial<Record<'x' | 'y' | 'z', Range>>; names: Partial<Record<'x' | 'y' | 'z', string>>; fit?: 'equal' | 'free'; turn?: Expr; tilt?: Expr };

export type Statement = StatementBase & StatementBody;
export type Motion = Extract<Statement, { type: 'motion' }>;
export type Solid = Extract<Statement, { type: 'sphere' | 'box' | 'cylinder' | 'cone' | 'prism' }>;

export const solidKeywords = ['sphere', 'box', 'cylinder', 'cone', 'prism'] as const;

export function isSolid(statement: Statement): statement is Solid {
  return solidKeywords.some(keyword => keyword === statement.type);
}

/** The functions a motion defines: q, q' and, for a second-order rule, q''. */
export function motionNames({ states }: Motion): string[] {
  return states.flatMap(({ name, start }) => [...start, null].map((_, order) => name + "'".repeat(order)));
}

export interface PlotError { line: number; message: string; }

export interface PlotDocument {
  dimension: 2 | 3;
  statements: Statement[];
  errors: PlotError[];
}

export const builtinFunctions = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'exp', 'ln', 'log', 'log2', 'log10',
  'sqrt', 'abs', 'floor', 'ceil', 'round', 'sign', 'min', 'max', 'mod', 'heaviside'] as const;
export const builtinConstants: Record<string, number> = { pi: Math.PI, e: Math.E };  // tau is left out: in physics it names a time constant
export const reservedVariables = ['x', 'y', 'z', 'r', 'theta'] as const;
export const parametricVariables = ['t', 'u', 'v'] as const;
