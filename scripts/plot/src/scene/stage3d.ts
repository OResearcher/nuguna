import { Group, PerspectiveCamera, Plane, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Axes3D, type Box } from './axes3d';
import type { AxisNames } from './document';
import { ownsWheel } from './focus';
import type { Frame } from './frame';
import type { Palette } from './theme';

const azimuth = Math.PI / 4;
const elevation = 25 * Math.PI / 180;

export const settleDelay = 150;

export class Stage3D {
  readonly dimension = 3;
  readonly view = null;
  readonly camera = new PerspectiveCamera(40, 1, 0.01, 100);
  readonly root = new Group();
  readonly content = new Group();
  readonly dragging = false;
  /** The box on screen spans -1…1 along its longest side; with one scale for all axes the others are shorter. */
  readonly clipping = [0, 1, 2].flatMap(axis => [1, -1].map(sign => new Plane(new Vector3().setComponent(axis, sign), 1)));
  private half = new Vector3(1, 1, 1);
  private equal = false;
  /** Parts of the picture the box may fill; the rest is for the numbers and names around it. */
  private usable = { across: 1, up: 1 };
  moved = false;
  version = 0;
  private axes: Axes3D | null = null;
  private readonly controls: OrbitControls;
  private lastInput = -Infinity;
  private boxKey = '';
  private angles = { turn: azimuth, tilt: elevation };

  constructor(private readonly canvas: HTMLCanvasElement, private readonly invalidate: () => void) {
    this.camera.up.set(0, 0, 1);
    this.root.add(this.content);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.05, zoomToCursor: true, screenSpacePanning: true,
      minPolarAngle: 0.01, maxPolarAngle: Math.PI - 0.01, minDistance: 0.6, maxDistance: 30,
    });
    canvas.addEventListener('wheel', this.gateWheel, { capture: true });
    this.controls.addEventListener('start', this.input);
    this.controls.addEventListener('change', this.input);
    canvas.addEventListener('dblclick', this.reset);
  }

  configure(palette: Palette, box: Box, keepView: boolean, equal: boolean, angles: { turn?: number; tilt?: number } = {}, names: AxisNames = {}): void {
    this.angles = {
      turn: angles.turn === undefined ? azimuth : angles.turn * Math.PI / 180,
      tilt: angles.tilt === undefined ? elevation : Math.max(-89, Math.min(89, angles.tilt)) * Math.PI / 180,
    };
    if (this.axes) {
      this.content.remove(this.axes.object);
      this.axes.dispose();
    }
    const spans = box.max.map((value, axis) => value - box.min[axis]), longest = Math.max(...spans);
    this.axes = new Axes3D(box, palette, names, equal);
    this.content.add(this.axes.object);
    this.content.scale.set(...spans.map(span => 2 / (equal ? longest : span)) as [number, number, number]);
    this.equal = equal;
    this.half.set(...spans.map(span => equal ? span / longest : 1) as [number, number, number]);
    this.clipping.forEach((plane, index) => { plane.constant = this.half.getComponent(index >> 1) + 0.001; });
    this.content.position.set(...box.max.map((value, axis) => -(value + box.min[axis]) / 2 * this.content.scale.getComponent(axis)) as [number, number, number]);
    this.content.updateMatrixWorld(true);
    const key = JSON.stringify([box, equal]);
    if (!keepView || !this.moved || key !== this.boxKey) this.resetView();
    this.boxKey = key;
  }

  get steps() {
    return this.axes?.steps ?? [];
  }

  resize(width: number, height: number): void {
    const short = Math.max(120, Math.min(width, height));
    this.room = short / (short - 48);
    this.usable = { across: Math.max(0.5, 1 - 150 / Math.max(1, width)), up: Math.max(0.5, 1 - 70 / Math.max(1, height)) };
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.version++;
    if (!this.moved) this.resetView();
  }

  /** Steps back a little so that axis names around the box stay inside; small pictures need more of it. */
  private room = 1.1;

  resetView(): void {
    const { turn, tilt } = this.angles;
    const vertical = this.camera.fov * Math.PI / 180;
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    const toward = new Vector3(Math.cos(tilt) * Math.cos(turn), Math.cos(tilt) * Math.sin(turn), Math.sin(tilt));
    /* A cube looks alike from everywhere, so the ball around it decides. A long, flat box would leave most of the picture empty that way. */
    const distance = this.equal
      ? this.distanceFor(toward, turn, Math.tan(horizontal / 2) * this.usable.across, Math.tan(vertical / 2) * this.usable.up)
      : this.room * Math.sqrt(3) / Math.sin(Math.min(vertical, horizontal) / 2);
    this.camera.position.copy(toward).multiplyScalar(distance);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    this.moved = false;
    this.version++;
    this.invalidate();
  }

  /** The nearest place from which every corner of the box is still inside the picture. */
  private distanceFor(toward: Vector3, turn: number, across: number, up: number): number {
    const right = new Vector3(-Math.sin(turn), Math.cos(turn), 0), above = new Vector3().crossVectors(toward, right);
    let distance = 0;
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const corner = new Vector3(x, y, z).multiply(this.half);
      distance = Math.max(distance, corner.dot(toward) + Math.max(Math.abs(corner.dot(right)) / across, Math.abs(corner.dot(above)) / up));
    }
    return distance;
  }

  settled(time: number): boolean {
    return time - this.lastInput > settleDelay;
  }

  step(): boolean {
    return this.controls.update();
  }

  prepare(): void {
    this.camera.updateMatrixWorld();
  }

  update(frame: Frame): void {
    this.axes?.update(frame, this.content.worldToLocal(this.camera.position.clone()));
  }

  dispose(): void {
    this.controls.removeEventListener('start', this.input);
    this.controls.removeEventListener('change', this.input);
    this.controls.domElement?.removeEventListener('dblclick', this.reset);
    this.controls.domElement?.removeEventListener('wheel', this.gateWheel, { capture: true });
    this.controls.dispose();
    this.axes?.dispose();
  }

  private readonly input = () => {
    this.moved = true;
    this.version++;
    this.lastInput = performance.now();
    this.invalidate();
  };

  private readonly reset = () => this.resetView();

  private readonly gateWheel = (event: Event) => {
    if (event instanceof WheelEvent && !ownsWheel(event, this.canvas)) event.stopImmediatePropagation();
  };
}
