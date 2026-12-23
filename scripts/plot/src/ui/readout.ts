import type { HoverReadout } from '../scene';
import { formatValue } from '../live';
import { element } from './dom';

export class Readout {
  readonly element = element('div', 'plot-readout');

  constructor() {
    this.element.setAttribute('aria-hidden', 'true');
  }

  show(readout: HoverReadout | null): void {
    if (readout) this.element.textContent = `(${formatValue(readout.x)}, ${formatValue(readout.y)})`;
    this.element.classList.toggle('is-shown', readout !== null);
  }
}
