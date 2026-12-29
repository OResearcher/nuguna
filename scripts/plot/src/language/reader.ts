import type { Comparison, Expr, Point, Range } from './types';
import { PlotSyntaxError, TokenStream, isSymbol, type Token } from './tokenize';
import { ExpressionParser, isConstant, isReserved, references, splitNames, type NameContext } from './expression';

export interface SourceLine { number: number; indent: number; text: string; tokens: Token[]; }

export interface DocumentContext extends NameContext { definedOn: ReadonlyMap<string, number>; }

export type Report = (line: number, message: string) => void;

const comparisons: readonly Comparison[] = ['=', '<', '<=', '>', '>='];

/** Runs `read`; a syntax error is reported on `line` and gives nothing. */
export function attempt<T>(line: number, report: Report, read: () => T): T[] {
  try {
    return [read()];
  } catch (error) {
    if (!(error instanceof PlotSyntaxError)) throw error;
    report(line, error.message);
    return [];
  }
}

export class LineReader {
  readonly stream: TokenStream;
  private readonly parser: ExpressionParser;

  constructor(tokens: readonly Token[], readonly context: NameContext) {
    this.stream = new TokenStream(splitNames(tokens, context));
    this.parser = new ExpressionParser(this.stream, context);
  }

  expression(): Expr {
    return this.parser.expression();
  }

  constant(): Expr {
    const expr = this.expression();
    requireNames([expr], [], this.context);
    return expr;
  }

  name(): string {
    const token = this.stream.next();
    if (token.kind !== 'name') throw new PlotSyntaxError(`Expected a name but found "${token.text}"`);
    return token.text;
  }

  text(): string {
    const token = this.stream.next();
    if (token.kind !== 'string') throw new PlotSyntaxError(`Expected quoted text but found "${token.text}"`);
    return token.text;
  }

  comparison(): Comparison {
    const token = this.stream.peek();
    const comparison = comparisons.find(candidate => isSymbol(token, candidate));
    if (!comparison) throw new PlotSyntaxError(`Expected "=", "<" or ">" ${token ? `but found "${token.text}"` : 'at the end of the line'}`);
    this.stream.next();
    return comparison;
  }

  tuple(): Expr[] {
    this.stream.expect('(');
    const components = [this.expression()];
    while (this.stream.accept(',')) components.push(this.expression());
    this.stream.expect(')');
    if (components.length < 2 || components.length > 3) throw new PlotSyntaxError('A point needs 2 or 3 coordinates');
    return components;
  }

  point(): Point {
    const coords = this.tuple();
    requireNames(coords, [], this.context);
    return { coords };
  }

  range(): Range {
    this.stream.expect('[');
    const min = this.constant();
    this.stream.expect(',');
    const max = this.constant();
    this.stream.expect(']');
    return { min, max };
  }

  domains(variables: readonly string[]): Record<string, Range> {
    const domains: Record<string, Range> = {};
    if (!this.stream.accept('for')) return domains;
    do {
      const name = this.name();
      if (!variables.includes(name)) throw new PlotSyntaxError(`"${name}" is not a variable here; use ${variables.join(' or ')}`);
      if (Object.hasOwn(domains, name)) throw new PlotSyntaxError(`The domain of "${name}" is given twice`);
      this.stream.expect('in');
      domains[name] = this.range();
    } while (this.stream.accept(','));
    return domains;
  }
}

export function requireNames(exprs: readonly Expr[], variables: readonly string[], context: NameContext): void {
  for (const expr of exprs) {
    for (const name of references(expr).names) {
      if (variables.includes(name) || context.parameters.has(name) || isConstant(name)) continue;
      throw new PlotSyntaxError(isReserved(name) ? `"${name}" cannot be used here` : `Unknown name "${name}"; define it with a line like ${name} = 1`);
    }
  }
}

export function requireOwnDefinition(name: string, line: number, context: DocumentContext): void {
  const definedOn = context.definedOn.get(name);
  if (definedOn === undefined) throw new PlotSyntaxError(`"${name}" is a built-in name and cannot be redefined`);
  if (definedOn !== line) throw new PlotSyntaxError(`"${name}" is already defined on line ${definedOn}`);
}
