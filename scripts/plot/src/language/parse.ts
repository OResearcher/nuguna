import { isSolid, motionNames, parametricVariables, solidKeywords, type Comparison, type Expr, type PlotDocument, type PlotError, type Point,
  type Range, type Statement, type StatementBody } from './types';
import { PlotSyntaxError, isSymbol, tokenize, type Token } from './tokenize';
import { createContext, isBuiltinFunction, isConstant, isBindOp, isReserved, keywords, references, withNames, type NameContext } from './expression';
import { splitAttributes } from './attributes';
import { groupMotions, motionReferences, outline, parseMotion } from './motion';
import { LineReader, attempt, requireNames, requireOwnDefinition, type DocumentContext, type Report, type SourceLine } from './reader';

interface Signature { name: string; params: string[]; length: number; }

export type Definition = Extract<Statement, { type: 'parameter' | 'function' | 'motion' }>;

const geometryKeywords = ['point', 'segment', 'vector', 'circle', 'arc', 'polygon', 'label', 'view', 'points', 'area', 'bars', 'stems'] as const;
type GeometryKeyword = typeof geometryKeywords[number];
const axes = ['x', 'y', 'z'] as const;
type Axis = typeof axes[number];

export function parsePlot(source: string): PlotDocument {
  const errors: PlotError[] = [];
  const report: Report = (line, message) => errors.push({ line, message });
  const { lines, motions } = groupMotions(readLines(source, report));
  const context = collectDefinitions(lines, motions);
  const plain = lines.flatMap(line => attempt(line.number, report, () => parseStatement(line, context)));
  const moving = motions.flatMap(block => parseMotion(block, context, plain, report));
  const parsed = [...plain, ...moving].sort((a, b) => a.line - b.line);
  const acyclic = withoutCycles(parsed, report);
  const dimension = acyclic.some(isThreeDimensional) ? 3 : 2;
  const statements = withDimension(acyclic, dimension, report);
  errors.sort((a, b) => a.line - b.line);
  return { dimension, statements, errors };
}

export function defaultDomain(variable: string): Range | undefined {
  if (variable === 'u' || variable === 'v') return numericRange(-2, 2);
  if (axes.some(axis => axis === variable)) return undefined;
  return numericRange(0, 2 * Math.PI);
}

function numericRange(min: number, max: number): Range {
  return { min: { kind: 'number', value: min }, max: { kind: 'number', value: max } };
}

export function definitionOrder(statements: readonly Statement[]): { ordered: Definition[]; cyclic: Definition[] } {
  const definitions = new Map(statements.filter(isDefinition).flatMap(definition => definedNames(definition).map(name => [name, definition] as const)));
  const finished = new Set<Definition>();
  const stack: Definition[] = [];
  const ordered: Definition[] = [];
  const cyclic = new Set<Definition>();
  const visit = (definition: Definition): void => {
    if (finished.has(definition)) return;
    if (stack.includes(definition)) {
      stack.slice(stack.indexOf(definition)).forEach(member => cyclic.add(member));
      return;
    }
    stack.push(definition);
    for (const dependency of dependenciesOf(definition)) {
      const target = definitions.get(dependency);
      if (target) visit(target);
    }
    stack.pop();
    finished.add(definition);
    if (!cyclic.has(definition)) ordered.push(definition);
  };
  definitions.forEach(visit);
  return { ordered, cyclic: [...cyclic] };
}

function isDefinition(statement: Statement): statement is Definition {
  return statement.type === 'parameter' || statement.type === 'function' || statement.type === 'motion';
}

export function definedNames(definition: Definition): string[] {
  return definition.type === 'motion' ? motionNames(definition) : [definition.name];
}

function dependenciesOf(definition: Definition): string[] {
  if (definition.type === 'motion') return motionReferences(definition);
  if (definition.type === 'parameter') {
    const { names, calls } = references(definition.value);
    return [...names, ...calls];
  }
  const { names, calls } = references(definition.body);
  return [...[...names].filter(name => !definition.params.includes(name)), ...calls];
}

function readLines(source: string, report: Report): SourceLine[] {
  return source.split(/\r?\n/)
    .flatMap((text, index) => attempt(index + 1, report, () => ({ number: index + 1, indent: text.length - text.trimStart().length, text: text.trim(), tokens: tokenize(text) })))
    .filter(line => line.tokens.length > 0);
}

