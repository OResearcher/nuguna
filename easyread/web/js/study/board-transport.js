/* Board simulation transport: play/pause, single steps, speed, reset and saved experiment settings.
   It only owns the controls; the board keeps the timeline slider and live values.
   DOM is built with native buttons and a native select. No dependencies. */
(function (root) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SPEEDS = [0.25, 0.5, 1, 2];
  const ICONS = {
    play: ["M8 5.2 19 12 8 18.8z"],
    pause: ["M8.5 5.5v13M15.5 5.5v13"],
    back: ["M16.5 6.5 10 12l6.5 5.5M7.5 6.5v11"],
    forward: ["M7.5 6.5 14 12l-6.5 5.5M16.5 6.5v11"],
    reset: ["M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5V9H9"],
    save: ["M6 4h12v16l-6-3.5L6 20z", "M12 7.5v5M9.5 10h5"],
    open: ["M3.5 7.5h6l2 2h9v9h-17z"],
    remove: ["M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 10.5v6M14 10.5v6"],
  };

  function create(options) {
    const opts = options && typeof options === "object" ? options : {};
    const t = typeof opts.t === "function" ? opts.t : (s) => s;
    const doc = root.document;
    if (!doc) throw new Error("StudyBoardTransport.create needs a document");

    const call = (name, ...args) => {
      const fn = opts[name];
      if (typeof fn === "function") fn(...args);
    };

    const words = {
      play: t("播放"),
      pause: t("暂停"),
      back: t("后退一步"),
      forward: t("前进一步"),
      reset: t("重置"),
      speed: t("速度"),
      controls: t("模拟控制"),
      settings: t("实验设置"),
      save: t("保存"),
      saveTitle: t("保存当前实验设置"),
      saved: t("已保存的设置"),
      reopen: t("重新打开"),
      remove: t("删除"),
    };

    const el = (tag, cls) => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      return node;
    };

    function icon(name, extra) {
      const wrap = el("span", "bt-icon" + (extra ? " " + extra : ""));
      wrap.setAttribute("aria-hidden", "true");
      const svg = doc.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      ICONS[name].forEach((d) => {
        const path = doc.createElementNS(SVG_NS, "path");
        path.setAttribute("d", d);
        svg.appendChild(path);
      });
      wrap.appendChild(svg);
      return wrap;
    }

    const elRoot = el("div", "bt");
    elRoot.setAttribute("role", "group");
    elRoot.setAttribute("aria-label", words.controls);
    elRoot.setAttribute("data-bt-root", "");
    elRoot.setAttribute("data-bt-playing", "false");

    /* ---------- playback ---------- */
    const playback = el("div", "bt-playback");
    playback.setAttribute("role", "group");

    const makeButton = (action, cls) => {
      const button = el("button", "bt-btn" + (cls ? " " + cls : ""));
      button.type = "button";
      button.setAttribute("data-bt-action", action);
      return button;
    };

    const stepBack = makeButton("step-back", "bt-step");
    stepBack.setAttribute("aria-label", words.back);
    stepBack.title = words.back;
    stepBack.appendChild(icon("back"));

    const toggle = makeButton("toggle", "bt-toggle");
    const playIcon = icon("play", "bt-icon-play");
    const pauseIcon = icon("pause", "bt-icon-pause");
    pauseIcon.hidden = true;
    toggle.appendChild(playIcon);
    toggle.appendChild(pauseIcon);

    const stepForward = makeButton("step-forward", "bt-step");
    stepForward.setAttribute("aria-label", words.forward);
    stepForward.title = words.forward;
    stepForward.appendChild(icon("forward"));

    playback.appendChild(stepBack);
    playback.appendChild(toggle);
    playback.appendChild(stepForward);

    /* ---------- speed ---------- */
    const speedLabel = el("label", "bt-speed");
    const speedText = el("span", "bt-speed-label");
    speedText.textContent = words.speed;
    const speedSelect = el("select", "input bt-select bt-speed-select");
    speedSelect.setAttribute("data-bt-role", "speed");
    speedSelect.setAttribute("aria-label", words.speed);
    SPEEDS.forEach((value) => {
      const option = el("option");
      option.value = String(value);
      option.textContent = String(value) + "×";
      speedSelect.appendChild(option);
    });
    speedSelect.value = "1";
    speedLabel.appendChild(speedText);
    speedLabel.appendChild(speedSelect);

    /* ---------- reset ---------- */
    const reset = makeButton("reset", "bt-reset");
    reset.setAttribute("aria-label", words.reset);
    reset.title = words.reset;
    reset.appendChild(icon("reset"));

    /* ---------- saved experiment settings ---------- */
    const saved = el("div", "bt-saved");
    saved.setAttribute("role", "group");
    saved.setAttribute("aria-label", words.settings);
    saved.setAttribute("data-bt-role", "saved");

    const save = makeButton("save", "bt-btn-text bt-save");
    save.setAttribute("aria-label", words.saveTitle);
    save.title = words.saveTitle;
    save.appendChild(icon("save"));
    const saveText = el("span", "bt-label");
    saveText.textContent = words.save;
    save.appendChild(saveText);

    const presets = el("select", "input bt-select bt-preset-select");
    presets.setAttribute("data-bt-role", "presets");
    presets.setAttribute("aria-label", words.saved);
    presets.title = words.saved;

    const load = makeButton("load", "bt-load");
    load.setAttribute("aria-label", words.reopen);
    load.title = words.reopen;
    load.disabled = true;
    load.appendChild(icon("open"));

    const remove = makeButton("remove", "bt-remove");
    remove.setAttribute("aria-label", words.remove);
    remove.title = words.remove;
    remove.disabled = true;
    remove.appendChild(icon("remove"));

    saved.appendChild(save);
    saved.appendChild(presets);
    saved.appendChild(load);
    saved.appendChild(remove);

    elRoot.appendChild(playback);
    elRoot.appendChild(speedLabel);
    elRoot.appendChild(reset);
    elRoot.appendChild(saved);

    /* ---------- state ---------- */
    const state = { playing: false, speed: 1, presets: [], selected: "" };
    let dead = false;

    const paintPlaying = () => {
      const label = state.playing ? words.pause : words.play;
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
      toggle.setAttribute("data-bt-state", state.playing ? "playing" : "paused");
      playIcon.hidden = state.playing;
      pauseIcon.hidden = !state.playing;
      elRoot.setAttribute("data-bt-playing", state.playing ? "true" : "false");
    };
    const paintSpeed = () => {
      speedSelect.value = String(state.speed);
      elRoot.setAttribute("data-bt-speed", String(state.speed));
    };
    const paintPresetButtons = () => {
      const chosen = !!state.selected;
      load.disabled = !chosen;
      remove.disabled = !chosen;
    };
    function setPresets(value) {
      if (!Array.isArray(value)) {
        state.presets = null;
        state.selected = "";
        saved.hidden = true;
        presets.disabled = true;
        paintPresetButtons();
        return;
      }
      const rows = value.filter((item) => item && item.id != null && String(item.id) !== "");
      if (state.presets && rows.length && !state.presets.some(row => row.id === rows[0].id))
        state.selected = String(rows[0].id);
      state.presets = rows;
      saved.hidden = false;
      while (presets.firstChild) presets.removeChild(presets.firstChild);
      const placeholder = el("option");
      placeholder.value = "";
      placeholder.textContent = words.saved;
      presets.appendChild(placeholder);
      rows.forEach((item) => {
        const option = el("option");
        const id = String(item.id);
        option.value = id;
        option.textContent = item.label != null && String(item.label) !== "" ? String(item.label) : id;
        presets.appendChild(option);
      });
      const ids = rows.map((item) => String(item.id));
      if (!ids.includes(state.selected)) state.selected = "";
      presets.value = state.selected;
      presets.disabled = rows.length === 0;
      paintPresetButtons();
    }

    function update(next) {
      if (dead || !next || typeof next !== "object") return;
      if ("playing" in next) {
        state.playing = !!next.playing;
        paintPlaying();
      }
      if ("speed" in next) {
        const speed = Number(next.speed);
        if (SPEEDS.includes(speed)) {
          state.speed = speed;
          paintSpeed();
        }
      }
      if ("presets" in next) setPresets(next.presets);
    }

    /* ---------- events ---------- */
    stepBack.addEventListener("click", () => { if (!dead) call("onStep", -1); });
    stepForward.addEventListener("click", () => { if (!dead) call("onStep", 1); });
    toggle.addEventListener("click", () => { if (!dead) call("onToggle"); });
    reset.addEventListener("click", () => { if (!dead) call("onReset"); });
    speedSelect.addEventListener("change", () => {
      if (dead) return;
      const speed = Number(speedSelect.value);
      if (!SPEEDS.includes(speed)) return;
      state.speed = speed;
      paintSpeed();
      call("onSpeed", speed);
    });
    save.addEventListener("click", () => { if (!dead) call("onSave"); });
    presets.addEventListener("change", () => {
      if (dead) return;
      state.selected = presets.value || "";
      paintPresetButtons();
    });
    load.addEventListener("click", () => {
      if (!dead && state.selected) call("onLoad", state.selected);
    });
    remove.addEventListener("click", () => {
      if (!dead && state.selected) call("onRemove", state.selected);
    });

    paintPlaying();
    paintSpeed();
    setPresets([]);

    return {
      el: elRoot,
      update,
      destroy() {
        if (dead) return;
        dead = true;
        if (typeof elRoot.remove === "function") elRoot.remove();
        else if (elRoot.parentNode) elRoot.parentNode.removeChild(elRoot);
      },
    };
  }

  root.StudyBoardTransport = { create };
})(typeof window !== "undefined" ? window : typeof self !== "undefined" ? self : this);
