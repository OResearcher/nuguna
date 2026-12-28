/* Validated simulation presets for one board step.
   State operations are supplied by the caller; only active slider values and allowed simulation speeds are kept. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.StudyBoardPresets = make();
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_PRESETS = 5;
  const MAX_PARAMS = 64;
  const MAX_ID_LENGTH = 80;
  const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
  const RATES = [0.25, 0.5, 1, 2];
  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
  const isAllowedSpeed = (value) => RATES.includes(value);
  let sequence = 0;

  /* Cross-realm plain object check (usable from node:vm tests and iframes). */
  function isPlainObject(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === null || proto === Object.prototype || Object.getPrototypeOf(proto) === null;
  }

  function normalizeParams(params) {
    const list = [], seen = new Set();
    for (const raw of params) {
      if (list.length >= MAX_PARAMS) break;
      if (!raw || typeof raw !== "object") continue;
      const name = raw.name;
      if (typeof name !== "string" || !name || seen.has(name)) continue;
      const min = raw.min, max = raw.max;
      if (!isFiniteNumber(min) || !isFiniteNumber(max) || min > max) continue;
      seen.add(name);
      list.push({ name, min, max });
    }
    return list;
  }

  function cleanValues(raw, active) {
    if (!isPlainObject(raw)) return {};
    const entries = [];
    for (const param of active) {
      if (!hasOwn(raw, param.name)) continue;
      let value;
      try { value = raw[param.name]; } catch (_) { continue; }
      if (!isFiniteNumber(value) || value < param.min || value > param.max) continue;
      entries.push([param.name, value === 0 ? 0 : value]);
    }
    return entries.length ? Object.fromEntries(entries) : {};
  }

  function newId(created, taken) {
    let id;
    do {
      sequence = (sequence + 1) % 0x7fffffff;
      const random = Math.random().toString(36).slice(2, 8).replace(/[^a-z0-9]/g, "");
      id = (Math.floor(created).toString(36) + "-" + sequence.toString(36) + "-" + random).slice(0, MAX_ID_LENGTH);
    } while (taken.has(id));
    return id;
  }

  function cleanEntry(raw, active) {
    if (!isPlainObject(raw)) return null;
    if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) return null;
    if (!Number.isSafeInteger(raw.created) || raw.created < 0 || raw.created > 8640000000000000) return null;
    if (!isAllowedSpeed(raw.speed)) return null;
    if (!isPlainObject(raw.values)) return null;
    const values = cleanValues(raw.values, active);
    return Object.keys(values).length ? { id: raw.id, values, speed: raw.speed, created: raw.created } : null;
  }

  function cleanBucket(raw, active) {
    if (!Array.isArray(raw)) return [];
    const rows = [];
    for (let i = 0; i < raw.length; i++) {
      const entry = cleanEntry(raw[i], active);
      if (entry) rows.push({ entry, index: i });
    }
    rows.sort((a, b) => (b.entry.created - a.entry.created) || (a.index - b.index));
    const seen = new Set(), out = [];
    for (const row of rows) {
      if (seen.has(row.entry.id)) continue;
      seen.add(row.entry.id);
      out.push(row.entry);
      if (out.length >= MAX_PRESETS) break;
    }
    return out;
  }

  return {
    create(options) {
      const opts = options || {};
      const read = opts.read, commit = opts.commit, params = opts.params;
      if (typeof read !== "function" || typeof commit !== "function") {
        throw new TypeError("StudyBoardPresets needs read and commit functions");
      }
      if (!Array.isArray(params)) throw new TypeError("StudyBoardPresets needs a params array");

      const active = normalizeParams(params);

      function readRows() {
        return cleanBucket(read(), active);
      }

      function commitRows(rows, message) {
        if (commit(rows) === false) throw new Error(message);
      }

      function list() {
        try { return readRows(); } catch (_) { return []; }
      }

      function save(values, speed) {
        const clean = cleanValues(values, active);
        if (!Object.keys(clean).length) throw new RangeError("No valid slider values");
        const rate = isAllowedSpeed(speed) ? speed : 1;
        const previous = readRows();
        const taken = new Set();
        for (const entry of previous) taken.add(entry.id);
        const now = Date.now();
        const created = isFiniteNumber(now) && now >= 0 ? now : 0;
        const entry = { id: newId(created, taken), values: clean, speed: rate, created };
        commitRows(cleanBucket([entry, ...previous], active), "Could not save the board preset");
        return entry;
      }

      function remove(id) {
        if (typeof id !== "string" || !ID_RE.test(id)) return false;
        const previous = readRows();
        const kept = previous.filter((entry) => entry.id !== id);
        if (kept.length === previous.length) return false;
        commitRows(kept, "Could not remove the board preset");
        return true;
      }

      return { list, save, remove };
    },
  };
});
