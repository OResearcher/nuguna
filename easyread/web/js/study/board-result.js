/* Verified study data renderer: a compact accessible table and an optional SVG series chart.
   Artifact strings are written only through textContent; SVG attributes are fixed or numeric. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.StudyBoardResult = make();
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const CHART = { w: 480, h: 260, left: 64, right: 16, top: 18, bottom: 46 };

  const isArray = Array.isArray;
  const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
  const textOf = (value) => (value == null ? "" : String(value));

  function append(parent, ...nodes) {
    if (!parent) return;
    if (typeof parent.append === "function") parent.append(...nodes);
    else for (const node of nodes) if (node) parent.appendChild(node);
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.setAttribute("class", cls);
    if (text != null) node.textContent = textOf(text);
    return node;
  }

  function svgEl(tag, attrs, text) {
    const node = typeof document.createElementNS === "function"
      ? document.createElementNS(SVG_NS, tag)
      : document.createElement(tag);
    if (attrs) for (const key in attrs) if (attrs[key] != null) node.setAttribute(key, String(attrs[key]));
    if (text != null) node.textContent = textOf(text);
    return node;
  }

  function formatTick(value) {
    if (!Number.isFinite(value)) return "";
    if (Object.is(value, -0)) value = 0;
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e6 || abs < 1e-4)) {
      return value.toExponential(2).replace(/\.?0+e/, "e").replace("+", "");
    }
    const rounded = Number(value.toPrecision(6));
    return String(Object.is(rounded, -0) ? 0 : rounded);
  }

  function cellText(value) {
    if (value == null) return "";
    if (typeof value === "number" && Object.is(value, -0)) return "0";
    return String(value);
  }

  /* A series must have two columns, two finite numbers per row, and strictly increasing x. */
  function readSeries(artifact) {
    if (!artifact || artifact.kind !== "series") return null;
    const columns = artifact.columns, rows = artifact.rows;
    if (!isArray(columns) || columns.length !== 2 || !isArray(rows) || !rows.length) return null;
    const points = [];
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity, previousX = -Infinity;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!isArray(row) || row.length !== 2) return null;
      const x = row[0], y = row[1];
      if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null;
      if (i > 0 && !(x > previousX)) return null;
      previousX = x;
      points.push([x, y]);
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
    return {
      points, xMin, xMax, yMin, yMax,
      xName: textOf(columns[0]),
      yName: textOf(columns[1]),
    };
  }

  function columnIsNumeric(rows, index) {
    let seen = false;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!isArray(row) || index >= row.length || row[index] == null) continue;
      if (!isFiniteNumber(row[index])) return false;
      seen = true;
    }
    return seen;
  }

  function ticks(min, max) {
    if (min === max) return [{ value: min, pos: 0.5, mid: false }];
    return [
      { value: min, pos: 0, mid: false },
      { value: min / 2 + max / 2, pos: 0.5, mid: true },
      { value: max, pos: 1, mid: false },
    ];
  }

  function buildChart(series, title) {
    const w = CHART.w, h = CHART.h;
    const left = CHART.left, top = CHART.top;
    const pw = w - left - CHART.right;
    const ph = h - top - CHART.bottom;
    const xSpan = series.xMax - series.xMin;
    const ySpan = series.yMax - series.yMin;
    const xAt = (value) => left + (xSpan === 0 ? 0.5 : (value - series.xMin) / xSpan) * pw;
    const yAt = (value) => top + (1 - (ySpan === 0 ? 0.5 : (value - series.yMin) / ySpan)) * ph;
    const description = (title ? title + "; " : "") +
      series.xName + " [" + formatTick(series.xMin) + ", " + formatTick(series.xMax) + "]; " +
      series.yName + " [" + formatTick(series.yMin) + ", " + formatTick(series.yMax) + "]";

    const wrap = el("div", "br-chart");
    const legend = el("div", "br-legend");
    const legendItem = (key, name) => {
      const item = el("span", "br-legend-item");
      const mark = el("span", "br-axis-key", key);
      mark.setAttribute("aria-hidden", "true");
      item.append(mark, el("span", "br-axis-col", name));
      return item;
    };
    legend.append(legendItem("x", series.xName), legendItem("y", series.yName));
    wrap.append(legend);

    const chart = svgEl("svg", {
      "class": "br-chart-svg",
      viewBox: "0 0 " + w + " " + h,
      preserveAspectRatio: "xMidYMid meet",
      role: "img",
      "aria-label": description,
    });
    chart.append(svgEl("title", null, title || description), svgEl("desc", null, description));

    const plot = svgEl("g", { "class": "br-plot", "aria-hidden": "true" });
    plot.append(svgEl("rect", { "class": "br-plot-bg", x: left, y: top, width: pw, height: ph }));

    const yTicks = ticks(series.yMin, series.yMax);
    const xTicks = ticks(series.xMin, series.xMax);

    for (const tick of yTicks) {
      const y = top + (1 - tick.pos) * ph;
      plot.append(svgEl("line", { "class": "br-grid-line", x1: left, x2: left + pw, y1: y.toFixed(2), y2: y.toFixed(2) }));
    }
    for (const tick of xTicks) {
      const x = left + tick.pos * pw;
      plot.append(svgEl("line", { "class": "br-grid-line", x1: x.toFixed(2), x2: x.toFixed(2), y1: top, y2: top + ph }));
    }
    plot.append(svgEl("line", { "class": "br-axis-line", x1: left, x2: left, y1: top, y2: top + ph }));
    plot.append(svgEl("line", { "class": "br-axis-line", x1: left, x2: left + pw, y1: top + ph, y2: top + ph }));

    const coords = series.points.map(([x, y]) => [xAt(x), yAt(y)]);
    const points = coords.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join(" ");
    plot.append(svgEl("polyline", { "class": "br-polyline", points: points }));
    if (coords.length === 1) {
      plot.append(svgEl("circle", {
        "class": "br-point",
        cx: coords[0][0].toFixed(2),
        cy: coords[0][1].toFixed(2),
        r: 3.5,
      }));
    }

    for (const tick of yTicks) {
      const y = top + (1 - tick.pos) * ph;
      plot.append(svgEl("text", {
        "class": "br-tick br-tick-y" + (tick.mid ? " is-mid" : ""),
        x: left - 8,
        y: y.toFixed(2),
        "text-anchor": "end",
        "dominant-baseline": "middle",
      }, formatTick(tick.value)));
    }
    for (const tick of xTicks) {
      const x = left + tick.pos * pw;
      const anchor = tick.pos === 0 ? "start" : tick.pos === 1 ? "end" : "middle";
      plot.append(svgEl("text", {
        "class": "br-tick br-tick-x" + (tick.mid ? " is-mid" : ""),
        x: x.toFixed(2),
        y: top + ph + 18,
        "text-anchor": anchor,
      }, formatTick(tick.value)));
    }

    chart.append(plot);
    wrap.append(chart);
    return wrap;
  }

  function buildTable(artifact, captionText, label) {
    const columns = artifact && isArray(artifact.columns) ? artifact.columns.map(textOf) : [];
    const rows = artifact && isArray(artifact.rows) ? artifact.rows : [];
    const numeric = columns.map((_, index) => columnIsNumeric(rows, index));

    const scroll = el("div", "br-scroll");
    scroll.setAttribute("role", "region");
    scroll.setAttribute("tabindex", "0");
    if (label) scroll.setAttribute("aria-label", label);

    const table = el("table", "br-table");
    if (captionText) table.append(el("caption", "br-sr", captionText));

    const thead = el("thead");
    const headRow = el("tr");
    columns.forEach((name, index) => {
      const th = el("th", "br-col" + (numeric[index] ? " is-num" : ""), name);
      th.setAttribute("scope", "col");
      headRow.append(th);
    });
    thead.append(headRow);

    const tbody = el("tbody");
    for (let r = 0; r < rows.length; r++) {
      const values = isArray(rows[r]) ? rows[r] : [];
      const row = el("tr");
      for (let c = 0; c < columns.length; c++) {
        row.append(el("td", numeric[c] ? "is-num" : "", cellText(values[c])));
      }
      tbody.append(row);
    }
    table.append(thead, tbody);
    scroll.append(table);
    return scroll;
  }

  function mount(host, artifact, t) {
    if (!host) return null;
    const translate = typeof t === "function" ? t : (key) => key;
    const art = artifact && typeof artifact === "object" ? artifact : {};
    const title = textOf(art.title);
    const label = title || textOf(art.id);
    const displayTitle = label;
    const kind = art.kind === "series" || art.kind === "table" ? art.kind : "";

    const root = el("section", "br");
    root.setAttribute("data-kind", kind || "unknown");
    if (art.id != null) root.setAttribute("data-result-id", textOf(art.id));

    const head = el("header", "br-head");
    head.append(el("h2", "br-title", displayTitle));
    if (kind) {
      const columnCount = isArray(art.columns) ? art.columns.length : 0;
      const rowCount = isArray(art.rows) ? art.rows.length : 0;
      const count = el("span", "br-count", rowCount + " × " + columnCount);
      count.setAttribute("aria-hidden", "true");
      head.append(count);
    }
    root.append(head);

    const notice = () => {
      const text = translate("数据格式有误");
      const p = el("p", "br-issue", text == null ? "" : text);
      p.setAttribute("role", "note");
      return p;
    };

    if (kind === "series") {
      const series = readSeries(art);
      if (series) root.append(buildChart(series, displayTitle));
      else root.append(notice());
      if (isArray(art.columns) && isArray(art.rows)) root.append(buildTable(art, displayTitle, label));
    } else if (kind === "table") {
      if (!isArray(art.columns) || !isArray(art.rows)) root.append(notice());
      root.append(buildTable(art, displayTitle, label));
    } else {
      root.append(notice());
    }

    host.textContent = "";
    append(host, root);
    return root;
  }

  return { mount };
});
