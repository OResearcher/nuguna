/* 문제를 바꾸지 않고 같은 축에서 한 조건씩 비교한다. */
(function (PR) {
  "use strict";
  const states = new WeakMap();
  const n = value => {
    const x = Number(value);
    return x && (Math.abs(x) >= 10000 || Math.abs(x) < .01) ? x.toExponential(2) :
      x.toLocaleString("ko-KR", { maximumSignificantDigits: 4 });
  };
  function rise(root, data, state) {
    const { frames } = data;
    if (frames.length !== 3 || !frames.every(f => Array.isArray(f?.curve) &&
        f.curve.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) &&
        [f.x, f.y, f.at].every(Number.isFinite))) return;
    const x = t => 60 + 392 * t, y = v => 186 - 152 * v;
    const curve = f => f.curve.map(([t, v]) => x(t).toFixed(2) + "," + y(v).toFixed(2)).join(" ");
    root.innerHTML = `
      <div class="sx-label">전류가 늘어나는 빠르기 <small>직류 전원 예시</small></div>
      <div class="sx-controls st-glass" role="group" aria-label="회로 조건">
        <button type="button">처음 · 5 V</button><button type="button">전압 2배</button><button type="button">저항 2배</button>
      </div>
      <svg viewBox="0 0 474 230" role="img" aria-label="시간에 따른 실제 전류와 처음 빠르기의 점선"></svg>
      <div class="sx-key">실선은 실제 전류 · 점선은 처음 기울기를 이은 선</div>
      <div class="sx-results" aria-live="polite"></div>`;
    function show(i) {
      state.index = i;
      const f = frames[i], a = x(f.x), b = y(f.y);
      root.querySelectorAll("button").forEach((btn, k) => btn.setAttribute("aria-pressed", String(i === k)));
      root.querySelector("svg").innerHTML = `
        <g fill="none" stroke="currentColor" opacity=".3"><path d="M60 26 V186 H458"/>
        <path stroke-dasharray="3 4" d="M60 ${b} H452"/></g>
        <text x="60" y="18">전류 (mA)</text><text x="452" y="216" text-anchor="end">시간 (ms)</text>
        <text x="52" y="${b + 5}" textLength="${Math.min(54, n(f.height).length * 10)}" lengthAdjust="spacingAndGlyphs" text-anchor="end">${n(f.height)}</text>
        <text x="52" y="191" text-anchor="end">0</text>
        ${i ? '<polyline points="' + curve(frames[0]) + '" fill="none" stroke="currentColor" stroke-width="2" opacity=".3"/>' : ""}
        <path d="M60 186 L${a} ${b}" stroke="var(--st-a)" stroke-width="2.5" stroke-dasharray="6 4"/>
        <polyline points="${curve(f)}" fill="none" stroke="var(--st-t)" stroke-width="3"/>
        <path d="M${a} ${b} V186" stroke="currentColor" stroke-dasharray="2 3"/>
        <circle cx="${a}" cy="${b}" r="4" fill="var(--st-a)"/>
        <circle cx="${a}" cy="${y(f.at)}" r="5" fill="var(--st-t)"/>
        <text x="${a}" y="207" text-anchor="middle">τ = ${n(f.time)}</text>`;
      const msg = ["점선이 끝 높이에 닿을 때 실제 전류는 끝값의 약 63%예요.",
        "도착할 높이도 처음 빠르기도 두 배라 시간은 그대로예요.",
        "처음 빠르기는 그대로인데 도착할 높이가 절반이라 시간도 절반이에요."][i];
      root.querySelector(".sx-results").innerHTML = `
        <p><b>${n(f.volts)} V · ${n(f.ohms)} Ω</b>에서 끝 높이 ${n(f.height)} mA를 처음 빠르기 ${n(f.rate)} mA/ms로 나누면 <b>${n(f.time)} ms</b>예요. ${msg}</p>
        <div class="sx-ratio"></div>
        <small>이때 실제 전류 ${n(f.actual)} mA · 저항 ${n(f.vr)} V + 코일 ${n(f.vl)} V${i ? " · 회색은 처음 곡선" : ""}</small>`;
    }
    root.querySelectorAll("button").forEach((btn, i) => { btn.onclick = () => show(i); });
    show(state.index);
  }

  function coil(root, data, state) {
    if (data.frames.length !== 2 || !data.frames.every(f => typeof f?.right === "boolean")) return;
    root.innerHTML = `<div class="sx-label">코일과 관찰 방향 <small>원문과 별개의 예시</small></div>
      <div class="sx-controls st-glass">
        <button type="button">뒤에서 보기</button><button type="button">전류 반전</button><button type="button">처음으로</button>
      </div><div class="sx-view"></div><p aria-live="polite"></p>`;
    const [back, flip, reset] = root.querySelectorAll("button");
    const view = root.querySelector(".sx-view");
    let draw;
    function show() {
      const right = data.frames[Number(state.flip)].right;
      const arrow = right !== state.back ? "→" : "←";
      back.setAttribute("aria-pressed", String(state.back));
      flip.setAttribute("aria-pressed", String(state.flip));
      root.querySelector("p").textContent = (state.back ? "뒤" : "앞") + "에서 보면 자기장은 " + arrow +
        ". 지금 코일 안의 자기장은 " + (right ? "B" : "A") + " 쪽이에요. 시점만 돌려도 향하는 끝은 같아요.";
      if (draw) draw(right, state.back);
      else view.textContent = (state.back ? "B" : "A") + "　전류 " + (right !== state.back ? "↓" : "↑") +
        " · 자기장 " + arrow + "　" + (state.back ? "A" : "B");
    }
    back.onclick = () => { state.back = !state.back; show(); };
    flip.onclick = () => { state.flip = !state.flip; show(); };
    reset.onclick = () => { state.flip = state.back = false; show(); };
    show();
    import("/web/vendor/study-coil.js").then(mod => {
      if (!view.isConnected) return;
      draw = mod.coil(view, () => { draw = null; show(); });
      show();
    }).catch(() => show());
  }

  function trace(root, data, state, graph) {
    const holder = root.closest(".st-read-step")?.querySelector(".st-fig svg");
    const { frames, labels } = data;
    if (!holder || !graph || !Array.isArray(labels) || !frames.length ||
        !frames.every(row => Array.isArray(row) && row.length === labels.length + 1 && row.every(Number.isFinite))) return;
    const { X, Y, top, bottom } = PR.studyFigures.plot(graph);
    const number = v => v.toLocaleString("ko-KR", { maximumSignificantDigits: 5 });
    const paths = holder.querySelectorAll("path.ln:not(.thin)");
    if (paths.length !== labels.length) return;
    const mark = document.createElementNS(holder.namespaceURI, "g");
    holder.appendChild(mark);
    root.innerHTML = '<label class="sx-label"><span></span><output></output></label>' +
      '<input type="range" min="0" step="1"><div class="sx-controls st-glass" role="group" aria-label="곡선 강조"></div>';
    const range = root.querySelector("input"), group = root.querySelector(".sx-controls");
    root.querySelector("span").textContent = data.x;
    range.max = frames.length - 1;
    range.value = state.index;
    range.setAttribute("aria-label", data.x);
    const buttons = labels.map((name, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.style.setProperty("--curve-color", getComputedStyle(paths[i]).stroke);
      button.onclick = () => { state.selected = state.selected === i ? null : i; show(); };
      group.appendChild(button);
      return button;
    });
    function show() {
      state.index = Number(range.value);
      const [x, ...ys] = frames[state.index];
      const px = X(x);
      root.querySelector("output").textContent = number(x);
      range.setAttribute("aria-valuetext", [number(x), ...labels.map((key, i) => key + " " + number(ys[i]))].join(", "));
      mark.innerHTML = '<path d="M' + px + ' ' + top + 'V' + bottom + '" stroke="currentColor" stroke-width="2" stroke-dasharray="5 5"/>';
      buttons.forEach((button, i) => {
        const selected = state.selected === i;
        const visible = selected || state.selected == null;
        paths[i].style.opacity = visible ? "1" : ".18";
        button.textContent = labels[i] + " " + number(ys[i]);
        button.setAttribute("aria-pressed", String(selected));
        if (visible) {
          const dot = document.createElementNS(holder.namespaceURI, "circle");
          dot.setAttribute("cx", px);
          dot.setAttribute("cy", Y(ys[i]));
          dot.setAttribute("r", selected ? 12 : 8);
          dot.setAttribute("fill", getComputedStyle(paths[i]).stroke);
          mark.appendChild(dot);
        }
      });
    }
    range.oninput = show;
    show();
  }

  PR.studyExperiment = {
    mount(root, lesson) {
      const data = lesson.explanation?.experiment;
      if (!root || !data || !Array.isArray(data.frames)) return;
      const state = states.get(lesson) || { index: 0, back: false, flip: false };
      states.set(lesson, state);
      if (data.kind === "rl") rise(root, data, state);
      if (data.kind === "coil") coil(root, data, state);
      if (data.kind === "trace") {
        trace(root, data, state, lesson.scenes.find(s => s.id === data.scene)?.fig);
      }
    }
  };
})(window.PR);
