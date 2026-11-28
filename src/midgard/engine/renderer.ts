// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// SVG renderer setup.
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0.
// midGard: SVG backend only — Canvas backend intentionally omitted.

import { dashStops } from './dashpattern';
import type { RenderContext } from './rendercontext';
import { SVGContext } from './svgcontext';
import { RuntimeError } from './util';
import { isHTMLDiv } from './web';

/** Backend identifiers (Canvas value retained for VF compatibility but rejected). */
export const RendererBackends = {
  CANVAS: 1,
  SVG: 2,
} as const;

export type RendererBackend = (typeof RendererBackends)[keyof typeof RendererBackends];

/** End of line types (string-number / dashed extension legs). */
export const RendererLineEndType = {
  NONE: 1,
  UP: 2,
  DOWN: 3,
} as const;

export type RendererLineEndTypeValue = (typeof RendererLineEndType)[keyof typeof RendererLineEndType];

function isExistingRenderContext(value: unknown): value is RenderContext {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as RenderContext).fillText === 'function' &&
    typeof (value as RenderContext).resize === 'function'
  );
}

/**
 * SVG-only renderer. Creating a CANVAS backend throws.
 */
export class Renderer {
  static Backends = RendererBackends;

  static LineEndType = RendererLineEndType;

  static lastContext?: RenderContext = undefined;

  /**
   * Draw alternating dashes and gaps in any direction. [3, 0] draws a continuous line.
   * Preserved from VexFlow 5.11.0 Renderer.drawDashedLine.
   */
  static drawDashedLine(
    context: RenderContext,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    dashPattern: number[]
  ): void {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length)) {
      throw new RuntimeError('BadDashLine', 'Dashed lines require finite endpoints and a finite length.');
    }
    const stops = dashStops(length, dashPattern);

    context.beginPath();
    context.moveTo(fromX, fromY);
    for (const [index, distance] of stops.entries()) {
      const x = distance === length ? toX : fromX + (dx / length) * distance;
      const y = distance === length ? toY : fromY + (dy / length) * distance;
      if (index % 2 === 0) context.lineTo(x, y);
      else context.moveTo(x, y);
    }
    context.closePath();
    context.stroke();
  }

  static buildContext(
    elementId: string | HTMLDivElement,
    backend: number,
    width: number,
    height: number,
    background: string = '#FFF'
  ): RenderContext {
    const renderer = new Renderer(elementId, backend);
    if (width && height) {
      renderer.resize(width, height);
    }

    const ctx = renderer.getContext();
    ctx.setBackgroundFillStyle(background);
    Renderer.lastContext = ctx;
    return ctx;
  }

  static getSVGContext(
    elementId: string | HTMLDivElement,
    width: number,
    height: number,
    background?: string
  ): RenderContext {
    return Renderer.buildContext(elementId, Renderer.Backends.SVG, width, height, background);
  }

  protected ctx: RenderContext;

  constructor(context: RenderContext);
  constructor(element: string | HTMLDivElement, backend: number);
  constructor(arg0: string | HTMLDivElement | RenderContext, arg1?: number) {
    if (isExistingRenderContext(arg0) && arg1 === undefined) {
      this.ctx = arg0;
      return;
    }

    if (arg1 === undefined) {
      throw new RuntimeError('InvalidArgument', 'Missing backend argument');
    }
    const backend: number = arg1;

    let element: HTMLElement;
    if (typeof arg0 === 'string') {
      const maybeElement = document.getElementById(arg0);
      if (!maybeElement) {
        throw new RuntimeError('BadElementId', `Can't find element with ID "${arg0}"`);
      }
      element = maybeElement;
    } else {
      element = arg0 as HTMLElement;
    }

    if (backend === Renderer.Backends.CANVAS) {
      throw new RuntimeError(
        'InvalidBackend',
        'midGard Sheet Music uses SVG only. Canvas backends are not supported.'
      );
    }

    if (backend !== Renderer.Backends.SVG) {
      throw new RuntimeError('InvalidBackend', `No support for backend: ${backend}`);
    }

    if (!isHTMLDiv(element)) {
      throw new RuntimeError('BadElement', 'SVG context requires an HTMLDivElement.');
    }
    this.ctx = new SVGContext(element);
  }

  resize(width: number, height: number): this {
    this.ctx.resize(width, height);
    return this;
  }

  getContext(): RenderContext {
    return this.ctx;
  }
}
