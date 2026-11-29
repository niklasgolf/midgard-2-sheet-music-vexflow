/**
 * midGard staff chrome helpers — paper, bands, margins, lines; ink measurement.
 * Rects must set stroke="none" so they do not inherit SVGContext's root stroke="black"
 * (that inheritance caused the unwanted vertical margin/box outlines in F3).
 */

import {
  MIDGARD_GROUP_COLORS,
  MIDGARD_LINE,
  MIDGARD_MARGIN_FILL,
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_PAPER,
  MIDGARD_STAFF_HEIGHT,
  MIDGARD_STROKE,
} from './geometry';
import {
  FULL_STAFF_LAYOUT,
  layoutGroupLines,
  layoutGroupTop,
  layoutStaffBottom,
  type StaffLayout,
} from './staffLayout';

const SVG_NS = 'http://www.w3.org/2000/svg';

function appendRect(
  svg: SVGSVGElement,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  attrs?: Record<string, string>
): void {
  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', String(x));
  rect.setAttribute('y', String(y));
  rect.setAttribute('width', String(width));
  rect.setAttribute('height', String(height));
  rect.setAttribute('fill', fill);
  // Critical: SVGContext stamps stroke="black" on the root <svg>; presentation
  // attributes inherit. Without stroke="none", every band/margin becomes a box.
  rect.setAttribute('stroke', 'none');
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) rect.setAttribute(k, v);
  }
  svg.append(rect);
}

/**
 * White paper + bands + margins + horizontal rules across [0, width].
 * When `layout` omits outer groups, only the kept bands/lines are painted and
 * the paper height matches `layout.staffHeight`.
 */
export function paintMidgardStaffChrome(
  svg: SVGSVGElement,
  width: number,
  layout: StaffLayout = FULL_STAFF_LAYOUT
): void {
  appendRect(svg, 0, 0, width, layout.staffHeight, MIDGARD_PAPER, {
    'data-midgard-paper': 'true',
  });

  for (const index of layout.groups) {
    const lines = layoutGroupLines(index, layout);
    const color = MIDGARD_GROUP_COLORS[index] ?? MIDGARD_GROUP_COLORS[0];
    for (let band = 0; band < lines.length - 1; band++) {
      const upper = lines[band]!;
      const lower = lines[band + 1]!;
      appendRect(
        svg,
        0,
        upper + MIDGARD_STROKE / 2,
        width,
        lower - upper - MIDGARD_STROKE,
        color,
        { 'data-midgard-band': 'true', 'data-midgard-group': String(index) }
      );
    }
  }

  const top = layoutGroupTop(layout.firstGroup, layout);
  const bottom = layoutStaffBottom(layout);
  const marginHeight = bottom - top;
  appendRect(svg, 0, top, MIDGARD_MARGIN_WIDTH, marginHeight, MIDGARD_MARGIN_FILL, {
    'data-margin': 'left',
  });
  appendRect(
    svg,
    width - MIDGARD_MARGIN_WIDTH,
    top,
    MIDGARD_MARGIN_WIDTH,
    marginHeight,
    MIDGARD_MARGIN_FILL,
    { 'data-margin': 'right' }
  );

  for (const index of layout.groups) {
    for (const y of layoutGroupLines(index, layout)) {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', '0');
      line.setAttribute('x2', String(width));
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', MIDGARD_LINE);
      line.setAttribute('stroke-width', String(MIDGARD_STROKE));
      line.setAttribute('data-midgard-line', 'true');
      line.setAttribute('data-midgard-group', String(index));
      svg.append(line);
    }
  }
}

function isStaffChrome(el: Element): boolean {
  return (
    el.hasAttribute('data-midgard-paper') ||
    el.hasAttribute('data-midgard-band') ||
    el.hasAttribute('data-midgard-line') ||
    el.hasAttribute('data-margin') ||
    el.getAttribute('data-ledger') === 'midgard'
  );
}

export interface InkBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

/**
 * Union getBBox of visible musical ink (glyph text + stroked/filled paths).
 * Avoids VF StaveNote group bboxes, which are inflated by invisible pointer rects
 * that often report x=0 and span the full staff height.
 */
