/**
 * Visual musical ink bounds for measure SVGs.
 *
 * SVG `<text>.getBBox()` for Bravura returns the font em-box (~4em tall), not the
 * painted glyph. Using that for fitToContent / row align inflates viewBoxes with
 * transparent whitespace. This helper unions real path ink with Bravura glyph
 * ink tables (same source as TextMetricsCache).
 */

import { bravuraInkForCodePoint } from './fonts/bravuraInkMetrics';

export interface SvgInkBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EM_BOX_FACTOR = 1.5; // treat getBBox taller than this × fontSize as em-box inflation

function isHiddenPlaceholder(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag !== 'rect') return false;
  const opacity = Number(el.getAttribute('opacity') ?? 1);
  if (opacity === 0) return true;
  const fill = (el.getAttribute('fill') || '').toLowerCase();
  const stroke = (el.getAttribute('stroke') || '').toLowerCase();
  const noStroke = stroke === 'none' || stroke === '' || !el.hasAttribute('stroke');
  if (!noStroke) return false;
  if (fill !== '#ffffff' && fill !== '#fff' && fill !== 'white') return false;
  try {
    const bb = (el as SVGGraphicsElement).getBBox();
    return bb.width > 40 && bb.height > 40;
  } catch {
    return false;
  }
}

/** Optical ink box for one SVG text node (Bravura tables when available). */
export function svgTextVisualBounds(el: SVGTextElement): SvgInkBounds | null {
  let bb: DOMRect;
  try {
    bb = el.getBBox();
  } catch {
    return null;
  }
  if (!Number.isFinite(bb.width) || !Number.isFinite(bb.height)) return null;
  if (bb.width === 0 && bb.height === 0) return null;

  const fs = parseFloat(getComputedStyle(el).fontSize) || 40;
  const text = el.textContent ?? '';
  const yAnchor = el.y.baseVal.length > 0 ? el.y.baseVal[0]!.value : bb.y + bb.height / 2;
  const xAnchor = el.x.baseVal.length > 0 ? el.x.baseVal[0]!.value : bb.x;

  // Already tight (non-Bravura / small labels).
  if (bb.height <= fs * EM_BOX_FACTOR) {
    return { x: bb.x, y: bb.y, width: bb.width, height: bb.height };
  }

  if (text.length > 0) {
    let ascent = 0;
    let descent = 0;
    let left = 0;
    let right = 0;
    let width = 0;
    let i = 0;
    let index = 0;
    let ok = true;
    while (i < text.length) {
      const cp = text.codePointAt(i)!;
      const ink = bravuraInkForCodePoint(cp);
      if (!ink) {
        ok = false;
        break;
      }
      const [a, d, l, r, w] = ink;
      ascent = Math.max(ascent, a * fs);
      descent = Math.max(descent, d * fs);
      if (index === 0) left = l * fs;
      right = width + r * fs;
      width += w * fs;
      i += cp > 0xffff ? 2 : 1;
      index += 1;
    }
    if (ok && ascent + descent > 0) {
      return {
        x: xAnchor - left,
        y: yAnchor - ascent,
        width: Math.max(width, left + right, bb.width * 0.15),
        height: ascent + descent,
      };
    }
  }

  // Fallback: clamp em-box around the musical anchor (yAttr).
  const h = fs * 1.25;
  return {
    x: bb.x,
    y: yAnchor - h / 2,
    width: Math.max(bb.width, fs * 0.25),
    height: h,
  };
}

/**
 * Union of visible musical ink in an SVG root.
 * Skips defs, opacity-0 / white background placeholders, and Bravura em-box inflation.
 */
export function measureSvgVisualInkBounds(svg: SVGSVGElement): SvgInkBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  const include = (x: number, y: number, w: number, h: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return;
    if (w <= 0 && h <= 0) return;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y + h);
    found = true;
  };

  for (const el of svg.querySelectorAll('*')) {
    if (el.closest('defs')) continue;
    if (!(el instanceof SVGGraphicsElement)) continue;
    if (isHiddenPlaceholder(el)) continue;

    const tag = el.tagName.toLowerCase();
    // Skip container groups — their getBBox re-inflates via child text em-boxes.
    if (tag === 'g' || tag === 'svg' || tag === 'a' || tag === 'symbol') continue;

    try {
      if (el instanceof SVGTextElement) {
        const box = svgTextVisualBounds(el);
        if (box) include(box.x, box.y, box.width, box.height);
        continue;
      }
      const bb = el.getBBox();
      if (!Number.isFinite(bb.width) || !Number.isFinite(bb.height)) continue;
      if (bb.width === 0 && bb.height === 0) continue;
      include(bb.x, bb.y, bb.width, bb.height);
    } catch {
      /* non-geometry */
    }
  }

  if (!found) {
    // Last resort: raw root bbox (may include em-box inflation).
    try {
      const bb = svg.getBBox();
      if (bb.width === 0 && bb.height === 0) return null;
      return { x: bb.x, y: bb.y, width: bb.width, height: bb.height };
    } catch {
      return null;
    }
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}
