import { Scene, WebGLRenderer } from 'three';
import type { PlotDocument } from '../language/types';
import { Bindings, type SceneCompiler } from './bindings';
import type { Box } from './axes3d';
import type { ElementContext } from './context';
import { assignSwatches, axisNames, cameraAngles, equalScale, usesAngles, viewRanges } from './document';
import { handlesOf, type Handle, type SliderRange } from './drag';
import { buildElements, type BuiltElement } from './elements';
import { fitBox } from './fit3d';
import { prepareFocus } from './focus';
import { createFrame, type Frame, type PlotElement } from './frame';
import { closestSnap, cursorReadout, sameReadout, type HoverReadout } from './hover';
import { Implicit3DElement } from './implicit3d';
import { LabelLayer } from './labels';
import { Layer } from './layers';
import { Marker } from './markers';
import { Stage2D } from './stage2d';
import { settleDelay, Stage3D } from './stage3d';
import { Palette, readTheme, type PlotTheme } from './theme';

export type { HoverReadout } from './hover';
export type { PlotTheme } from './theme';
export type { SceneCompiler } from './bindings';
export { readTheme, seriesOrder } from './theme';

export interface SceneOptions {
  compile: SceneCompiler;
  theme?: () => PlotTheme;
  onHover?: (readout: HoverReadout | null) => void;
  /** Sliders a drawn point may move. */
  sliders?: () => Record<string, SliderRange>;
  onPull?: (values: Record<string, number>, done: boolean) => void;
}

/** `empty`: the line is right but shows nothing with the current values. */
export interface SceneProblem { line: number; message: string; empty?: boolean; }

const grabRadius = 22;

const maximumPixelRatio = 2;

export function statementSwatches(document: PlotDocument, theme: PlotTheme): (string | null)[] {
  return assignSwatches(document, new Palette(theme)).map(swatch => swatch?.css ?? null);
}

