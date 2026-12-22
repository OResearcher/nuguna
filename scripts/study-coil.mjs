// 번들 제작은 scripts/build-study-coil.mjs를 사용한다.
import * as T from "three";

export function coil(view, onLoss) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(960, 400, false);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-4.8, 4.8, 2, -2, 0.1, 40);
  const points = Array.from({length: 321}, (_, i) => {
    const t = i / 320, theta = t * Math.PI * 12;
    return new T.Vector3(6 * t - 3, Math.cos(theta), Math.sin(theta));
  });
  const wire = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 360, .084, 12, false),
    new T.MeshStandardMaterial({ color: 0xdb7828, metalness: .25 }));
  const key = new T.DirectionalLight(0xffffff, 2);
  key.position.set(4, 7, 5);
  scene.add(wire, key, new T.AmbientLight(0xffffff, 1.6));
  const field = new T.ArrowHelper(new T.Vector3(1,0,0), new T.Vector3(), 7.8, 0x3184ea, .65, .48);
  const current = new T.ArrowHelper(new T.Vector3(0,-1,0), new T.Vector3(), .94, 0xdf4469, .4, .33);
  scene.add(field, current);
  const label = document.createElement("div");
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  view.replaceChildren(canvas, label);
  const watch = new MutationObserver(() => { if (!canvas.isConnected) dispose(); });
  watch.observe(document.body, {childList: true, subtree: true});
  function dispose() {
    watch.disconnect();
    field.dispose(); current.dispose(); wire.geometry.dispose(); wire.material.dispose();
    renderer.dispose();
  }
  canvas.addEventListener("webglcontextlost", () => { dispose(); onLoss(); }, {once:true});
  return (right, back) => {
    const dir = right ? 1 : -1, eye = back ? -1 : 1;
    camera.position.set(eye * 3, 2, eye * 10);
    camera.lookAt(0, 0, 0);
    field.position.x = -3.9 * dir;
    field.setDirection(new T.Vector3(dir, 0, 0));
    current.position.set(back ? .75 : .25, dir * eye * .44, eye * 1.16);
    current.setDirection(new T.Vector3(.16 * dir, -dir * eye, 0).normalize());
    label.textContent = (back ? "B" : "A") + "　전류 " + (dir * eye > 0 ? "↓" : "↑") + " · 자기장 " +
      (dir * eye > 0 ? "→" : "←") + "　" + (back ? "A" : "B");
    renderer.render(scene, camera);
  };
}
