/* Authoring checks only. Use the same plot document and expressions as the reader. */
(function (root) {
  "use strict";
  const Plot = root.StudyPlot, Doc = root.StudyBoardDoc;
  const AXES = ["x", "y", "z"];
  const EPS = 1e-8;
  const SHAPE_POINTS = {
    point: (s) => (s.point ? [s.point] : []),
    points: (s) => s.points || [],
    segment: (s) => [s.from, s.to],
    vector: (s) => [s.from, s.to],
    polygon: (s) => s.points || [],
    label: (s) => (s.at ? [s.at] : []),
  };
  const SHAPE_NAME = {
    point: "Point", points: "Point", segment: "Segment endpoint", vector: "Vector endpoint",
    polygon: "Polygon vertex", label: "Label anchor", circle: "Circle", arc: "Arc",
    sphere: "Sphere", box: "Box", cylinder: "Cylinder", cone: "Cone", prism: "Prism",
  };
  // Reuse the plot engine's AST and evaluator. Bound sampling independently of slider resolution.
  function samples(step) {
    const ps = step.env.params.filter(p => step.uses.includes(p.name));
    const first = Object.fromEntries(ps.map(p => [p.name, p.value]));
    const rows = [first];
    for (const p of ps) {
      for (const v of [p.min, p.max, (p.min + p.max) / 2]) rows.push({ ...first, [p.name]: v });
    }
    if (ps.length > 1 && ps.length <= 4) {
      for (let i = 0; i < 2 ** ps.length; i++) {
        rows.push(Object.fromEntries(ps.map((p,k) => [p.name, i & (1 << k) ? p.max : p.min])));
      }
    }
    return rows.slice(0, 32);
  }
  /* Evaluate only the view ranges the engine will actually use: finite, increasing, last view wins. */
  function viewRanges(doc, evaluate) {
    const ranges = {};
    for (const statement of doc.statements) {
      if (statement.type !== "view") continue;
      for (const axis of AXES) {
        const range = statement.ranges[axis];
        if (!range) continue;
        const min = evaluate(range.min), max = evaluate(range.max);
        if (Number.isFinite(min) && Number.isFinite(max) && max > min) ranges[axis] = [min, max];
      }
    }
    return ranges;
  }
  function shapePoints(statement) {
    const pick = SHAPE_POINTS[statement.type];
    return pick ? pick(statement).filter(p => p && Array.isArray(p.coords)) : [];
  }
  function supportedShape(statement) {
    if (statement.attributes.hidden) return false;
    if (Plot.isSolid(statement)) return true;
    if (statement.type === "circle" || statement.type === "arc") return !!(statement.center && statement.radius);
    if (statement.type === "polygon") return Array.isArray(statement.points) && statement.points.length > 0;
    if (statement.type === "label") return !!statement.at;
    return !!SHAPE_POINTS[statement.type] && shapePoints(statement).length > 0;
  }
  function numberText(value) {
    if (Number.isFinite(value)) return Object.is(value, -0) ? "0" : String(value);
    if (Number.isNaN(value)) return "NaN";
    return value < 0 ? "-Infinity" : "Infinity";
  }
  function pointValues(point, axes, evaluate) {
    const coords = point && Array.isArray(point.coords) ? point.coords : [];
    return axes.map((_, k) => {
      const expr = coords[k];
      // The renderer treats a missing third coordinate as z = 0; a missing planar coordinate is not drawable.
      return expr ? evaluate(expr) : k === 2 ? 0 : NaN;
    });
  }
  function finiteFault(coords, axes) {
    for (let k = 0; k < axes.length; k++) {
      if (!Number.isFinite(coords[k])) return { kind: "nonfinite", axis: axes[k], value: coords[k] };
    }
    return null;
  }
  function pointFault(coords, axes, ranges) {
    for (let k = 0; k < axes.length; k++) {
      const value = coords[k];
      if (!Number.isFinite(value)) return { kind: "nonfinite", axis: axes[k], value };
      const range = ranges[axes[k]];
      if (range && (value < range[0] - EPS || value > range[1] + EPS))
        return { kind: "clipped", axis: axes[k], value, range };
    }
    return null;
  }
  function extentFault(bounds, axes, ranges) {
    for (let k = 0; k < axes.length; k++) {
      const [low, high] = bounds[k];
      if (!Number.isFinite(low)) return { kind: "nonfinite", axis: axes[k], value: low };
      if (!Number.isFinite(high)) return { kind: "nonfinite", axis: axes[k], value: high };
      const range = ranges[axes[k]];
      if (range && low < range[0] - EPS) return { kind: "clipped", axis: axes[k], value: low, range };
      if (range && high > range[1] + EPS) return { kind: "clipped", axis: axes[k], value: high, range };
    }
    return null;
  }
  function circleBounds(center, radius, axes) {
    const r = Math.abs(radius);
    return axes.map((axis, k) => axis === "z" ? [center[k], center[k]] : [center[k] - r, center[k] + r]);
  }
  function arcContains(low, high, angle, full) {
    if (full) return true;
    const turns = Math.ceil((low - angle) / (2 * Math.PI) - 1e-12);
    return angle + turns * 2 * Math.PI <= high + 1e-12;
  }
  function arcBounds(center, radius, from, to, axes) {
    const low = Math.min(from, to), high = Math.max(from, to);
    const full = high - low >= 2 * Math.PI - 1e-12;
    const xs = [center[0] + radius * Math.cos(from), center[0] + radius * Math.cos(to)];
    const ys = [center[1] + radius * Math.sin(from), center[1] + radius * Math.sin(to)];
    if (arcContains(low, high, 0, full)) xs.push(center[0] + radius);
    if (arcContains(low, high, Math.PI, full)) xs.push(center[0] - radius);
    if (arcContains(low, high, Math.PI / 2, full)) ys.push(center[1] + radius);
    if (arcContains(low, high, 3 * Math.PI / 2, full)) ys.push(center[1] - radius);
    const x = [Math.min(...xs), Math.max(...xs)], y = [Math.min(...ys), Math.max(...ys)];
    return axes.map((axis, k) => axis === "x" ? x : axis === "y" ? y : [center[k], center[k]]);
  }
  function samePoints(values) {
    for (let i = 1; i < values.length; i++) {
      for (let k = 0; k < values[0].length; k++) if (values[i][k] !== values[0][k]) return false;
    }
    return true;
  }
  function faultText(fault) {
    const field = fault.field || fault.axis;
    if (fault.kind === "nonfinite") return field + " = " + numberText(fault.value) + " is not finite";
    return fault.axis + " = " + numberText(fault.value) + " is outside the view range [" +
      numberText(fault.range[0]) + ", " + numberText(fault.range[1]) + "]";
  }
  function leavesMessage(name, row, fault) {
    return name + " leaves the plot at " + JSON.stringify(row) + ": " + faultText(fault) +
      ". Check view ranges and units.";
  }
  function shapeIssue(statement, axes, ranges, evaluate) {
    const type = statement.type;
    if (Plot.isSolid(statement)) {
      const bounds = Plot.solidBounds(statement, evaluate);
      if (!bounds) return { kind: "degenerate", message: SHAPE_NAME[type] + " has no body: a size, radius or length is zero or not a number." };
      const fault = extentFault(bounds, axes, ranges);
      return fault ? { kind: "leaves", fault } : null;
    }
    if (type === "circle" || type === "arc") {
      const center = pointValues(statement.center, axes, evaluate);
      const badCenter = finiteFault(center, axes);
      if (badCenter) return { kind: "leaves", fault: badCenter };
      const radius = evaluate(statement.radius);
      if (!Number.isFinite(radius)) return { kind: "leaves", fault: { kind: "nonfinite", field: "radius", value: radius } };
      if (type === "circle") {
        const fault = extentFault(circleBounds(center, radius, axes), axes, ranges);
        if (fault) return { kind: "leaves", fault };
        if (radius === 0) return { kind: "degenerate", message: "Circle is degenerate: radius = 0, so it shrinks to a single point." };
        return null;
      }
      const from = evaluate(statement.from), to = evaluate(statement.to);
      if (!Number.isFinite(from)) return { kind: "leaves", fault: { kind: "nonfinite", field: "from angle", value: from } };
      if (!Number.isFinite(to)) return { kind: "leaves", fault: { kind: "nonfinite", field: "to angle", value: to } };
      const fault = extentFault(arcBounds(center, radius, from, to, axes), axes, ranges);
      if (fault) return { kind: "leaves", fault };
      if (radius === 0) return { kind: "degenerate", message: "Arc is degenerate: radius = 0, so it shrinks to a single point." };
      return null;
    }
    if (type === "label") {
      const fault = pointFault(pointValues(statement.at, axes, evaluate), axes, ranges);
      return fault ? { kind: "leaves", fault } : null;
    }
    const points = shapePoints(statement);
    if (!points.length) return null;
    const values = points.map(point => pointValues(point, axes, evaluate));
    for (const coords of values) {
      const fault = pointFault(coords, axes, ranges);
      if (fault) return { kind: "leaves", fault };
    }
    if ((type === "segment" || type === "vector") && values.length > 1 && samePoints(values.slice(0, 2))) {
      const name = type === "segment" ? "Segment" : "Vector";
      return { kind: "degenerate", message: name + " is degenerate: its endpoints coincide at " +
        JSON.stringify(values[0]) + ", so it has zero length." };
    }
    if (type === "polygon" && values.length > 1 && samePoints(values)) {
      return { kind: "degenerate", message: "Polygon is degenerate: all vertices coincide at " +
        JSON.stringify(values[0]) + ", so it has zero area." };
    }
    return null;
  }
  function updateEvaluator(doc, compiled, row) {
    const scope = Plot.scopeOf(doc, row);
    for (const fn of compiled.values()) fn.update(scope.parameters);
    return expr => {
      let fn = compiled.get(expr);
      if (!fn) {
        fn = Plot.toJs(expr, [], scope);
        compiled.set(expr, fn);
      }
      return fn.evaluate();
    };
  }
  function lineOf(cell, statement) {
    return cell.lines[statement.line - 1 - cell.defines]?.n || cell.line;
  }
  function plotIssues(cell, rows) {
    const doc = Doc.plotOf(cell);
    if (!doc || doc.errors.length) return [];
    const shapes = doc.statements.filter(supportedShape);
    if (!shapes.length) return [];
    const axes = doc.dimension === 3 ? AXES : AXES.slice(0, 2);
    const issues = [], seen = new Set(), compiled = new Map(), tried = new Set();
    const collapsed = new Map();
    for (const row of rows) {
      if (seen.size === shapes.length) break;
      const key = JSON.stringify(row);
      if (tried.has(key)) continue;
      tried.add(key);
      const evaluate = updateEvaluator(doc, compiled, row);
      const ranges = viewRanges(doc, evaluate);
      for (const statement of shapes) {
        if (seen.has(statement)) continue;
        const found = shapeIssue(statement, axes, ranges, evaluate);
        // Zero can be a meaningful slider endpoint. Only warn in a sweep
        // when the shape collapses at every sample. Always prioritize clipping.
        if (!found) { collapsed.set(statement, null); continue; }
        if (found.kind === "degenerate") {
          if (!collapsed.has(statement)) collapsed.set(statement, found.message);
          continue;
        }
        seen.add(statement);
        issues.push({
          once: true,
          line: lineOf(cell, statement),
          message: leavesMessage(SHAPE_NAME[statement.type] || "Shape", row, found.fault),
        });
      }
    }
    for (const [statement, message] of collapsed) {
      if (message && !seen.has(statement)) issues.push({ once: true, line: lineOf(cell, statement), message });
    }
    return issues.sort((a, b) => a.line - b.line);
  }
  /* Follow every motion at the ends of its sliders. A rule that breaks there would show the learner nothing, or something false. */
  function motionIssues(step, rows) {
    const found = new Map(), doc = step.env.doc;
    if (!doc.statements.some(s => s.type === "motion")) return [];
    rows.forEach((row, i) => {
      for (const { line, message } of Plot.motionProblems(doc, row)) {
        if (!found.has(line)) found.set(line, { line: step.env.defs[line - 1].n, message: message + (i ? ". This happens at " + JSON.stringify(row) : "") });
      }
    });
    return [...found.values()];
  }
  function audit(step) {
    const rows = samples(step), issues = motionIssues(step, rows);
    for (const cell of Doc.cellsOf(step)) {
      if (cell.kind === "goal" && cell.right && cell.done) {
        const bad = rows.find(v => !cell.done({ ...v, ...cell.right }));
        if (bad) issues.push({ line: cell.rightLine, message: "Answer misses the goal with other sliders at " + JSON.stringify(bad) + ". Include all required settings in right, or fix the other parameters." });
      }
      if (cell.kind === "plot" || cell.kind === "plot3d") issues.push(...plotIssues(cell, rows));
    }
    return issues;
  }
  function auditAt(step, values, open = step.parts.length) {
    const given = values && typeof values === "object" ? values : {};
    const row = {};
    for (const p of step.env.params.filter(p => step.uses.includes(p.name))) {
      const value = Object.prototype.hasOwnProperty.call(given, p.name) ? given[p.name] : undefined;
      row[p.name] = typeof value === "number" ? value : p.value;
    }
    const issues = [];
    const visible = open < step.parts.length ? { ...step, parts: step.parts.slice(0, open) } : step;
    for (const cell of Doc.cellsOf(visible)) {
      if (cell.kind === "plot" || cell.kind === "plot3d") issues.push(...plotIssues(cell, [row]));
    }
    return issues;
  }
  root.StudyBoardAudit = { audit, auditAt };
})(window);
