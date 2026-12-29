/* Dependency analysis for interactive 2D and 3D plots. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make;
  else root.StudyBoardDependencies = make(root.StudyPlot);
})(typeof self !== "undefined" ? self : this, function (Plot) {
  "use strict";
  /* 그래프 칸의 식을 훑어 이 슬라이더들만 다시 그리면 된다고 알려 준다.
     Plot.parsePlot 이 만든 식을 쓰므로 붙여 쓴 곱셈(ab)도 이름으로 풀려 있고, 함수·파생 값·지역 식을 모두 거슬러 간다.
     그림자가 진 이름이나 잘못된 원고는 넘겨짚지 않고 슬라이더를 더 넣는 쪽으로 둔다. */
  const plotParamCache = new WeakMap();
  function plotParams(step, cell, parsed) {
    if (!step.env.params.length) return [];
    const cached = plotParamCache.get(cell);
    if (cached && cached.step === step) return cached.names;
    const env = step.env, all = () => env.params.map((p) => p.name);
    let names = all();
    try {
      const doc = parsed || (cell && cell.source != null ? Plot.parsePlot(cell.source) : null);
      if (doc && !doc.errors.length) {
        const definitions = new Map(), sliders = new Set(env.params.map((p) => p.name));
        const defines = (st) => (st.type === "motion" ? Plot.motionNames(st) : st.type === "parameter" || st.type === "function" ? [st.name] : []);
        doc.statements.forEach((st) => defines(st).forEach((name) => {
          if (!definitions.has(name)) definitions.set(name, []);
          definitions.get(name).push(st);
        }));
        const defSource = doc.statements.filter((st) => defines(st).length).map((st) => st.source).join("\n");
        const defLines = defSource ? defSource.split("\n").length : 0;
        const liveCache = new Map(), used = new Set(), seen = new Set(), state = { uncertain: false };
        const ref = (name) => {
          if (sliders.has(name)) used.add(name);
          const defs = definitions.get(name);
          if (defs) defs.forEach((st) => resolveDef(st));
        };
        const collectExpr = (node) => {
          if (!node || typeof node !== "object") return;
          if (node.kind === "number") return;
          if (node.kind === "name") { ref(node.name); return; }
          if (node.kind === "call") { (node.args || []).forEach(collectExpr); ref(node.name); return; }
          if (node.kind === "unary" || node.kind === "abs") { collectExpr(node.arg); return; }
          if (node.kind === "binary") { collectExpr(node.left); collectExpr(node.right); return; }
          if (node.kind === "bind") { (node.args || []).forEach(collectExpr); collectExpr(node.body); return; }
          state.uncertain = true;
        };
        const walk = (value) => {
          if (!value || typeof value !== "object") return;
          if (Array.isArray(value)) { value.forEach(walk); return; }
          if (typeof value.kind === "string") { collectExpr(value); return; }
          Object.values(value).forEach(walk);
        };
        const collectLive = (text) => {
          if (!text || !text.includes("{{")) return;
          for (const m of text.matchAll(/\{\{([^{}]+)\}\}/g)) {
            const inner = /^(.*?)(?::\s*(\d))?\s*$/.exec(m[1]) || [m[1], m[1]];
            const expr = inner[1];
            let ast = liveCache.get(expr);
            if (ast === undefined) {
              ast = null;
              try {
                const parsed = Plot.parsePlot((defSource ? defSource + "\n" : "") + "y = (" + expr + ")");
                const line = defLines + 1, st = parsed.statements.find((s) => s.line === line && s.type === "explicit");
                if (st && st.body && !parsed.errors.some((e) => e.line === line)) ast = st.body;
              } catch (e) { ast = null; }
              liveCache.set(expr, ast);
            }
            if (!ast) { state.uncertain = true; return; }
            collectExpr(ast);
          }
        };
        const collectLiveFields = (st) => {
          if (st.attributes && typeof st.attributes.label === "string") collectLive(st.attributes.label);
          if (st.type === "label" && typeof st.text === "string") collectLive(st.text);
          if (st.type === "view" && st.names) Object.values(st.names).forEach((text) => { if (typeof text === "string") collectLive(text); });
        };
        function resolveDef(st) {
          if (seen.has(st)) return;
          seen.add(st);
          if (st.type === "motion") Plot.motionReferences(st).forEach(ref);  // the clock is not among them: it only reads the result
          else if (st.type === "parameter") walk(st.value);
          else if (st.type === "function") { walk(st.body); walk(st.domains); }
        }
        const own = Number.isFinite(cell.defines) ? cell.defines : 0;
        doc.statements.forEach((st) => {
          if (st.line <= own || st.type === "parameter" || st.type === "motion") return;
          if (st.type === "function") {
            if (doc.dimension === 2 && st.plotted && !(st.attributes && st.attributes.hidden)) {
              resolveDef(st);
              collectLiveFields(st);
            }
            return;
          }
          walk(st);
          collectLiveFields(st);
        });
        if (!state.uncertain) names = env.params.filter((p) => used.has(p.name)).map((p) => p.name);
      }
    } catch (e) { names = all(); }
    plotParamCache.set(cell, { step, names });
    return names;
  }

  return { plotParams };
});
