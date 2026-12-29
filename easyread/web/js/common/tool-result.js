/* Infer a view from a single JSON value. Never evaluate expressions, sort
   samples, fill missing rows or silently truncate a program's output. */
(function (create) {
  if (typeof module === "object" && module.exports) module.exports = create(require("../study/board-picture.js"));
  else window.PR.toolResult = create(window.StudyPicture);
})(function (pictures) {
  "use strict";
  const number = x => Number.isFinite(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER;
  const cell = x => number(x) || typeof x === "boolean" || typeof x === "string" || x === null;
  const record = x => x !== null && typeof x === "object" && !Array.isArray(x);
  const validRows = rows => Array.isArray(rows) && rows.length > 0 && rows.length <= 512;
  const validName = s => typeof s === "string" && s.trim() && s.length <= 128;

  function matrix(value, t) {
    if (record(value)) {
      if (["series", "table"].includes(value.kind) && Array.isArray(value.columns))
        return { columns: value.columns, rows: value.rows, table: value.kind === "table" };
      const keys = Object.keys(value);
      if (!keys.length || keys.length > 512) return;
      if (keys.every(k => cell(value[k]))) return {
        columns: [t("项目名称"), t("取值")], rows: Object.entries(value),
      };
      if (keys.length > 24 || !keys.every(k => validRows(value[k]) && value[k].length === value[keys[0]].length)) return;
      return { columns: keys, rows: value[keys[0]].map((_, i) => keys.map(k => value[k][i])) };
    }
    if (!validRows(value)) return;
    const first = value[0];
    if (value.every(cell)) return {
      columns: [t("序号"), t("取值")], rows: value.map((x, i) => [i + 1, x]),
    };
    if (Array.isArray(first) && first.length <= 24) {
      const columns = first.length === 3 ? ["x", "y", "z"] : first.length === 2 ? ["x", "y"] :
        first.map((_, i) => String(i + 1));
      return { columns, rows: value };
    }
    if (!record(first)) return;
    const columns = Object.keys(first);
    if (columns.length > 24 || !value.every(row => record(row) && Object.keys(row).length === columns.length &&
      columns.every(k => Object.hasOwn(row, k)))) return;
    return { columns, rows: value.map(row => columns.map(k => row[k])) };
  }

  function analyze(text, t = key => key) {
    let value;
    try { value = JSON.parse(text); } catch { return null; }
    if (number(value)) return { views: ["number"], text };
    if (!record(value) || !Object.hasOwn(value, "picture")) return tabulate(value, text, t);
    const { picture, ...rest } = value, known = tabulate(rest, text, t);
    try { return { ...known, picture: pictures.read(picture), views: ["picture", ...(known?.views || [])], text }; }
    catch (error) { return { ...known, problem: error.message, views: known?.views || ["raw"], text }; }
  }

  function tabulate(value, text, t) {
    const data = matrix(value, t);
    if (!data) return null;
    let { columns, rows } = data;
    const count = columns.length;
    if (!count || count > 24 || !columns.every(validName) || new Set(columns).size !== count ||
        !validRows(rows) || !rows.every(row => Array.isArray(row) && row.length === count && row.every(cell))) return null;
    const axes = ["x", "y", "z"].slice(0, count);
    if (!data.table && count <= 3 && axes.every(k => columns.includes(k))) {
      rows = rows.map(row => axes.map(k => row[columns.indexOf(k)]));
      columns = axes;
    }
    const views = [];
    if (count === 2 && rows.every(([, y]) => number(y))) {
      if (rows.every(([x]) => number(x))) {
        if (rows.length > 1 && rows.every(([x], i) => !i || x > rows[i - 1][0])) views.push("line");
        views.push("scatter", "bar");
      } else if (rows.every(([x]) => validName(x))) views.push("bar");
    }
    if (count === 3 && columns.every((k, i) => k === axes[i]) && rows.length <= 128 &&
        rows.every(row => row.every(v => number(v) && Math.abs(v) <= 1e9))) views.push("space");
    if (data.table) views.unshift("table");
    else views.push("table");
    return { columns, rows, views, text };
  }

  // The plot parser reads 1e-7 as 1*e - 7. Emit decimal literals only.
  function decimal(value) {
    const [mantissa, power] = String(Math.abs(value)).split("e-");
    return power ? (value < 0 ? "-" : "") + "0." + "0".repeat(Number(power) - 1) + mantissa.replace(".", "") : String(value);
  }
  function points({ rows }) {
    const view = ["x", "y", "z"].map((axis, i) => {
      const coords = rows.map(row => row[i]);
      const low = Math.min(...coords), high = Math.max(...coords);
      const pad = (high - low) * 0.1 || 1;
      return axis + " [" + decimal(low - pad) + ", " + decimal(high + pad) + "]";
    });
    return rows.map(row => "point (" + row.map(decimal).join(", ") + ")").join("\n") + "\nview " + view.join(" ");
  }
  return { analyze, points };
});
