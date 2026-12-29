/* Verified study data renderer: a compact accessible table and SVG line, scatter and bar charts.
   Artifact strings are written only through textContent; SVG attributes are fixed or numeric. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.StudyBoardResult = make();
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const CHART = { w: 480, h: 260, left: 64, right: 16, top: 18, bottom: 46 };
  const CHART_KINDS = ["line", "scatter", "bar"];
  const MAX_CHART_ROWS = 512;
  const MIN_WIDTH = 240, MAX_WIDTH = 720;
  const REDRAW = 24;     // Wider than a scrollbar, so a chart cannot make its own container flicker.
  const LABEL_SLOT = 48; // The least room for one bar label.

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

  /* Reads [x, y] rows, or returns null when they cannot be drawn exactly as given.
     A line needs strictly increasing x. A bar takes text or a number as its label. */
  function readRows(columns, rows, kind) {
    if (!isArray(columns) || columns.length !== 2 || !isArray(rows) || !rows.length) return null;
    const points = [];
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!isArray(row) || row.length !== 2) return null;
      const x = row[0], y = row[1];
      if (!isFiniteNumber(y) || !(isFiniteNumber(x) || (kind === "bar" && typeof x === "string"))) return null;
      if (kind === "line" && i > 0 && !(x > rows[i - 1][0])) return null;
      points.push([x, y]);
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
    return {
      kind, points, xMin, xMax, yMin, yMax,
      xName: textOf(columns[0]),
      yName: textOf(columns[1]),
    };
  }

  function readSeries(artifact) {
    const rows = artifact.rows;
    if (!isArray(rows) || rows.length < 2 || rows.length > 500) return null;
    return readRows(artifact.columns, rows, "line");
  }

  /* One line of at most `limit` characters; the full text stays in the table or a tooltip. */
  function short(value, limit) {
    const chars = Array.from(textOf(value).slice(0, limit * 4).replace(/\s+/g, " ").trim());
    return chars.length > limit ? chars.slice(0, Math.max(1, limit - 1)).join("") + "…" : chars.join("");
  }

  /* Rough width at the chart's font size, erring on the wide side. */
  function textWidth(text) {
    let width = 0;
    for (const char of text) width += char.codePointAt(0) > 0x2e7f ? 13 : 7.5;
    return width;
  }

  /* Shortens a label to its room, keeping its start or, with `tail`, its end. */
  function fit(value, room, tail) {
    const text = short(value, 200);
    if (textWidth(text) <= room) return text;
    const chars = Array.from(text);
    for (let keep = chars.length - 1; keep > 0; keep--) {
      const cut = tail ? "…" + chars.slice(-keep).join("") : chars.slice(0, keep).join("") + "…";
      if (textWidth(cut) <= room) return cut;
    }
    return "…";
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

  /* Value → 0…1. Halving first keeps the widest finite ranges from overflowing. */
  function scale(min, max) {
    const span = max - min;
    if (span === 0) return () => 0.5;
    return Number.isFinite(span) ? (value) => (value - min) / span
      : (value) => (value / 2 - min / 2) / (max / 2 - min / 2);
  }

  function ticks(min, max) {
    if (min === max) return [{ value: min, pos: 0.5, mid: false }];
    return [
      { value: min, pos: 0, mid: false },
      { value: min / 2 + max / 2, pos: 0.5, mid: true },
      { value: max, pos: 1, mid: false },
    ];
  }

  /* Bars grow from zero, so zero is always marked; an end too close to it gives way. */
  function barTicks(min, max) {
    if (min >= 0 || max <= 0) return ticks(min, max);
    const zero = scale(min, max)(0);
    return ticks(min, max).filter((tick) => !tick.mid && Math.abs(tick.pos - zero) > 0.08)
      .concat({ value: 0, pos: zero, mid: false });
  }

  /* Neighbouring ticks never share a text: close values get more digits. */
  function labelled(list) {
    let texts = list.map((tick) => formatTick(tick.value));
    for (let digits = 7; digits <= 17 && new Set(texts).size < texts.length; digits++) {
      texts = list.map((tick) => String(Number(tick.value.toPrecision(digits))));
    }
    return list.map((tick, i) => Object.assign({ text: texts[i] }, tick));
  }

  /* Every bar label that has room, evenly thinned and shortened to its own space. */
  function barLabels(points, left, slot, width) {
    const step = Math.max(1, Math.ceil(LABEL_SLOT / slot));
    const spots = [];
    for (let i = 0; i < points.length; i += step) {
      const x = left + (i + 0.5) * slot;
      const value = points[i][0];
      spots.push({ x, name: typeof value === "number" ? formatTick(value) : value,
        room: Math.min(step * slot - 6, 2 * (x - 2), 2 * (width - x - 2)) });
    }
    const cut = (tail) => spots.map(({ x, name, room }) => ({ x, text: fit(name, room, tail) }));
    const kinds = (list) => new Set(list.map((label) => label.text)).size;
    // "Item 1", "Item 2"… differ at the end, so show the end when the starts look alike.
    const starts = cut(false), ends = kinds(starts) < spots.length ? cut(true) : starts;
    return kinds(ends) > kinds(starts) ? ends : starts;
  }

  /* size: a fixed frame (mount) or one sized to its container (chart). */
  function buildChart(data, title, size) {
    const bar = data.kind === "bar";
    const count = data.points.length;
    const low = bar ? Math.min(0, data.yMin) : data.yMin;
    const high = bar ? Math.max(0, data.yMax) : data.yMax;
    const yTicks = labelled((bar ? barTicks : ticks)(low, high));

    const w = size.w, h = size.h, top = size.top;
    const left = size.left || Math.min(w * 0.4, Math.max(36, 14 + Math.max(...yTicks.map((tick) => textWidth(tick.text)))));
    const pw = w - left - size.right;
    const ph = h - top - size.bottom;
    const slot = pw / count;
    const xPos = bar ? null : scale(data.xMin, data.xMax);
    const yPos = scale(low, high);
    const xAt = (value, i) => left + (bar ? (i + 0.5) / count : xPos(value)) * pw;
    const yAt = (value) => top + (1 - yPos(value)) * ph;
    const xName = short(data.xName, 80), yName = short(data.yName, 80);
    const range = (min, max) => {
      const ends = labelled(ticks(min, max)).map((tick) => tick.text);
      return " [" + ends[0] + ", " + ends[ends.length - 1] + "]";
    };
    const description = (title ? title + "; " : "") + xName + (bar ? " (" + count + ")" : range(data.xMin, data.xMax)) + "; " +
      yName + range(data.yMin, data.yMax);

    const wrap = el("div", "br-chart");
    const legend = el("div", "br-legend");
    const legendItem = (key, name) => {
      const item = el("span", "br-legend-item");
      const mark = el("span", "br-axis-key", key);
      mark.setAttribute("aria-hidden", "true");
      item.append(mark, el("span", "br-axis-col", name));
      return item;
    };
    legend.append(legendItem("x", xName), legendItem("y", yName));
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

    let xTicks = bar ? [] : labelled(ticks(data.xMin, data.xMax));
    if (xTicks.reduce((sum, tick) => sum + textWidth(tick.text) + 8, 0) > pw) xTicks = xTicks.filter((tick) => !tick.mid);

    for (const tick of yTicks) {
      const y = top + (1 - tick.pos) * ph;
      plot.append(svgEl("line", { "class": "br-grid-line", x1: left, x2: left + pw, y1: y.toFixed(2), y2: y.toFixed(2) }));
    }
    for (const tick of xTicks) {
      const x = left + tick.pos * pw;
      plot.append(svgEl("line", { "class": "br-grid-line", x1: x.toFixed(2), x2: x.toFixed(2), y1: top, y2: top + ph }));
    }

    const zero = bar ? yAt(0) : top + ph;
    if (bar) {
      const thick = Math.min(slot >= 4 ? slot * 0.76 : slot, 72);
      data.points.forEach(([x, y], i) => {
        const at = yAt(y);
        const tall = y === 0 ? 0 : Math.max(1, Math.abs(at - zero)); // A tiny value still leaves a mark.
        const rect = svgEl("rect", {
          "class": "br-bar",
          x: (xAt(x, i) - thick / 2).toFixed(2),
          y: (y < 0 ? zero : zero - tall).toFixed(2),
          width: thick.toFixed(2),
          height: tall.toFixed(2),
        });
        rect.append(svgEl("title", null, short(x, 200) + ": " + cellText(y)));
        plot.append(rect);
      });
    }
    plot.append(svgEl("line", { "class": "br-axis-line", x1: left, x2: left, y1: top, y2: top + ph }));
    plot.append(svgEl("line", { "class": "br-axis-line", x1: left, x2: left + pw, y1: +zero.toFixed(2), y2: +zero.toFixed(2) }));

    if (data.kind === "line" && count > 1) {
      const points = data.points.map(([x, y]) => xAt(x).toFixed(2) + "," + yAt(y).toFixed(2)).join(" ");
      plot.append(svgEl("polyline", { "class": "br-polyline", points: points }));
    } else if (!bar) {
      for (const [x, y] of data.points) {
        const dot = svgEl("circle", { "class": "br-dot", cx: xAt(x).toFixed(2), cy: yAt(y).toFixed(2), r: count > 150 ? 2.5 : 3.5 });
        dot.append(svgEl("title", null, cellText(x) + ", " + cellText(y)));
        plot.append(dot);
      }
    }

    for (const tick of yTicks) {
      const y = top + (1 - tick.pos) * ph;
      plot.append(svgEl("text", {
        "class": "br-tick br-tick-y" + (tick.mid ? " is-mid" : ""),
        x: left - 8,
        y: y.toFixed(2),
        "text-anchor": "end",
        "dominant-baseline": "middle",
      }, tick.text));
    }
    for (const tick of xTicks) {
      const x = left + tick.pos * pw;
      const anchor = tick.pos === 0 ? "start" : tick.pos === 1 ? "end" : "middle";
      plot.append(svgEl("text", {
        "class": "br-tick br-tick-x" + (tick.mid ? " is-mid" : ""),
        x: x.toFixed(2),
        y: top + ph + 18,
        "text-anchor": anchor,
      }, tick.text));
    }
    if (bar) {
      for (const { x, text } of barLabels(data.points, left, slot, w)) {
        plot.append(svgEl("text", { "class": "br-tick br-tick-x", x: x.toFixed(2), y: top + ph + 18, "text-anchor": "middle" }, text));
      }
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

  function mount(host, artifact, translate) {
    if (!host) return null;
    const t = typeof translate === "function" ? translate : (key) => key;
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
      const text = t("数据格式有误");
      const p = el("p", "br-issue", text == null ? "" : text);
      p.setAttribute("role", "note");
      return p;
    };

    if (kind === "series") {
      const series = readSeries(art);
      if (series) root.append(buildChart(series, displayTitle, CHART));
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

  /* Draws only a chart, at the width of its container so its text never shrinks.
     Returns null and leaves the host empty when the rows do not suit the kind.
     Call destroy() on the returned element when it is no longer shown. */
  function chart(host, spec) {
    if (!host) return null;
    host.textContent = "";
    const { kind, columns, rows, title } = spec && typeof spec === "object" ? spec : {};
    if (!CHART_KINDS.includes(kind) || !isArray(columns) || !columns.every((name) => typeof name === "string") ||
        !isArray(rows) || rows.length > MAX_CHART_ROWS) return null;
    const data = readRows(columns, rows, kind);
    if (!data) return null;

    const root = el("div", "br br-bare");
    root.setAttribute("data-kind", kind);
    append(host, root);
    const name = short(title, 120);
    let drawn = 0;
    const draw = () => {
      const wide = Number(root.clientWidth) || drawn || CHART.w; // Hidden containers have no width yet.
      if (drawn && Math.abs(wide - drawn) < REDRAW) return;
      drawn = wide;
      const w = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, wide)));
      const h = Math.round(Math.min(320, Math.max(200, w * CHART.h / CHART.w)));
      root.textContent = "";
      root.append(buildChart(data, name, Object.assign({}, CHART, { w, h, left: 0, bottom: 28 })));
    };
    draw();
    let watch = null;
    root.destroy = () => {
      if (watch) watch.disconnect();
      watch = null;
    };
    if (typeof ResizeObserver === "function") {
      watch = new ResizeObserver(() => {
        if (root.parentNode) draw();
        else root.destroy();
      });
      watch.observe(root);
    }
    return root;
  }

  return { mount, chart };
});
