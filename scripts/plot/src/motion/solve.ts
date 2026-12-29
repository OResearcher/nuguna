/*
 * Follows quantities whose rates are known: Dormand–Prince 5(4) with its own 4th-order interpolant, and events found on that interpolant.
 * Nothing here knows about the language. A quantity of order 2 takes two places in `y`: its value and its rate.
 */

export interface Quantity { offset: number; order: 1 | 2; }

export interface SystemEvent {
  /** Falls below zero at the moment the event happens. */
  guard(t: number, y: Float64Array): number;
  changes: { offset: number; value(t: number, y: Float64Array): number }[];
  /** Quantities that come to rest. */
  rest: number[];
}

export interface System {
  size: number;
  quantities: Quantity[];
  /** The highest rate of quantity `k`. */
  rule(k: number, t: number, y: Float64Array): number;
  events: SystemEvent[];
}

export type Failure = { kind: 'start' } | { kind: 'infinite' | 'steps' | 'events'; at: number };

const tolerance = 1e-8;
const maximumSteps = 40000;
const maximumEvents = 5000;
const samplesPerStep = 8;
/** Bounces closer together than this part of the whole time are a body that has come to rest. */
const restingGap = 1e-4;
const restingSpeed = 1e-2;

const c = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const a = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const e = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
const d = [-12715105075 / 11282082432, 0, 87487479700 / 32700410799, -10690763975 / 1880347072, 701980252875 / 199316789632, -1453857185 / 822651844, 69997945 / 29380423];

interface Segment { start: number; step: number; terms: Float64Array; resting: readonly boolean[]; }

function interpolate(terms: Float64Array, size: number, part: number, out: Float64Array): void {
  const rest = 1 - part;
  for (let i = 0; i < size; i++) {
    out[i] = terms[i] + part * (terms[size + i] + rest * (terms[2 * size + i] + part * (terms[3 * size + i] + rest * terms[4 * size + i])));
  }
}

export class Solution {
  readonly segments: Segment[] = [];
  /** Moments at which an event changed something. */
  readonly breaks: number[] = [];
  end: number;
  failure: Failure | null = null;
  private last = 0;
  private readonly y: Float64Array;

  constructor(private readonly system: System, readonly from: number, readonly to: number) {
    this.end = from;
    this.y = new Float64Array(system.size);
  }

  /** Value (order 0) or rate of quantity `k`. A little past either end still answers, so that slopes can be measured there. */
  read(k: number, order: number, t: number): number {
    const margin = 0.02 * (this.to - this.from);
    if (!this.segments.length || !(t >= this.from - margin) || t > this.end + (this.failure ? 0 : margin)) return NaN;
    const segment = this.segmentAt(t), { offset, order: highest } = this.system.quantities[k];
    interpolate(segment.terms, this.system.size, (t - segment.start) / segment.step, this.y);
    if (order < highest) return this.y[offset + order];
    return segment.resting[k] ? 0 : this.system.rule(k, t, this.y);
  }

  private segmentAt(t: number): Segment {
    const { segments } = this;
    const holds = (index: number) => segments[index].start <= t && (index + 1 === segments.length || t < segments[index + 1].start);
    if (this.last < segments.length && holds(this.last)) return segments[this.last];
    let low = 0, high = segments.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (segments[middle].start <= t) low = middle; else high = middle - 1;
    }
    this.last = low;
    return segments[low];
  }
}