export class PlotScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly labels: LabelLayer;
  private readonly observer: ResizeObserver;
  private stage: Stage2D | Stage3D | null = null;
  private elements: PlotElement[] = [];
  private built: BuiltElement[] = [];
  private failed: { index: number; message: string }[] = [];
  private handles: Handle[] = [];
  private pulling: { handle: Handle; pointer: number } | null = null;
  private highlight: Marker | null = null;
  private document: PlotDocument | null = null;
  private bindings: Bindings | null = null;
  private parameters: Record<string, number> = {};
  private palette: Palette | null = null;
  private themeKey = '';
  private viewKey = '';
  private width = 0;
  private height = 0;
  private frameRequest = 0;
  private settleTimer = 0;
  private pointer: { x: number; y: number } | null = null;
  private readout: HoverReadout | null = null;

  constructor(private readonly host: HTMLElement, private readonly options: SceneOptions) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.localClippingEnabled = true;
    const canvas = this.renderer.domElement;
    prepareFocus(canvas);
    Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
    host.append(canvas);
    this.labels = new LabelLayer(host);
    // Registered before the stage adds its own controls, so pulling a point does not also pan the view.
    canvas.addEventListener('pointerdown', this.grab);
    canvas.addEventListener('pointermove', this.pull);
    canvas.addEventListener('pointerup', this.release);
    canvas.addEventListener('pointercancel', this.release);
    canvas.addEventListener('pointermove', this.pointerMove);
    canvas.addEventListener('pointerleave', this.pointerLeave);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.measure();
  }

  setDocument(document: PlotDocument, parameters: Record<string, number> = {}): void {
    this.document = document;
    this.parameters = parameters;
    const theme = this.options.theme?.() ?? readTheme(this.host);
    this.themeKey = JSON.stringify(theme);
    const palette = new Palette(theme);
    this.palette = palette;
    const bindings = new Bindings(this.options.compile, this.options.compile.scopeOf(document, parameters));
    this.bindings = bindings;
    this.clearElements();

    const ranges = viewRanges(document, bindings);
    const viewKey = `${document.dimension}:${JSON.stringify(ranges)}`;
    const keepView = viewKey === this.viewKey;
    this.viewKey = viewKey;
    const stage = this.stageFor(document.dimension);
    const box: Box = stage instanceof Stage3D ? fitBox(document, bindings, ranges) : { min: [0, 0, 0], max: [1, 1, 1] };
    if (stage instanceof Stage3D) stage.configure(palette, box, keepView, equalScale(document), cameraAngles(document, bindings), axisNames(document));
    this.handles = handlesOf(document, this.options.sliders?.() ?? {}, bindings);
    const context: ElementContext = {
      bindings, palette, box, clipping: stage instanceof Stage3D ? stage.clipping : undefined, dimension: document.dimension, swatches: assignSwatches(document, palette), steps: stage instanceof Stage3D ? stage.steps : [],
      values: () => this.parameters, handles: new Set(this.handles.map(handle => handle.statement)),
    };
    const { built, failed } = buildElements(document, context);
    this.built = built;
    this.failed = failed;
    this.elements = built.map(({ element }) => element);
    for (const element of this.elements) stage.content.add(element.object);
    if (stage instanceof Stage2D) {
      const elements = this.elements;
      const extents = (across?: [number, number]) => elements.flatMap(element => element.extent?.(across) ?? []);
      stage.configure(palette, usesAngles(document), { ranges, extents, equal: equalScale(document), names: axisNames(document) }, keepView);
      this.highlight = new Marker(palette.background.color, palette.background.color, { dimension: 2, diameter: 12, layer: Layer.highlight });
      this.highlight.object.visible = false;
      stage.root.add(this.highlight.object);
    }
    this.renderer.setClearColor(palette.background.color, 1);
    this.labels.setHalo(palette.background.css);
    this.invalidate();
  }

  setParameters(parameters: Record<string, number>): void {
    if (!this.document || !this.bindings) return;
    this.parameters = parameters;
    this.bindings.update(this.options.compile.scopeOf(this.document, parameters));
    for (const element of this.elements) element.refresh();
    this.invalidate();
  }

  /** Lines that could not be drawn or that show nothing right now. Draw first. */
  problems(): SceneProblem[] {
    this.draw(performance.now(), true);
    const line = (index: number) => this.document?.statements[index].line ?? 0;
    return [
      ...this.failed.map(({ index, message }) => ({ line: line(index), message })),
      ...this.built.filter(({ element }) => element.drawn?.() === false).map(({ index }) => ({ line: line(index), message: 'This line shows nothing', empty: true })),
    ];
  }

  /** Draw now instead of on the next frame. */
  flush(): void {
    this.draw(performance.now(), true);
  }

  resetView(): void {
    if (this.stage instanceof Stage2D) this.stage.resetView(true);
    else this.stage?.resetView();
  }

  resize(): void {
    const theme = this.options.theme?.() ?? readTheme(this.host);
    if (this.document && JSON.stringify(theme) !== this.themeKey) this.setDocument(this.document, this.parameters);
    this.measure();
    this.invalidate();
  }

  snapshot(): Promise<Blob> {
    this.draw(performance.now(), true);
    const source = this.renderer.domElement;
    const canvas = Object.assign(document.createElement('canvas'), { width: source.width, height: source.height });
    const context = canvas.getContext('2d');
    if (!context) return Promise.reject(new Error('Canvas 2D is unavailable.'));
    context.drawImage(source, 0, 0);
    this.labels.draw(context, this.renderer.getPixelRatio(), this.palette?.background.css ?? '#ffffff');
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Snapshot failed.')), 'image/png'));
  }

  dispose(): void {
    cancelAnimationFrame(this.frameRequest);
    clearTimeout(this.settleTimer);
    this.observer.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.grab);
    canvas.removeEventListener('pointermove', this.pull);
    canvas.removeEventListener('pointerup', this.release);
    canvas.removeEventListener('pointercancel', this.release);
    canvas.removeEventListener('pointermove', this.pointerMove);
    canvas.removeEventListener('pointerleave', this.pointerLeave);
    this.clearElements();
    this.stage?.dispose();
    this.stage = null;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
    this.labels.dispose();
  }

  private readonly invalidate = () => {
    if (!this.frameRequest) this.frameRequest = requestAnimationFrame(time => this.draw(time, false));
  };

  private stageFor(dimension: 2 | 3): Stage2D | Stage3D {
    if (this.stage?.dimension === dimension) return this.stage;
    if (this.stage) {
      this.scene.remove(this.stage.root);
      this.stage.dispose();
    }
    const canvas = this.renderer.domElement;
    this.stage = dimension === 2 ? new Stage2D(canvas, this.invalidate) : new Stage3D(canvas, this.invalidate);
    this.stage.resize(this.width, this.height);
    this.scene.add(this.stage.root);
    return this.stage;
  }

  private clearElements(): void {
    for (const element of this.elements) {
      element.object.removeFromParent();
      element.dispose();
    }
    this.elements = [];
    if (this.highlight) {
      this.highlight.object.removeFromParent();
      this.highlight.dispose();
      this.highlight = null;
    }
  }

  private measure(): void {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    this.renderer.setPixelRatio(this.pixelRatio(true));
    this.renderer.setSize(this.width, this.height, false);
    this.stage?.resize(this.width, this.height);
  }

  private pixelRatio(settled: boolean): number {
    const full = Math.min(maximumPixelRatio, window.devicePixelRatio || 1);
    const raymarching = this.elements.some(element => element instanceof Implicit3DElement);
    return settled || !raymarching ? full : 1;
  }

  private draw(time: number, settled: boolean): void {
    cancelAnimationFrame(this.frameRequest);
    this.frameRequest = 0;
    const stage = this.stage;
    if (!stage || this.width === 0 || this.height === 0) return;
    const animating = stage instanceof Stage3D ? stage.step() : stage.step(time);
    const calm = settled || !(stage instanceof Stage3D) || stage.settled(performance.now());
    const pixelRatio = this.pixelRatio(calm);
    if (pixelRatio !== this.renderer.getPixelRatio()) {
      this.renderer.setPixelRatio(pixelRatio);
      this.renderer.setSize(this.width, this.height, false);
    }
    if (!calm) {
      clearTimeout(this.settleTimer);
      this.settleTimer = window.setTimeout(this.invalidate, settleDelay + 20);
    }
    stage.prepare();
    this.scene.updateMatrixWorld();
    const frame = createFrame({
      width: this.width, height: this.height, pixelRatio, camera: stage.camera, view: stage.view,
      version: stage instanceof Stage3D ? stage.version : stage.view.version, labels: this.labels,
    }, stage.content);
    this.labels.begin(pixelRatio);
    stage.update(frame);
    for (const element of this.elements) element.update(frame);
    this.updateHover(frame, stage);
    this.labels.commit(frame.width, frame.height);
    this.renderer.render(this.scene, stage.camera);
    if (animating) this.invalidate();
  }

  private updateHover(frame: Frame, stage: Stage2D | Stage3D): void {
    let readout: HoverReadout | null = null;
    const highlight = this.highlight;
    if (highlight) highlight.object.visible = false;
    if (this.pointer && stage instanceof Stage2D && !stage.dragging) {
      const { x, y } = this.pointer;
      const snap = closestSnap(this.elements.map(element => element.snap?.(x, y, frame) ?? null));
      readout = snap ? { x: snap.x, y: snap.y, statement: snap.statement } : cursorReadout(frame, x, y);
      if (snap && highlight) {
        highlight.color = snap.color;
        highlight.moveTo(snap.x, snap.y, 0);
        highlight.update(frame.pixelRatio);
      }
    }
    if (!sameReadout(readout, this.readout)) {
      this.readout = readout;
      this.options.onHover?.(readout);
    }
  }

  private at(event: PointerEvent): { x: number; y: number } {
    const bounds = this.renderer.domElement.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  private handleAt({ x, y }: { x: number; y: number }): Handle | null {
    const stage = this.stage, bindings = this.bindings, document = this.document;
    if (!(stage instanceof Stage2D) || !bindings || !document) return null;
    let nearest: Handle | null = null, least = grabRadius;
    for (const handle of this.handles) {
      const extent = this.built.find(({ index }) => index === handle.statement)?.element.extent?.();
      if (!extent) continue;
      const distance = Math.hypot(stage.view.pixelX(extent.min[0]) - x, stage.view.pixelY(extent.min[1]) - y);
      if (distance <= least) { least = distance; nearest = handle; }
    }
    return nearest;
  }

  private readonly grab = (event: PointerEvent) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const handle = this.pulling ? null : this.handleAt(this.at(event));
    if (!handle) return;
    this.pulling = { handle, pointer: event.pointerId };
    this.renderer.domElement.setPointerCapture(event.pointerId);
    this.renderer.domElement.focus({ preventScroll: true });
    event.stopImmediatePropagation();
    event.preventDefault();
  };

  private readonly pull = (event: PointerEvent) => {
    const canvas = this.renderer.domElement;
    if (!this.pulling) {
      canvas.style.cursor = this.handles.length && this.handleAt(this.at(event)) ? 'grab' : '';
      return;
    }
    event.stopImmediatePropagation();
    if (event.pointerId !== this.pulling.pointer || !(this.stage instanceof Stage2D)) return;
    canvas.style.cursor = 'grabbing';
    const { x, y } = this.at(event), view = this.stage.view;
    const distance = (wx: number, wy: number) => Math.hypot(view.pixelX(wx) - x, view.pixelY(wy) - y);
    this.options.onPull?.(this.pulling.handle.pull(view.worldX(x), view.worldY(y), distance, this.parameters), false);
  };

  private readonly release = (event: PointerEvent) => {
    if (!this.pulling || event.pointerId !== this.pulling.pointer) return;
    event.stopImmediatePropagation();
    this.pulling = null;
    this.renderer.domElement.style.cursor = '';
    this.options.onPull?.({}, true);
  };

  private readonly pointerMove = (event: PointerEvent) => {
    const bounds = this.renderer.domElement.getBoundingClientRect();
    this.pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    this.invalidate();
  };

  private readonly pointerLeave = () => {
    this.pointer = null;
    this.invalidate();
  };
}
