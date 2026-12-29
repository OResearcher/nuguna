/* How one tool's output becomes the next tool's input. Shared by Electron and the renderer.
   A link only selects, renames, wraps or unwraps fields. It never converts a value or a unit. */
(function (create) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = create(require("./tool-schema.js"));
  else window.PR.toolContract = create(window.PR.toolSchema);
})(function (toolSchema) {
  "use strict";
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

  // A missing or damaged form says nothing about the tool.
  function read(schema) {
    try { return toolSchema.normalize(schema); } catch { return null; }
  }
  const brief = ({ key, type, unit }) => ({ key, type, ...(unit === undefined ? {} : { unit }) });
  function describe(schema) {
    const known = read(schema);
    return known ? known.fields.map(brief) : [];
  }

  // An unknown unit fits any unit; two known units must be the same text.
  const fits = (source, target) => source.type === target.type &&
    (source.unit === undefined || target.unit === undefined || source.unit === target.unit);

  // Can every target have a source of its own?
  function assignable(candidates) {
    const taken = new Map();
    const place = (target, tried) => candidates[target].some(source => {
      if (tried.has(source)) return false;
      tried.add(source);
      if (taken.has(source) && !place(taken.get(source), tried)) return false;
      taken.set(source, target);
      return true;
    });
    return candidates.every((_, target) => place(target, new Set()));
  }

  function connect(outputSchema, inputSchema) {
    const output = read(outputSchema), input = read(inputSchema);
    if (!output || !input) return { status: "unknown" };
    const named = new Map(output.fields.map(field => [field.key, field]));
    const chosen = new Map();  // target key → source field
    const open = [];
    for (const target of input.fields) {
      const source = named.get(target.key);
      if (!source) open.push(target);
      else if (!fits(source, target)) return { status: "incompatible" };
      else chosen.set(target.key, source);
    }
    const free = output.fields.filter(field => !chosen.has(field.key));
    const candidates = open.map(target => free.filter(source => fits(source, target)));
    if (!assignable(candidates)) return { status: "incompatible" };
    if (candidates.some(list => list.length > 1)) return { status: "ambiguous" };
    open.forEach((target, i) => chosen.set(target.key, candidates[i][0]));
    return { status: "ready", link: normalizeLink({ from: output.kind, to: input.kind,
      fields: input.fields.map(target => {
        const source = chosen.get(target.key), unit = source.unit ?? target.unit;
        return { source: source.key, target: target.key, type: target.type, ...(unit === undefined ? {} : { unit }) };
      }) }) };
  }

  const exactly = (value, required, optional = []) => object(value) && required.every(key => own(value, key)) &&
    Object.keys(value).every(key => required.includes(key) || optional.includes(key));

  function normalizeLink(link) {
    try {
      if (!exactly(link, ["from", "to", "fields"]) || !Array.isArray(link.fields) ||
          link.fields.length > toolSchema.MAX_FIELDS) throw new Error();
      const fields = Array.from(link.fields, field => {
        if (!exactly(field, ["source", "target", "type"], ["unit"])) throw new Error();
        const { source, target, type } = field;
        return { source, target, type, ...(own(field, "unit") ? { unit: field.unit } : {}) };
      });
      // Each side of a link is itself a form, so keys, units and counts follow the same rules.
      const side = (kind, name) => toolSchema.normalize({ kind, fields: fields.map(field =>
        ({ key: field[name], type: field.type, ...(own(field, "unit") ? { unit: field.unit } : {}) })) });
      return { from: side(link.from, "source").kind, to: side(link.to, "target").kind, fields };
    } catch {
      throw new Error("Invalid tool link");
    }
  }

  // The form's own text rules are about typing, not about what a program may pass on.
  const typed = (type, value) => type === "number" ? toolSchema.accepts({ type }, value) : typeof value === type;

  /* Builds the next input from an actual output. Errors never repeat the value. */
  function apply(link, value) {
    const { from, to, fields } = normalizeLink(link);
    if (from === "object" && !object(value)) throw new Error("Tool output does not fit the link");
    const out = {};
    for (const { source, target, type } of fields) {
      if (from === "object" && !own(value, source)) throw new Error("Tool output does not fit the link");
      const item = from === "object" ? value[source] : value;
      if (!typed(type, item)) throw new Error("Tool output does not fit the link");
      if (to === "scalar") return item;
      out[target] = item;
    }
    return out;
  }

  // Only these summaries may cross the planning boundary. Never include
  // example values, labels, ranges or lists of allowed values.
  function summary(tool) {
    const inputs = describe(tool.inputSchema), outputs = describe(tool.outputSchema);
    return { ...(inputs.length && { inputs }), ...(outputs.length && { outputs }) };
  }
  function between(previous, next) {
    const shape = fields => fields?.length ? { kind: fields[0].key === "" ? "scalar" : "object", fields } : null;
    return connect(shape(previous?.outputs), shape(next?.inputs));
  }

  return Object.freeze({ describe, connect, normalizeLink, apply, summary, between });
});
