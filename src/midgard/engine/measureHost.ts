// midGard Sheet Music v2
// Architectural adapter: ONE MEASURE = ONE DIV = ONE SVG
// Uses VexFlow SVGContext / Renderer algorithms; does not share SVG roots across measures.

import { Renderer } from './renderer';
import type { RenderContext } from './rendercontext';
import type { SVGContext } from './svgcontext';
import { measureSvgVisualInkBounds } from './svgInkBounds';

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

export interface FitToContentResult {
  width: number;
  height: number;
  viewBox: { x: number; y: number; width: number; height: number };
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

  /**
   * Resize this measure's SVG only; does not affect other hosts.
   * Resets viewBox to origin (0,0) — prefer {@link fitToContent} after engraving
   * so ink above/left of the origin is not clipped.
   */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.context.resize(width, height);
  }

  /**
   * Grow the SVG so its viewBox fully contains visible musical ink
   * (paths + Bravura glyph ink tables — not font em-boxes), including
   * negative coordinates (fingerings, expressions, strokes, ossia).
   * Pixel size maps 1:1 to the viewBox span — music is never scaled down.
   */
  fitToContent(marginPx: number = 2): FitToContentResult {
    const svg = this.getSvg();
    const bb = measureSvgVisualInkBounds(svg);
    if (!bb) {
      return {
        width: this.width,
        height: this.height,
        viewBox: { x: 0, y: 0, width: this.width, height: this.height },
      };
    }

    const margin = Math.max(0, marginPx);
    const minX = bb.x - margin;
    const minY = bb.y - margin;
    const contentW = Math.max(bb.width + 2 * margin, 1);
    const contentH = Math.max(bb.height + 2 * margin, 1);
    const width = Math.ceil(contentW);
    const height = Math.ceil(contentH);
    // Keep a stable origin; ceil the span so fractional ink still fits.
    const viewBox = { x: minX, y: minY, width, height };

    this.applyPixelSize(width, height);
    this.applyViewBox(viewBox.x, viewBox.y, viewBox.width, viewBox.height);
    return { width, height, viewBox };
  }

  /**
   * Expand height downward for row alignment without clipping top ink.
   * Preserves the current viewBox origin (including negative minY).
   * Prefer {@link setContentViewBox} via row staff alignment when synchronizing a row.
   */
  expandHeightTo(targetHeight: number): void {
    if (targetHeight <= this.height) return;
    const svg = this.getSvg();
    const vb = svg.viewBox.baseVal;
    const extra = targetHeight - this.height;
    const vbX = vb.width > 0 ? vb.x : 0;
    const vbY = vb.height > 0 ? vb.y : 0;
    const vbW = vb.width > 0 ? vb.width : this.width;
    const vbH = (vb.height > 0 ? vb.height : this.height) + extra;

    this.applyPixelSize(this.width, targetHeight);
    this.applyViewBox(vbX, vbY, vbW, vbH);
  }

  /**
   * Set absolute content viewBox and matching pixel size (1:1).
   * Used by row alignment to share viewBox.y / height across measures while
   * keeping independent horizontal extents (x / width).
   */
  setContentViewBox(x: number, y: number, width: number, height: number): void {
    const w = Math.max(1, Math.ceil(width));
    const h = Math.max(1, Math.ceil(height));
    this.applyPixelSize(w, h);
    this.applyViewBox(x, y, w, h);
  }

  private applyPixelSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const ctx = this.context;
    ctx.width = width;
    ctx.height = height;
    const svg = ctx.svg;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    // Never force the measure DIV to the SVG pixel size. With global
    // `box-sizing: border-box` and 5px padding, that collapses the grey frame
    // and lets the SVG paint into neighbouring measures. Leave the DIV at
    // auto/fit-content so width = SVG + padding.
    ctx.element.style.width = '';
    ctx.element.style.height = '';
    // Keep SVGContext scale bookkeeping consistent with a 1:1 viewBox mapping.
    ctx.state.scaleX = 1;
    ctx.state.scaleY = 1;
  }

  private applyViewBox(x: number, y: number, width: number, height: number): void {
    this.context.setViewBox(x, y, width, height);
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
