// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// @author Ron B. Yeh
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0 (SVG host helpers only).

import { globalObject } from './util';

/** Detect canvas hosts (midGard never uses them for rendering). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isHTMLCanvas(element: any): element is HTMLCanvasElement {
  if (!element) return false;
  const global = globalObject();
  return (
    (typeof global.HTMLCanvasElement === 'function' && element instanceof global.HTMLCanvasElement) ||
    (typeof element.getContext === 'function' && typeof element.toDataURL === 'function')
  );
}

/** True when `element` can host an SVGContext (HTML DIV or DIV-like host). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isHTMLDiv(element: any): element is HTMLDivElement {
  if (!element) return false;

  const global = globalObject();
  return (
    (typeof global.HTMLDivElement === 'function' && element instanceof global.HTMLDivElement) ||
    (typeof element.appendChild === 'function' && typeof element.style === 'object')
  );
}
