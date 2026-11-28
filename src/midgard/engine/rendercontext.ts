// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// Common drawing interface and scoped score foreground defaults.
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0 (SVG-only).

import type { FontInfo } from './font';

export interface TextMeasure {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Line cap values (Canvas naming retained for API compatibility; SVG maps stroke-linecap). */
export type LineCap = 'butt' | 'round' | 'square';

export abstract class RenderContext {
  /** Drawing defaults supplied by a score. Explicit element colors take precedence. */
  private defaultStyle: { fillStyle?: string; strokeStyle?: string } = {};

  setDefaultStyle(style: { fillStyle?: string; strokeStyle?: string }): this {
    this.defaultStyle = { ...style };
    return this;
  }

  getDefaultStyle(): { fillStyle?: string; strokeStyle?: string } {
    return { ...this.defaultStyle };
  }

  static get CATEGORY(): string {
    return 'RenderContext';
  }

  abstract clear(): void;
  abstract setFillStyle(style: string): this;
  abstract setBackgroundFillStyle(style: string): this;
  abstract setStrokeStyle(style: string): this;
  abstract setShadowColor(color: string): this;
  abstract setShadowBlur(blur: number): this;
  abstract setLineWidth(width: number): this;
  abstract setLineCap(capType: LineCap): this;
  abstract setLineDash(dashPattern: number[]): this;
  abstract scale(x: number, y: number): this;
  abstract rect(x: number, y: number, width: number, height: number): this;
  abstract resize(width: number, height: number): this;
  abstract fillRect(x: number, y: number, width: number, height: number): this;
  abstract clearRect(x: number, y: number, width: number, height: number): this;
  abstract pointerRect(x: number, y: number, width: number, height: number): this;
  abstract beginPath(): this;
  abstract moveTo(x: number, y: number): this;
  abstract lineTo(x: number, y: number): this;
  abstract bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): this;
  abstract quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): this;
  abstract arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise: boolean
  ): this;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  abstract fill(attributes?: any): this;
  abstract stroke(): this;
  abstract closePath(): this;
  abstract fillText(text: string, x: number, y: number): this;
  abstract save(): this;
  abstract restore(): this;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  abstract openGroup(cls?: string, id?: string): any;
  abstract closeGroup(): void;
  abstract openRotation(angleDegrees: number, x: number, y: number): void;
  abstract closeRotation(): void;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  abstract add(child: any): void;
  abstract measureText(text: string): TextMeasure;

  abstract set fillStyle(style: string);
  abstract get fillStyle(): string;

  abstract set strokeStyle(style: string);
  abstract get strokeStyle(): string;

  abstract setFont(f?: string | FontInfo, size?: string | number, weight?: string | number, style?: string): this;
  abstract getFont(): string;

  set font(f: string) {
    this.setFont(f);
  }
  get font(): string {
    return this.getFont();
  }
}

/**
 * Draw a tiny dot marker on the specified context. A great debugging aid.
 */
export function drawDot(ctx: RenderContext, x: number, y: number, color = '#F55'): void {
  ctx.save();
  ctx.setFillStyle(color);
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2, false);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