function collectDefinitions(lines: readonly SourceLine[], motions: ReturnType<typeof groupMotions>['motions']): DocumentContext {
  const parameters: string[] = [];
  const functions: [string, number][] = [];
  const definedOn = new Map<string, number>();
  for (const { number, tokens } of lines) {
    const signature = functionSignature(tokens);
    const name = signature?.name ?? parameterName(tokens);
    if (name === undefined || definedOn.has(name)) continue;
    definedOn.set(name, number);
    if (signature) functions.push([name, signature.params.length]);
    else parameters.push(name);
  }
  for (const { name, orders, line } of motions.flatMap(outline)) {
    if (!isDefinable(name) || definedOn.has(name)) continue;
    definedOn.set(name, line);
    for (let order = 0; order <= Math.max(1, ...orders); order++) functions.push([name + "'".repeat(order), 1]);
  }
  return { ...createContext(parameters, functions), definedOn };
}

export function isDefinable(name: string): boolean {
  return !name.includes("'") && !isReserved(name) && !isConstant(name) && !isBuiltinFunction(name) && !isBindOp(name) && !keywords.includes(name);
}

function parameterName([head, equals]: readonly Token[]): string | undefined {
  return head?.kind === 'name' && isSymbol(equals, '=') && isDefinable(head.text) ? head.text : undefined;
}

function functionSignature(tokens: readonly Token[]): Signature | undefined {
  const [head, open] = tokens;
  if (head?.kind !== 'name' || !isDefinable(head.text) || !isSymbol(open, '(')) return undefined;
  const params: string[] = [];
  let index = 2;
  for (;;) {
    const param = tokens[index];
    const separator = tokens[index + 1];
    if (param?.kind !== 'name') return undefined;
    params.push(param.text);
    index += 2;
    if (isSymbol(separator, ')')) break;
    if (!isSymbol(separator, ',')) return undefined;
  }
  return isSymbol(tokens[index], '=') ? { name: head.text, params, length: index + 1 } : undefined;
}

function parseStatement(line: SourceLine, context: DocumentContext): Statement {
  const { body, attributes } = splitAttributes(line.tokens);
  const statement: Statement = { line: line.number, source: line.text, attributes, ...parseBody(body, context, line.number) };
  if (attributes.opacity !== undefined && !isSolid(statement)) throw new PlotSyntaxError(`opacity belongs to solids: ${solidKeywords.join(', ')}`);
  return statement;
}

function parseBody(tokens: Token[], context: DocumentContext, line: number): StatementBody {
  const [head] = tokens;
  if (!head) throw new PlotSyntaxError('Expected a statement before "{"');
  if (head.kind === 'name' && head.text.includes("'") && isSymbol(tokens[1], '=')) {
    throw new PlotSyntaxError(`"${head.text}" is a rate; it belongs under a motion line (motion t, then indented lines q = …, q' = …)`);
  }
  const geometry = geometryKeywords.find(keyword => head.kind === 'name' && head.text === keyword);
  if (geometry) return parseGeometry(geometry, new LineReader(tokens.slice(1), context));
  const signature = functionSignature(tokens);
  if (signature) return parseFunction(signature, tokens.slice(signature.length), context, line);
  const solid = solidKeywords.find(keyword => head.kind === 'name' && head.text === keyword);
  if (solid && isSymbol(tokens[1], '(')) return parseSolid(solid, tokens.slice(1), context);
  const reader = new LineReader(tokens, context);
  return isTuple(tokens) ? parseTuple(reader) : parseEquation(reader, context, line);
}

function parseEquation(reader: LineReader, context: DocumentContext, line: number): StatementBody {
  const left = reader.expression();
  const comparison = reader.comparison();
  const right = reader.expression();
  const name = left.kind === 'name' && comparison === '=' ? left.name : undefined;
  const axis = axes.find(candidate => candidate === name);
  if (name === undefined || (axis && references(right).names.has(axis))) return implicit(reader, left, right, comparison);
  if (axis) return explicit(reader, axis, right);
  if (name === 'r') return polar(reader, right);
  if (isReserved(name)) throw new PlotSyntaxError(`"${name}" is a reserved variable and cannot be a parameter`);
  return parameter(reader, name, right, context, line);
}

