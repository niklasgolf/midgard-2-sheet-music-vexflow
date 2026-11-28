/**
 * Measure SVG content bounds vs host dimensions.
 *
 * Architectural rule: every measure SVG must be large enough to contain all of its
 * own musical graphics (staff, notes, modifiers, expressions, ossia, …).
 * Size the SVG from real ink bounds — never clip or shrink the music to fit.
 */

export interface SvgContentBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MeasureBoundsCheck {
  ok: boolean;
  message: string;
  measureNumber: number;
  overflow: { left: number; right: number; top: number; bottom: number };
  bounds: SvgContentBounds | null;
  viewBox: SvgContentBounds | null;
}

const EPS = 0.75; // sub-pixel / anti-alias tolerance

/** True graphical ink of an SVG root (includes transformed groups such as ossia). */
export function measureSvgContentBounds(svg: SVGSVGElement): SvgContentBounds | null {
  try {
    const bb = svg.getBBox();
    if (!Number.isFinite(bb.width) || !Number.isFinite(bb.height)) return null;
    // Empty drawing
    if (bb.width === 0 && bb.height === 0) return null;
    return { x: bb.x, y: bb.y, width: bb.width, height: bb.height };
  } catch {
    return null;
  }
}

export function readSvgViewBox(svg: SVGSVGElement): SvgContentBounds {
  const vb = svg.viewBox?.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    return { x: vb.x, y: vb.y, width: vb.width, height: vb.height };
  }
  const w = Number(svg.getAttribute('width')) || 0;
  const h = Number(svg.getAttribute('height')) || 0;
  return { x: 0, y: 0, width: w, height: h };
}

export type MeasureFrameExpectation = 'analysis' | 'sheet' | 'none';

/**
 * Verify that all ink lies inside the SVG viewBox (which maps 1:1 to the white SVG).
 * Optionally also checks DIV padding / grey-frame geometry for the current presentation mode.
 */
export function checkMeasureSvgContainsInk(
  svg: SVGSVGElement,
  measureNumber: number,
  epsilon: number = EPS,
  frameExpectation: MeasureFrameExpectation = 'none'
): MeasureBoundsCheck {
  const bounds = measureSvgContentBounds(svg);
  const viewBox = readSvgViewBox(svg);
  if (!bounds) {
    return {
      ok: false,
      message: `fail: measure ${measureNumber} has no measurable SVG ink`,
      measureNumber,
      overflow: { left: 0, right: 0, top: 0, bottom: 0 },
      bounds: null,
      viewBox,
    };
  }

  const overflow = {
    left: viewBox.x - bounds.x,
    top: viewBox.y - bounds.y,
    right: bounds.x + bounds.width - (viewBox.x + viewBox.width),
    bottom: bounds.y + bounds.height - (viewBox.y + viewBox.height),
  };

  const inkOk =
    overflow.left <= epsilon &&
    overflow.top <= epsilon &&
    overflow.right <= epsilon &&
    overflow.bottom <= epsilon;

  const div = svg.parentElement;
  let frameOk = true;
  let frameDetail = '';
  if (div && frameExpectation !== 'none') {
    const dr = div.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    const left = sr.left - dr.left;
    const right = dr.right - sr.right;
    const top = sr.top - dr.top;
    const bottom = dr.bottom - sr.bottom;
    if (frameExpectation === 'analysis') {
      // ~5px padding (+ coloured borders on top/bottom).
      frameOk = left >= 4 && right >= 4 && top >= 2 && bottom >= 2;
      if (!frameOk) {
        frameDetail = ` analysis-frame L=${left.toFixed(1)} R=${right.toFixed(1)} T=${top.toFixed(1)} B=${bottom.toFixed(1)}`;
      }
    } else {
      // Sheet mode: no technical padding — SVG flush with DIV (≤1px tolerance).
      frameOk = left <= 1.5 && right <= 1.5 && top <= 1.5 && bottom <= 1.5;
      if (!frameOk) {
        frameDetail = ` sheet-flush L=${left.toFixed(1)} R=${right.toFixed(1)} T=${top.toFixed(1)} B=${bottom.toFixed(1)}`;
      }
    }
  }

  const ok = inkOk && frameOk;
  const fmt = (n: number) => (Math.abs(n) < 0.05 ? '0' : n.toFixed(1));
  const modeLabel =
    frameExpectation === 'analysis'
      ? ' + 5px analysis frame'
      : frameExpectation === 'sheet'
        ? ' + sheet flush'
        : '';
  return {
    ok,
    message: ok
      ? `ok: measure ${measureNumber} SVG contains all ink${modeLabel} (viewBox ${Math.round(viewBox.width)}×${Math.round(viewBox.height)})`
      : !inkOk
        ? `fail: measure ${measureNumber} ink overflows SVG (L=${fmt(overflow.left)} T=${fmt(overflow.top)} R=${fmt(overflow.right)} B=${fmt(overflow.bottom)})`
        : `fail: measure ${measureNumber} frame geometry${frameDetail}`,
    measureNumber,
    overflow,
    bounds,
    viewBox,
  };
}
