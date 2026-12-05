/**
 * midGard Special Staff — general text placement into white spaces.
 *
 * Colored four-line groups are reserved for musical notation. Ordinary textual
 * annotations (fingerings, expressions, letter dynamics, pedal text, …) are
 * moved vertically into white zones while preserving their horizontal X.
 *
 * Measure-agnostic: uses rendered SVG geometry + text metrics only.
 */

import {
  MIDGARD_PAPER,
  MIDGARD_STAFF_HEIGHT,
  MIDGARD_STROKE,
} from './geometry';
import {
  FULL_STAFF_LAYOUT,
  layoutGroupLines,
  layoutStaffBottom,
  type StaffLayout,
} from './staffLayout';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Clearance between text bbox and colored groups / other ink. */
export const TEXT_CLEARANCE = 2.5;

/**
 * Virtual external capacity while searching for a free slot (later cropped to pads).
 * Kept modest so annotations prefer near-staff white space; pads grow from real ink.
 */
const EXTERNAL_SEARCH_EXTENT = 40;

export interface WhiteZone {
  id: string;
  kind: 'internal' | 'external-above' | 'external-below';
  /** Inclusive usable top (after clearance from colored groups). */
  y0: number;
  /** Exclusive usable bottom. */
  y1: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextPlacementConflict {
  measureNumber: number;
  text: string;
  reason: string;
  bbox: Rect;
}

export interface TextPlacementResult {
  moved: number;
  conflicts: TextPlacementConflict[];
  /** Extra pixels needed above y=0 so external-above text is visible. */
  topPad: number;
  /** Extra pixels needed below the staff bottom. */
  bottomPad: number;
}

export interface PlaceSpecialStaffTextOptions {
  measureNumber: number;
  /** Override virtual external search extent (default 120). */
  externalExtent?: number;
  clearance?: number;
  /** Active staff layout (full or minimized). */
  layout?: StaffLayout;
}

function rectRight(r: Rect): number {
  return r.x + r.width;
}
function rectBottom(r: Rect): number {
  return r.y + r.height;
}
function rectMidY(r: Rect): number {
  return r.y + r.height / 2;
}

function inflate(r: Rect, pad: number): Rect {
  return {
    x: r.x - pad,
    y: r.y - pad,
    width: r.width + 2 * pad,
    height: r.height + 2 * pad,
  };
}

function intersects(a: Rect, b: Rect): boolean {
  return a.x < rectRight(b) && rectRight(a) > b.x && a.y < rectBottom(b) && rectBottom(a) > b.y;
}

function translateRect(r: Rect, dy: number): Rect {
  return { ...r, y: r.y + dy };
}

/** Colored group vertical spans (line 1 center → line 4 center), expanded by clearance. */
export function midgardColoredSpans(
  clearance = TEXT_CLEARANCE,
  layout: StaffLayout = FULL_STAFF_LAYOUT
): Array<{ y0: number; y1: number }> {
  const spans: Array<{ y0: number; y1: number }> = [];
  for (const i of layout.groups) {
    const lines = layoutGroupLines(i, layout);
    const top = lines[0]!;
    const bottom = lines[lines.length - 1]!;
    spans.push({ y0: top - clearance, y1: bottom + clearance });
  }
  return spans;
}

/**
 * White areas: above · internal gaps between kept groups · below.
 * External zones use `topExtent` / `bottomExtent` so the placer can reserve space
 * that is later materialized as row-aligned SVG pads.
 */
export function midgardWhiteZones(options?: {
  topExtent?: number;
  bottomExtent?: number;
  clearance?: number;
  layout?: StaffLayout;
}): WhiteZone[] {
  const clearance = options?.clearance ?? TEXT_CLEARANCE;
  const topExtent = options?.topExtent ?? 0;
  const bottomExtent = options?.bottomExtent ?? 0;
  const layout = options?.layout ?? FULL_STAFF_LAYOUT;
  const colored = midgardColoredSpans(clearance, layout);
  const zones: WhiteZone[] = [];

  const first = colored[0]!;
  const last = colored[colored.length - 1]!;

  zones.push({
    id: 'above',
    kind: 'external-above',
    y0: -Math.max(0, topExtent),
    y1: first.y0,
  });

  for (let i = 0; i < colored.length - 1; i++) {
    const a = colored[i]!;
    const b = colored[i + 1]!;
    zones.push({
      id: `gap-${i}`,
      kind: 'internal',
      y0: a.y1,
      y1: b.y0,
    });
  }

  const staffBottom = layoutStaffBottom(layout) + MIDGARD_STROKE / 2;
  zones.push({
    id: 'below',
    kind: 'external-below',
    y0: last.y1,
    y1: staffBottom + Math.max(0, bottomExtent),
  });

  return zones.filter((z) => z.y1 - z.y0 >= 1);
}

function isStaffChromeEl(el: Element): boolean {
  return (
    el.hasAttribute('data-midgard-paper') ||
    el.hasAttribute('data-midgard-band') ||
    el.hasAttribute('data-midgard-line') ||
    el.hasAttribute('data-margin') ||
    el.getAttribute('data-ledger') === 'midgard' ||
    el.hasAttribute('data-midgard-content-shift') ||
    el.hasAttribute('data-midgard-pad')
  );
}

function elementClass(el: Element): string {
  if (el instanceof SVGGElement || el instanceof SVGElement) {
    return el.getAttribute('class') ?? '';
  }
  return '';
}

/** VF groups that hold ordinary textual annotations (not clefs / time sigs / noteheads). */
export function isTextAnnotationRoot(el: Element): boolean {
  const cls = elementClass(el);
  if (!cls) return false;
  if (/\bvf-timesignature\b/i.test(cls)) return false;
  if (/\bvf-clef\b/i.test(cls)) return false;
  if (/\bvf-stavenote\b/i.test(cls)) return false;
  if (/\bvf-annotation\b/i.test(cls)) return true;
  if (/\bvf-frethandfinger\b/i.test(cls)) return true;
  if (/\bvf-pedalmarking\b/i.test(cls)) return true;
  // Ossia label is drawn with fillText into the inline-ossia group; move only loose text later.
  return false;
}

function getBBoxSafe(el: Element): Rect | null {
  if (!(el instanceof SVGGraphicsElement)) return null;
  try {
    const bb = el.getBBox();
    if (!(bb.width > 0 || bb.height > 0)) return null;
    return { x: bb.x, y: bb.y, width: bb.width, height: bb.height };
  } catch {
    return null;
  }
}

function textContentOf(el: Element): string {
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** True for FretHandFinger-style digits (Times/serif bold ~10pt), not meter/tuplets. */
export function isFingeringLikeText(text: Element): boolean {
  const content = textContentOf(text);
  if (!/^\d{1,3}$/.test(content)) return false;
  const family = (text.getAttribute('font-family') ?? '').toLowerCase();
  const weight = (text.getAttribute('font-weight') ?? '').toLowerCase();
  const size = parseFloat(text.getAttribute('font-size') ?? '0');
  // FretHandFinger uses Times New Roman bold ~10pt via setFont in applyDecorations.
  if (family.includes('times') || family.includes('serif')) return true;
  if (weight.includes('bold') && size > 0 && size <= 14) return true;
  return false;
}

function isExpressionLikeText(text: Element): boolean {
  const content = textContentOf(text);
  if (!content) return false;
  if (/^\d{1,3}$/.test(content)) return false; // fingerings handled separately
  const family = (text.getAttribute('font-family') ?? '').toLowerCase();
  if (family.includes('bravura') && !family.includes('times')) return false;
  if (family.includes('times') || family.includes('serif')) return true;
  // Ossia label etc.
  return /^[A-Za-z.]/.test(content) && content.length <= 24;
}

function wrapTextAsRoot(text: Element, className: string): SVGGElement {
  const wrap = document.createElementNS(SVG_NS, 'g');
  wrap.setAttribute('class', className);
  wrap.setAttribute('data-midgard-text-wrap', 'true');
  text.parentNode?.insertBefore(wrap, text);
  wrap.appendChild(text);
  return wrap;
}

/**
 * Collect movable annotation roots. Prefers VF modifier groups; also wraps
 * bare FretHandFinger / expression text (renderText does not open a group).
 */
export function collectTextAnnotationRoots(svg: SVGSVGElement): SVGGElement[] {
  const roots: SVGGElement[] = [];
  const seen = new Set<Element>();

  for (const g of svg.querySelectorAll('g')) {
    if (isStaffChromeEl(g)) continue;
    if (!isTextAnnotationRoot(g)) continue;
    // Prefer outermost annotation group when nested.
    if (g.parentElement && isTextAnnotationRoot(g.parentElement)) continue;
    if (seen.has(g)) continue;
    seen.add(g);
    roots.push(g as SVGGElement);
  }

  for (const text of svg.querySelectorAll('text')) {
    if (isStaffChromeEl(text)) continue;
    if (text.closest('.vf-clef, .vf-timesignature')) continue;
    // Ossia moves as one block below the staff — do not detach its label.
    if (text.closest('.vf-inline-ossia, [class*="inline-ossia"], [data-midgard-ossia-below]')) {
      continue;
    }
    if (roots.some((r) => r.contains(text))) continue;

    // FretHandFinger.renderText() draws digits inside the notehead group — wrap them
    // even when the parent is `.vf-notehead`.
    if (isFingeringLikeText(text)) {
      roots.push(wrapTextAsRoot(text, 'vf-FretHandFinger midgard-text-wrap'));
      continue;
    }

    if (text.closest('.vf-notehead')) continue;
    if (text.closest('.vf-annotation, .vf-pedalmarking')) continue;
    if (isExpressionLikeText(text)) {
      const raw = text.textContent ?? '';
      if (/[\uE000-\uF8FF]/.test(raw) && !/[A-Za-z]/.test(raw)) continue;
      roots.push(wrapTextAsRoot(text, 'vf-annotation midgard-text-wrap'));
    }
  }

  return roots;
}

/** Bounding box including this element's data-midgard-text-dy translate. */
export function annotationEffectiveBox(el: Element): Rect | null {
  const bb = getBBoxSafe(el);
  if (!bb) return null;
  const dy = Number((el as Element).getAttribute('data-midgard-text-dy') ?? 0);
  return Number.isFinite(dy) ? translateRect(bb, dy) : bb;
}

function collectObstacleRects(
  svg: SVGSVGElement,
  exclude: ReadonlySet<Element>,
  staffHeight = MIDGARD_STAFF_HEIGHT
): Rect[] {
  const out: Rect[] = [];
  const absorb = (el: Element) => {
    if (exclude.has(el)) return;
    if (exclude.has(el.parentElement as Element)) return;
    for (const ex of exclude) {
      if (ex.contains(el) || el.contains(ex)) return;
    }
    if (isStaffChromeEl(el)) return;
    if (el.closest('[data-midgard-paper],[data-midgard-band],[data-margin],[data-midgard-line]')) return;
    const opacity = el.getAttribute('opacity');
    if (opacity === '0') return;
    const bb = getBBoxSafe(el);
    if (!bb) return;
    // Skip enormous phantom boxes (relative to this layout's staff height).
    const svgW = Number(svg.getAttribute('width')) || 0;
    if (svgW > 0 && bb.width >= svgW - 2 && bb.height > staffHeight * 0.45) return;
    out.push(bb);
  };

  for (const el of svg.querySelectorAll('text, path, line, ellipse, circle')) {
    if (el.getAttribute('data-midgard-line') === 'true') continue;
    if (el.hasAttribute('data-midgard-band') || el.hasAttribute('data-midgard-paper')) continue;
    // Ledgers are musical obstacles.
    absorb(el);
  }
  return out;
}

function zoneCapacity(zone: WhiteZone): number {
  return zone.y1 - zone.y0;
}

function fitsInZone(box: Rect, zone: WhiteZone): boolean {
  return box.y >= zone.y0 - 0.01 && rectBottom(box) <= zone.y1 + 0.01;
}

/** Rank zones: prefer internal, then proximity of zone mid to original midY, then capacity. */
function rankZones(zones: WhiteZone[], originMidY: number): WhiteZone[] {
  return [...zones].sort((a, b) => {
    const aExt = a.kind === 'internal' ? 0 : 1;
    const bExt = b.kind === 'internal' ? 0 : 1;
    if (aExt !== bExt) return aExt - bExt;
    const aDist = Math.abs((a.y0 + a.y1) / 2 - originMidY);
    const bDist = Math.abs((b.y0 + b.y1) / 2 - originMidY);
    if (Math.abs(aDist - bDist) > 0.5) return aDist - bDist;
    return zoneCapacity(b) - zoneCapacity(a);
  });
}

/**
 * Choose dy so the box sits in the zone, preferring the original midY when possible.
 * External zones snap toward the staff edge (not the far outer edge).
 */
function dyForZone(box: Rect, zone: WhiteZone): number | null {
  const h = box.height;
  if (h > zoneCapacity(zone) + 0.01) return null;

  const minTop = zone.y0;
  const maxTop = zone.y1 - h;
  const mid = rectMidY(box);

  let top: number;
  if (zone.kind === 'external-above') {
    // Sit just above the staff (zone.y1), unless the original mid already fits nearer.
    const staffAdjacentTop = maxTop;
    const preferredTop = Math.min(maxTop, Math.max(minTop, box.y));
    top = mid < zone.y0 || mid > zone.y1 ? staffAdjacentTop : preferredTop;
  } else if (zone.kind === 'external-below') {
    // Sit just below the staff (zone.y0).
    const staffAdjacentTop = minTop;
    const preferredTop = Math.min(maxTop, Math.max(minTop, box.y));
    top = mid < zone.y0 || mid > zone.y1 ? staffAdjacentTop : preferredTop;
  } else {
    const preferredTop = box.y;
    const clampedTop = Math.min(maxTop, Math.max(minTop, preferredTop));
    top = clampedTop;
    if (mid < zone.y0 || mid > zone.y1) {
      const targetMid = Math.min(zone.y1 - h / 2, Math.max(zone.y0 + h / 2, mid));
      top = Math.min(maxTop, Math.max(minTop, targetMid - h / 2));
    }
  }
  return top - box.y;
}

/** Candidate tops inside a zone, ordered nearest-to-staff first for external zones. */
function zoneSlotTops(zone: WhiteZone, boxHeight: number): number[] {
  const capacity = zoneCapacity(zone);
  if (boxHeight > capacity + 0.01) return [];
  const minTop = zone.y0;
  const maxTop = zone.y1 - boxHeight;
  const slots = Math.max(1, Math.floor(capacity / Math.max(boxHeight, 8)));
  const tops: number[] = [];

  if (zone.kind === 'external-above') {
    // From staff edge upward.
    for (let s = 0; s < slots; s++) {
      tops.push(maxTop - (s / slots) * (capacity - boxHeight));
    }
    tops.push(minTop);
  } else if (zone.kind === 'external-below') {
    // From staff edge downward.
    for (let s = 0; s < slots; s++) {
      tops.push(minTop + (s / slots) * (capacity - boxHeight));
    }
    tops.push(maxTop);
  } else {
    for (let s = 0; s < slots; s++) {
      tops.push(minTop + (s / slots) * (capacity - boxHeight));
    }
    tops.push(maxTop);
  }
  return tops;
}

function collides(box: Rect, obstacles: readonly Rect[], clearance: number): boolean {
  const padded = inflate(box, clearance * 0.35);
  return obstacles.some((o) => intersects(padded, o));
}

function applyVerticalShift(el: SVGGElement, dy: number): void {
  if (Math.abs(dy) < 0.01) {
    el.setAttribute('data-midgard-text-placed', 'true');
    return;
  }
  const prev = el.getAttribute('transform') ?? '';
  const next = prev.trim()
    ? `${prev} translate(0 ${dy.toFixed(3)})`
    : `translate(0 ${dy.toFixed(3)})`;
  el.setAttribute('transform', next);
  el.setAttribute('data-midgard-text-placed', 'true');
  el.setAttribute('data-midgard-text-dy', dy.toFixed(3));
}

/**
 * Place all ordinary textual annotations in `svg` into white zones.
 * Does not alter IndexedDB / Song data. Time signatures and clefs are ignored.
 */
export function placeSpecialStaffText(
  svg: SVGSVGElement,
  options: PlaceSpecialStaffTextOptions
): TextPlacementResult {
  const clearance = options.clearance ?? TEXT_CLEARANCE;
  const extent = options.externalExtent ?? EXTERNAL_SEARCH_EXTENT;
  const layout = options.layout ?? FULL_STAFF_LAYOUT;
  const staffHeight = layout.staffHeight;
  const zones = midgardWhiteZones({
    topExtent: extent,
    bottomExtent: extent,
    clearance,
    layout,
  });

  const roots = collectTextAnnotationRoots(svg);
  const conflicts: TextPlacementConflict[] = [];
  let moved = 0;
  let topPad = 0;
  let bottomPad = 0;

  // Stable order: left-to-right, then top-to-bottom.
  const items = roots
    .map((el) => ({ el, box: getBBoxSafe(el) }))
    .filter((x): x is { el: SVGGElement; box: Rect } => !!x.box)
    .sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y);

  const exclude = new Set<Element>(items.map((i) => i.el));
  const staticObstacles = collectObstacleRects(svg, exclude, staffHeight);
  const placedBoxes: Rect[] = [];

  for (const item of items) {
    const { el, box } = item;
    // Already entirely inside a white zone and free of collisions → keep.
    const alreadyOk =
      zones.some((z) => z.kind === 'internal' && fitsInZone(box, z)) &&
      !collides(box, [...staticObstacles, ...placedBoxes], clearance);

    if (alreadyOk) {
      el.setAttribute('data-midgard-text-placed', 'true');
      placedBoxes.push(box);
      continue;
    }

    const ranked = rankZones(
      zones.filter((z) => zoneCapacity(z) >= box.height - 0.01),
      rectMidY(box)
    );

    let placed: Rect | null = null;
    let placedDy = 0;
    let placedZone: WhiteZone | null = null;

    for (const zone of ranked) {
      // Preferred dy first, then slots ordered nearest-to-staff for external zones.
      const candidates: number[] = [];
      const primary = dyForZone(box, zone);
      if (primary !== null) candidates.push(primary);
      for (const top of zoneSlotTops(zone, box.height)) {
        candidates.push(top - box.y);
      }

      const unique = [...new Set(candidates.map((d) => Math.round(d * 100) / 100))];
      for (const dy of unique) {
        const next = translateRect(box, dy);
        if (!fitsInZone(next, zone)) continue;
        // Keep horizontal association — we only translate Y.
        if (Math.abs(next.x - box.x) > 0.01) continue;
        if (collides(next, [...staticObstacles, ...placedBoxes], clearance)) continue;
        placed = next;
        placedDy = dy;
        placedZone = zone;
        break;
      }
      if (placed) break;
    }

    if (!placed || !placedZone) {
      conflicts.push({
        measureNumber: options.measureNumber,
        text: textContentOf(el) || '(annotation)',
        reason: 'No white zone fits without overlapping colored groups or other musical ink',
        bbox: box,
      });
      // Leave glyph visible at original position; report rather than delete.
      continue;
    }

    applyVerticalShift(el, placedDy);
    placedBoxes.push(placed);
    moved++;

    if (placedZone.kind === 'external-above') {
      topPad = Math.max(topPad, Math.max(0, -placed.y + clearance));
    }
    if (placedZone.kind === 'external-below') {
      const overflow = rectBottom(placed) - staffHeight;
      bottomPad = Math.max(bottomPad, Math.max(0, overflow + clearance));
    }
  }

  return { moved, conflicts, topPad, bottomPad };
}

/**
 * Apply identical top/bottom pads to every measure in a Special Staff row so
 * colored groups stay vertically aligned. Expands SVG height; does not scale.
 *
 * External pads are white only. Shaded margins stay on the in-wrap chrome
 * (first staff line → last staff line) and are NOT extended through pads.
 */
export function applySpecialStaffRowPads(
  svgs: SVGSVGElement[],
  topPad: number,
  bottomPad: number,
  staffHeight = MIDGARD_STAFF_HEIGHT
): void {
  const t = Math.max(0, Math.ceil(topPad));
  const b = Math.max(0, Math.ceil(bottomPad));
  if (t === 0 && b === 0) return;

  for (const svg of svgs) {
    if (svg.querySelector('[data-midgard-content-shift]')) continue;

    const width = Number(svg.getAttribute('width')) || 0;
    const newH = staffHeight + t + b;

    const wrap = document.createElementNS(SVG_NS, 'g');
    wrap.setAttribute('transform', `translate(0,${t})`);
    wrap.setAttribute('data-midgard-content-shift', 'true');
    while (svg.firstChild) {
      wrap.appendChild(svg.firstChild);
    }

    const appendPadRect = (
      y: number,
      height: number,
      fill: string,
      kind: string,
      x = 0,
      w = width
    ) => {
      if (height <= 0 || w <= 0) return;
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(x));
      rect.setAttribute('y', String(y));
      rect.setAttribute('width', String(w));
      rect.setAttribute('height', String(height));
      rect.setAttribute('fill', fill);
      rect.setAttribute('stroke', 'none');
      rect.setAttribute('data-midgard-pad', kind);
      svg.append(rect);
    };

    // White external pads only — never paint shaded margins into these regions.
    if (t > 0) appendPadRect(0, t, MIDGARD_PAPER, 'above');
    if (b > 0) appendPadRect(t + staffHeight, b, MIDGARD_PAPER, 'below');

    // Extend the in-wrap paper so notes / ossia below the staff sit on white paper
    // inside the content layer. Top overflow uses the behind-pad rect (also white).
    const paper = wrap.querySelector('[data-midgard-paper="true"]');
    if (paper) {
      if (t > 0) {
        // Grow paper upward in content space so ink above y=0 sits on white
        // (transform then shifts the whole wrap down by t).
        paper.setAttribute('y', String(-t));
        paper.setAttribute('height', String(staffHeight + t + b));
      } else if (b > 0) {
        paper.setAttribute('height', String(staffHeight + b));
      }
    }

    // Content on top — notes may paint into the external white pads.
    // In-wrap shaded margins (data-margin) already span first→last staff line only.
    svg.append(wrap);

    svg.setAttribute('height', String(newH));
    svg.setAttribute('width', String(width));
    svg.style.height = `${newH}px`;
    svg.style.width = `${width}px`;
    svg.style.overflow = 'visible';
    svg.setAttribute('overflow', 'visible');
    svg.setAttribute('viewBox', `0 0 ${width} ${newH}`);
  }
}

/** True when a rect overlaps any colored group span (for verification). */
export function rectOverlapsColoredGroup(
  box: Rect,
  clearance = TEXT_CLEARANCE,
  layout: StaffLayout = FULL_STAFF_LAYOUT
): boolean {
  return midgardColoredSpans(clearance, layout).some(
    (s) => box.y < s.y1 && rectBottom(box) > s.y0
  );
}
