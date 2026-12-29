import type { Plane } from 'three';
import type { Box } from './axes3d';
import type { Bindings } from './bindings';
import type { Palette, Swatch } from './theme';
import type { TickStep } from './ticks';

export interface ElementContext {
  bindings: Bindings;
  palette: Palette;
  dimension: 2 | 3;
  box: Box;
  /** The sides of the box in space, for lines that may leave it. */
  clipping?: Plane[];
  steps: TickStep[];
  swatches: (Swatch | null)[];
  /** Current slider values, for text that shows them. */
  values: () => Record<string, number>;
  /** Statements the learner can pull. */
  handles: ReadonlySet<number>;
}

export interface Style {
  statement: number;
  color: Swatch;
  dashed: boolean;
  readonly label?: string;
}
