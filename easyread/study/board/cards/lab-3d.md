# 대화형 실험 3 — 입체 장면(Three.js): 도는 장치, 자기장, 앞뒤가 뜻을 가지는 방향
`preview` 에 `"libraries": ["three"]` 를 주면 전역 `THREE` 를 쓸 수 있습니다. 지금 쓸 수 있는 것은 `packages` 가 알려 줍니다. `import` 나 CDN 은 되지 않고, `OrbitControls`, 모델 파일 읽기, 글꼴 도형처럼 본체에 없는 것도 없습니다. 둘러보기는 아래 예처럼 슬라이더나 짧은 끌기 코드로 만듭니다.

- 첫 화면은 파일 끝에서 `renderer.render(scene, camera)` 를 바로 불러 그립니다. 되풀이는 배우는 사람이 "움직이기"를 누른 뒤에만 합니다.
- 보여 줄 방향이 겹치지 않게 카메라를 비스듬히 둡니다. 화면 속 오른쪽과 위가 식의 어느 축인지 축 화살과 이름으로 알립니다.
- 빛은 `HemisphereLight` 하나와 `DirectionalLight` 하나면 충분합니다. 배경은 `alpha: true` 로 비워 CSS 색이 비치게 합니다. 그림자, 후처리, 큰 그림 무늬는 쓰지 않습니다.
- 같은 모양은 `geometry` 와 `material` 을 나눠 씁니다. 개수가 바뀌면 가장 많은 만큼 한 번 만들고 `visible` 로 켜고 끕니다. 값이 바뀔 때마다 새로 만들어야 하면 옛것을 `dispose()` 합니다.
- `setPixelRatio` 는 2를 넘기지 않습니다. 똑같은 물체가 수백 개면 `InstancedMesh` 를 씁니다.
- 색 무늬(`CanvasTexture`)로 이름표를 만들면 `colorSpace = THREE.SRGBColorSpace` 를 적어야 색이 바래지 않습니다.
- 3D 를 열 수 없는 컴퓨터도 있습니다. 렌더러 만들기를 `try` 로 감싸고, 실패하면 그렇다고 화면에 적고 수치와 조작은 그대로 되게 합니다.
- 계산은 장면과 나눕니다. 화살의 방향과 길이는 계산한 값에서 얻고, 눈대중으로 돌리지 않습니다.

다른 입체 장면에도 통하는 법(카메라와 축 이름 잡기, 가려지는 부분 보이기, 모양 나눠 쓰기)을 새로 찾았으면 `lab` 카드에서 설명한 `technique` 필드에 남길 수 있습니다. 이 장면의 주제나 수치는 빼고 적습니다.

그대로 돌아가는 예입니다. 팔과 힘 사이의 각을 바꾸며 돌리는 힘의 방향과 크기를 봅니다.
```html index.html
<label for="angle">팔과 힘 사이의 각 <output id="angleValue">90°</output></label>
<input id="angle" type="range" min="-180" max="180" step="15" value="90">
<label for="turn">둘러보기</label>
<input id="turn" type="range" min="-60" max="60" step="5" value="25">
<canvas id="scene" role="img" aria-label="팔, 힘, 돌리는 힘의 화살"></canvas>
<p id="noview" hidden>3D 화면을 열 수 없어요. 값은 그대로 바꿔 볼 수 있어요.</p>
<p>파랑은 팔(2 m), 주황은 힘(1 N), 초록은 돌리는 힘이에요. 돌리는 힘: <output id="torque">0</output></p>
```
```css style.css
:root { color-scheme: light dark; }
body { margin: 0; padding: 16px; font: 16px/1.5 system-ui, sans-serif; }
canvas, input { display: block; width: 100%; }
canvas { height: 340px; }
canvas[hidden] { display: none; }
```
```js main.js
(() => {
  const at = id => document.getElementById(id);
  const ARM = 2, FORCE = 1;

  function createScene(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    const shaft = new THREE.CylinderGeometry(0.05, 0.05, 1, 16), head = new THREE.ConeGeometry(0.14, 0.3, 20);
    const up = new THREE.Vector3(0, 1, 0);
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(2, -4, 6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2), sun);
    const grid = new THREE.GridHelper(5, 10, 0x999999, 0x999999);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.1;
    scene.add(grid);

    // 모양은 나눠 쓰고, 화살마다 방향과 길이만 바꾼다
    function arrow(color) {
      const group = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color });
      const body = new THREE.Mesh(shaft, paint), tip = new THREE.Mesh(head, paint);
      group.add(body, tip);
      scene.add(group);
      return (from, direction, length) => {
        group.visible = length > 0.01;
        group.position.copy(from);
        group.quaternion.setFromUnitVectors(up, direction);
        body.scale.y = Math.max(0.01, length - 0.3);
        body.position.y = body.scale.y / 2;
        tip.position.y = length - 0.15;
      };
    }
    const arm = arrow(0x3b72d9), force = arrow(0xe0761a), torque = arrow(0x2a9a6c);
    const center = new THREE.Vector3(), end = new THREE.Vector3(ARM, 0, 0);

    return function render(angle, turn, value) {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.up.set(0, 0, 1);
      camera.position.set(7 * Math.sin(turn), -7 * Math.cos(turn), 5);
      camera.lookAt(0.5, 0, 0.3);
      arm(center, new THREE.Vector3(1, 0, 0), ARM);
      force(end, new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0), FORCE);
      torque(center, new THREE.Vector3(0, 0, Math.sign(value) || 1), Math.abs(value));
      renderer.render(scene, camera);
    };
  }

  let render = null;
  try {
    render = createScene(at("scene"));
  } catch (error) {
    at("scene").hidden = true;
    at("noview").hidden = false;
  }

  function draw() {
    const angle = Number(at("angle").value) * Math.PI / 180, turn = Number(at("turn").value) * Math.PI / 180;
    const value = ARM * FORCE * Math.sin(angle); // 팔 × 힘 의 z 성분
    const way = Math.abs(value) < 1e-9 ? "돌지 않아요" : value > 0 ? "시계 반대 방향" : "시계 방향";
    at("angleValue").textContent = at("angle").value + "°";
    at("torque").textContent = `${Math.abs(value).toFixed(2)} N·m, ${way}`;
    if (render) render(angle, turn, value);
  }

  ["angle", "turn"].forEach(id => at(id).addEventListener("input", draw));
  window.addEventListener("resize", draw);
  draw();
})();
```
확인: 90° 면 2.00 N·m 에 초록 화살이 위로, -90° 면 같은 크기로 아래로, 0° 와 180° 면 화살이 없어야 합니다.
