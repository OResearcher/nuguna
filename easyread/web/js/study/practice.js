/* Learner-only controls. The validation room renders the source without these tools.
   A comparison owns its plots only while open; never move an interactive plot between hosts. */
(function (root) {
  "use strict";
  function element(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function controls({ first, values, step, live, t, Plot, stop, presets, ask }) {
    const params = step.env.params.filter(p => step.uses.includes(p.name));
    const format = Plot.formatValue;
    let close = null;
    function changes(bar) {
      const line = element("div", "bd-change");
      bar.append(line);
      live(() => {
        const diff = params.filter(p => values[p.name] !== first[p.name]).map(p => {
          const a = first[p.name], b = values[p.name], ratio = b / a;
          const factor = a > 0 && b > 0 && Number.isFinite(ratio) ? " (×" + format(ratio) + ")" : "";
          return (p.label || p.name) + " " + format(a) + " → " + format(b) + factor;
        });
        line.hidden = !diff.length;
        line.textContent = diff.join("  ·  ");
      });
    }

    function plot(box, cell) {
      const button = element("button", "bd-link bd-compare", params.length ? t("放大并对比") : t("放大图表"));
      button.type = "button";
      box.append(button);
      button.addEventListener("click", () => {
        if (close) close();
        const time = params.find(p => p.play);
        if (time) stop();
        const dialog = element("dialog", "st-comparison");
        const title = element("h2", "", t("图表详情"));
        const exit = element("button", "st-quiet", t("关闭"));
        const body = element("div", "st-pair");
        const top = element("div", "st-comparison-head");
        dialog.setAttribute("aria-label", title.textContent);
        top.append(title, exit);
        dialog.append(top, body);
        document.body.append(dialog);
        const plots = [];
        const changed = params.filter(p => values[p.name] !== first[p.name]);
        // Both buffers become writable during playback. Keep the lesson's reset state private.
        const frames = time || changed.length ? [{ ...first }, { ...values }] : [{ ...values }];
        const hosts = frames.map((v, i) => {
          const figure = element("figure", "");
          const label = frames.length === 2 && i === 0 ? t("初始值") : t("当前值");
          const info = changed.map(p => (p.label || p.name) + " " + format(v[p.name])).join(" · ");
          const host = element("div", "bd-plot");
          figure.append(element("figcaption", "", info ? label + " · " + info : label), host);
          body.append(figure);
          return host;
        });
        let comparison, disposed = false;
        const dispose = () => {
          if (disposed) return;
          disposed = true;
          comparison?.destroy();
          plots.forEach(p => p.destroy());
          dialog.remove();
          close = null;
        };
        close = dispose;
        exit.addEventListener("click", () => dialog.close());
        dialog.addEventListener("close", dispose, { once: true });
        dialog.showModal();
        hosts.forEach((host, i) => {
          plots.push(Plot.mountPlot(host, { source: cell.source, defines: cell.defines, values: frames[i],
            height: time ? 270 : Math.max(270, Math.min(540, Math.round(root.innerHeight * .56))) }));
        });
        if (time) comparison = root.StudyBoardComparison.mount({
          dialog, body, plots, frames, params, time, presets: presets(), ask, cell, step, t, element, Plot,
        });
      });
    }
    return { changes, plot, destroy: () => close?.() };
  }
  root.StudyPractice = { controls };
})(window);
