import { BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Solid } from '../language/types';
import { annotateBody, blockAlong, segmentSamples } from './annotate';
import type { ElementContext, Style } from './context';
import type { Frame, PlotElement } from './frame';
import { Layer } from './layers';
import { shadingGlsl, shadingUniforms } from './shading';
import { placementOf, prismOf, solidBounds, triangulate, type Interval, type Read } from './solidShape';
import { polylineSegments, Stroke } from './strokes';

const roundSides = 48;

const vertexShader = /* glsl */ `
uniform mat4 placement;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;
void main() {
  vPosition = (placement * vec4(position, 1.0)).xyz;
  vNormal = normalMatrix * normal;
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = viewPosition.xyz;
  gl_Position = projectionMatrix * viewPosition;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 boxMin;
uniform vec3 boxMax;
uniform float opacity;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;
${shadingGlsl}
void main() {
  if (any(lessThan(vPosition, boxMin)) || any(greaterThan(vPosition, boxMax))) discard;
  vec3 normal = normalize(vNormal);
  if (!gl_FrontFacing) normal = -normal;
  /* A body is small next to a surface: it keeps more of its own colour, or blue and gray look the same. */
  gl_FragColor = vec4(mix(shade(normal, normalize(-vViewPosition), true), surfaceColor, 0.35), opacity);
  #include <colorspace_fragment>
}`;

const ring = (height: number) => Array.from({ length: roundSides + 1 }, (_, k) => {
  const angle = 2 * Math.PI * k / roundSides;
  return [Math.cos(angle), Math.sin(angle), height];
});
const cubeEdges = [0, 1, 2].flatMap(axis => [-0.5, 0.5].flatMap(a => [-0.5, 0.5].map(b => [-0.5, 0.5].map(end => {
  const point = [a, b];
  point.splice(axis, 0, end);
  return point;
}))));

/** Bodies of size 1, placed by a matrix, and the edges that make their shape readable. */
const unitBodies: Record<Exclude<Solid['type'], 'prism'>, { geometry: () => BufferGeometry; edges: number[][][] }> = {
  sphere: { geometry: () => new SphereGeometry(1, roundSides, roundSides / 2), edges: [] },
  box: { geometry: () => new BoxGeometry(1, 1, 1), edges: cubeEdges },
  cylinder: { geometry: () => standing(1), edges: [ring(0), ring(1)] },
  cone: { geometry: () => standing(0), edges: [ring(0)] },
};

function standing(top: number): BufferGeometry {
  return new CylinderGeometry(top, 1, 1, roundSides).rotateX(Math.PI / 2).translate(0, 0, 0.5);
}

export class SolidElement implements PlotElement {
  readonly object = new Group();
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly stroke: Stroke;
  private edges: Float32Array = new Float32Array(0);
  private bounds: Interval[] | null = null;

  constructor(private readonly solid: Solid, private readonly read: Read, private readonly style: Style, private readonly context: ElementContext, opacity: number) {
    const uniforms = shadingUniforms(style.color.color, context.palette, 0.12), { min, max } = context.box;
    const edge = (sign: number) => new Vector3().fromArray([0, 1, 2].map(axis => (sign < 0 ? min : max)[axis] + sign * (max[axis] - min[axis]) * 1e-4));
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, side: DoubleSide,
      transparent: opacity < 1, depthWrite: opacity === 1, forceSinglePass: false,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,  // lets the edges stand in front of their own faces
      uniforms: { ...uniforms, opacity: { value: opacity }, placement: { value: new Matrix4() }, boxMin: { value: edge(-1) }, boxMax: { value: edge(1) } },
    });
    this.mesh = new Mesh(solid.type === 'prism' ? new BufferGeometry() : unitBodies[solid.type].geometry(), material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = Layer.surface;
    this.stroke = new Stroke(uniforms.gridColor.value, { width: 1.25, dashed: style.dashed, dimension: 3, layer: Layer.stroke, clipping: context.clipping });
    this.object.add(this.mesh, this.stroke.line);
    this.refresh();
  }

  refresh(): void {
    this.bounds = solidBounds(this.solid, this.read);
    this.object.visible = this.bounds !== null;
    if (!this.bounds) return;
    if (this.solid.type === 'prism') this.buildPrism(this.solid);
    else {
      const matrix = placementOf(this.solid, this.read);
      if (!matrix) return;
      this.mesh.matrix.copy(matrix);
      this.mesh.matrixWorldNeedsUpdate = true;
      this.mesh.material.uniforms.placement.value.copy(matrix);
      this.edges = polylineSegments(unitBodies[this.solid.type].edges.map(line => line.map(point => new Vector3().fromArray(point).applyMatrix4(matrix).toArray())));
    }
    this.stroke.setSegments(this.edges);
  }

  update(frame: Frame): void {
    if (!this.bounds) return;
    this.stroke.update(frame);
    blockAlong(frame, segmentSamples(frame, this.edges, origin));
    if (!this.style.label) return;
    const [x, y, z] = this.bounds;
    annotateBody(frame, x.flatMap(px => y.flatMap(py => z.map(pz => new Vector3(px, py, pz)))), this.style.label, this.style.color.css);
  }

  drawn(): boolean {
    const { min, max } = this.context.box;
    return !!this.bounds && this.bounds.every(([low, high], axis) => high >= min[axis] && low <= max[axis]);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.stroke.dispose();
  }

  private buildPrism(solid: Extract<Solid, { type: 'prism' }>): void {
    const prism = prismOf(solid, this.read);
    if (!prism) return;
    const { outline, by } = prism, far = outline.map(point => point.clone().add(by)), corners: Vector3[] = [];
    for (const [a, b, c] of triangulate(outline)) corners.push(outline[a], outline[c], outline[b], far[a], far[b], far[c]);
    outline.forEach((point, index) => {
      const next = (index + 1) % outline.length;
      corners.push(point, outline[next], far[next], point, far[next], far[index]);
    });
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners.flatMap(corner => corner.toArray()), 3));
    geometry.computeVertexNormals();
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    const closed = (points: Vector3[]) => [...points, points[0]].map(point => point.toArray());
    this.edges = polylineSegments([closed(outline), closed(far), ...outline.map((point, index) => [point.toArray(), far[index].toArray()])]);
  }
}

const origin = new Vector3();
