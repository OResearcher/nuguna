/* A play parameter is the timeline for the whole step, including plots and live text. */
(function (root) {
  "use strict";

  function mount({ params, names, values, first, set, stop, start, clock, storage, t }) {
    const time = names.find(name => params.get(name).play);
    const range = params.get(time);
    const active = names.map(name => params.get(name));
    const store = storage && active.length <= 64 && names.every(n => /^[A-Za-z]\w{0,79}$/.test(n))
      ? root.StudyBoardPresets.create({ ...storage, params: active }) : null;
    let speed = 1;

    function label(row) {
      const sample = active.filter(p => Object.hasOwn(row.values, p.name));
      return sample.map(p => p.name + " = " + root.StudyPlot.formatValue(row.values[p.name])).join(" · ") + " · " + row.speed + "×";
    }
    function paint() { transport.update({ playing: clock.has(time), speed }); }
    function refreshPresets() {
      const presets = store ? store.list().map(row => ({ id: row.id, label: label(row) })) : null;
      transport.update({ presets });
    }
    function rate(next) {
      speed = next;
      clock.speed(next);
      paint();
    }
    function restore(next, rateValue) {
      stop();
      set(next, true, true);
      rate(rateValue);
    }
    function change(action) {
      try { action(); refreshPresets(); }
      catch { root.PR.toast(t("保存失败，请再试一次")); }
    }
    const transport = root.StudyBoardTransport.create({
      t,
      onToggle: () => clock.has(time) ? stop() : start(time),
      onStep(direction) {
        stop();
        const next = values[time] + direction * range.step;
        set({ [time]: Number(next.toPrecision(12)) }, true, true);
      },
      onReset: () => restore(first, 1),
      onSpeed: rate,
      onSave: () => { stop(); change(() => store.save(values, speed)); },
      onLoad(id) {
        const row = store.list().find(p => p.id === id);
        if (row) restore({ ...first, ...row.values }, row.speed);
        else refreshPresets();
      },
      onRemove: id => change(() => store.remove(id)),
    });
    paint();
    refreshPresets();
    return { el: transport.el, paint, destroy: transport.destroy,
      presets: () => store ? store.list() : [] };
  }
  root.StudyBoardSimulation = { mount };
})(typeof self !== "undefined" ? self : this);