export function measureMusicalInk(svg: SVGSVGElement): InkBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  const absorb = (el: SVGGraphicsElement) => {
    try {
      const bb = el.getBBox();
      if (!(bb.width > 0 || bb.height > 0)) return;
      // Ignore near-full-staff phantom boxes (pointer / empty frames).
      const svgW = Number(svg.getAttribute('width')) || 0;
      if (svgW > 0 && bb.width >= svgW - 1 && bb.height > MIDGARD_STAFF_HEIGHT * 0.5) return;
      found = true;
      minX = Math.min(minX, bb.x);
      minY = Math.min(minY, bb.y);
      maxX = Math.max(maxX, bb.x + bb.width);
      maxY = Math.max(maxY, bb.y + bb.height);
    } catch {
      /* getBBox can throw for detached/non-rendered nodes */
    }
  };

  for (const el of svg.querySelectorAll('text, path, ellipse, circle')) {
    if (el.closest('[data-midgard-paper],[data-midgard-band],[data-margin],[data-midgard-line],[data-ledger]')) {
      continue;
    }
    const opacity = el.getAttribute('opacity');
    if (opacity === '0') continue;
    const fill = el.getAttribute('fill');
    const stroke = el.getAttribute('stroke');
    if (el.tagName === 'path' && (fill === 'none' || !fill) && (stroke === 'none' || stroke === null)) {
      // Path may still inherit stroke from a parent group — keep it.
    }
    if (el instanceof SVGGraphicsElement) absorb(el);
  }

  if (!found) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    right: maxX,
    bottom: maxY,
  };
}

/**
 * Final measure width from musical ink: left margin is reserved (ink must start
 * at/after it), right margin is appended after the rightmost ink.
 */
export function widthFromInk(ink: InkBounds, padRight = 2): number {
  return Math.ceil(Math.max(ink.right, MIDGARD_MARGIN_WIDTH) + padRight + MIDGARD_MARGIN_WIDTH);
}

/** True when musical ink stays clear of both reserved margins. */
export function inkRespectsMargins(ink: InkBounds, measureWidth: number, epsilon = 0.75): boolean {
  const leftOk = ink.x >= MIDGARD_MARGIN_WIDTH - epsilon;
  const rightOk = ink.right <= measureWidth - MIDGARD_MARGIN_WIDTH + epsilon;
  return leftOk && rightOk;
}

/**
 * Tight vertical span for a glyph `<text>`. SMuFL/Bravura getBBox em-boxes are
 * ~160px tall and must not drive row padding — use the baseline `y` ± a fraction
 * of font-size instead.
 */
function tightTextSpan(el: Element): { y0: number; y1: number } | null {
  if (!(el instanceof SVGGraphicsElement) || el.tagName.toLowerCase() !== 'text') return null;
  const yAttr = Number(el.getAttribute('y'));
  const fsRaw = el.getAttribute('font-size');
  const fs = fsRaw ? parseFloat(fsRaw) : 30;
  const half = Math.max(5, (Number.isFinite(fs) ? fs : 30) * 0.45);
  if (Number.isFinite(yAttr)) {
    return { y0: yAttr - half, y1: yAttr + half };
  }
  try {
    const bb = el.getBBox();
    // Fall back to a capped box around the bbox center.
    const mid = bb.y + bb.height / 2;
    const h = Math.min(bb.height, half * 2);
    return { y0: mid - h / 2, y1: mid + h / 2 };
  } catch {
    return null;
  }
}

/**
 * How far musical / annotation ink extends above y=0 or below staffHeight
 * in content coordinates (before row pad wrap). Used to keep notes, stems,
 * ledgers, ossias, and text fully visible with shared row padding.
 */