function explicit(reader: LineReader, axis: Axis, body: Expr): StatementBody {
  const variables = axes.filter(other => other !== axis);
  requireNames([body], variables, reader.context);
  const domains = reader.domains(variables);
  reader.stream.end();
  return { type: 'explicit', axis, body, domains };
}

function polar(reader: LineReader, body: Expr): StatementBody {
  requireNames([body], ['theta'], reader.context);
  const domains = reader.domains(['theta']);
  reader.stream.end();
  return { type: 'polar', body, domains };
}

function parameter(reader: LineReader, name: string, value: Expr, context: DocumentContext, line: number): StatementBody {
  requireOwnDefinition(name, line, context);
  const variable = [...references(value).names].find(isReserved);
  if (variable) throw new PlotSyntaxError(`"${name}" depends on ${variable}; write ${name}(${variable}) = ... to define a function`);
  requireNames([value], [], context);
  const range = reader.stream.accept('in') ? reader.range() : undefined;
  const step = reader.stream.accept('step') ? reader.constant() : undefined;
  reader.stream.end();
  return { type: 'parameter', name, value, ...(range ? { range } : {}), ...(step ? { step } : {}) };
}

function implicit(reader: LineReader, left: Expr, right: Expr, comparison: Comparison): StatementBody {
  requireNames([left, right], axes, reader.context);
  const names = new Set([...references(left).names, ...references(right).names]);
  if (!axes.some(axis => names.has(axis))) throw new PlotSyntaxError('Nothing to plot: the equation does not use x, y or z');
  reader.stream.end();
  return { type: 'implicit', left, right, comparison, dimension: names.has('z') ? 3 : 2 };
}

function parseFunction({ name, params }: Signature, tokens: readonly Token[], context: DocumentContext, line: number): StatementBody {
  requireOwnDefinition(name, line, context);
  const invalid = params.find(param => !isReserved(param) && !isDefinable(param));
  if (invalid) throw new PlotSyntaxError(`"${invalid}" cannot be a function parameter`);
  if (new Set(params).size !== params.length) throw new PlotSyntaxError(`The parameters of ${name} must be different names`);
  const reader = new LineReader(tokens, withNames(context, params));
  const body = reader.expression();
  requireNames([body], params, reader.context);
  const domains = reader.domains(params);
  reader.stream.end();
  return { type: 'function', name, params, body, plotted: params.length === 1 && params[0] === 'x', domains };
}

function isTuple(tokens: readonly Token[]): boolean {
  if (!isSymbol(tokens[0], '(')) return false;
  let depth = 0;
  let hasComma = false;
  for (const [index, token] of tokens.entries()) {
    if (isSymbol(token, '(') || isSymbol(token, '[')) depth += 1;
    if (isSymbol(token, ')') || isSymbol(token, ']')) depth -= 1;
    if (isSymbol(token, ',') && depth === 1) hasComma = true;
    if (depth === 0) {
      const next = tokens[index + 1];
      return hasComma && (next === undefined || (next.kind === 'name' && next.text === 'for'));
    }
  }
  return false;
}

function parseTuple(reader: LineReader): StatementBody {
  const components = reader.tuple();
  const variables = freeVariables(components, reader.context);
  if (variables.length === 0) {
    reader.stream.end();
    return { type: 'point', point: { coords: components } };
  }
  if (variables.length > 2) throw new PlotSyntaxError(`A parametric plot takes one or two variables, not ${variables.join(', ')}`);
  if (variables.length === 2 && components.length === 2) {
    throw new PlotSyntaxError(`A parametric surface in ${variables.join(' and ')} needs three components`);
  }
  const domains = reader.domains(variables);
  reader.stream.end();
  return { type: 'parametric', components, variables, domains };
}

function freeVariables(exprs: readonly Expr[], context: NameContext): string[] {
  const names = new Set(exprs.flatMap(expr => [...references(expr).names]));
  return [...names].filter(name => !context.parameters.has(name) && !isConstant(name)).sort(byVariableOrder);
}

function byVariableOrder(a: string, b: string): number {
  const rank = (name: string) => {
    const index = parametricVariables.findIndex(variable => variable === name);
    return index < 0 ? parametricVariables.length : index;
  };
  return rank(a) - rank(b) || a.localeCompare(b);
}

