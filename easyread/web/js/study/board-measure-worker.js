/* A job samples one quantity for both conditions. No solver or DOM work on the render thread. */
"use strict";
importScripts("../../vendor/study-plot.js", "board-measure.js");

function reader(doc, expr, name, values) {
  const scope = StudyPlot.scopeOf(doc, values);
  const compiled = StudyPlot.toJs(expr, [], scope);
  // A derived parameter can depend on the clock even through another definition.
  // Resolve those definitions afresh, keeping the expression and motion cache.
  const derived = doc.statements.some(s => s.type === "parameter" && !Object.hasOwn(values, s.name));
  const state = { ...values };
  return at => {
    state[name] = at;
    compiled.update(derived ? StudyPlot.scopeOf(doc, state).parameters : state);
    return compiled.evaluate();
  };
}

self.onmessage = ({ data: { doc, expr, time, conditions } }) => {
  try {
    const series = conditions.map(values => StudyBoardMeasure.sample({
      min: time.min, max: time.max, read: reader(doc, expr, time.name, values),
    }));
    if (series.length === 1) series.push(series[0]);
    const [a, b] = series.map(s => s.points);
    const same = a.every(([, y], i) => y === b[i][1]);
    self.postMessage({ series, same, hits: same ? [] : StudyBoardMeasure.intersections(a, b) });
  } catch {
    self.postMessage(null);
  }
};
