import type { Attributes, Expr, Motion, MotionEvent, MotionKeep, MotionState, Range, Statement } from './types';
import { PlotSyntaxError, isSymbol, type Token } from './tokenize';
import { isReserved, references, withNames, type NameContext } from './expression';
import { splitAttributes } from './attributes';
import { LineReader, attempt, requireNames, requireOwnDefinition, type DocumentContext, type Report, type SourceLine } from './reader';

/*
 * motion t
 *   q = 2            the value at the start
 *   q' = 0           the rate at the start
 *   q'' = -9 sin(q)  the highest rate is the rule
 *   when q < 0 then q' = -0.8 q'
 *   keep q'^2 / 2 - 9 cos(q)
 */

export interface MotionBlock { head: SourceLine; body: SourceLine[]; }

interface Entry { line: number; order: number; value: Token[]; }
interface Quantity { name: string; line: number; orders: number[]; }

const usage = "motion t, then indented lines such as q = 2, q' = 0, q'' = -9 sin(q)";

function isHead([head, next]: readonly Token[]): boolean {
  return head?.kind === 'name' && head.text === 'motion' && (next === undefined || next.kind === 'name');
}

/** Takes the lines that belong to a motion out of the list. */
export function groupMotions(all: readonly SourceLine[]): { lines: SourceLine[]; motions: MotionBlock[] } {
  const lines: SourceLine[] = [], motions: MotionBlock[] = [];
  let open: MotionBlock | null = null;
  for (const line of all) {
    if (open && line.indent > open.head.indent) { open.body.push(line); continue; }
    open = null;
    if (isHead(line.tokens)) motions.push(open = { head: line, body: [] });
    else lines.push(line);
  }
  return { lines, motions };
}