function parseGeometry(keyword: GeometryKeyword, reader: LineReader): StatementBody {
  const body = readGeometry(keyword, reader);
  reader.stream.end();
  return body;
}

function readGeometry(keyword: GeometryKeyword, reader: LineReader): StatementBody {
  switch (keyword) {
    case 'point': return { type: 'point', point: reader.point() };
    case 'segment': {
      const from = reader.point();
      reader.stream.expect('to');
      const to = reader.point();
      requireMatchingDimensions([from, to]);
      return { type: 'segment', from, to };
    }
    case 'vector': {
      const first = reader.point();
      if (!reader.stream.accept('to')) return { type: 'vector', from: origin(first), to: first };
      const to = reader.point();
      requireMatchingDimensions([first, to]);
      return { type: 'vector', from: first, to };
    }
    case 'circle': {
      const center = reader.point();
      reader.stream.expect('radius');
      return { type: 'circle', center, radius: reader.constant() };
    }
    case 'arc': {
      const center = reader.point();
      reader.stream.expect('radius');
      const radius = reader.constant();
      reader.stream.expect('from');
      const from = reader.constant();
      reader.stream.expect('to');
      return { type: 'arc', center, radius, from, to: reader.constant() };
    }
    case 'polygon': {
      const points = [reader.point()];
      while (!reader.stream.done) points.push(reader.point());
      if (points.length < 3) throw new PlotSyntaxError('A polygon needs at least 3 points');
      requireMatchingDimensions(points);
      return { type: 'polygon', points };
    }
    case 'label': {
      const text = reader.text();
      reader.stream.expect('at');
      return { type: 'label', text, at: reader.point() };
    }
    case 'points': {
      const points = [reader.point()];
      while (!reader.stream.done) points.push(reader.point());
      requireMatchingDimensions(points);
      return { type: 'points', points };
    }
    case 'area': {
      const body = overX(reader), base = reader.stream.accept('to') ? overX(reader) : undefined;
      return { type: 'area', body, ...(base ? { base } : {}), domain: domainOfX(reader, 'area f(x) for x in [0, 2]') };
    }
    case 'bars': case 'stems': {
      const body = overX(reader), domain = domainOfX(reader, `${keyword} f(x) for x in [0, 4] step 1`);
      const step: Expr = reader.stream.accept('step') ? reader.constant() : { kind: 'number', value: 1 };
      return { type: 'bars', body, domain, step, stems: keyword === 'stems' };
    }
    case 'view': return viewOf(reader);
  }
}

const solidUsage: Record<typeof solidKeywords[number], string> = {
  sphere: 'sphere (0, 0, 1) radius 0.3',
  box: 'box (0, 0, 1) size (2, 1, 0.5) rotate pi/6 about (0, 1, 0)',
  cylinder: 'cylinder (0, 0, 0) to (0, 0, 2) radius 0.3',
  cone: 'cone (0, 0, 0) to (0, 0, 2) radius 0.3',
  prism: 'prism (0, 0, 0) (3, 0, 0) (3, 0, 2) by (0, 1, 0)',
};

function parseSolid(keyword: typeof solidKeywords[number], tokens: readonly Token[], context: NameContext): StatementBody {
  const reader = new LineReader(tokens, { ...context, words: ['size', 'rotate', 'about', 'by'] });
  const usage = `, e.g. ${solidUsage[keyword]}`;
  const place = (): Point => {
    const point = reader.point();
    if (point.coords.length !== 3) throw new PlotSyntaxError(`A ${keyword} stands in space and needs 3 coordinates${usage}`);
    return point;
  };
  const expect = (word: string) => { if (!reader.stream.accept(word)) throw new PlotSyntaxError(`A ${keyword} needs "${word}"${usage}`); };
  const read = (): StatementBody => {
    const first = place();
    switch (keyword) {
      case 'sphere': expect('radius'); return { type: 'sphere', center: first, radius: reader.constant() };
      case 'box': {
        expect('size');
        const size = place();
        if (!reader.stream.accept('rotate')) return { type: 'box', center: first, size };
        const angle = reader.constant();
        expect('about');
        return { type: 'box', center: first, size, turn: { angle, axis: place() } };
      }
      case 'cylinder': case 'cone': {
        expect('to');
        const to = place();
        expect('radius');
        return { type: keyword, from: first, to, radius: reader.constant() };
      }
      case 'prism': {
        const points = [first];
        while (isSymbol(reader.stream.peek(), '(')) points.push(place());
        if (points.length < 3) throw new PlotSyntaxError(`A prism needs at least 3 points${usage}`);
        expect('by');
        return { type: 'prism', points, by: place() };
      }
    }
  };
  const body = read();
  reader.stream.end();
  return body;
}

