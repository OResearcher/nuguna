/* A comparison owns a separate clock. A and B never write to the lesson or its presets. */
(function (root) {
  "use strict";

  // Measure what the plot actually draws (e.g. degrees instead of the solver's radians).
  function quantities(doc, time, defines, t) {
    const list = [];
    const axes = doc.statements.find(s => s.type === "view")?.names || {};
    const points = doc.statements.filter(s => s.type === "point" && !s.attributes.hidden);
    points.forEach((s, i) => {
      const title = s.attributes.label || (points.length > 1 ? t("点 {n}", { n: i + 1 }) : "");
      for (const index of [1, 0, 2]) {
        const expr = s.point.coords[index], axis = "xyz"[index];
        if (!expr || expr.kind === "number" || (expr.kind === "name" && expr.name === time.name)) continue;
        list.push({ label: [title, axes[axis] || axis].filter(Boolean).join(" · "), expr });
      }
    });
    for (const s of doc.statements) {
      if (s.type === "motion" && s.variable === time.name) {
        for (const state of s.states) {
          const name = state.name;
          list.push({ label: [state.attributes.label, name + "(" + time.name + ")"].filter(Boolean).join(" · "),
            expr: { kind: "call", name, args: [{ kind: "name", name: time.name }] } });
        }
      }
      if (s.type === "parameter" && s.line <= defines && !s.range && s.value.kind !== "number") {
        list.push({ label: s.attributes.label || s.name, expr: s.value });
      }
    }
    return list;
  }

  function mount({ dialog, body, plots, frames, params, time, presets, ask, cell, step, t, element: el, Plot }) {
    const name = time.name, fmt = Plot.formatValue, axis = time.label || name;
    const doc = root.StudyBoardDoc.plotOf(cell);
    const animated = root.StudyBoardDoc.paramsFor(step, cell).includes(name);
    const snapshot = frames.map(v => ({ ...v }));
    const options = [
      { label: t("初始值"), values: snapshot[0] }, { label: t("当前值"), values: snapshot[1] },
      ...presets.map((row, i) => ({ label: t("已保存的设置") + " " + (i + 1), values: { ...snapshot[0], ...row.values } })),
    ];
    const inputs = params.filter(p => p.name !== name);
    const describe = v => inputs.map(p => (p.label || p.name) + " = " + fmt(v[p.name])).join(" · ");
    const same = (a, b) => inputs.every(p => a[p.name] === b[p.name]);
    const saved = options.findIndex((o, i) => i >= 2 && !same(o.values, snapshot[1]));
    const chosen = [same(...snapshot) && saved >= 2 ? saved : 0, 1];
    const conditions = () => chosen.map(i => options[i].values);
    const buffers = frames.map(front => ({ front, back: {} }));
    const at = { [name]: snapshot[1][name] };
    const readings = quantities(doc, time, cell.defines, t);
    const panel = el("section", "st-measure");
    const timeline = el("div", "st-sync");
    const seek = el("input", "st-seek"), position = el("span", "st-position");
    seek.type = "range";
    seek.min = time.min;
    seek.max = time.max;
    seek.step = time.step;
    seek.setAttribute("aria-label", axis);
    const clock = root.StudyBoardClock.create({
      params: new Map([[name, time]]), read: () => at,
      write: patch => show(patch[name]),
      paint: () => transport.update({ playing: clock.has(name) }),
    });
    const transport = root.StudyBoardTransport.create({
      t, onToggle: () => clock.has(name) ? clock.stop() : clock.start(name),
      onStep: dir => { clock.stop(); show(at[name] + dir * time.step); },
      onReset: () => { clock.stop(); show(time.min); },
      onSpeed: value => clock.speed(value),
    });
    transport.update({ presets: null });
    seek.addEventListener("input", () => { const next = seek.valueAsNumber; clock.stop(); show(next); });
    timeline.append(transport.el, position, seek);
    body.before(timeline);
    const captions = Array.from(body.querySelectorAll("figcaption"));
    const labels = captions.map((caption, side) => {
      const which = side ? "B" : "A", select = el("select", "input");
      select.setAttribute("aria-label", t("实验设置") + " " + which);
      options.forEach(({ label, values }, i) => {
        const option = el("option", "", label + (i >= 2 ? " · " + describe(values) : ""));
        option.value = i;
        select.append(option);
      });
      select.value = chosen[side];
      select.addEventListener("change", () => {
        chosen[side] = Number(select.value);
        refresh();
      });
      const note = el("span", "st-settings");
      caption.replaceChildren(el("strong", "", which), select, note);
      return note;
    });

    const select = el("select", "input st-quantity");
    select.setAttribute("aria-label", t("测量值"));
    readings.forEach(({ label }, i) => {
      const option = el("option", "", label);
      option.value = i;
      select.append(option);
    });
    const heading = el("div", "st-measure-head");
    const status = el("span", "st-measure-status");
    status.setAttribute("role", "status");
    heading.append(el("strong", "", t("轨迹与测量")), select, status);
    const result = el("div", "st-measure-result");
    panel.append(heading, result);
    if (readings.length) body.after(panel);
    let worker, timer, cursor;
    function show(value, force = false) {
      const next = Math.max(time.min, Math.min(time.max, Number(value.toPrecision(12))));
      if (!force && next === at[name]) return;
      at[name] = next;
      seek.value = next;
      position.textContent = axis + " " + fmt(next);
      if (cursor) cursor(next);
      if (!force && !animated) return;
      buffers.forEach((pair, i) => {
        Object.assign(pair.back, options[chosen[i]].values, at);
        plots[i].setValues(pair.back);
        const old = pair.front; pair.front = pair.back; pair.back = old;
      });
    }
    function cancel() {
      clearTimeout(timer);
      worker?.terminate();
      worker = null;
    }
    function measure() {
      if (!readings.length) return;
      cancel();
      cursor = null;
      result.replaceChildren();
      const reading = readings[select.selectedIndex], pair = conditions();
      status.textContent = t("正在测量…");
      const finish = data => {
        cancel();
        if (!data || !data.series.every(s => s.min && s.max)) {
          status.textContent = t("无法测量，请换一个量。");
          return;
        }
        status.textContent = data.same ? t("两条轨迹重合") : t("根据采样估算");
        const context = [step.title, reading.label + " / " + axis + " [" + fmt(time.min) + ", " + fmt(time.max) + "]",
          ...conditions().map((values, i) => (i ? "B" : "A") + " · " + describe(values))];
        cursor = render({ ...data, result, el, fmt, t, time, axis, context,
          ask: ask && (draft => { dialog.close(); ask(draft); }) });
        cursor(at[name]);
      };
      try {
        // Reader exports inline this script. Only a live workbook needs the worker.
        const job = worker = new Worker("/web/js/study/board-measure-worker.js");
        job.onmessage = e => { if (job === worker) finish(e.data); };
        job.onerror = () => { if (job === worker) finish(null); };
        timer = setTimeout(() => finish(null), 10000);
        job.postMessage({ doc, expr: reading.expr, time, conditions: same(...pair) ? [pair[0]] : pair });
      } catch { finish(null); }
    }
    function refresh() {
      conditions().forEach((v, i) => { labels[i].textContent = describe(v); });
      show(at[name], true);
      measure();
    }
    select.addEventListener("change", measure);
    const pause = () => { if (document.hidden) clock.stop(); };
    document.addEventListener("visibilitychange", pause);
    refresh();
    return { destroy() {
      document.removeEventListener("visibilitychange", pause);
      cancel();
      clock.destroy();
      transport.destroy();
    } };
  }

  function render({ series, hits, result, el, fmt, t, time, axis, context, ask }) {
    const table = el("table", "st-measures");
    const header = table.createTHead().insertRow();
    const values = table.createTBody();
    for (const label of [t("测量值"), "A ━", "B ┄", "B − A"]) header.append(el("th", "", label));
    function row(title, a, b) {
      const tr = values.insertRow();
      const th = el("th", "", title);
      th.scope = "row";
      tr.append(th);
      const delta = Number.isFinite(a) && Number.isFinite(b) ? b - a : null;
      // Keep enough precision for a small difference between two similar measurements.
      const cells = [a, b, delta].map(v => {
        if (!Number.isFinite(v)) return "—";
        if (!v || Math.abs(v) < 1e-4 || Math.abs(v) >= 1e7) return fmt(v);
        return String(Number(v.toPrecision(5))).replace(/^-/, "−");
      });
      cells.forEach(text => { tr.insertCell().textContent = text; });
      context.push(title + " (A, B, B − A) " + cells.join(", "));
    }
    for (const [key, title] of [["max", t("最大值")], ["min", t("最小值")]]) {
      row(title, ...series.map(s => s[key].y));
      row(title + " · " + axis, ...series.map(s => s[key].t));
    }
    if (series.some(s => s.period != null)) row(t("周期"), ...series.map(s => s.period));
    const detail = el("div", "st-hits");
    if (hits.length) {
      const text = t("交点") + " (" + axis + ", " + t("测量值") + ") " +
        hits.slice(0, 6).map(p => "(" + fmt(p.t) + ", " + fmt(p.y) + ")").join(" · ") + (hits.length > 6 ? " …" : "");
      detail.textContent = text;
      context.push(text);
    }
    const graph = el("div", "st-traces");
    const numbers = el("div", "st-readings");
    numbers.append(table, detail);
    result.append(graph, numbers);
    if (ask) {
      const button = el("button", "st-quiet", t("向 AI 询问差异"));
      button.type = "button";
      button.addEventListener("click", () => ask([t("请根据这些估算值，解释两次实验的差异和原因。"), ...context].join("\n")));
      numbers.append(button);
    }
    const svg = (tag, attrs) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      return node;
    };
    const chart = svg("svg", { viewBox: "0 0 400 156", role: "img", "aria-label": context[1] + " · A ━ / B ┄" });
    const low = Math.min(...series.map(s => s.min.y)), high = Math.max(...series.map(s => s.max.y));
    const x = v => 8 + (v - time.min) / (time.max - time.min) * 384;
    const y = v => high === low ? 78 : 146 - (v - low) / (high - low) * 136;
    const line = (y, cls) => svg("path", { d: "M8 " + y + "H392", class: cls });
    chart.append(line(10, "grid"), line(146, "grid"));
    if (low < 0 && high > 0) chart.append(line(y(0), "grid"));
    series.forEach(({ points }, i) => {
      let path = "", move = true;
      for (const [at, value] of points) {
        if (!Number.isFinite(value)) { move = true; continue; }
        path += (move ? "M" : "L") + x(at).toFixed(2) + " " + y(value).toFixed(2);
        move = false;
      }
      chart.append(svg("path", { d: path, class: i ? "trace-b" : "trace-a" }));
    });
    for (const p of hits) chart.append(svg("circle", { cx: x(p.t), cy: y(p.y), r: 3 }));
    const marker = svg("path", { d: "M0 5V151", class: "cursor" });
    chart.append(marker);
    const footer = el("div", "st-axis");
    [fmt(time.min), axis, fmt(time.max)].forEach(text => footer.append(el("span", "", text)));
    graph.append(el("span", "", fmt(high)), chart, el("span", "", fmt(low)), footer);
    return at => marker.setAttribute("transform", "translate(" + x(at) + " 0)");
  }
  root.StudyBoardComparison = { mount };
})(window);
