// midGard Sheet Music v2
// Architectural adapter: ONE MEASURE = ONE DIV = ONE SVG
// Uses VexFlow SVGContext / Renderer algorithms; does not share SVG roots across measures.

import { Renderer } from './renderer';
import type { RenderContext } from './rendercontext';
import type { SVGContext } from './svgcontext';

export interface MeasureHostOptions {
  /** Parent element that will contain the measure DIV. */
  parent: HTMLElement;
  /** Measure number (1-based), used for data-measure and labelling. */
  measureNumber: number;
  /** Local SVG width in CSS pixels. */
  width: number;
  /** Local SVG height in CSS pixels. */
  height: number;
  /** Optional CSS class on the measure DIV (default: `measure`). */
  className?: string;
  /** Background fill style for the SVG context. */
  background?: string;
}

/**
 * Independent measure container: one DIV, one SVG, one rendering context,
 * local coordinate system, independently configurable dimensions.
 */
export class MeasureHost {
  readonly measureNumber: number;
  readonly element: HTMLDivElement;
  readonly context: SVGContext;
  private width: number;
  private height: number;

  constructor(options: MeasureHostOptions) {
    this.measureNumber = options.measureNumber;
    this.width = options.width;
    this.height = options.height;

    const div = document.createElement('div');
    div.className = options.className ?? 'measure';
    div.dataset.measure = String(options.measureNumber);
    div.setAttribute('role', 'img');
    div.setAttribute('aria-label', `Measure ${options.measureNumber}`);
    options.parent.appendChild(div);
    this.element = div;

    // Each host builds its own SVGContext via Renderer — no shared SVG root.
    const ctx = Renderer.getSVGContext(div, options.width, options.height, options.background ?? '#ffffff');
    this.context = ctx as SVGContext;
  }

  getContext(): RenderContext {
    return this.context;
  }

  getSvg(): SVGSVGElement {
    return this.context.svg;
  }

  getWidth(): number {
    return this.width;
  }

  getHeight(): number {
    return this.height;
  }

  /** Resize this measure's SVG only; does not affect other hosts. */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.context.resize(width, height);
  }

  /** Clear only this measure's SVG contents. */
  clear(): void {
    this.context.clear();
  }

  /** Count of direct child SVG roots under this measure DIV (must be exactly 1). */
  countSvgRoots(): number {
    return this.element.querySelectorAll(':scope > svg').length;
  }
}
