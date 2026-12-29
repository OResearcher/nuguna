/* Measurements of one curve and of two curves for board experiments. Pure: no DOM, no plot engine.
   sample() may ask read(t) between its grid points, so extremes and zeros are finer than the grid.
   Whatever cannot be told reliably (a jump through zero, a motion that never repeats) is left out, not guessed. */
(function (root) {
  "use strict";

  const COUNT = 241, MAX_COUNT = 4001;
  const GOLDEN = (Math.sqrt(5) - 1) / 2;
  const finite = (value) => typeof value === "number" && Number.isFinite(value);
  const nothing = () => ({ points: [], min: null, max: null, period: null, zeros: [] });

  /* Smallest value of f inside [lo, hi]; null counts as the worst value. */
  function lowest(f, lo, hi, rounds) {
    const at = (t) => { const y = f(t); return y === null ? Infinity : y; };
    let a = hi - GOLDEN * (hi - lo), b = lo + GOLDEN * (hi - lo), ya = at(a), yb = at(b);
    for (let i = 0; i < rounds; i++) {
      if (ya <= yb) { hi = b; b = a; yb = ya; a = hi - GOLDEN * (hi - lo); ya = at(a); }
      else { lo = a; a = b; ya = yb; b = lo + GOLDEN * (hi - lo); yb = at(b); }
    }
    return ya <= yb ? { t: a, y: ya } : { t: b, y: yb };
  }

  /* The point where a sign change really passes zero; null at a jump, a pole or a gap. */
  function rootBetween(f, lo, hi, ylo, yhi) {
    const size = Math.max(Math.abs(ylo), Math.abs(yhi));
    for (let i = 0; i < 60; i++) {
      // The straight line between the ends finds smooth zeros in a few steps; every third step halves, so a jump is still pinned down.
      const line = lo + (hi - lo) * ylo / (ylo - yhi), t = i % 3 < 2 && line > lo && line < hi ? line : (lo + hi) / 2;
      if (t <= lo || t >= hi) break;
      const y = f(t);
      if (y === null) return null;
      if (Math.abs(y) <= 1e-14 * size) return t;
      if (y > 0 === ylo > 0) { lo = t; ylo = y; } else { hi = t; yhi = y; }
    }
    if (Math.max(Math.abs(ylo), Math.abs(yhi)) > 1e-3 * size) return null;
    return Math.abs(ylo) <= Math.abs(yhi) ? lo : hi;
  }

  /* Rising order, with one entry for places found twice. */
  function distinct(found, span, at) {
    found.sort((a, b) => at(a) - at(b));
    return found.filter((item, i) => !i || at(item) - at(found[i - 1]) > 1e-7 * span);
  }

  /* sign = 1 looks for the lowest point, -1 for the highest. The first of equal extremes wins. */
  function extreme(f, points, sign) {
    const y = (i) => (points[i] && points[i][1] !== null ? sign * points[i][1] : null);
    let best = null;
    points.forEach(([t], i) => { if (y(i) !== null && (!best || y(i) < best.y)) best = { t, y: y(i) }; });
    if (!best) return null;
    const grid = best.y, brackets = [];
    points.forEach((_, i) => {
      if (y(i) === null) return;
      const sides = [i - 1, i + 1].filter((j) => y(j) !== null);
      if (!sides.length || sides.some((j) => y(j) < y(i))) return;
      const rise = Math.max(...sides.map((j) => y(j) - y(i)));
      // A smooth or pointed tip lies at most about one step beyond the grid. A pole goes on without end.
      if (rise > 0 && y(i) - rise <= grid) brackets.push({ i, rise, reach: y(i) - rise });
    });
    const scale = Math.max(...points.map((p) => (p[1] === null ? 0 : Math.abs(p[1]))));
    const tips = [];
    for (const { i, rise } of brackets.sort((a, b) => a.reach - b.reach).slice(0, 24)) {
      const lo = y(i - 1) === null ? points[i][0] : points[i - 1][0], hi = y(i + 1) === null ? points[i][0] : points[i + 1][0];
      const tip = lowest((t) => { const v = f(t); return v === null ? null : sign * v; }, lo, hi, 28);
      if (tip.y < y(i) && y(i) - tip.y <= 1.5 * rise) tips.push(tip);
    }
    for (const tip of tips) if (tip.y < best.y) best = tip;
    for (const tip of tips) if (tip.t < best.t && tip.y - best.y <= 1e-9 * scale) best = tip;
    return { t: best.t, y: sign * best.y };
  }

  function zerosOf(f, points, span) {
    const y = (i) => (points[i] ? points[i][1] : null), last = points.length - 1, zeros = [];
    if (points.every((p) => p[1] === 0 || p[1] === null)) return zeros;  // zero everywhere: no single place to name
    points.forEach(([t], i) => {
      const here = y(i), before = y(i - 1), after = y(i + 1);
      if (here === null) return;
      if (here === 0) { if (before !== 0) zeros.push(t); return; }  // a stretch of rest counts once, where it begins
      if (after !== null && after !== 0 && here > 0 !== after > 0) {
        const root = rootBetween(f, t, points[i + 1][0], here, after);
        if (root !== null) zeros.push(root);
      }
      // sin(2 pi) is not exactly 0 at the end of the range.
      const inner = i === 0 ? after : i === last ? before : null;
      if (inner !== null && Math.abs(here) <= 1e-9 * Math.abs(inner)) zeros.push(t);
      // Touching zero without passing it.
      if (before === null || after === null || before > 0 !== here > 0 || after > 0 !== here > 0 || !before || !after) return;
      const near = Math.max(Math.abs(before), Math.abs(after)), size = Math.abs(here);
      if (size > Math.abs(before) || size > Math.abs(after) || size === near) return;
      const tip = lowest((s) => { const v = f(s); return v === null ? null : Math.abs(v); }, points[i - 1][0], points[i + 1][0], 40);
      if (tip.y <= 1e-6 * near) zeros.push(tip.t);
    });
    return distinct(zeros, span, (t) => t);
  }

  /* Whether every grid point could be told from its neighbours: no gap, edge or corner, so the grid can stand in for the curve. */
  function isSmooth(points, spread) {
    if (points.some((p) => p[1] === null)) return false;
    for (let i = 3; i + 3 < points.length; i++) {
      const guess = (9 * (points[i - 1][1] + points[i + 1][1]) - points[i - 3][1] - points[i + 3][1]) / 16;
      if (Math.abs(guess - points[i][1]) > 0.02 * spread) return false;
    }
    return true;
  }

  /* The shortest shift that maps the curve onto itself, seen at least twice in the range. */
  function periodOf(f, points, min, span) {
    const n = points.length, h = span / (n - 1), half = Math.floor((n - 1) / 2);
    const values = points.filter((p) => p[1] !== null).map((p) => p[1]);
    if (n < 9 || values.length < 0.7 * n) return null;
    const mean = values.reduce((sum, v) => sum + v / values.length, 0);
    const spread = values.reduce((sum, v) => sum + Math.abs(v - mean) / values.length, 0);
    const size = values.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
    if (!(spread > 1e-9 * size) || !finite(spread)) return null;

    // Between the grid points the curve must look like the grid says, or a fast wave passes for a slow one.
    let off = 0, seen = 0;
    for (let k = 0; k < 40; k++) {
      const i = Math.floor((k + 0.5) * (n - 1) / 40), part = 0.2 + 0.6 * ((k * GOLDEN) % 1);
      const v = points[i][1] === null || points[i + 1][1] === null ? null : f(points[i][0] + part * h);
      if (v !== null) { off += Math.abs(v - points[i][1] - part * (points[i + 1][1] - points[i][1])); seen++; }
    }
    if (!seen || off / seen > 0.25 * spread) return null;

    /* Reading a solved motion is far dearer than arithmetic: a smooth curve is searched on its grid and read only to confirm. */
    const onGrid = isSmooth(points, spread);
    const curve = !onGrid ? f : (t) => {
      const i = Math.min(n - 4, Math.max(0, Math.floor((t - min) / h) - 1)), x = (t - min) / h - i;
      return -points[i][1] * (x - 1) * (x - 2) * (x - 3) / 6 + points[i + 1][1] * x * (x - 2) * (x - 3) / 2
        - points[i + 2][1] * x * (x - 1) * (x - 3) / 2 + points[i + 3][1] * x * (x - 1) * (x - 2) / 6;
    };
    /* Differences between the curve and itself shifted by lag, in units of its spread. */
    const differences = (lag, probes) => {
      const room = span - lag, all = [];
      for (let k = 0; k < probes; k++) {
        const t = min + room * (k + 0.5) / probes, a = curve(t), b = a === null ? null : curve(t + lag);
        if (b !== null) all.push(Math.abs(b - a) / spread);
      }
      return all.length < 0.7 * probes ? [Infinity] : all;
    };
    const average = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
    const mismatch = (lag, probes) => average(differences(lag, probes));
    /* One probe that falls on an edge can hide the true period and let its double through. So look at the parts of what was found:
       all but a few probes must agree, and the few must not be the whole signal (a rare pulse). */
    const shortest = (period) => {
      for (let q = 5; q > 1; q--) {
        const all = differences(period / q, 82).sort((a, b) => a - b);
        if (period / q > 2 * h && average(all) <= 0.2 && average(all.slice(0, Math.ceil(0.9 * all.length))) <= 0.02) return period / q;
      }
      return period;
    };
    const shifted = [Infinity];
    for (let k = 1; k <= half + 1; k++) {
      let sum = 0, pairs = 0;
      for (let i = 0; i + k < n; i++) {
        const a = points[i][1], b = points[i + k][1];
        if (a !== null && b !== null) { sum += Math.abs(b - a); pairs++; }
      }
      shifted.push(pairs ? sum / pairs / spread : Infinity);
    }
    /* The best lag around a guess. Curves with sharp edges are level there, so the guess itself is kept unless another is better. */
    const settle = (guess, slack, rounds) => {
      const middle = { t: guess, y: mismatch(guess, 41) };
      const other = lowest((lag) => mismatch(lag, 41), Math.max(h, guess - slack), Math.min(guess + slack, span - h), rounds);
      return other.y < middle.y ? other : middle;
    };
    /* The true curve decides. Its first cycle is compared with its last, and the lag moves to where the two agree best. */
    const confirm = (period) => {
      const cycles = Math.max(1, Math.floor(span / period + 1e-3) - 1), room = Math.min(period, span - cycles * period), probes = 41;
      const start = Array.from({ length: probes }, (_, k) => { const t = min + room * (k + 0.5) / probes; return [t, f(t)]; });
      let lag = cycles * period;
      for (let round = 0; round < 3; round++) {
        let off = 0, along = 0, steep = 0;
        for (const [t, a] of start) {
          const b = f(t + lag), from = Math.max(min, t + lag - h / 2), to = Math.min(min + span, t + lag + h / 2);
          if (a === null || b === null) return null;
          const slope = (curve(to) - curve(from)) / (to - from);
          off += Math.abs(b - a) / spread / probes; along += (b - a) * slope; steep += slope * slope;
        }
        const move = steep ? along / steep : 0;
        if (Math.abs(move) > h) return null;
        if (Math.abs(move) <= 1e-6 * period || round === 2) return off <= 0.02 ? (lag - move) / cycles : null;
        lag -= move;
      }
      return null;
    };
    let tried = 0;
    for (let k = 2; k <= half && tried < 4; k++) {
      if (!(shifted[k] < 0.7 && shifted[k] <= shifted[k - 1] && shifted[k] <= shifted[k + 1])) continue;
      tried++;
      const near = settle(k * h, h, 16);
      if (near.y > 0.02) continue;
      // Compare the first cycle with the last one: fading or speeding up shows there, and the period gets sharper.
      const cycles = Math.max(1, Math.floor(span / near.t + 1e-3) - 1);
      let far = settle(cycles * near.t, h / 4, 24);
      if (far.y > 0.02) far = settle(cycles * near.t, Math.min(cycles * h, near.t / 4), 24);
      if (far.y > 0.02) continue;
      const found = shortest(far.t / cycles), sure = onGrid ? confirm(found) : found;
      if (sure !== null) return sure;
    }
    return null;
  }

  /* → { points: [[t, y | null], …], min: {t, y} | null, max: {t, y} | null, period: number | null, zeros: [t, …] } */
  function sample({ min, max, read, count = COUNT } = {}) {
    if (!finite(min) || !finite(max) || !(max > min) || !finite(max - min) || typeof read !== "function") return nothing();
    const n = finite(count) ? Math.min(MAX_COUNT, Math.max(2, Math.round(count))) : COUNT, span = max - min;
    const f = (t) => {
      try { const y = read(Math.min(max, Math.max(min, t))); return finite(y) ? y : null; } catch (e) { return null; }
    };
    const points = Array.from({ length: n }, (_, i) => { const t = i === n - 1 ? max : min + span * i / (n - 1); return [t, f(t)]; });
    return {
      points,
      min: extreme(f, points, 1),
      max: extreme(f, points, -1),
      period: periodOf(f, points, min, span),
      zeros: zerosOf(f, points, span),
    };
  }

  /* Value at t of the cubic through up to four neighbouring points. */
  function smooth(nodes, t) {
    return nodes.reduce((sum, [ti, yi], i) => sum + nodes.reduce((part, [tj], j) => (i === j ? part : part * (t - tj) / (ti - tj)), yi), 0);
  }

  /* Where two curves sampled on the same times meet. Curves that run together count once, where that begins. */
  function intersections(pointsA, pointsB) {
    if (!Array.isArray(pointsA) || !Array.isArray(pointsB)) return [];
    const n = Math.min(pointsA.length, pointsB.length), rows = [];
    let size = 0;
    for (let i = 0; i < n; i++) {
      const [ta, a] = pointsA[i] || [], [tb, b] = pointsB[i] || [];
      const same = finite(ta) && finite(tb) && Math.abs(ta - tb) <= 1e-9 * Math.max(Math.abs(ta), Math.abs(tb));
      const ok = same && finite(a) && finite(b);
      rows.push(ok ? { t: ta, a, d: a - b, local: Math.max(Math.abs(a), Math.abs(b)) } : null);
      if (ok) size = Math.max(size, Math.abs(a), Math.abs(b));
    }
    // Rounding must not turn two equal curves into a hundred crossings.
    for (const row of rows) if (row && Math.abs(row.d) <= Math.max(1e-12 * row.local, 1e-15 * size)) row.d = 0;
    const valid = rows.filter(Boolean);
    if (valid.length < 2 || valid.every((row) => row.d === 0)) return [];

    const found = [];
    const put = (i, t) => {
      const nodes = [i - 1, i, i + 1, i + 2].map((j) => rows[j]).filter(Boolean);
      found.push({ t, y: smooth(nodes.map((row) => [row.t, row.a]), t) });
    };
    rows.forEach((row, i) => {
      if (!row) return;
      const before = rows[i - 1], after = rows[i + 1], beyond = rows[i + 2];
      if (row.d === 0) { if (!before || before.d !== 0) found.push({ t: row.t, y: row.a }); return; }
      if (after && after.d !== 0 && row.d > 0 !== after.d > 0) {
        const step = after.d - row.d, sides = [before && row.d - before.d, beyond && beyond.d - after.d].filter(finite);
        const jump = sides.length && (Math.abs(step) > 8 * Math.max(...sides.map(Math.abs)) || (sides.length === 2 && sides.every((s) => s * step < 0)));
        if (!jump) {
          const nodes = [before, row, after, beyond].filter(Boolean).map((r) => [r.t, r.d]);
          const root = rootBetween((t) => smooth(nodes, t), row.t, after.t, row.d, after.d);
          put(i, root === null ? row.t + (after.t - row.t) * row.d / (row.d - after.d) : root);
        }
      }
      if (!before || !after || !before.d || !after.d || before.d > 0 !== row.d > 0 || after.d > 0 !== row.d > 0) return;
      const near = Math.max(Math.abs(before.d), Math.abs(after.d)), here = Math.abs(row.d);
      if (here > Math.abs(before.d) || here > Math.abs(after.d) || here === near) return;
      const nodes = [before, row, after].map((r) => [r.t, Math.abs(r.d)]);
      const tip = lowest((t) => smooth(nodes, t), before.t, after.t, 40);
      if (Math.abs(tip.y) <= 0.02 * near) put(i, tip.t);
    });
    return distinct(found, valid[valid.length - 1].t - valid[0].t, (point) => point.t);
  }

  const api = { sample, intersections };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudyBoardMeasure = api;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this);
