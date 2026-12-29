import { Vector3 } from 'three';
import { onScreen, type Frame } from './frame';

export type Placement = 'beside' | 'center';

export interface ScreenSample { x: number; y: number; dx: number; dy: number; }

const places: Record<Placement, { dx: number; dy: number; alignX: number; alignY: number }[]> = {
  beside: [
    { dx: 9, dy: -6, alignX: 0, alignY: 1 }, { dx: 9, dy: 6, alignX: 0, alignY: 0 },
    { dx: -9, dy: -6, alignX: 1, alignY: 1 }, { dx: -9, dy: 6, alignX: 1, alignY: 0 },
    { dx: 0, dy: -13, alignX: 0.5, alignY: 1 }, { dx: 0, dy: 13, alignX: 0.5, alignY: 0 },
    { dx: 15, dy: 0, alignX: 0, alignY: 0.5 }, { dx: -15, dy: 0, alignX: 1, alignY: 0.5 },
  ],
  center: [{ dx: 0, dy: 0, alignX: 0.5, alignY: 0.5 }],
};

const fractions = [0.8, 0.6, 0.4, 0.95];
const curveOffset = 10;
const inset = 12;
const scratch = new Vector3();

export function annotate(frame: Frame, point: Vector3, text: string, color: string, placement: Placement): void {
  const screen = frame.toScreen(point, scratch);
  if (!onScreen(screen, frame)) return;
  const { x, y } = screen;
  frame.labels.choose(places[placement].map(({ dx, dy, alignX, alignY }) => ({ text, color, x: x + dx, y: y + dy, alignX, alignY })));
}

/** Names a body from outside: above, beside or below everything it covers on screen. */
export function annotateBody(frame: Frame, corners: readonly Vector3[], text: string, color: string): void {
  const screens = corners.map(corner => frame.toScreen(corner)), gap = 5;
  if (!screens.some(screen => onScreen(screen, frame))) return;
  const xs = screens.map(({ x }) => x), ys = screens.map(({ y }) => y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys), x = (left + right) / 2, y = (top + bottom) / 2;
  frame.labels.choose([
    { text, color, x, y: top - gap, alignX: 0.5, alignY: 1 }, { text, color, x: right + gap, y, alignX: 0, alignY: 0.5 },
    { text, color, x: left - gap, y, alignX: 1, alignY: 0.5 }, { text, color, x, y: bottom + gap, alignX: 0.5, alignY: 0 },
    { text, color, x, y, alignX: 0.5, alignY: 0.5 },
  ]);
}

/** Keeps labels off a line that was drawn through these screen samples. */
export function blockAlong(frame: Frame, samples: readonly ScreenSample[]): void {
  for (const { x, y, dx, dy } of samples) {
    const pieces = Math.min(60, Math.ceil(Math.hypot(dx, dy) / 7)) || 1;
    frame.labels.block(Array.from({ length: pieces }, (_, k) => ({ x: x + dx * k / pieces, y: y + dy * k / pieces })));
  }
}

export function segmentSamples(frame: Frame, positions: Float32Array, origin: Vector3): ScreenSample[] {
  const samples: ScreenSample[] = [];
  const start = new Vector3(), end = new Vector3();
  for (let i = 0; i < positions.length; i += 6) {
    frame.toScreen(start.fromArray(positions, i).add(origin), start);
    if (!onScreen(start, frame, -inset)) continue;
    frame.toScreen(end.fromArray(positions, i + 3).add(origin), end);
    samples.push({ x: start.x, y: start.y, dx: end.x - start.x, dy: end.y - start.y });
  }
  return samples;
}

export function labelAlong(frame: Frame, samples: ScreenSample[], text: string, color: string): void {
  if (!samples.length) return;
  const along = [0];
  for (let i = 1; i < samples.length; i++) {
    along.push(along[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
  }
  const total = along[along.length - 1];
  const at = fractions.map(fraction => samples[Math.max(0, along.findIndex(distance => distance >= fraction * total))]);
  const side = (sign: 1 | -1) => at.map(({ x, y, dx, dy }) => Math.abs(dx) >= Math.abs(dy)
    ? { text, color, x, y: y - sign * curveOffset, alignX: 0.5, alignY: sign > 0 ? 1 : 0 }
    : { text, color, x: x + sign * curveOffset, y, alignX: sign > 0 ? 0 : 1, alignY: 0.5 });
  frame.labels.choose([...side(1), ...side(-1)]);
}
