// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// SVG drawing backend, pixel sizing, and state.
// MIT License
// @author Gregory Ristow (2015)
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0.
// Phase A: SVG-only (no portable path export / Canvas backend).

import { Element } from './element';
import { Font, type FontInfo, FontStyle, FontWeight } from './font';
import { Metrics } from './metrics';
import { RenderContext, type LineCap, type TextMeasure } from './rendercontext';
import { type SVGFont, svgWithFontPaths } from './svgexport';
import { Tables } from './tables';
import { cloneValue, normalizeAngle, prefix, RuntimeError } from './util';

export type Attributes = {
  [name: string]: string | number | undefined;
  'font-family'?: string;
  'font-size'?: string | number;
  'font-style'?: string;
  'font-weight'?: string | number;
  scaleX?: number;
  scaleY?: number;
};

/** For a particular element type (e.g., rect), we will not apply certain presentation attributes. */
const ATTRIBUTES_TO_IGNORE: Record<string, Record<string, boolean>> = {
  path: {
    x: true,
    y: true,
    width: true,
    height: true,
    'font-family': true,
    'font-weight': true,
    'font-style': true,
    'font-size': true,
  },
  rect: {
    'font-family': true,
    'font-weight': true,
    'font-style': true,
    'font-size': true,
  },
  text: {
    width: true,
    height: true,
  },
};