const baseOf = (name: string) => name.replace(/'+$/, '');
const orderOf = (name: string) => name.length - baseOf(name).length;
const isEntry = ([head, equals]: readonly Token[]) => head?.kind === 'name' && isSymbol(equals, '=');

/** The quantities a motion defines, before any expression is read. */
export function outline({ body }: MotionBlock): Quantity[] {
  const found = new Map<string, Quantity>();
  for (const { number, tokens } of body) {
    if (!isEntry(tokens)) continue;
    const name = baseOf(tokens[0].text), known = found.get(name);
    if (known) known.orders.push(orderOf(tokens[0].text));
    else found.set(name, { name, line: number, orders: [orderOf(tokens[0].text)] });
  }
  return [...found.values()];
}

export function parseMotion(block: MotionBlock, context: DocumentContext, statements: readonly Statement[], report: Report): Statement[] {
  let failed = false;
  const fail: Report = (line, message) => { failed = true; report(line, message); };
  const read = <T>(line: number, action: () => T): T | undefined => attempt(line, fail, action)[0];

  const { head, body } = block;
  const time = read(head.number, () => readTime(head, context, statements));
  const quantities = outline(block);
  if (!quantities.length) fail(head.number, `This motion has no quantities. Write ${usage}`);
  for (const { name, line } of quantities) read(line, () => requireQuantity(name, line, context));

  const entries = new Map<string, Entry[]>(quantities.map(({ name }) => [name, []]));
  const attributes = new Map<string, Attributes>();
  const others: SourceLine[] = [];
  for (const line of body) {
    if (!isEntry(line.tokens)) { others.push(line); continue; }
    read(line.number, () => {
      const [{ text }] = line.tokens, name = baseOf(text), order = orderOf(text), split = splitAttributes(line.tokens);
      const own = entries.get(name) ?? [];
      if (own.some(entry => entry.order === order)) throw new PlotSyntaxError(`"${text}" is given twice in this motion`);
      own.push({ line: line.number, order, value: split.body.slice(2) });
      attributes.set(name, { ...attributes.get(name), ...split.attributes });
    });
  }
  if (!time || failed) return [];

  /* Inside the motion a quantity is a plain name: q and, when the rule is q'', also q'. */
  const top = new Map(quantities.map(({ name, orders }) => [name, Math.max(...orders)]));
  const free = quantities.flatMap(({ name }) => Array.from({ length: top.get(name) ?? 0 }, (_, order) => name + "'".repeat(order)));
  const rates = quantities.map(({ name }) => name + "'".repeat(top.get(name) ?? 0));
  const inner = withoutFunctions(withNames(context, [time.variable, ...free]), rates);
  const expression = (tokens: readonly Token[]) => {
    const reader = readerFor(tokens, inner, free, time.variable), expr = reader.expression();
    reader.stream.end();
    return checked(expr, inner, rates);
  };

  const states = quantities.flatMap(({ name, line }): MotionState[] => {
    const own = entries.get(name) ?? [], last = top.get(name) ?? 0;
    const at = (order: number) => own.find(entry => entry.order === order);
    const rule = at(last);
    if (last === 0 || !rule) { fail(line, `"${name}" has no rule. Add ${name}' = … (how fast it changes) or ${name}'' = … (how fast ${name}' changes)`); return []; }
    const start = Array.from({ length: last }, (_, order): Expr | undefined => {
      const entry = at(order), quantity = name + "'".repeat(order);
      if (!entry) { fail(rule.line, `Give ${quantity} at the start, e.g. ${quantity} = 0`); return undefined; }
      return read(entry.line, () => {
        const reader = new LineReader(entry.value, context), expr = reader.expression();
        reader.stream.end();
        requireNames([expr], [], context);
        return expr;
      });
    });
    const value = read(rule.line, () => expression(rule.value));
    return value && start.every(expr => expr !== undefined) ? [{ line, name, start: start as Expr[], rule: value, attributes: attributes.get(name) ?? {} }] : [];
  });

  const events: MotionEvent[] = [], keeps: MotionKeep[] = [];
  for (const { number, tokens } of others) {
    read(number, () => {
      if (tokens[0].text === 'when') events.push(readEvent(number, tokens.slice(1), expression, inner, free, quantities, time.variable));
      else if (tokens[0].text === 'keep') keeps.push({ line: number, value: expression(tokens.slice(1)) });
      else throw new PlotSyntaxError(`Inside a motion write q = …, q' = …, q'' = …, when … then … or keep …, not "${tokens[0].text}"`);
    });
  }
  if (failed) return [];
  const source = [head.text, ...body.map(line => '  ' + line.text)].join('\n');
  return [{ line: head.number, source, attributes: {}, type: 'motion', variable: time.variable, range: time.range, states, events, keeps }];
}

/** Everything a motion reads from outside itself. */
export function motionReferences(motion: Motion): string[] {
  const bound = new Set([motion.variable, ...motion.states.flatMap(({ name, start }) => start.map((_, order) => name + "'".repeat(order)))]);
  const inside = [...motion.states.map(state => state.rule), ...motion.keeps.map(keep => keep.value),
    ...motion.events.flatMap(event => [event.left, event.right, ...event.changes.map(change => change.value)])];
  const outside = [...motion.states.flatMap(state => state.start), motion.range.min, motion.range.max];
  const read = (exprs: readonly Expr[], skip: ReadonlySet<string>) => exprs.flatMap(expr => {
    const { names, calls } = references(expr);
    return [...[...names].filter(name => !skip.has(name)), ...calls];
  });
  return [...new Set([...read(inside, bound), ...read(outside, new Set())])];
}

function requireQuantity(name: string, line: number, context: DocumentContext): void {
  if (isReserved(name)) throw new PlotSyntaxError(`"${name}" is an axis of the plots; give this quantity another name, e.g. p${name[0]}`);
  requireOwnDefinition(name, line, context);
}

function readTime(head: SourceLine, context: NameContext, statements: readonly Statement[]): { variable: string; range: Range } {
  const reader = new LineReader(head.tokens.slice(1), context);
  if (reader.stream.done) throw new PlotSyntaxError(`Name the clock of this motion: ${usage}`);
  const variable = reader.name();
  if (isReserved(variable) || context.functions.has(variable)) throw new PlotSyntaxError(`"${variable}" cannot be the clock of a motion; use t`);
  const own = reader.stream.accept('in') ? reader.range() : undefined;
  reader.stream.end();
  const slider = statements.find(statement => statement.type === 'parameter' && statement.name === variable);
  const range = own ?? (slider?.type === 'parameter' ? slider.range : undefined);
  if (!range) throw new PlotSyntaxError(`How long does it run? Give ${variable} a slider (${variable} = 0 in [0, 10] { play }) or write motion ${variable} in [0, 10]`);
  return { variable, range };
}

function withoutFunctions<T extends NameContext>(context: T, names: readonly string[]): T {
  return { ...context, functions: new Map([...context.functions].filter(([name]) => !names.includes(name))) };
}

/** `q(t)` inside the motion means q itself; left alone it would read as q times t. */
function readerFor(tokens: readonly Token[], context: NameContext, free: readonly string[], variable: string): LineReader {
  const kept: Token[] = [];
  for (let index = 0; index < tokens.length; index++) {
    kept.push(tokens[index]);
    const called = tokens[index].kind === 'name' && free.includes(tokens[index].text) && isSymbol(tokens[index + 1], '(');
    if (called && tokens[index + 2]?.text === variable && isSymbol(tokens[index + 3], ')')) index += 3;
  }
  return new LineReader(kept, context);
}

function checked(expr: Expr, context: NameContext, rates: readonly string[]): Expr {
  const rate = [...references(expr).names].find(name => rates.includes(name));
  if (rate) throw new PlotSyntaxError(`${rate} is what the rule gives, so it cannot be used inside the motion; write out what it equals`);
  requireNames([expr], [], context);
  return expr;
}

function splitAtCommas(tokens: readonly Token[]): Token[][] {
  const parts: Token[][] = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (isSymbol(token, '(') || isSymbol(token, '[')) depth += 1;
    if (isSymbol(token, ')') || isSymbol(token, ']')) depth -= 1;
    if (depth === 0 && isSymbol(token, ',')) parts.push([]);
    else parts[parts.length - 1].push(token);
  }
  return parts;
}

