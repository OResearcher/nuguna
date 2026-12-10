/* Library inspector width is a local preference, independent of the selected paper. */
(function (PR) {
  "use strict";
  const shell = PR.$(".lib"), listArea = PR.$(".main"), rail = PR.$(".ng-library-rail");
  const grip = PR.$("#libraryDetailGrip");
  const wide = matchMedia("(min-width: 1101px)");
  const compact = matchMedia("(max-width: 640px)");
  const key = "nuguna-library-detail-width";
  const MIN = 320, DEFAULT = 356, MAX = 680, LIST_MIN = 360, OVERLAY_GAP = 72;
  const stored = PR.ls.get(key, DEFAULT);
  let preferred = Number.isFinite(stored) ? Math.max(MIN, Math.min(MAX, Math.round(stored))) : DEFAULT;
  let effective = DEFAULT, max = MAX, drag = null;

  function fit(width = drag?.draft ?? preferred) {
    const railWidth = wide.matches ? Math.max(0, listArea.offsetLeft) : 0;
    const reserve = wide.matches ? railWidth + LIST_MIN : OVERLAY_GAP;
    max = Math.max(MIN, Math.min(MAX, shell.clientWidth - reserve));
    const next = Math.max(MIN, Math.min(max, Math.round(width)));
    if (next !== effective || !shell.style.getPropertyValue("--detail-w")) {
      effective = next;
      shell.style.setProperty("--detail-w", effective + "px");
    }
    grip.setAttribute("aria-valuemax", String(max));
    grip.setAttribute("aria-valuenow", String(effective));
    grip.setAttribute("aria-valuetext", effective + " px");
  }

  function save(width) {
    preferred = width;
    PR.ls.set(key, width);
    fit();
  }

  function endDrag(commit) {
    if (!drag) return;
    const { id, startWidth } = drag;
    drag = null;
    shell.classList.remove("ng-detail-resizing");
    if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
    if (commit && effective !== startWidth) save(effective);
    else fit();
  }

  grip.addEventListener("pointerdown", e => {
    if (e.button !== 0 || drag || compact.matches) return;
    fit();
    drag = { id: e.pointerId, x: e.clientX, startWidth: effective, draft: effective };
    grip.setPointerCapture(e.pointerId);
    grip.focus({ preventScroll: true });
    shell.classList.add("ng-detail-resizing");
    e.preventDefault();
  });
  grip.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    drag.draft = drag.startWidth + drag.x - e.clientX;
    fit();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    grip.addEventListener(name, e => {
      if (drag?.id === e.pointerId) endDrag(name === "pointerup");
    });
  }
  grip.addEventListener("dblclick", () => save(DEFAULT));
  grip.addEventListener("keydown", e => {
    if (compact.matches) return;
    if (drag && e.key === "Escape") {
      e.preventDefault(); endDrag(false); return;
    }
    if (drag || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = e.shiftKey ? 48 : 16;
    const target = { ArrowLeft: effective + step, ArrowRight: effective - step, Home: MIN, End: max, Enter: DEFAULT }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    if (e.key === "Enter") { save(DEFAULT); return; }
    fit(target);
    save(effective);
  });

  const observer = new ResizeObserver(() => fit());
  observer.observe(shell);
  observer.observe(rail);
  wide.addEventListener("change", () => fit());
  compact.addEventListener("change", () => {
    if (compact.matches) {
      endDrag(false);
      if (document.activeElement === grip) PR.$("#detail .detail-close")?.focus({ preventScroll: true });
    }
    fit();
  });
  fit();
})(window.PR);
