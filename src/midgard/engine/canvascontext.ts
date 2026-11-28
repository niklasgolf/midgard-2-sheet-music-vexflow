// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0.
//
// midGard: Canvas backend is intentionally unavailable. This stub preserves the
// import surface so Factory/VexFlow modules compile, but construction always throws.

import { RenderContext, type LineCap, type TextMeasure } from './rendercontext';
import { RuntimeError } from './util';

const unavailable = (): never => {
  throw new RuntimeError('InvalidBackend', 'midGard Sheet Music uses SVG only. CanvasContext is not available.');
};

/** Placeholder — midGard does not support Canvas rendering or measurement. */
export class CanvasContext extends RenderContext {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
  constructor(_context?: any) {
    super();
    unavailable();
  }

  clear(): void {
    unavailable();
  }
  setFillStyle(_style: string): this {
    return unavailable();
  }
  setBackgroundFillStyle(_style: string): this {
    return unavailable();
  }
  setStrokeStyle(_style: string): this {
    return unavailable();
  }
  setShadowColor(_color: string): this {
    return unavailable();
  }
  setShadowBlur(_blur: number): this {
    return unavailable();
  }
  setLineWidth(_width: number): this {
    return unavailable();
  }
  setLineCap(_cap: LineCap): this {
    return unavailable();
  }
  setLineDash(_dash: number[]): this {
    return unavailable();
  }
  scale(_x: number, _y: number): this {
    return unavailable();
  }
  rect(_x: number, _y: number, _width: number, _height: number): this {
    return unavailable();
  }
  resize(_width: number, _height: number): this {
    return unavailable();
  }
  fillRect(_x: number, _y: number, _width: number, _height: number): this {
    return unavailable();
  }
  clearRect(_x: number, _y: number, _width: number, _height: number): this {
    return unavailable();
  }
  pointerRect(_x: number, _y: number, _width: number, _height: number): this {
    return unavailable();
  }
  beginPath(): this {
    return unavailable();
  }
  moveTo(_x: number, _y: number): this {
    return unavailable();
  }
  lineTo(_x: number, _y: number): this {
    return unavailable();
  }
  bezierCurveTo(_cp1x: number, _cp1y: number, _cp2x: number, _cp2y: number, _x: number, _y: number): this {
    return unavailable();
  }
  quadraticCurveTo(_cpx: number, _cpy: number, _x: number, _y: number): this {
    return unavailable();
  }
  arc(
    _x: number,
    _y: number,
    _radius: number,
    _startAngle: number,
    _endAngle: number,
    _counterclockwise?: boolean
  ): this {
    return unavailable();
  }
  fill(): this {
    return unavailable();
  }
  stroke(): this {
    return unavailable();
  }
  closePath(): this {
    return unavailable();
  }
  fillText(_text: string, _x: number, _y: number): this {
    return unavailable();
  }
  save(): this {
    return unavailable();
  }
  restore(): this {
    return unavailable();
  }
  openGroup(_cls?: string, _id?: string): never {
    return unavailable();
  }
  closeGroup(): void {
    unavailable();
  }
  openRotation(_angle: number, _x: number, _y: number): void {
    unavailable();
  }
  closeRotation(): void {
    unavailable();
  }
  add(_child: unknown): void {
    unavailable();
  }
  measureText(_text: string): TextMeasure {
    return unavailable();
  }
  setFont(_f?: string | object, _size?: string | number, _weight?: string | number, _style?: string): this {
    return unavailable();
  }
  getFont(): string {
    return unavailable();
  }
  set fillStyle(_s: string) {
    unavailable();
  }
  get fillStyle(): string {
    return unavailable();
  }
  set strokeStyle(_s: string) {
    unavailable();
  }
  get strokeStyle(): string {
    return unavailable();
  }
}