/** Return true for attribute names that can install script or raw CSS on a live SVG element. */
function isUnsafeAttributeName(attributeName: string): boolean {
  const normalizedName = attributeName.toLowerCase();
  return (
    normalizedName.startsWith('on') ||
    normalizedName === 'style' ||
    normalizedName === 'href' ||
    normalizedName.endsWith(':href')
  );
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const TWO_PI = 2 * Math.PI;

export interface State {
  font?: string;
  state: Attributes;
  attributes: Attributes;
}

/**
 * SVG rendering context with an API similar to CanvasRenderingContext2D.
 */
export class SVGContext extends RenderContext {
  protected static measureTextElement = new Element();

  /** Serialize a drawing. Supplying fonts converts all text to portable paths. */
  static toSVG(svg: SVGSVGElement, fonts?: SVGFont[]): string {
    const output = fonts === undefined ? svg : svgWithFontPaths(svg, fonts);
    const Serializer = svg.ownerDocument.defaultView?.XMLSerializer ?? XMLSerializer;
    return new Serializer().serializeToString(output);
  }

  /** Export without modifying the live drawing. */
  toSVG(fonts?: SVGFont[]): string {
    return SVGContext.toSVG(this.svg, fonts);
  }

  element: HTMLElement;
  svg: SVGSVGElement;
  width: number = 0;
  height: number = 0;
  path: string;
  pen: { x: number; y: number };
  attributes: Attributes;
  state: Attributes;
  stateStack: State[];

  parent: SVGGElement;
  groups: SVGGElement[];
  protected groupAttributes: Attributes[];

  protected precision = 1;

  backgroundFillStyle: string = 'white';

  /** Formatted as CSS font shorthand (e.g., 'italic bold 12pt Arial') */
  protected fontCSSString: string = '';

  constructor(element: HTMLElement) {
    super();
    this.element = element;

    this.precision = Math.pow(10, Tables.RENDER_PRECISION_PLACES);

    const svg = this.create('svg');
    svg.setAttribute('pointer-events', 'none');
    this.element.appendChild(svg);
    this.svg = svg;

    this.parent = this.svg;
    this.groups = [this.svg];

    this.path = '';
    this.pen = { x: NaN, y: NaN };

    const defaultFontAttributes = {
      'font-family': Metrics.get('fontFamily') as string,
      'font-size': '10pt',
      'font-weight': FontWeight.NORMAL,
      'font-style': FontStyle.NORMAL,
    };

    this.state = {
      scaleX: 1,
      scaleY: 1,
      ...defaultFontAttributes,
    };

    this.attributes = {
      'stroke-width': 1.0,
      'stroke-dasharray': 'none',
      fill: 'black',
      stroke: 'black',
      shadowBlur: 0,
      shadowColor: 'black',
      ...defaultFontAttributes,
    };

    this.groupAttributes = [];
    this.applyAttributes(svg, this.attributes);
    this.groupAttributes.push({ ...this.attributes });

    this.stateStack = [];
  }

  protected round(n: number): number {
    return Math.round(n * this.precision) / this.precision;
  }

  create(svgElementType: 'g'): SVGGElement;
  create(svgElementType: 'path'): SVGPathElement;
  create(svgElementType: 'rect'): SVGRectElement;
  create(svgElementType: 'svg'): SVGSVGElement;
  create(svgElementType: 'text'): SVGTextElement;
  create(svgElementType: string): SVGElement;
  create(svgElementType: string): SVGElement {
    return document.createElementNS(SVG_NS, svgElementType);
  }

  openGroup(cls?: string, id?: string): SVGGElement {
    const group = this.create('g');
    this.groups.push(group);
    this.parent.appendChild(group);
    this.parent = group;
    if (cls) group.setAttribute('class', prefix(cls));
    if (id) group.setAttribute('id', prefix(id));

    this.applyAttributes(group, this.attributes);
    this.groupAttributes.push({ ...this.groupAttributes[this.groupAttributes.length - 1], ...this.attributes });
    return group;
  }

  closeGroup(): void {
    this.groups.pop();
    this.groupAttributes.pop();
    this.parent = this.groups[this.groups.length - 1];
  }

  openRotation(angleDegrees: number, x: number, y: number): void {
    this.openGroup().setAttribute('transform', `translate(${x},${y}) rotate(${angleDegrees}) translate(-${x},-${y})`);
  }

  closeRotation(): void {
    this.closeGroup();
  }

  add(elem: SVGElement): void {
    this.parent.appendChild(elem);
  }

  setFillStyle(style: string): this {
    this.attributes.fill = style;
    return this;
  }

  setBackgroundFillStyle(style: string): this {
    this.backgroundFillStyle = style;
    return this;
  }

  setStrokeStyle(style: string): this {
    this.attributes.stroke = style;
    return this;
  }

  setShadowColor(color: string): this {
    this.attributes.shadowColor = color;
    return this;
  }

  setShadowBlur(blur: number): this {
    this.attributes.shadowBlur = blur;
    return this;
  }

  setLineWidth(width: number): this {
    this.attributes['stroke-width'] = width;
    return this;
  }

  setLineDash(lineDash: number[]): this {
    if (Object.prototype.toString.call(lineDash) === '[object Array]') {
      this.attributes['stroke-dasharray'] = lineDash.join(',');
      return this;
    } else {
      throw new RuntimeError('ArgumentError', 'lineDash must be an array of integers.');
    }
  }

  setLineCap(capType: LineCap): this {
    this.attributes['stroke-linecap'] = capType;
    return this;
  }

  resize(width: number, height: number): this {
    this.width = width;
    this.height = height;

    this.svg.style.width = `${width}px`;
    this.svg.style.height = `${height}px`;

    const attributes = {
      width,
      height,
    };

    this.applyAttributes(this.svg, attributes);
    // Absolute pixel size: reset scale bookkeeping. Do not multiply prior scaleX/Y
    // (that compounded on every MeasureHost.resize and shrank the viewBox incorrectly).
    this.state.scaleX = 1;
    this.state.scaleY = 1;
    this.setViewBox(0, 0, width, height);
    // Do not set this.element.style.width/height here. When the element is a
    // padded measure DIV under border-box sizing, forcing it to the SVG size
    // collapses CSS padding and clips the grey frame.
    return this;
  }

  scale(x: number, y: number): this {
    this.state.scaleX = this.state.scaleX ? this.state.scaleX * x : x;
    this.state.scaleY = this.state.scaleY ? this.state.scaleY * y : y;
    const visibleWidth = this.width / this.state.scaleX;
    const visibleHeight = this.height / this.state.scaleY;
    this.setViewBox(0, 0, visibleWidth, visibleHeight);

    return this;
  }

  setViewBox(viewBoxOrMinX: string | number, minY?: number, width?: number, height?: number): void {
    if (typeof viewBoxOrMinX === 'string') {
      this.svg.setAttribute('viewBox', viewBoxOrMinX);
    } else {
      const viewBoxString = viewBoxOrMinX + ' ' + minY + ' ' + width + ' ' + height;
      this.svg.setAttribute('viewBox', viewBoxString);
    }
  }

  applyAttributes(element: SVGElement, attributes: Attributes): SVGElement {
    const attrNamesToIgnore = ATTRIBUTES_TO_IGNORE[element.nodeName];
    for (const attrName of Object.keys(attributes)) {
      if (isUnsafeAttributeName(attrName) || (attrNamesToIgnore && attrNamesToIgnore[attrName])) {
        continue;
      }
      if (
        attributes[attrName] &&
        (this.groupAttributes.length === 0 ||
          attributes[attrName] != this.groupAttributes[this.groupAttributes.length - 1][attrName])
      )
        element.setAttributeNS(null, attrName, attributes[attrName] as string);
    }

    return element;
  }

  clear(): void {
    while (this.svg.lastChild) {
      this.svg.removeChild(this.svg.lastChild);
    }
  }

  rect(x: number, y: number, width: number, height: number, attributes?: Attributes): this {
    if (height < 0) {
      y += height;
      height *= -1;
    }

    const rectangle = this.create('rect');
    attributes = attributes ?? { fill: 'none', 'stroke-width': this.attributes['stroke-width'], stroke: 'black' };
    x = this.round(x);
    y = this.round(y);
    width = this.round(width);
    height = this.round(height);
    this.applyAttributes(rectangle, { x, y, width, height, ...attributes });
    this.add(rectangle);
    return this;
  }

  fillRect(x: number, y: number, width: number, height: number): this {
    const attributes = { fill: this.attributes.fill, stroke: 'none' };
    this.rect(x, y, width, height, attributes);
    return this;
  }

  pointerRect(x: number, y: number, width: number, height: number): this {
    const attributes = { opacity: '0', 'pointer-events': 'auto' };
    this.rect(x, y, width, height, attributes);
    return this;
  }

  clearRect(x: number, y: number, width: number, height: number): this {
    this.rect(x, y, width, height, { fill: this.backgroundFillStyle, stroke: 'none' });
    return this;
  }

  beginPath(): this {
    this.path = '';
    this.pen.x = NaN;
    this.pen.y = NaN;
    return this;
  }

  moveTo(x: number, y: number): this {
    x = this.round(x);
    y = this.round(y);
    this.path += 'M' + x + ' ' + y;
    this.pen.x = x;
    this.pen.y = y;
    return this;
  }

  lineTo(x: number, y: number): this {
    x = this.round(x);
    y = this.round(y);
    this.path += 'L' + x + ' ' + y;
    this.pen.x = x;
    this.pen.y = y;
    return this;
  }

  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): this {
    x = this.round(x);
    y = this.round(y);
    x1 = this.round(x1);
    y1 = this.round(y1);
    x2 = this.round(x2);
    y2 = this.round(y2);
    this.path += 'C' + x1 + ' ' + y1 + ',' + x2 + ' ' + y2 + ',' + x + ' ' + y;
    this.pen.x = x;
    this.pen.y = y;
    return this;
  }

  quadraticCurveTo(x1: number, y1: number, x: number, y: number): this {
    x = this.round(x);
    y = this.round(y);
    x1 = this.round(x1);
    y1 = this.round(y1);
    this.path += 'Q' + x1 + ' ' + y1 + ',' + x + ' ' + y;
    this.pen.x = x;
    this.pen.y = y;
    return this;
  }

  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number, counterclockwise: boolean): this {
    let x0 = x + radius * Math.cos(startAngle);
    let y0 = y + radius * Math.sin(startAngle);
    x0 = this.round(x0);
    y0 = this.round(y0);

    const tmpStartTest = normalizeAngle(startAngle);
    const tmpEndTest = normalizeAngle(endAngle);
    if (
      (!counterclockwise && endAngle - startAngle >= TWO_PI) ||
      (counterclockwise && startAngle - endAngle >= TWO_PI) ||
      tmpStartTest === tmpEndTest
    ) {
      let x1 = x + radius * Math.cos(startAngle + Math.PI);
      let y1 = y + radius * Math.sin(startAngle + Math.PI);
      x1 = this.round(x1);
      y1 = this.round(y1);
      radius = this.round(radius);
      this.path += `M${x0} ${y0} A${radius} ${radius} 0 0 0 ${x1} ${y1} `;
      this.path += `A${radius} ${radius} 0 0 0 ${x0} ${y0}`;
      this.pen.x = x0;
      this.pen.y = y0;
    } else {
      let x1 = x + radius * Math.cos(endAngle);
      let y1 = y + radius * Math.sin(endAngle);

      startAngle = tmpStartTest;
      endAngle = tmpEndTest;
      let large: boolean;
      if (Math.abs(endAngle - startAngle) < Math.PI) {
        large = counterclockwise;
      } else {
        large = !counterclockwise;
      }
      if (startAngle > endAngle) {
        large = !large;
      }

      const sweep = !counterclockwise;

      x1 = this.round(x1);
      y1 = this.round(y1);
      radius = this.round(radius);
      this.path += `M${x0} ${y0} A${radius} ${radius} 0 ${+large} ${+sweep} ${x1} ${y1}`;
      this.pen.x = x1;
      this.pen.y = y1;
    }
    return this;
  }

  closePath(): this {
    this.path += 'Z';
    return this;
  }

  protected getShadowStyle(): string {
    return `drop-shadow(0 0 ${(this.attributes.shadowBlur as number) / 1.5}px ${this.attributes.shadowColor})`;
  }

  fill(attributes?: Attributes): this {
    const path = this.create('path');
    if (typeof attributes === 'undefined') {
      attributes = { ...this.attributes, stroke: 'none' };
    }

    attributes.d = this.path;
    if ((this.attributes.shadowBlur as number) > 0) {
      path.style.filter = this.getShadowStyle();
    }

    this.applyAttributes(path, attributes);
    this.add(path);
    return this;
  }

  stroke(): this {
    const path = this.create('path');
    const attributes: Attributes = {
      ...this.attributes,
      fill: 'none',
      d: this.path,
    };
    if ((this.attributes.shadowBlur as number) > 0) {
      path.style.filter = this.getShadowStyle();
    }

    this.applyAttributes(path, attributes);
    this.add(path);
    return this;
  }

  measureText(text: string): TextMeasure {
    SVGContext.measureTextElement.setText(text);
    SVGContext.measureTextElement.setFont(
      this.attributes['font-family'],
      this.attributes['font-size'],
      this.attributes['font-weight'],
      this.attributes['font-style']
    );
    const bb = SVGContext.measureTextElement.getBoundingBox();
    return { x: bb.x, y: bb.y, width: bb.w, height: bb.h };
  }

  fillText(text: string, x: number, y: number): this {
    if (!text || text.length <= 0) {
      return this;
    }
    x = this.round(x);
    y = this.round(y);
    const attributes: Attributes = {
      ...this.attributes,
      stroke: 'none',
      x,
      y,
    };

    const txt = this.create('text');
    txt.textContent = text;
    this.applyAttributes(txt, attributes);
    this.add(txt);
    return this;
  }

  save(): this {
    this.stateStack.push({
      font: this.fontCSSString,
      state: cloneValue(this.state),
      attributes: cloneValue(this.attributes),
    });
    return this;
  }

  restore(): this {
    const savedState = this.stateStack.pop();
    if (savedState) {
      this.state = cloneValue(savedState.state);
      this.attributes = cloneValue(savedState.attributes);
      this.fontCSSString =
        savedState.font ??
        Font.toCSSString({
          family: this.attributes['font-family'],
          size: this.attributes['font-size'],
          weight: this.attributes['font-weight'],
          style: this.attributes['font-style'],
        });
    }
    return this;
  }

  set fillStyle(style: string) {
    this.setFillStyle(style);
  }

  get fillStyle(): string {
    return this.attributes.fill as string;
  }

  set strokeStyle(style: string) {
    this.setStrokeStyle(style);
  }

  get strokeStyle(): string {
    return this.attributes.stroke as string;
  }

  setFont(f?: string | FontInfo, size?: string | number, weight?: string | number, style?: string): this {
    const fontInfo = Font.validate(f, size, weight, style);
    this.fontCSSString = Font.toCSSString(fontInfo);
    const fontAttributes = {
      'font-family': fontInfo.family,
      'font-size': fontInfo.size,
      'font-weight': fontInfo.weight,
      'font-style': fontInfo.style,
    };
    this.attributes = { ...this.attributes, ...fontAttributes };
    this.state = { ...this.state, ...fontAttributes };
    return this;
  }

  getFont(): string {
    return this.fontCSSString;
  }
}