function overX(reader: LineReader): Expr {
  const expr = reader.expression();
  requireNames([expr], ['x'], reader.context);
  return expr;
}

function domainOfX(reader: LineReader, usage: string): Range {
  const { x } = reader.domains(['x']);
  if (!x) {
    if (!reader.stream.done) reader.stream.end();  // names the piece that was not understood
    throw new PlotSyntaxError(`Give the range of x, e.g. ${usage}`);
  }
  return x;
}

function requireMatchingDimensions(points: readonly Point[]): void {
  if (new Set(points.map(point => point.coords.length)).size > 1) {
    throw new PlotSyntaxError('Points in one statement must all have 2 or all have 3 coordinates');
  }
}

function origin(point: Point): Point {
  return { coords: point.coords.map((): Expr => ({ kind: 'number', value: 0 })) };
}

function viewOf(reader: LineReader): Extract<StatementBody, { type: 'view' }> {
  const ranges: Partial<Record<Axis, Range>> = {};
  const view: Extract<StatementBody, { type: 'view' }> = { type: 'view', ranges, names: {} };
  do {
    const name = reader.name();
    if (name === 'equal' || name === 'free') { view.fit = name; continue; }
    if (name === 'turn' || name === 'tilt') { view[name] = reader.constant(); continue; }
    const axis = axes.find(candidate => candidate === name);
    if (!axis) throw new PlotSyntaxError(`view takes x, y or z ranges, equal, free, turn or tilt, not "${name}"`);
    if (ranges[axis]) throw new PlotSyntaxError(`view sets ${axis} twice`);
    if (reader.stream.peek()?.kind !== 'string') ranges[axis] = reader.range();
    if (reader.stream.peek()?.kind === 'string') view.names[axis] = reader.text();
    reader.stream.accept(',');
  } while (!reader.stream.done);
  return view;
}

function withoutCycles(statements: readonly Statement[], report: Report): Statement[] {
  const cyclic = new Set<Statement>(definitionOrder(statements).cyclic);
  for (const statement of cyclic) {
    if (isDefinition(statement)) report(statement.line, `"${definedNames(statement)[0]}" is defined in terms of itself`);
  }
  return statements.filter(statement => !cyclic.has(statement));
}

function isThreeDimensional(statement: Statement): boolean {
  switch (statement.type) {
    case 'explicit': return statement.axis === 'z' || references(statement.body).names.has('z');
    case 'implicit': return statement.dimension === 3;
    case 'parametric': return statement.components.length === 3;
    case 'view': return statement.ranges.z !== undefined;
    case 'sphere': case 'box': case 'cylinder': case 'cone': case 'prism': return true;
    default: return pointsOf(statement).some(point => point.coords.length === 3);
  }
}

function pointsOf(statement: Statement): Point[] {
  switch (statement.type) {
    case 'point': return [statement.point];
    case 'segment':
    case 'vector': return [statement.from, statement.to];
    case 'circle':
    case 'arc': return [statement.center];
    case 'points':
    case 'polygon': return statement.points;
    case 'label': return [statement.at];
    default: return [];
  }
}

function withDimension(statements: readonly Statement[], dimension: 2 | 3, report: Report): Statement[] {
  return statements.flatMap((statement): Statement[] => {
    if (dimension === 3 && (statement.type === 'area' || statement.type === 'bars')) {
      report(statement.line, 'area, bars and stems are only available in 2D plots');
      return [];
    }
    if (statement.type !== 'implicit') return [statement];
    if (dimension === 3 && statement.comparison !== '=') {
      report(statement.line, 'Shaded regions are only available in 2D plots');
      return [];
    }
    return [{ ...statement, dimension }];
  });
}
