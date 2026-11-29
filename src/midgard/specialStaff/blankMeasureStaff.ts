/**
 * Blank midGard Special Staff measure — pure SVG, Version 1 drawing order.
 * ONE MEASURE = ONE DIV = ONE SVG (host created by the panel).
 */

import {
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_NATIVE_MEASURE_WIDTH,
  MIDGARD_STAFF_HEIGHT,
} from './geometry';
import { paintMidgardStaffChrome } from './staffChrome';

export interface BlankMidgardMeasureOptions {
  /**
   * Measure width in native SVG units.
   * Vertical geometry and side-margin widths stay fixed; only the span between
   * margins grows so adjacent measures can meet seamlessly later.
   */
  width?: number;
}

/**
 * Paint the six colored groups + margins + lines into an existing SVG
 * across the full measure width. Drawing order: bands → margins → lines
 * (caller may supply white background first; paintMidgardStaffChrome includes paper).
 */
export function drawBlankMidgardMeasureStaff(
  svg: SVGSVGElement,
  x1: number,
  x2: number,
  _options?: { marginWidth?: number; marginFill?: string; line?: string }
): void {
  // Phase F3.1: chrome always spans the full measure [0, width] so adjacent
  // measures join; x1/x2 kept for API compatibility (width = x2 - x1 when x1===0).
  const width = x1 === 0 ? x2 : x2 - x1;
  paintMidgardStaffChrome(svg, width);
}

/**
 * Create one blank measure SVG (white bg + staff). Native viewBox geometry unchanged
 * when displayed with CSS width:100%; height:auto.
 */
export function createBlankMidgardMeasureSvg(
  options: BlankMidgardMeasureOptions = {}
): SVGSVGElement {
  const width = options.width ?? MIDGARD_NATIVE_MEASURE_WIDTH;
  if (!(width > MIDGARD_MARGIN_WIDTH * 2)) {
    throw new RangeError(`Special Staff measure width must exceed 2× margin (${MIDGARD_MARGIN_WIDTH})`);
  }

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${MIDGARD_STAFF_HEIGHT}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(MIDGARD_STAFF_HEIGHT));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Blank midGard Special Staff measure');
  svg.classList.add('special-staff-svg');
  // Prevent inherited black stroke from SVGContext-style attributes if stamped later.
  svg.style.stroke = 'none';

  paintMidgardStaffChrome(svg, width);
  return svg;
}
