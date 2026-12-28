/* Authoring checks only. Use the same plot document and expressions as the reader. */
(function (root) {
  "use strict";
  const Plot = root.StudyPlot, Doc = root.StudyBoardDoc;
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
  function audit(step) {
    const rows = samples(step), issues = [];
    for (const cell of Doc.cellsOf(step)) {
      if (cell.kind === "goal" && cell.right && cell.done) {
        const bad = rows.find(v => !cell.done({ ...v, ...cell.right }));
        if (bad) issues.push({ line: cell.rightLine, message: "Answer misses the goal with other sliders at " + JSON.stringify(bad) + ". Include all required settings in right, or fix the other parameters." });
      }
      if (cell.kind !== "plot" || cell.dimension !== 2) continue;
      const doc = Doc.plotOf(cell);
      if (!doc) continue;
      const view = doc.statements.find(s => s.type === "view");
      if (doc.errors.length || !view) continue;
      const points = doc.statements.filter(s => s.type === "point" && s.point?.coords);
      if (!points.length) continue;
      const seen = new Set();
      for (const row of rows) {
        if (seen.size === points.length) break;
        const scope = Plot.scopeOf(doc, row);
        const evaluate = expr => Plot.toJs(expr, [], scope).evaluate();
        for (const p of points) {
          if (seen.has(p)) continue;
          const outside = ["x", "y"].some((axis, k) => {
            const range = view.ranges[axis];
            if (!range || !p.point.coords[k]) return false;
            const v = evaluate(p.point.coords[k]);
            return !Number.isFinite(v) || v < evaluate(range.min) - 1e-8 || v > evaluate(range.max) + 1e-8;
          });
          if (outside) {
            seen.add(p);
            issues.push({ once: true, line: cell.lines[p.line - 1 - cell.defines]?.n || cell.line, message: "Point leaves the plot at " + JSON.stringify(row) + ". Check view ranges and units." });
          }
        }
      }
    }
    return issues;
  }
  root.StudyBoardAudit = { audit };
})(window);
