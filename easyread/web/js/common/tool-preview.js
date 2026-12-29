/* The current result stays in the dialog. Changing the view never runs a tool.
   The library loads the workbook's 3D engine only when a point cloud needs it. */
(function (PR) {
  "use strict";
  const { el, t, toolResult } = PR;
  let loading;
  function loadPlot() {
    if (window.StudyPlot) return Promise.resolve(window.StudyPlot);
    if (!loading) loading = new Promise((resolve, reject) => {
      const script = el("script", { src: "/web/vendor/study-plot.js" });
      script.onload = () => resolve(window.StudyPlot);
      script.onerror = () => { loading = null; script.remove(); reject(new Error("StudyPlot")); };
      document.head.append(script);
    });
    return loading;
  }

  // The page already carries KaTeX. A picture shows its formulas once, without live values.
  function tex(box, text) {
    window.katex.render(text, box, { throwOnError: false, strict: "ignore", trust: false });
  }

  function mount(host) {
    const labels = { picture: t("图形"), line: t("折线图"), scatter: t("散点图"), bar: t("柱状图"), space: t("三维散点图"),
      table: t("表格"), raw: t("原始输出") };
    const bar = el("div", { class: "tl-actions", role: "group", "aria-label": t("显示方式") });
    const panel = el("div", { class: "tl-panel" });
    const raw = el("pre", { id: "tlResult", tabindex: 0, hidden: true });
    const note = el("p", { class: "hint", role: "status", hidden: true });
    host.append(bar, note, panel, raw);
    let data, view, preferred, revision = 0, active;
    function release() {
      revision++;
      active?.destroy();
      active = null;
    }
    function clear() {
      release();
      data = view = null;
      host.hidden = raw.hidden = note.hidden = true;
      raw.textContent = "";
      bar.replaceChildren();
      panel.replaceChildren();
    }
    function select(next) {
      for (const button of bar.children) button.setAttribute("aria-pressed", String(button.dataset.view === next));
      view = next;
    }
    async function draw(next) {
      release();
      const token = revision;
      select(next);
      panel.hidden = next === "raw" || next === "number";
      raw.hidden = !panel.hidden;
      raw.classList.toggle("tl-number", next === "number");
      if (panel.hidden) return panel.replaceChildren();
      const back = el("div");
      const title = t("运行结果");
      try {
        if (next === "space") {
          if (!window.StudyPlot) panel.replaceChildren(el("p", { class: "hint", text: t("读取中…") }));
          const plot = await loadPlot();
          if (token !== revision) return;
          const box = el("div", { class: "bd-plot", role: "group", "aria-label": t("三维图，可以拖动旋转") });
          back.append(box, el("p", { class: "hint", text: t("三维图，可以拖动旋转") }));
          panel.replaceChildren(back);
          active = plot.mountPlot(box, { source: toolResult.points(data), height: 300 });
          active.flush();
          if (!active.errors().length && !active.problems().length) return;
        } else if (next === "picture") {
          back.className = "tl-picture";
          back.append(window.StudyPicture.figure(data.picture, { tex }).figure);
          panel.replaceChildren(back);
          await document.fonts.ready;
          if (token === revision && window.StudyBoardFit.of(back).length)
            back.append(el("p", { class: "hint", role: "status", text: t("图中有文字重叠或超出边框。数值可在“原始输出”中核对。") }));
          return;
        } else if (next !== "table") {
          active = window.StudyBoardResult.chart(back, { ...data, kind: next, title });
          if (active) return panel.replaceChildren(back);
        }
      } catch { if (token !== revision) return; }
      if (!data.views.includes("table")) return draw("raw");
      release();
      select("table");
      const table = el("div");
      window.StudyBoardResult.mount(table, { ...data, kind: "table", title }, t);
      if (next !== "table") table.prepend(el("p", { role: "status", text: t("无法绘图，已显示数据表。") }));
      panel.replaceChildren(table);
    }
    function show(text) {
      // Keep only one parsed value. Rendering another view or receiving the
      // same output again does not require reparsing or rebuilding the chart.
      host.removeAttribute("aria-busy");
      if (!host.hidden && text === raw.textContent) return;
      data = toolResult.analyze(text, t);
      const views = data?.views || ["raw"];
      const options = views.includes("table") || data?.picture ? [...views, "raw"] : [];
      const focus = bar.contains(document.activeElement);
      bar.replaceChildren(...options.map(key => {
        const button = el("button", { type: "button", class: "btn line sm", text: labels[key],
          onclick() { preferred = key; if (view !== key) draw(key); } });
        button.dataset.view = key;
        return button;
      }));
      bar.hidden = !options.length;
      note.hidden = !data?.problem;
      note.textContent = data?.problem ? t("工具画的图有错误，无法显示：{error}", { error: data.problem }) : "";
      raw.textContent = text;
      host.hidden = false;
      draw(options.includes(preferred) ? preferred : views[0]);
      if (focus) bar.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    return { clear, show };
  }

  // Coalesce edits, including edits during an asynchronous run. At most one
  // request is in flight and only the newest input can replace the front view.
  function live({ host, read, execute, say, running }) {
    const output = mount(host);
    let timer, pending = false, active = false, version = 0;
    function cancel() {
      version++;
      clearTimeout(timer);
      pending = false;
      if (host.hasAttribute("aria-busy")) { clear(); say(); }
    }
    function clear() {
      host.removeAttribute("aria-busy");
      output.clear();
    }
    async function drain() {
      if (active || !pending) return;
      pending = false;
      const token = version;
      active = true;
      try {
        const input = read();
        running(true);
        const text = await execute(input);
        if (token === version) {
          output.show(text);
          say(t("运行完成"));
        }
      } catch (error) {
        if (token === version) { clear(); say(error.message, true); }
      } finally {
        active = false;
        running(false);
        if (pending) drain();
      }
    }
    function changed(auto) {
      clearTimeout(timer);
      version++;
      pending = false;
      if (!auto) { clear(); say(); return; }
      host.setAttribute("aria-busy", "true");
      say(t("正在更新…"));
      timer = setTimeout(() => { pending = true; drain(); }, 350);
    }
    return { changed, cancel, show: output.show, clear, destroy() { cancel(); clear(); } };
  }
  PR.toolPreview = { mount, live };
})(window.PR);
