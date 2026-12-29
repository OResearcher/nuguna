/* Shared by Electron and the renderer. Only structure is inferred, never example
   values, numeric bounds or enumerations. Unsupported shapes stay in JSON mode. */
(function (create) {
  "use strict";
  const api = create();
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.PR.toolSchema = api;
})(function () {
  "use strict";
  const MAX_FIELDS = 24, MAX_OPTIONS = 32;
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const number = value => Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
  const text = (s, limit) => typeof s === "string" && s.length <= limit && !!s.trim() &&
    s === s.trim() && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(s);
  const validKey = key => text(key, 64) && !["__proto__", "prototype", "constructor"].includes(key);
  function requireValid(condition) {
    if (!condition) throw new Error("Invalid tool input schema");
  }
  function normalize(schema) {
    requireValid(object(schema) && Object.keys(schema).length === 2 &&
      own(schema, "kind") && own(schema, "fields") && ["scalar", "object"].includes(schema.kind));
    const { kind, fields } = schema;
    requireValid(Array.isArray(fields) && fields.length > 0 && fields.length <= MAX_FIELDS &&
      (kind !== "scalar" || fields.length === 1));
    const seen = new Set();
    const normalized = { kind, fields: Array.from(fields, f => {
      requireValid(object(f) && own(f, "key") && own(f, "type"));
      const { key, type } = f;
      requireValid((kind === "scalar" ? key === "" : validKey(key)) && !seen.has(key));
      seen.add(key);
      requireValid(["number", "boolean", "string"].includes(type));
      const out = { key, type };
      if (own(f, "label")) {
        requireValid(text(f.label, 80));
        out.label = f.label;
      }
      if (type === "number") {
        if (own(f, "unit")) {
          requireValid(text(f.unit, 20));
          out.unit = f.unit;
        }
        for (const k of ["min", "max", "step"]) {
          if (!own(f, k)) continue;
          requireValid(number(f[k]));
          out[k] = f[k];
        }
        if (own(out, "min") && own(out, "max")) requireValid(out.min < out.max);
        if (own(out, "step")) requireValid(out.step > 0);
      }
      if (type === "string" && own(f, "options")) {
        requireValid(Array.isArray(f.options) && f.options.length >= 1 && f.options.length <= MAX_OPTIONS);
        out.options = Array.from(f.options, value => { requireValid(text(value, 80)); return value; });
        requireValid(new Set(out.options).size === out.options.length);
      }
      requireValid(Object.keys(f).every(k => own(out, k)));
      return out;
    }) };
    requireValid(new TextEncoder().encode(JSON.stringify(normalized)).length <= 16384);
    return normalized;
  }

  function accepts(field, value) {
    if (typeof value !== field.type) return false;
    if (field.type === "string") return !value.includes("\r") && (!field.options || field.options.includes(value));
    if (field.type === "boolean") return true;
    if (!number(value) || value < field.min || value > field.max) return false;
    if (field.step === undefined) return true;
    const steps = (value - (field.min ?? 0)) / field.step;
    return Number.isFinite(steps) && Math.abs(steps - Math.round(steps)) <= 1e-8;
  }
  function matches(schema, input) {
    if (schema.kind === "scalar") return accepts(schema.fields[0], input);
    return object(input) && Object.keys(input).length === schema.fields.length &&
      schema.fields.every(f => own(input, f.key) && accepts(f, input[f.key]));
  }
  function infer(inputs) {
    if (!Array.isArray(inputs) || !inputs.length) return null;
    const first = inputs[0], scalar = !object(first);
    if (!scalar && Object.keys(first).length > MAX_FIELDS) return null;
    try {
      const schema = normalize(scalar
        ? { kind: "scalar", fields: [{ key: "", type: typeof first }] }
        : { kind: "object", fields: Object.keys(first).map(key => ({ key, type: typeof first[key] })) });
      return inputs.every(input => matches(schema, input)) ? schema : null;
    } catch { return null; }
  }
  return Object.freeze({ infer, normalize, matches, accepts, MAX_FIELDS, MAX_OPTIONS });
});
