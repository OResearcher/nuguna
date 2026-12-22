import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { annotate } from './annotate';
import type { ElementContext, Style } from './context';
import { extentOf, type Extent, type Frame, type PlotElement } from './frame';
import { Layer, layer } from './layers';
import { Marker } from './markers';
import { polylineSegments, Stroke } from './strokes';

/** One slice of filled ground: left and right edges, each with a low and a high end. */
export interface Slice { left: number; right: number; leftEnds: [number, number]; rightEnds: [number, number]; }

export interface AreaSource {
  slices(): Slice[];
  /** Outline segments drawn over the fill (bars, the ends of an area). */
  outline?(slices: Slice[]): number[][][];
}

const opacity = 0.24;

/** Filled ground between two heights: the area under a curve, or bars. */
export class AreaElement implements PlotElement {
  readonly object = new Group();
  private readonly stroke: Stroke;
  private readonly fill: Mesh<BufferGeometry, MeshBasicMaterial>;
  private slices: Slice[] = [];

  constructor(private readonly source: AreaSource, private readonly style: Style, context: ElementContext) {
    const material = new MeshBasicMaterial({ color: style.color.color, transparent: true, opacity, side: DoubleSide });
    layer(material, context.dimension, Layer.fill);
    this.fill = new Mesh(new BufferGeometry(), material);
    this.fill.renderOrder = Layer.fill;
    this.fill.frustumCulled = false;
    this.stroke = new Stroke(style.color.color, { dashed: style.dashed, dimension: context.dimension, layer: Layer.stroke });
    this.object.add(this.fill, this.stroke.line);
    this.refresh();
  }

  refresh(): void {
    this.slices = this.source.slices().filter(slice => [slice.left, slice.right, ...slice.leftEnds, ...slice.rightEnds].every(Number.isFinite));
    const positions = this.slices.flatMap(({ left, right, leftEnds: [a, b], rightEnds: [c, d] }) =>
      [left, a, 0, right, c, 0, right, d, 0, left, a, 0, right, d, 0, left, b, 0]);
    this.fill.geometry.dispose();
    this.fill.geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
    this.stroke.setSegments(polylineSegments(this.source.outline?.(this.slices) ?? []));
  }

  update(frame: Frame): void {
    this.stroke.update(frame);
    if (!this.style.label || !this.slices.length) return;
    // The label sits in the tallest part, where there is room for it.
    const height = (slice: Slice) => Math.abs(slice.leftEnds[1] - slice.leftEnds[0]);
    const tallest = Math.max(...this.slices.map(height));
    const roomy = this.slices.filter(slice => height(slice) >= tallest * 0.6);
    const slice = roomy[Math.floor(roomy.length / 2)] ?? this.slices[0];
    const point = new Vector3((slice.left + slice.right) / 2, (slice.leftEnds[0] + slice.leftEnds[1]) / 2, 0);
    annotate(frame, point, this.style.label, this.style.color.css, 'center');
  }

  extent(): Extent | null {
    return extentOf(this.slices.flatMap(({ left, right, leftEnds, rightEnds }) =>
      [[left, leftEnds[0]], [left, leftEnds[1]], [right, rightEnds[0]], [right, rightEnds[1]]]));
  }

  drawn(): boolean {
    return this.slices.length > 0;
  }

  dispose(): void {
    this.stroke.dispose();
    this.fill.geometry.dispose();
    this.fill.material.dispose();
  }
}

/** Several dots at once, with an optional line down to the axis (stems of a discrete signal). */
export class DotsElement implements PlotElement {
  readonly object = new Group();
  private readonly marker: Marker;
  private readonly stroke: Stroke | null;
  private points: number[][] = [];

  constructor(private readonly at: () => number[][], stems: boolean, private readonly style: Style, context: ElementContext) {
    this.marker = new Marker(style.color.color, context.palette.background.color, { dimension: context.dimension, diameter: 10 });
    this.stroke = stems ? new Stroke(style.color.color, { dashed: style.dashed, dimension: context.dimension, layer: Layer.stroke }) : null;
    if (this.stroke) this.object.add(this.stroke.line);
    this.object.add(this.marker.object);
    this.refresh();
  }

  refresh(): void {
    this.points = this.at().filter(point => point.every(Number.isFinite));
    this.marker.moveAll(this.points);
    this.stroke?.setSegments(polylineSegments(this.points.map(([x, y]) => [[x, 0, 0], [x, y, 0]])));
  }

  update(frame: Frame): void {
    this.marker.update(frame.pixelRatio);
    this.stroke?.update(frame);
    const last = this.points[this.points.length - 1];
    if (this.style.label && last) annotate(frame, new Vector3(last[0], last[1], last[2] ?? 0), this.style.label, this.style.color.css, 'beside');
  }

  extent(): Extent | null {
    return extentOf(this.points);
  }

  drawn(): boolean {
    return this.points.length > 0;
  }

  dispose(): void {
    this.marker.dispose();
    this.stroke?.dispose();
  }
}