function readEvent(line: number, tokens: readonly Token[], expression: (tokens: readonly Token[]) => Expr, context: NameContext, free: readonly string[],
  quantities: readonly Quantity[], variable: string): MotionEvent {
  const example = "when q < 0 then q' = -0.8 q'";
  const then = tokens.findIndex(token => token.kind === 'name' && token.text === 'then');
  if (then < 1) throw new PlotSyntaxError(`Say what happens then, e.g. ${example}, or … then stop`);
  const reader = readerFor(tokens.slice(0, then), context, free, variable);
  const left = reader.expression(), comparison = reader.comparison(), right = reader.expression();
  reader.stream.end();
  if (comparison === '=') throw new PlotSyntaxError(`when needs < or >, the side on which something happens, e.g. ${example}`);
  requireNames([left, right], [], context);
  const changes: MotionEvent['changes'] = [], rest: string[] = [];
  for (const part of splitAtCommas(tokens.slice(then + 1))) {
    const [first, second] = part;
    if (first?.text === 'stop' && !isSymbol(second, '=')) {
      if (part.length > 2) throw new PlotSyntaxError('Write then stop, or then stop q');
      if (second && !quantities.some(({ name }) => name === second.text)) throw new PlotSyntaxError(`"${second.text}" is not a quantity of this motion`);
      rest.push(...(second ? [second.text] : quantities.map(({ name }) => name)));
    } else {
      if (!isEntry(part)) throw new PlotSyntaxError(`After then write new values or stop, e.g. ${example}`);
      if (!free.includes(first.text)) throw new PlotSyntaxError(`"${first.text}" cannot be set here; this motion can set ${free.join(', ')}`);
      changes.push({ name: first.text, value: expression(part.slice(2)) });
    }
  }
  return { line, left, right, comparison, changes, rest };
}
