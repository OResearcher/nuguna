export interface PlacedLabel {
  text: string;
  x: number;
  y: number;
  alignX: number;
  alignY: number;
  color: string;
  opacity: number;
}

export interface Rect { left: number; top: number; right: number; bottom: number; }

type LabelInput = Omit<PlacedLabel, 'opacity'> & { opacity?: number };

const lineHeight = 17;
const clearance = 3;

const overlaps = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Draws the TeX between $…$. Set once by the page; without it the dollar signs are simply dropped. */
let renderMath: ((text: string) => string) | null = null;
export function setLabelMath(render: (text: string) => string): void {
  renderMath = render;
}
const hasMath = (text: string) => renderMath !== null && text.includes('$');
const plain = (text: string) => text.includes('$') ? text.replace(/\$/g, '') : text;

export class LabelLayer {
  readonly element = document.createElement('div');
  private readonly spans: HTMLSpanElement[] = [];
  private readonly texts: string[] = [];
  private placed: PlacedLabel[] = [];
  private reserved: Rect[] = [];
  /** Labels that may stand in several places; the best place is chosen once everything is known. */
  private waiting: LabelInput[][] = [];
  private obstacles: { x: number; y: number }[] = [];
  private shown = 0;
  private pixelRatio = 1;
  private measure: CanvasRenderingContext2D | null = null;
  private readonly widths = new Map<string, number>();

  constructor(host: HTMLElement) {
    Object.assign(this.element.style, {
      position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none',
      fontSize: '13.5px', lineHeight: '1.2', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
    });
    host.append(this.element);
  }

  setHalo(background: string): void {
    this.element.style.textShadow = `0 0 3px ${background}, 0 0 3px ${background}, 0 0 2px ${background}, 0 0 1px ${background}`;
  }

  begin(pixelRatio: number): void {
    this.placed = [];
    this.reserved = [];
    this.waiting = [];
    this.obstacles = [];
    this.pixelRatio = pixelRatio;
  }

  add(label: LabelInput): void {
    this.placed.push({ opacity: 1, ...label });
  }

  /** The first candidate is the most wanted one. */
  choose(candidates: LabelInput[]): void {
    if (candidates.length) this.waiting.push(candidates);
  }

  /** Points of a drawn line that text should not cover. */
  block(points: { x: number; y: number }[]): void {
    for (const point of points) this.obstacles.push(point);
  }

  private settle(width: number, height: number): void {
    for (const candidates of this.waiting) {
      const cost = (label: LabelInput, order: number) => {
        const rect = this.bounds(label);
        const outside = Math.max(0, -rect.left, -rect.top, rect.right - width, rect.bottom - height);
        const hits = [...this.reserved, ...this.placed.map(placed => this.bounds(placed))].filter(other => overlaps(rect, other)).length;
        const covered = this.obstacles.reduce((n, { x, y }) => n + (x > rect.left && x < rect.right && y > rect.top && y < rect.bottom ? 1 : 0), 0);
        return outside * 50 + hits * 150 + Math.min(covered, 30) * 4 + order;
      };
      const costs = candidates.map(cost);
      this.add(candidates[costs.indexOf(Math.min(...costs))]);
    }
    this.waiting = [];
  }

  reserve(rect: Rect): void {
    this.reserved.push(rect);
  }

  commit(width: number, height: number): void {
    this.settle(width, height);
    const round = (value: number) => Math.round(value * this.pixelRatio) / this.pixelRatio;
    this.placed.forEach((label, index) => {
      this.pullIn(label, width, height);
      const span = this.spans[index] ?? this.createSpan();
      if (this.texts[index] !== label.text) {
        this.texts[index] = label.text;
        if (hasMath(label.text)) span.innerHTML = renderMath!(label.text);
        else span.textContent = plain(label.text);
      }
      span.style.transform = `translate(${round(label.x)}px, ${round(label.y)}px) translate(${-label.alignX * 100}%, ${-label.alignY * 100}%)`;
      span.style.color = label.color;
      span.style.opacity = String(label.opacity);
      if (index >= this.shown) span.style.display = '';
    });
    for (let index = this.placed.length; index < this.shown; index++) this.spans[index].style.display = 'none';
    this.shown = this.placed.length;
  }

  draw(context: CanvasRenderingContext2D, pixelRatio: number, background: string): void {
    const style = getComputedStyle(this.element);
    context.save();
    context.scale(pixelRatio, pixelRatio);
    context.font = `${style.fontSize} ${style.fontFamily}`;
    context.lineJoin = 'round';
    context.lineWidth = 3;
    context.strokeStyle = background;
    for (const label of this.placed) {
      context.globalAlpha = label.opacity;
      context.textAlign = label.alignX < 0.25 ? 'left' : label.alignX > 0.75 ? 'right' : 'center';
      context.textBaseline = label.alignY < 0.25 ? 'top' : label.alignY > 0.75 ? 'bottom' : 'middle';
      context.fillStyle = label.color;
      context.strokeText(plain(label.text), label.x, label.y);
      context.fillText(plain(label.text), label.x, label.y);
    }
    context.restore();
  }

  dispose(): void {
    this.element.remove();
  }

  /** A label that would be cut at the edge of the drawing moves in as far as it needs. */
  private pullIn(label: PlacedLabel, width: number, height: number): void {
    const rect = this.bounds(label);
    if (rect.right - rect.left < width) label.x += Math.max(0, -rect.left) - Math.max(0, rect.right - width);
    if (rect.bottom - rect.top < height) label.y += Math.max(0, -rect.top) - Math.max(0, rect.bottom - height);
  }

  private bounds(label: Pick<PlacedLabel, 'text' | 'x' | 'y' | 'alignX' | 'alignY'>): Rect {
    const width = this.textWidth(label.text);
    const left = label.x - label.alignX * width, top = label.y - label.alignY * lineHeight;
    return { left: left - clearance, top: top - clearance, right: left + width + clearance, bottom: top + lineHeight + clearance };
  }

  private textWidth(text: string): number {
    const known = this.widths.get(text);
    if (known !== undefined) return known;
    if (hasMath(text)) {
      const probe = document.createElement('span');
      Object.assign(probe.style, { position: 'absolute', visibility: 'hidden' });
      probe.innerHTML = renderMath!(text);
      this.element.append(probe);
      const width = probe.offsetWidth;
      probe.remove();
      if (width) this.widths.set(text, width);
      return width;
    }
    this.measure ??= document.createElement('canvas').getContext('2d');
    if (!this.measure) return text.length * 7;
    const style = getComputedStyle(this.element);
    this.measure.font = `${style.fontSize} ${style.fontFamily}`;
    const width = this.measure.measureText(text).width;
    this.widths.set(text, width);
    return width;
  }

  private createSpan(): HTMLSpanElement {
    const span = document.createElement('span');
    Object.assign(span.style, { position: 'absolute', left: '0', top: '0' });
    this.element.append(span);
    this.spans.push(span);
    return span;
  }
}
