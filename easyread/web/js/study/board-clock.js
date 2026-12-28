/* Shared playback clock for board sliders. Pure: no DOM, rendering, or timers of its own.
   Frames and time are injected, so every active parameter is advanced and written together. */
(function (root) {
  "use strict";

  const SPAN = 7000;
  const HOLD = 900;
  const CYCLE = SPAN + HOLD;
  const RATES = [0.25, 0.5, 1, 2];
  const MAX_FRAME_MS = 250;
  const finite = (value) => typeof value === "number" && Number.isFinite(value);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const mod = (value, period) => ((value % period) + period) % period;
  const sameValue = (a, b) => finite(a) && finite(b) &&
    (a === b || Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b)));
  const setOwn = (target, key, value) => {
    if (key === "__proto__") Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true });
    else target[key] = value;
  };
  const validParam = (p) => !!p && finite(p.min) && finite(p.max) && p.max > p.min && finite(p.max - p.min);
  const pingDirection = (phase) => (mod(phase, 2) >= 1 ? -1 : 1);

  function snap(p, value) {
    const current = finite(value) ? value : finite(p.value) ? p.value : p.min;
    const rounded = finite(p.step) && p.step > 0
      ? p.min + Math.round((current - p.min) / p.step) * p.step
      : current;
    return Number(clamp(rounded, p.min, p.max).toPrecision(12));
  }

  function create(options) {
    const opts = options && typeof options === "object" ? options : {};
    const params = opts.params;
    const readFn = typeof opts.read === "function" ? opts.read : null;
    const writeFn = typeof opts.write === "function" ? opts.write : null;
    const paintFn = typeof opts.paint === "function" ? opts.paint : null;
    const injectedNow = typeof opts.now === "function" ? opts.now : null;
    const fallbackNow = () => {
      const perf = root && root.performance;
      return perf && typeof perf.now === "function" ? perf.now() : Date.now();
    };
    const now = () => {
      if (injectedNow) {
        try {
          const value = injectedNow();
          if (finite(value)) return value;
        } catch (_) { /* fall through */ }
      }
      try {
        const value = fallbackNow();
        return finite(value) ? value : 0;
      } catch (_) {
        return 0;
      }
    };
    let request = typeof opts.request === "function" ? opts.request : null;
    let cancel = typeof opts.cancel === "function" ? opts.cancel : null;
    if (!request) {
      const raf = root && typeof root.requestAnimationFrame === "function" ? root.requestAnimationFrame : null;
      if (raf) request = (fn) => raf.call(root, fn);
    }
    if (!cancel) {
      const caf = root && typeof root.cancelAnimationFrame === "function" ? root.cancelAnimationFrame : null;
      if (caf) cancel = (id) => caf.call(root, id);
    }

    const active = new Map();
    const paused = new Map();
    let rate = 1;
    let dead = false;
    let frameToken = 0;
    let frameId = 0;
    let generation = 0;

    function paramFor(name) {
      if (!params || typeof params.has !== "function" || typeof params.get !== "function") return null;
      try { return params.has(name) ? params.get(name) : null; } catch (_) { return null; }
    }

    function currentValues() {
      if (!readFn) return {};
      try {
        const values = readFn();
        return values && typeof values === "object" ? values : {};
      } catch (_) {
        return {};
      }
    }

    function phasePosition(state) {
      if (state.mode === "loop") return Math.min(1, mod(state.phase, CYCLE) / SPAN);
      const phase = mod(state.phase, 2);
      return phase <= 1 ? phase : 2 - phase;
    }

    function stateValue(state) {
      const p = state.p;
      return p.min + (p.max - p.min) * phasePosition(state);
    }

    function stepState(state, elapsed) {
      const ms = elapsed * rate;
      if (state.mode === "loop") state.phase = mod(state.phase + ms, CYCLE);
      else state.phase = mod(state.phase + ms / SPAN, 2);
    }

    function cancelFrame() {
      if (!frameToken) return;
      const handle = frameId;
      frameToken = 0;
      frameId = 0;
      generation++;
      if (cancel) {
        try { cancel(handle); } catch (_) { /* ignore cancellation failures */ }
      }
    }

    function schedule() {
      if (dead || frameToken || !active.size || !request) return;
      const token = ++generation;
      frameToken = token;
      let handle;
      try {
        handle = request((stamp) => onFrame(token, stamp));
      } catch (_) {
        if (frameToken === token) frameToken = 0;
        return;
      }
      if (frameToken === token) frameId = handle;
    }

    function onFrame(token, stamp) {
      if (dead || frameToken !== token) return;
      frameToken = 0;
      frameId = 0;
      if (!active.size) return;
      const time = finite(stamp) ? stamp : now();
      const patch = {};
      for (const state of active.values()) {
        const elapsed = time >= state.last ? time - state.last : 0;
        const dt = elapsed > MAX_FRAME_MS ? MAX_FRAME_MS : elapsed;
        stepState(state, dt);
        if (time > state.last) state.last = time;
        setOwn(patch, state.name, stateValue(state));
      }
      if (writeFn) writeFn(patch, false);
      if (!dead && active.size) schedule();
    }

    function start(name) {
      if (dead || active.has(name)) return;
      const p = paramFor(name);
      if (!validParam(p)) return;
      const values = currentValues();
      let value = values[name];
      if (!finite(value)) value = finite(p.value) ? p.value : p.min;
      value = clamp(value, p.min, p.max);
      const at = (value - p.min) / (p.max - p.min);
      const mode = p.play ? "loop" : "ping";
      let phase;
      const saved = paused.get(name);
      paused.delete(name);
      if (saved && saved.mode === mode && saved.min === p.min && saved.max === p.max && sameValue(saved.value, value)) {
        if (mode === "loop") {
          if (saved.phase >= SPAN && saved.phase < CYCLE && at >= 0.999) phase = saved.phase;
          else phase = at * SPAN;
        } else {
          phase = mod(saved.dir < 0 ? 2 - at : at, 2);
        }
      } else if (mode === "loop") {
        phase = (at < 0.999 ? at : 0) * SPAN;
      } else {
        phase = at;
      }
      active.set(name, { name, p, mode, phase, last: now() });
      schedule();
      if (paintFn) paintFn(name);
    }

    function stop(names) {
      if (dead) return;
      let requested;
      if (names == null) {
        requested = Array.from(active.keys());
      } else if (Array.isArray(names)) {
        const seen = new Set();
        requested = [];
        for (const name of names) {
          if (active.has(name) && !seen.has(name)) {
            seen.add(name);
            requested.push(name);
          }
        }
      } else {
        return;
      }
      if (!requested.length) return;
      const values = currentValues();
      const patch = {};
      const stopped = [];
      for (const name of requested) {
        const state = active.get(name);
        if (!state) continue;
        active.delete(name);
        const current = finite(values[name]) ? values[name] : stateValue(state);
        const snapped = snap(state.p, current);
        setOwn(patch, name, snapped);
        paused.set(name, {
          mode: state.mode,
          phase: state.phase,
          dir: state.mode === "ping" ? pingDirection(state.phase) : 1,
          value: snapped,
          min: state.p.min,
          max: state.p.max,
        });
        stopped.push(name);
      }
      if (!stopped.length) return;
      if (!active.size) cancelFrame();
      if (writeFn) writeFn(patch, true);
      if (paintFn) for (const name of stopped) paintFn(name);
    }

    function speed(next) {
      if (arguments.length === 0 || next === undefined) return rate;
      if (dead || typeof next !== "number" || RATES.indexOf(next) < 0) return rate;
      if (next === rate) return rate;
      if (active.size) {
        const time = now();
        for (const state of active.values()) {
          if (time > state.last) {
            stepState(state, Math.min(time - state.last, MAX_FRAME_MS));
            state.last = time;
          }
        }
      }
      rate = next;
      return rate;
    }

    function has(name) {
      return !dead && active.has(name);
    }

    function destroy() {
      if (dead) return;
      dead = true;
      active.clear();
      paused.clear();
      cancelFrame();
    }

    return { start, stop, has, speed, destroy };
  }

  const api = { create };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudyBoardClock = api;
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this);