export function measureContentVerticalOverflow(
  svg: SVGSVGElement,
  staffHeight = MIDGARD_STAFF_HEIGHT,
  clearance = 4
): { topPad: number; bottomPad: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  let found = false;

  const absorbSpan = (y0: number, y1: number) => {
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) return;
    found = true;
    minY = Math.min(minY, y0);
    maxY = Math.max(maxY, y1);
  };

  // Placed annotations (translate-only dy).
  for (const el of svg.querySelectorAll('[data-midgard-text-placed="true"]')) {
    if (!(el instanceof SVGGraphicsElement)) continue;
    const dy = Number(el.getAttribute('data-midgard-text-dy') ?? 0);
    const text = el.querySelector('text') ?? (el.tagName.toLowerCase() === 'text' ? el : null);
    if (text) {
      const span = tightTextSpan(text);
      if (span) {
        absorbSpan(span.y0 + dy, span.y1 + dy);
        continue;
      }
    }
    try {
      const bb = el.getBBox();
      const h = Math.min(bb.height, 24);
      absorbSpan(bb.y + dy, bb.y + dy + h);
    } catch {
      /* ignore */
    }
  }

  // Relocated ossia: use child glyph baselines under scale+translate.
  for (const g of svg.querySelectorAll('[data-midgard-ossia-below="true"]')) {
    if (!(g instanceof SVGGraphicsElement)) continue;
    const transform = g.getAttribute('transform') ?? '';
    const scaleM = /scale\(\s*([\d.\-]+)/i.exec(transform);
    const tyM = /translate\(\s*([\d.\-]+)[,\s]+([\d.\-]+)/i.exec(transform);
    const scale = scaleM ? Number(scaleM[1]) : 1;
    const ty = tyM ? Number(tyM[2]) : 0;
    let localMin = Infinity;
    let localMax = -Infinity;
    for (const text of g.querySelectorAll('text')) {
      const span = tightTextSpan(text);
      if (!span) continue;
      localMin = Math.min(localMin, span.y0);
      localMax = Math.max(localMax, span.y1);
    }
    for (const path of g.querySelectorAll('path')) {
      try {
        const bb = (path as SVGGraphicsElement).getBBox();
        if (bb.height > 0) {
          localMin = Math.min(localMin, bb.y);
          localMax = Math.max(localMax, bb.y + bb.height);
        }
      } catch {
        /* ignore */
      }
    }
    if (Number.isFinite(localMin) && Number.isFinite(localMax)) {
      absorbSpan(localMin * scale + ty, localMax * scale + ty);
    }
  }

  // Noteheads / clefs / accidentals / flags — tight text spans.
  for (const text of svg.querySelectorAll('text')) {
    if (text.closest('[data-midgard-text-placed],[data-midgard-ossia-below]')) continue;
    if (text.closest('[data-midgard-paper],[data-midgard-band],[data-margin],[data-midgard-line]')) {
      continue;
    }
    const span = tightTextSpan(text);
    if (span) absorbSpan(span.y0, span.y1);
  }

  // Stems, beams, ledgers — geometric boxes (already tight).
  for (const el of svg.querySelectorAll('path, line[data-ledger], ellipse, circle')) {
    if (!(el instanceof SVGGraphicsElement)) continue;
    if (el.closest('[data-midgard-ossia-below]')) continue;
    if (el.closest('[data-midgard-paper],[data-midgard-band],[data-margin],[data-midgard-line]')) {
      continue;
    }
    const opacity = el.getAttribute('opacity');
    if (opacity === '0') continue;
    try {
      const bb = el.getBBox();
      if (!(bb.width > 0 || bb.height > 0)) continue;
      const svgW = Number(svg.getAttribute('width')) || 0;
      if (svgW > 0 && bb.width >= svgW - 1 && bb.height > staffHeight * 0.5) continue;
      absorbSpan(bb.y, bb.y + bb.height);
    } catch {
      /* ignore */
    }
  }

  if (!found) return { topPad: 0, bottomPad: 0 };
  return {
    topPad: Math.max(0, Math.ceil(-minY + clearance)),
    bottomPad: Math.max(0, Math.ceil(maxY - staffHeight + clearance)),
  };
}

/** Remove vertical chrome lines and invisible VF pointer rects from a midGard SVG. */
export function stripUnwantedVerticalLines(svg: SVGSVGElement): number {
  let removed = 0;
  for (const line of Array.from(svg.querySelectorAll('line'))) {
    if (line.getAttribute('data-midgard-line') === 'true') continue;
    if (line.getAttribute('data-ledger') === 'midgard') continue;
    const x1 = Number(line.getAttribute('x1'));
    const x2 = Number(line.getAttribute('x2'));
    const y1 = Number(line.getAttribute('y1'));
    const y2 = Number(line.getAttribute('y2'));
    if (!Number.isFinite(x1) || !Number.isFinite(x2)) continue;
    if (Math.abs(x1 - x2) < 0.5 && Math.abs(y1 - y2) > 2) {
      line.remove();
      removed++;
    }
  }
  for (const rect of Array.from(svg.querySelectorAll('rect'))) {
    if (isStaffChrome(rect)) continue;
    const fill = rect.getAttribute('fill');
    const stroke = rect.getAttribute('stroke');
    const opacity = rect.getAttribute('opacity');
    // Invisible pointer hit-targets inflate getBBox and can look like frames.
    if (opacity === '0' || rect.getAttribute('pointer-events') === 'auto') {
      rect.remove();
      removed++;
      continue;
    }
    if ((fill === 'none' || fill === null) && stroke && stroke !== 'none') {
      const w = Number(rect.getAttribute('width'));
      const h = Number(rect.getAttribute('height'));
      if ((w < 3 && h > 20) || (w > 50 && h > 50)) {
        rect.remove();
        removed++;
      }
    }
  }
  return removed;
}
