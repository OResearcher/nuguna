import { scopeOf, toJs } from './compile';
import type { Scope } from './compile/types';
import { createContext, parseExpression, references, type NameContext } from './language/expression';
import { builtinConstants, motionNames, type PlotDocument } from './language/types';
import { PlotSyntaxError } from './language/tokenize';

/** Expressions outside a plot (live text, conditions) read the same names and functions as the plots. */
export function contextOf(document: PlotDocument): NameContext {
  const parameters: string[] = [], functions: [string, number][] = [];
  for (const statement of document.statements) {
    if (statement.type === 'parameter') parameters.push(statement.name);
    if (statement.type === 'function') functions.push([statement.name, statement.params.length]);
    if (statement.type === 'motion') motionNames(statement).forEach(name => functions.push([name, 1]));
  }
  return createContext(parameters, functions);
}

export type LiveValue = (values?: Record<string, number>) => number;

/** Compile `source` against the definitions of `document`. Throws an Error whose message says what is wrong. */
export function liveValue(source: string, document: PlotDocument): LiveValue {
  const context = contextOf(document);
  const expr = parseExpression(source, context);
  for (const name of references(expr).names) {
    if (!context.parameters.has(name) && !Object.hasOwn(builtinConstants, name)) throw new PlotSyntaxError(`Unknown name "${name}"`);
  }
  return (values = {}) => {
    let scope: Scope;
    try { scope = scopeOf(document, values); } catch { return NaN; }
    return toJs(expr, [], scope).evaluate();
  };
}

/** Three significant digits, or exactly `decimals` digits after the point. */
export function formatValue(value: number, decimals?: number): string {
  if (Number.isNaN(value)) return '?';
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '−∞';
  const size = Math.abs(value);
  let text: string;
  if (decimals !== undefined) text = size.toFixed(decimals);
  else if (size !== 0 && (size < 1e-4 || size >= 1e7)) {
    const [mantissa, exponent] = size.toExponential(2).split('e');
    text = `${mantissa.replace(/\.?0+$/, '')}×10^${Number(exponent)}`;
  } else {
    text = size.toFixed(size === 0 ? 0 : Math.min(6, Math.max(0, 2 - Math.floor(Math.log10(size)))));
    if (text.includes('.')) text = text.replace(/\.?0+$/, '');
  }
  return value < 0 && Number(text.replace(/×.*/, '')) !== 0 ? `−${text}` : text;
}

const hole = /\{\{([^{}]+)\}\}/g;

/** "at {{a}} it is {{f(1):2}}" → a function of the current values. Plain text costs nothing. */
export function liveText(text: string, document: PlotDocument): ((values?: Record<string, number>) => string) {
  if (!text.includes('{{')) return () => text;
  const parts: (string | ((values?: Record<string, number>) => string))[] = [];
  let end = 0;
  for (const match of text.matchAll(hole)) {
    const [, source, digits] = /^(.*?)(?::\s*(\d))?\s*$/.exec(match[1]) ?? [match[1], match[1]];
    const value = liveValue(source, document);
    parts.push(text.slice(end, match.index), values => formatValue(value(values), digits === undefined ? undefined : Number(digits)));
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return values => parts.map(part => typeof part === 'string' ? part : part(values)).join('');
}