export function solve(system: System, start: readonly number[], from: number, to: number): Solution {
  const { size, quantities, events } = system;
  const solution = new Solution(system, from, to), span = to - from;
  const fail = (failure: Failure) => { solution.failure = failure; return solution; };
  let y = Float64Array.from(start), t = from;
  let resting: boolean[] = quantities.map(() => false);
  const rates = (at: number, state: Float64Array, out: Float64Array) => {
    quantities.forEach(({ offset, order }, k) => {
      if (resting[k]) { out[offset] = 0; if (order === 2) out[offset + 1] = 0; return; }
      const rule = system.rule(k, at, state);
      if (order === 2) { out[offset] = state[offset + 1]; out[offset + 1] = rule; } else out[offset] = rule;
    });
  };
  const finite = (values: Float64Array) => values.every(Number.isFinite);
  const k = Array.from({ length: 7 }, () => new Float64Array(size));
  const next = new Float64Array(size), stage = new Float64Array(size), probe = new Float64Array(size), slope = new Float64Array(size);
  const peaks = Float64Array.from(y, Math.abs);
  rates(t, y, k[0]);
  if (!(span > 0) || !finite(y) || !finite(k[0])) return fail({ kind: 'start' });

  /* ---- events ---- */
  const armed = events.map(() => true), fired = events.map(() => ({ at: -Infinity, close: 0 }));
  let happened = 0;
  /** The guard a moment from now. Two small steps, so that a speed of zero still shows where it is heading. */
  const soon = (event: SystemEvent): number => {
    const small = 1e-6 * span;
    probe.set(y);
    for (let i = 0; i < 2; i++) {
      rates(t + i * small, probe, slope);
      for (let j = 0; j < size; j++) probe[j] += small * slope[j];
    }
    return event.guard(t + 2 * small, probe);
  };
  const putToRest = (index: number) => {
    const { offset, order } = quantities[index];
    if (order === 2) y[offset + 1] = 0;
    resting = resting.map((value, other) => value || other === index);
  };
  const ownerOf = (place: number) => quantities.findIndex(({ offset, order }) => place >= offset && place < offset + order);
  /** The change did not turn the motion around. A slow or stopped quantity then rests, provided that this holds the guard. */
  const settle = (event: SystemEvent): void => {
    const before = resting, kept = Float64Array.from(y);
    for (const { offset } of event.changes) {
      const index = ownerOf(offset), { order, offset: base } = quantities[index];
      const slow = order === 1 || (offset === base + 1 && Math.abs(y[offset]) <= restingSpeed * peaks[offset]);
      if (slow) putToRest(index);
    }
    if (soon(event) >= event.guard(t, y)) return;
    resting = before;
    y.set(kept);
  };
  const fire = (index: number): boolean => {
    const event = events[index], values = event.changes.map(change => change.value(t, y));
    event.changes.forEach(({ offset }, i) => {
      y[offset] = values[i];
      const owner = ownerOf(offset);
      if (resting[owner]) resting = resting.map((value, other) => value && other !== owner);
    });
    event.rest.forEach(putToRest);
    const memory = fired[index];
    memory.close = t - memory.at < restingGap * span ? memory.close + 1 : 0;
    memory.at = t;
    if (solution.breaks[solution.breaks.length - 1] !== t) solution.breaks.push(t);
    armed[index] = memory.close < 3 && soon(event) > 0;
    if (!armed[index]) settle(event);
    happened += 1;
    return finite(y);
  };
  for (const [index, event] of events.entries()) {
    const guard = event.guard(t, y);
    armed[index] = guard > 0 || (guard === 0 && soon(event) > 0);
    if (guard === 0 && !armed[index] && !fire(index)) return fail({ kind: 'infinite', at: t });
  }
  if (happened) rates(t, y, k[0]);

  /* ---- steps ---- */
  const longest = span / 100, shortest = span * 1e-12;
  let h = longest / 10;
  for (let count = 0; t < to; count++) {
    if (count >= maximumSteps) return fail({ kind: 'steps', at: t });
    h = Math.min(h, longest);
    const final = t + h >= to - shortest;
    if (final) h = to - t;
    for (let s = 1; s < 7; s++) {
      for (let i = 0; i < size; i++) {
        let sum = 0;
        for (let j = 0; j < s; j++) sum += a[s][j] * k[j][i];
        stage[i] = y[i] + h * sum;
      }
      rates(t + c[s] * h, stage, k[s]);
    }
    next.set(stage);  // the last stage is the new point
    let error = 0;
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (let j = 0; j < 7; j++) sum += e[j] * k[j][i];
      const scale = tolerance * Math.max(peaks[i], Math.abs(next[i]), Math.abs(h * k[0][i]));
      const own = Math.abs(h * sum);
      if (own > 0 || Number.isNaN(own)) error = Math.max(error, scale > 0 ? own / scale : Infinity);
      if (Number.isNaN(own)) error = Infinity;
    }
    if (error > 1 && h > shortest) {
      h = Math.max(shortest, h * (Number.isFinite(error) ? Math.max(0.2, 0.9 * error ** -0.2) : 0.1));
      continue;
    }
    if (!finite(next) || !finite(k[6])) return fail({ kind: 'infinite', at: t });

    const terms = new Float64Array(5 * size);
    for (let i = 0; i < size; i++) {
      const difference = next[i] - y[i], bend = h * k[0][i] - difference;
      let sum = 0;
      for (let j = 0; j < 7; j++) sum += d[j] * k[j][i];
      terms[i] = y[i];
      terms[size + i] = difference;
      terms[2 * size + i] = bend;
      terms[3 * size + i] = difference - h * k[6][i] - bend;
      terms[4 * size + i] = h * sum;
    }
    solution.segments.push({ start: t, step: h, terms, resting });

    const hit = firstEvent(events, armed, terms, size, t, h);
    const taken = hit ? hit.part * h : h;
    if (hit) interpolate(terms, size, hit.part, next);
    t = !hit && final ? to : t + taken;
    y = Float64Array.from(next);
    for (let i = 0; i < size; i++) peaks[i] = Math.max(peaks[i], Math.abs(y[i]));
    solution.end = t;
    if (hit) {
      if (happened >= maximumEvents) return fail({ kind: 'events', at: t });
      if (hit.part === 0) solution.segments.pop();
      if (!fire(hit.index)) return fail({ kind: 'infinite', at: t });
      rates(t, y, k[0]);
      if (!finite(k[0])) return fail({ kind: 'infinite', at: t });
    } else {
      k[0].set(k[6]);
    }
    h *= error > 0 ? Math.min(5, Math.max(0.2, 0.9 * error ** -0.2)) : 5;
  }
  if (solution.breaks[solution.breaks.length - 1] === to && solution.segments.length) solution.breaks.pop();
  return solution;
}

/** The earliest armed event inside a step, placed just before its guard turns negative. */
function firstEvent(events: readonly SystemEvent[], armed: boolean[], terms: Float64Array, size: number, t: number, h: number): { index: number; part: number } | null {
  if (!events.length) return null;
  const y = new Float64Array(size);
  const guardAt = (event: SystemEvent, part: number) => { interpolate(terms, size, part, y); return event.guard(t + part * h, y); };
  let found: { index: number; part: number } | null = null;
  events.forEach((event, index) => {
    let before = 0;
    for (let sample = 1; sample <= samplesPerStep; sample++) {
      const part = sample / samplesPerStep;
      if (found && before >= found.part) return;
      const guard = guardAt(event, part);
      if (!armed[index]) { if (guard > 0) armed[index] = true; }
      else if (guard < 0) {
        let low = before, high = part;
        for (let i = 0; i < 50 && high - low > 1e-15; i++) {
          const middle = (low + high) / 2;
          if (guardAt(event, middle) >= 0) low = middle; else high = middle;
        }
        if (!found || low < found.part) found = { index, part: low };
        return;
      }
      before = part;
    }
  });
  return found;
}
