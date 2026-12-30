# 대화형 실험 2 — 평면 그림(Canvas): 물결, 입자, 지도처럼 점과 선이 많은 장면
글과 버튼은 HTML, 많은 점과 선만 Canvas 에 그립니다. Canvas 속 글자는 확대하거나 소리로 읽을 수 없으니 중요한 수치는 꼭 HTML 에도 적습니다. 도형이 몇십 개뿐이면 보드의 `svg` 칸이 낫습니다.

- 상태 하나에서 화면 전체를 다시 그리는 `draw()` 하나를 둡니다. 값이 바뀔 때마다 부르고, 파일 끝에서 한 번 바로 부릅니다. 첫 그림을 `requestAnimationFrame` 이나 타이머 뒤로 미루면 대표 화면이 비어 찍힐 수 있습니다.
- 크기는 화면에서 재고 `devicePixelRatio` 를 곱해 선명하게 합니다. 창 크기가 바뀌면 다시 그립니다.
- 물리 좌표를 화면 좌표로 바꾸는 함수를 하나만 둡니다. 화면의 y 는 아래로 커집니다. 값을 바꿔도 눈금을 고정해야 크기를 비교할 수 있습니다.
- 색은 CSS 변수에서 읽어 밝은 화면과 어두운 화면에 모두 맞춥니다. 색만으로 구별하지 않고 선 모양이나 이름을 함께 씁니다.
- 무작위가 필요하면 씨앗을 고정한 함수를 써서 볼 때마다 같은 그림이 나오게 합니다. `Math.random()` 과 지금 시각으로 첫 화면을 정하지 않습니다.
- 점이 수천 개면 한 번의 `beginPath()` 에 모아 그리고, 계산이 무거우면 `program` 으로 미리 구한 표를 `data.js` 에 넣습니다.

그대로 돌아가는 예입니다. 두 물결의 어긋남을 바꾸며 더한 물결의 크기를 봅니다.
```html index.html
<label for="shift">두 물결의 어긋남 <output id="shiftValue">0°</output></label>
<input id="shift" type="range" min="0" max="180" step="15" value="60">
<canvas id="view" role="img" aria-label="두 물결과 더한 물결"></canvas>
<p>가는 실선과 점선을 더하면 굵은 선이에요. 더한 물결의 높이: <output id="height">0</output></p>
```
```css style.css
:root { color-scheme: light dark; --bg: #fbfaf7; --ink: #24211d; --one: #2459b8; --sum: #b5470b; }
@media (prefers-color-scheme: dark) { :root { --bg: #1d1c1a; --ink: #eeeae3; --one: #8db4ff; --sum: #ff9d5c; } }
body { margin: 0; padding: 16px; background: var(--bg); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
canvas, input { display: block; width: 100%; }
canvas { height: 280px; }
```
```js main.js
(() => {
  const at = id => document.getElementById(id);
  const canvas = at("view"), pen = canvas.getContext("2d");

  function draw() {
    const shift = Number(at("shift").value) * Math.PI / 180;
    const width = canvas.clientWidth, height = canvas.clientHeight, ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const color = name => getComputedStyle(document.documentElement).getPropertyValue(name);
    const toY = value => height / 2 - value * height / 4.6; // 눈금은 늘 -2.3 부터 2.3 까지

    function curve(wave, stroke, thick, dash) {
      pen.beginPath();
      for (let x = 0; x <= width; x += 2) pen.lineTo(x, toY(wave(4 * Math.PI * x / width)));
      pen.strokeStyle = stroke;
      pen.lineWidth = thick;
      pen.setLineDash(dash);
      pen.stroke();
    }

    curve(x => Math.sin(x), color("--one"), 1.5, []);
    curve(x => Math.sin(x + shift), color("--one"), 1.5, [6, 5]);
    curve(x => Math.sin(x) + Math.sin(x + shift), color("--sum"), 4, []);
    at("shiftValue").textContent = at("shift").value + "°";
    at("height").textContent = (2 * Math.abs(Math.cos(shift / 2))).toFixed(2);
  }

  at("shift").addEventListener("input", draw);
  window.addEventListener("resize", draw);
  draw();
})();
```
확인: 0° 면 2.00, 120° 면 1.00, 180° 면 0.00 이어야 합니다.
