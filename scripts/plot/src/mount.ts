import { parsePlot } from './language/parse';
import type { PlotDocument, PlotError } from './language/types';
import type { SliderRange } from './scene/drag';
import type { SceneProblem } from './scene';
import { element } from './ui/dom';
import { Readout } from './ui/readout';
import { Stage } from './ui/stage';

export interface PlotOptions {
  /** One statement per line. */
  source: string;
  /** The first lines only define names for this plot; the functions among them are not drawn. */
  defines?: number;
  values?: Record<string, number>;
  /** Pixel height of the canvas. Width follows the container. */
  height?: number;
  /** Sliders the learner may move by pulling a point that depends on them. */
  sliders?: Record<string, SliderRange>;
  onPull?: (values: Record<string, number>, done: boolean) => void;
}

/** A plot without any controls of its own: the board owns the values and shows the sliders. */
export interface PlotHandle {
  readonly element: HTMLElement;
  readonly document: PlotDocument;
  errors(): PlotError[];
  /** Lines that parsed but show nothing with the current values. */
  problems(): SceneProblem[];
  setValues(values: Record<string, number>): void;
  /** Draw right now, for a picture taken in this frame. */
  flush(): void;
  resetView(): void;
  /** Re-read the size and the colours. */
  resize(): void;
  setHeight(height: number): void;
  destroy(): void;
}

export function mountPlot(container: HTMLElement, options: PlotOptions): PlotHandle {
  const document = parsePlot(options.source);
  for (const statement of document.statements) if (statement.line <= (options.defines ?? 0)) statement.attributes = { ...statement.attributes, hidden: true };
  const root = element('div', 'plot-root');
  const readout = new Readout();
  const stage = new Stage(root, hover => readout.show(hover), { sliders: () => options.sliders ?? {}, onPull: options.onPull });
  stage.element.style.height = `${options.height ?? 320}px`;
  stage.element.append(readout.element);
  root.append(stage.element);
  container.append(root);
  stage.setDocument(document, options.values ?? {});
  return {
    element: root,
    document,
    errors: () => document.errors,
    problems: () => stage.problems(),
    setValues: values => stage.setParameters(values),
    flush: () => stage.flush(),
    resetView: () => stage.resetView(),
    resize: () => stage.resize(),
    setHeight: height => stage.setHeight(height),
    destroy() {
      stage.dispose();
      root.remove();
    },
  };
}
