/* Authoring checks only. Use the same plot document and expressions as the reader. */
(function (root) {
  "use strict";
  const Plot = root.StudyPlot, Doc = root.StudyBoardDoc;
  const AXES = ["x", "y", "z"];
  const SHAPE_POINTS = {
    point: (s) => (s.point ? [s.point] : []),
    points: (s) => s.points || [],
    segment: (s) => [s.from, s.to],
    vector: (s) => [s.from, s.to],
  };
  const SHAPE_NAME = { point: "Point", points: "Point", segment: "Segment endpoint", vector: "Vector endpoint" };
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
  function leavesPlot(points, axes, ranges, evaluate) {
    for (const point of points) {
      for (let k = 0; k < axes.length; k++) {
        const expr = point.coords[k];
        // The renderer treats a missing third coordinate as z = 0; a missing planar coordinate is not drawable.
        const value = expr ? evaluate(expr) : k === 2 ? 0 : NaN;
        if (!Number.isFinite(value)) return true;
        const range = ranges[axes[k]];
        if (range && (value < range[0] - 1e-8 || value > range[1] + 1e-8)) return true;
      }
    }
    return false;
  }
  function plotIssues(cell, rows) {
    const doc = Doc.plotOf(cell);
    if (!doc || doc.errors.length) return [];
    const shapes = doc.statements.filter(s => !s.attributes.hidden && shapePoints(s).length);
    if (!shapes.length) return [];
    const axes = doc.dimension === 3 ? AXES : AXES.slice(0, 2);
    const issues = [], seen = new Set();
    for (const row of rows) {
      if (seen.size === shapes.length) break;
      const scope = Plot.scopeOf(doc, row);
      const evaluate = expr => Plot.toJs(expr, [], scope).evaluate();
      const ranges = viewRanges(doc, evaluate);
      for (const statement of shapes) {
        if (seen.has(statement)) continue;
        if (!leavesPlot(shapePoints(statement), axes, ranges, evaluate)) continue;
        seen.add(statement);
        issues.push({
          once: true,
          line: cell.lines[statement.line - 1 - cell.defines]?.n || cell.line,
          message: (SHAPE_NAME[statement.type] || "Shape") + " leaves the plot at " + JSON.stringify(row) + ". Check view ranges and units.",
        });
      }
    }
    return issues;
  }
  function audit(step) {
    const rows = samples(step), issues = [];
    for (const cell of Doc.cellsOf(step)) {
      if (cell.kind === "goal" && cell.right && cell.done) {
        const bad = rows.find(v => !cell.done({ ...v, ...cell.right }));
        if (bad) issues.push({ line: cell.rightLine, message: "Answer misses the goal with other sliders at " + JSON.stringify(bad) + ". Include all required settings in right, or fix the other parameters." });
      }
      if (cell.kind === "plot" || cell.kind === "plot3d") issues.push(...plotIssues(cell, rows));
    }
    return issues;
  }
  root.StudyBoardAudit = { audit };
})(window);
