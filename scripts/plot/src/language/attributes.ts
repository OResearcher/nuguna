import { namedColors, type Attributes, type Color } from './types';
import { PlotSyntaxError, TokenStream, isSymbol, type Token } from './tokenize';

export function splitAttributes(tokens: readonly Token[]): { body: Token[]; attributes: Attributes } {
  const open = tokens.findIndex(token => isSymbol(token, '{'));
  if (open < 0) return { body: [...tokens], attributes: {} };
  const close = tokens.findIndex(token => isSymbol(token, '}'));
  if (close < 0) throw new PlotSyntaxError('Missing "}" after the attributes');
  if (close !== tokens.length - 1) throw new PlotSyntaxError('Attributes in { } must end the line');
  return { body: tokens.slice(0, open), attributes: parseAttributes(new TokenStream(tokens.slice(open + 1, close))) };
}

function parseAttributes(stream: TokenStream): Attributes {
  const attributes: Attributes = {};
  while (!stream.done) {
    const token = stream.next();
    const name = token.kind === 'name' ? token.text : '';
    if (name === 'label') attributes.label = readAttributeText(stream);
    else if (name === 'color') attributes.color = readColor(stream);
    else if (name === 'dashed') attributes.dashed = true;
    else if (name === 'hidden') attributes.hidden = true;
    else if (name === 'play') attributes.play = true;
    else if (name === 'opacity') attributes.opacity = readOpacity(stream);
    else throw new PlotSyntaxError(`Unknown attribute "${token.text}"; use label, color, dashed, hidden, opacity or play`);
    if (!stream.done) stream.expect(',');
  }
  return attributes;
}

function readAttributeText(stream: TokenStream): string {
  stream.expect(':');
  const token = stream.next();
  if (token.kind !== 'string') throw new PlotSyntaxError('label takes quoted text, e.g. label: "tangent"');
  return token.text;
}

function readColor(stream: TokenStream): Color {
  stream.expect(':');
  const token = stream.next();
  if (token.kind === 'color') return `#${token.text.slice(1)}`;
  const named = namedColors.find(color => token.kind === 'name' && color === token.text);
  if (!named) throw new PlotSyntaxError(`Unknown color "${token.text}"; use ${namedColors.join(', ')} or #rrggbb`);
  return named;
}

function readOpacity(stream: TokenStream): number {
  stream.expect(':');
  const token = stream.next(), value = token.kind === 'number' ? Number(token.text) : NaN;
  if (!(value > 0 && value <= 1)) throw new PlotSyntaxError('opacity takes a number above 0 and up to 1, e.g. opacity: 0.4');
  return value;
}
