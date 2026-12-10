/* Outline and reading dock have independent, device-local widths. */
(function (PR) {
  "use strict";
  const body = document.body, root = document.documentElement;
  const desktop = matchMedia("(min-width: 761px)");
  let active = null;
  const dockOnLeft = () => body.classList.contains("dock-left");

  // Reflow the reading lane without losing the current paragraph or the PDF zoom.
  function anchorPosition() {
    const anchor = PR.readingBlock?.();
    const node = anchor && (PR.webBlockHost?.(anchor) || document.getElementById("b-" + anchor));
    const before = node ? (PR.webRect?.(node) || node.getBoundingClientRect()).top : 0;
    return { node, before };
  }
  function relayout({ node, before }) {
    PR.fitWide(); PR.renderMargin();
    if (node?.isConnected) window.scrollBy(0, (PR.webRect?.(node) || node.getBoundingClientRect()).top - before);
    if (PR.dockVisible("pages") && PR.refreshPages) PR.refreshPages();
  }

  function bind({ host, pane, className, key, variable, name, min, ceiling, reserve, defaultWidth, direction, keepsPlace }) {
    const stored = PR.ls.get(key, 0);
    let preferred = Number.isFinite(stored) && stored > 0 ? Math.max(min, Math.min(ceiling, Math.round(stored))) : 0;
    let width = 0, max = ceiling, drag = null;
    const grip = PR.el("div", {
      class: className, title: PR.t("拖动调整宽度，双击或按 Enter 恢复默认。"),
      role: "separator", tabindex: "0", "aria-label": name, "aria-orientation": "vertical",
      "aria-controls": pane.id, "aria-valuemin": String(min),
      "aria-keyshortcuts": "ArrowLeft ArrowRight Home End Enter"
    });
    host.appendChild(grip);

    function fit(requested = drag?.draft ?? preferred) {
      max = Math.max(min, Math.min(ceiling, root.clientWidth - reserve));
      const fallback = Math.round(defaultWidth(root.clientWidth));
      width = Math.max(min, Math.min(max, Math.round(requested || fallback)));
      if (!desktop.matches || (!requested && width === fallback)) root.style.removeProperty(variable);
      else if (root.style.getPropertyValue(variable) !== width + "px") root.style.setProperty(variable, width + "px");
      grip.setAttribute("aria-valuemax", String(max));
      grip.setAttribute("aria-valuenow", String(width));
      grip.setAttribute("aria-valuetext", width + " px");
      return width;
    }
    function save(next) {
      preferred = next;
      PR.ls.set(key, next);
      fit();
    }
    function finish(commit) {
      if (!drag) return;
      const { id, startWidth, position } = drag;
      drag = null; active = null;
      body.classList.remove("resizing"); grip.classList.remove("is-resizing");
      if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
      if (commit && width !== startWidth) save(width);
      else fit();
      if (position) relayout(position);
    }
    function alter(target, reset = false) {
      const position = keepsPlace ? anchorPosition() : null;
      save(reset ? 0 : fit(target));
      if (position) relayout(position);
    }

    grip.addEventListener("focus", () => fit());
    grip.addEventListener("pointerdown", e => {
      if (e.button !== 0 || active || !desktop.matches) return;
      fit();
      drag = { id: e.pointerId, x: e.clientX, startWidth: width, draft: width, sign: direction(),
        position: keepsPlace ? anchorPosition() : null };
      active = grip;
      grip.setPointerCapture(e.pointerId);
      grip.focus({ preventScroll: true });
      body.classList.add("resizing"); grip.classList.add("is-resizing");
      e.preventDefault();
    });
    grip.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      // A nonpositive draft must clamp at the minimum, not select the automatic width.
      drag.draft = Math.max(min, drag.startWidth + drag.sign * (e.clientX - drag.x));
      fit();
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      grip.addEventListener(name, e => { if (drag?.id === e.pointerId) finish(name === "pointerup"); });
    }
    grip.addEventListener("dblclick", () => alter(0, true));
    grip.addEventListener("keydown", e => {
      if (!desktop.matches) return;
      if (active === grip && e.key === "Escape") {
        e.preventDefault(); e.stopPropagation(); finish(false); return;
      }
      if (active || e.ctrlKey || e.metaKey || e.altKey) return;
      const step = (e.shiftKey ? 48 : 16) * direction();
      const target = { ArrowLeft: width - step, ArrowRight: width + step, Home: min, End: max, Enter: 0 }[e.key];
      if (target === undefined) return;
      e.preventDefault(); e.stopPropagation();
      alter(target, e.key === "Enter");
    });
    window.addEventListener("resize", () => fit());
    desktop.addEventListener("change", () => {
      if (!desktop.matches) finish(false);
      if (!desktop.matches && document.activeElement === grip) {
        const control = pane.id === "drawer" ? "[data-close-drawer]" : '[data-act="dock"]';
        PR.$(control)?.focus({ preventScroll: true });
      }
      fit();
    });
    fit();
  }

  bind({
    host: body, pane: PR.$("#readerDock"), className: "panel-grip reader-width-grip",
    key: "easyread-panel-w", variable: "--side-w", name: PR.t("调整侧栏宽度"),
    min: 320, ceiling: 920, reserve: 420, defaultWidth: w => Math.min(w * .44, 720),
    direction: () => dockOnLeft() ? 1 : -1, keepsPlace: true
  });
  const outline = PR.$("#drawer");
  bind({
    host: outline, pane: outline, className: "drawer-width-grip reader-width-grip",
    key: "nuguna-reader-outline-width", variable: "--outline-w", name: PR.t("调整目录宽度"),
    min: 256, ceiling: 580, reserve: 260, defaultWidth: () => 348,
    direction: () => 1, keepsPlace: false
  });
})(window.PR);
