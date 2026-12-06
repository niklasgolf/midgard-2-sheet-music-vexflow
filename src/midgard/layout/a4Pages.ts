/**
 * A4 page composition for Phase G4.
 * midGard: portrait A4; two equal columns; measures rotated 90° CW (time top→bottom).
 * Traditional: landscape A4; same page measure ranges as midGard (page-break authority);
 *   within each page, pack into horizontal systems at 100% engraving scale (no scale-to-fit).
 */

import { measureSvgContentBounds } from '../engraving/measureBounds';
import { FULL_STAFF_LAYOUT } from '../specialStaff/staffLayout';

/** ISO 216 portrait A4 (midGard edition). */
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

/** Landscape A4 (traditional synced edition): 297 × 210 mm. */
export const A4_LANDSCAPE_WIDTH_MM = A4_HEIGHT_MM;
export const A4_LANDSCAPE_HEIGHT_MM = A4_WIDTH_MM;

/** Consistent side (and traditional all-sides) inner margin. */
export const A4_MARGIN_MM = 12;

/**
 * midGard portrait top/bottom page margin (sides stay A4_MARGIN_MM).
 * 297 − 2×5 = 287 mm usable height → four equal slots (nominal 71.75 mm each).
 */
export const A4_MIDGARD_MARGIN_Y_MM = 5;

/** Equal-height layout slots per midGard reading column (ordinary 2/4 = one slot). */
export const MIDGARD_SLOTS_PER_COLUMN = 4;

/** @deprecated Alias — prefer MIDGARD_SLOTS_PER_COLUMN. */
export const MIDGARD_REGULAR_BARS_PER_COLUMN = MIDGARD_SLOTS_PER_COLUMN;

/** Approximate CSS px per mm at 96dpi — used only for packing math before layout. */
export const CSS_PX_PER_MM = 96 / 25.4;

/** Gap between the two midGard reading columns on one page. */
export const MIDGARD_COLUMN_GAP_PX = 10;

/**
 * Vertical gap between stacked rotated midGard measures.
 * 0 so adjacent shaded measure margins meet as the visible seam (no white strip).
 */
export const MIDGARD_MEASURE_GAP_PX = 0;

/**
 * Extra pad inside a rotated midGard measure slot beyond engraved width/height.
 * 0 — true-time width and shaded MIDGARD_MARGIN edges define the join.
 */
export const MIDGARD_SLOT_PAD_PX = 0;

export type TitleSpaceBlocks = 0 | 1 | 2 | 3 | 4;

/**
 * Nominal slot height in mm before page-border adjustment: (297 − 10) / 4 = 71.75.
 * Actual packing / title blanks use {@link midgardSlotHeightPx}.
 */
export const TITLE_SPACE_BLOCK_HEIGHT_MM =
  (A4_HEIGHT_MM - 2 * A4_MIDGARD_MARGIN_Y_MM) / MIDGARD_SLOTS_PER_COLUMN;

/** Portrait printable width (midGard). */
export function a4PrintableWidthPx(): number {
  return (A4_WIDTH_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

/** Portrait printable height (midGard). */
export function a4PrintableHeightPx(): number {
  return (A4_HEIGHT_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

/** Landscape printable width (traditional synced). */
export function a4LandscapePrintableWidthPx(): number {
  return (A4_LANDSCAPE_WIDTH_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

/** Landscape printable height (traditional synced). */
export function a4LandscapePrintableHeightPx(): number {
  return (A4_LANDSCAPE_HEIGHT_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

/**
 * Meta strip reserve for traditional pages when meta stays in normal flow.
 * Synced traditional pages use out-of-flow meta (like midGard) so this is 0 there.
 */
export const A4_META_RESERVE_PX = 28;

/**
 * Base gap between traditional systems on landscape synced pages.
 * Surplus page height is distributed by CSS Grid `align-content: space-evenly`
 * (equal shares above, between, and below). Fit-scale pages use the same rule
 * after the scaled footprint is reserved.
 */
export const TRADITIONAL_A4_ROW_GAP_PX = 0;

/** Margin kept around SVG ink when trimming empty viewBox padding (ledgers/stems). */
export const TRADITIONAL_A4_INK_MARGIN_PX = 4;

/**
 * Edge clearance (px) subtracted from available width/height when computing the
 * uniform fit scale for an overflowing traditional landscape page.
 */
export const TRADITIONAL_A4_FIT_EDGE_CLEARANCE_PX = 4;

/**
 * Fit scales strictly below this are reported for review (still applied).
 * Song-/page-agnostic — any overflowing traditional page can trigger it.
 */
export const TRADITIONAL_A4_SUBSTANTIAL_SCALE_BELOW = 0.95;

/**
 * Soft target: prefer at most this many grand-staff systems per landscape page
 * when width allows (e.g. 4+4 on an eight-bar page).
 */
export const TRADITIONAL_LANDSCAPE_TARGET_SYSTEMS = 2;

/**
 * Uniform fit scale so `required` music (width × height) fits in `available`
 * with edge clearance. Returns 1 when already fits. Never exceeds 1.
 */
export function traditionalLandscapeFitScale(options: {
  requiredWidthPx: number;
  requiredHeightPx: number;
  availableWidthPx: number;
  availableHeightPx: number;
  edgeClearancePx?: number;
}): number {
  const clear = options.edgeClearancePx ?? TRADITIONAL_A4_FIT_EDGE_CLEARANCE_PX;
  const availW = Math.max(1, options.availableWidthPx - 2 * clear);
  const availH = Math.max(1, options.availableHeightPx - 2 * clear);
  const reqW = Math.max(1, options.requiredWidthPx);
  const reqH = Math.max(1, options.requiredHeightPx);
  if (reqW <= availW + 0.5 && reqH <= availH + 0.5) return 1;
  const scale = Math.min(1, availW / reqW, availH / reqH);
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

export function a4BodyHeightPx(): number {
  return a4PrintableHeightPx() - A4_META_RESERVE_PX;
}

/**
 * Traditional landscape packing / music body height.
 * Side margins stay {@link A4_MARGIN_MM}; top/bottom page padding is 0 so the
 * first system can sit at the top inside the border (SVG ink margin supplies
 * clearance). Page # + range sit in the far-right margin (out of flow).
 * `.a4-page` is border-box with a 1px border — subtract top+bottom border.
 */
export function a4TraditionalSyncedBodyHeightPx(): number {
  const pageBorderYPx = 2; // 1px top + 1px bottom (border-box)
  return A4_LANDSCAPE_HEIGHT_MM * CSS_PX_PER_MM - pageBorderYPx;
}

/** midGard printable height with the tighter top/bottom margins (no header reserve). */
export function a4MidgardPrintableHeightPx(): number {
  return (A4_HEIGHT_MM - 2 * A4_MIDGARD_MARGIN_Y_MM) * CSS_PX_PER_MM;
}

/**
 * midGard packing / music body height (5 mm top/bottom).
 * `.a4-page` is border-box with a 1px border — that border eats into the
 * content box, so subtract top+bottom border so packing matches the DOM.
 * Page number / measure range sit in the far-left margin (out of flow).
 */
export function a4MidgardBodyHeightPx(): number {
  const pageBorderYPx = 2; // 1px top + 1px bottom
  return a4MidgardPrintableHeightPx() - pageBorderYPx;
}

/**
 * One column slot height in CSS px: floor(bodyH / 4) so four slots fit without
 * clipping or an extra blank page (MeasureHost may ceil fractional SVG widths).
 */
export function midgardSlotHeightPx(): number {
  return Math.floor(a4MidgardBodyHeightPx() / MIDGARD_SLOTS_PER_COLUMN);
}

/** Pixel height used for title-space blanks (= one column slot). */
export function titleSpaceBlockHeightPx(): number {
  return midgardSlotHeightPx();
}

/** Vertical reserve for N whole title-space slots (gaps = 0). */
export function titleSpaceReservePx(blocks: number): number {
  const n = Math.max(0, Math.floor(blocks));
  if (n <= 0) return 0;
  return n * midgardSlotHeightPx();
}

/** Blank layout DIV — one column slot tall; never numbered / Song / inspector. */
export function createTitleSpaceBlock(index: number): HTMLElement {
  const el = document.createElement('div');
  el.className = 'a4-title-space-block';
  el.dataset.titleSpaceIndex = String(index);
  el.setAttribute('aria-hidden', 'true');
  el.style.height = `${midgardSlotHeightPx()}px`;
  return el;
}

export function midgardColumnWidthPx(printableWidthPx = a4PrintableWidthPx()): number {
  return (printableWidthPx - MIDGARD_COLUMN_GAP_PX) / 2;
}

export interface SizedMeasure {
  measureNumber: number;
  /** Engraved SVG width (true-time); used for the rotated inner box. */
  width: number;
  height: number;
  element: HTMLElement;
  /** Optional second height (e.g. full staff) — packing uses max for cross-extent. */
  heightMax?: number;
  yOffset?: number;
  topPad?: number;
  bottomPad?: number;
  /**
   * Layout/packing time extent after rotation (= slot height).
   * Defaults to `width`. M0 uses one full slot while engraved width stays true-time.
   */
  packTimeExtentPx?: number;
}

export interface MidgardLayoutOverflow {
  measureNumber: number;
  dimension: 'vertical-time' | 'cross-column-pitch';
  neededPx: number;
  availablePx: number;
  message: string;
}

/**
 * Pack measures left-to-right into rows that fit within maxWidth.
 * A single oversized measure still occupies its own row (may visually overflow).
 */
export function packMeasuresIntoRows(
  measures: readonly SizedMeasure[],
  maxWidth: number
): SizedMeasure[][] {
  const rows: SizedMeasure[][] = [];
  let current: SizedMeasure[] = [];
  let used = 0;
  for (const m of measures) {
    const w = Math.max(1, m.width);
    if (current.length > 0 && used + w > maxWidth) {
      rows.push(current);
      current = [];
      used = 0;
    }
    current.push(m);
    used += w;
  }
  if (current.length) rows.push(current);
  return rows;
}

/**
 * Pack complete rows onto pages. Never splits a row across pages.
 */
export function packRowsIntoPages(
  rows: readonly HTMLElement[],
  rowHeights: readonly number[],
  maxHeight: number,
  gapPx: number = 8
): HTMLElement[][] {
  const pages: HTMLElement[][] = [];
  let current: HTMLElement[] = [];
  let used = 0;
  const gap = Math.max(0, gapPx);
  rows.forEach((row, i) => {
    const h = Math.max(1, rowHeights[i] ?? row.getBoundingClientRect().height);
    const need = current.length === 0 ? h : h + gap;
    if (current.length > 0 && used + need > maxHeight) {
      pages.push(current);
      current = [];
      used = 0;
    }
    current.push(row);
    used += current.length === 1 ? h : need;
  });
  if (current.length) pages.push(current);
  return pages;
}

/** Ordered measure numbers on one midGard vertical page (left column then right). */
export function measureNumbersForVerticalPage(draft: {
  left: readonly SizedMeasure[];
  right: readonly SizedMeasure[];
}): number[] {
  return [...draft.left, ...draft.right].map((m) => m.measureNumber);
}

/**
 * Derive traditional/midGard page measure ranges from the live midGard vertical packer.
 * Title-space blocks affect page 1 capacity; later pages do not carry title blanks.
 */
export function midgardPageMeasureRanges(
  measures: readonly SizedMeasure[],
  options?: {
    printableWidthPx?: number;
    bodyHeightPx?: number;
    titleSpaceBlocks?: number;
  }
): number[][] {
  const { pages } = packMidgardVerticalPages(measures, options);
  return pages.map((p) => measureNumbersForVerticalPage(p));
}

export interface TraditionalPageFitIssue {
  pageIndex: number;
  measureNumbers: number[];
  requiredHeightPx: number;
  availableHeightPx: number;
  requiredWidthPx: number;
  availableWidthPx: number;
  /** Uniform fit scale applied to the page music block (1 = 100%). */
  scaleApplied: number;
  /** Unscaled shortfall before fit scale (0 when the page fits at 100%). */
  shortfallPx: number;
  rowCounts: number[];
  message: string;
}

function sumRowStackHeight(rowHeights: readonly number[], gapPx: number): number {
  if (rowHeights.length === 0) return 0;
  return rowHeights.reduce((a, h) => a + Math.max(1, h), 0) + gapPx * (rowHeights.length - 1);
}

function fallbackMeasureSize(el: HTMLElement, svg: SVGSVGElement | null): {
  width: number;
  height: number;
} {
  const w =
    Number(el.dataset.engravedWidth) ||
    Number(svg?.getAttribute('width')) ||
    120;
  const h =
    Number(el.dataset.engravedHeight) ||
    Number(svg?.getAttribute('height')) ||
    80;
  return { width: Math.max(1, w), height: Math.max(1, h) };
}

/**
 * Trim a traditional measure SVG to its ink bounds (+ margin) at 1:1 scale.
 * Removes empty viewBox padding left by earlier cross-row vertical alignment.
 * SVG must be in the document rendering tree for getBBox (see staging in
 * {@link buildTraditionalA4ColumnFromPageRanges}).
 */
export function tightFitTraditionalMeasureElement(
  el: HTMLElement,
  marginPx: number = TRADITIONAL_A4_INK_MARGIN_PX
): { width: number; height: number } {
  const svg = el.querySelector('svg');
  if (!(svg instanceof SVGSVGElement)) {
    return fallbackMeasureSize(el, null);
  }
  const bb = measureSvgContentBounds(svg);
  if (!bb || bb.width < 1 || bb.height < 1) {
    return fallbackMeasureSize(el, svg);
  }
  const margin = Math.max(0, marginPx);
  const minX = bb.x - margin;
  const minY = bb.y - margin;
  const width = Math.max(1, Math.ceil(bb.width + 2 * margin));
  const height = Math.max(1, Math.ceil(bb.height + 2 * margin));
  svg.setAttribute('viewBox', `${minX} ${minY} ${width} ${height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.style.width = `${width}px`;
  svg.style.height = `${height}px`;
  el.dataset.engravedWidth = String(width);
  el.dataset.engravedHeight = String(height);
  return { width, height };
}

/**
 * Align measures in one traditional row to a shared vertical viewBox (1:1).
 * Call after {@link tightFitTraditionalMeasureElement} on each member.
 */
export function alignTraditionalMeasureRowElements(
  elements: readonly HTMLElement[],
  marginPx: number = TRADITIONAL_A4_INK_MARGIN_PX
): number {
  if (elements.length === 0) return 0;
  const margin = Math.max(0, marginPx);
  const extents = elements.map((el) => {
    const svg = el.querySelector('svg');
    if (!(svg instanceof SVGSVGElement)) {
      const fb = fallbackMeasureSize(el, null);
      return { minX: 0, maxX: fb.width, minY: 0, maxY: fb.height, el, svg: null as SVGSVGElement | null };
    }
    const bb = measureSvgContentBounds(svg);
    if (!bb || bb.width < 1 || bb.height < 1) {
      const fb = fallbackMeasureSize(el, svg);
      return { minX: 0, maxX: fb.width, minY: 0, maxY: fb.height, el, svg };
    }
    return {
      minX: bb.x - margin,
      maxX: bb.x + bb.width + margin,
      minY: bb.y - margin,
      maxY: bb.y + bb.height + margin,
      el,
      svg,
    };
  });
  const sharedMinY = Math.min(...extents.map((e) => e.minY));
  const sharedMaxY = Math.max(...extents.map((e) => e.maxY));
  const height = Math.max(1, Math.ceil(sharedMaxY - sharedMinY));
  for (const e of extents) {
    const width = Math.max(1, Math.ceil(e.maxX - e.minX));
    if (e.svg) {
      e.svg.setAttribute('viewBox', `${e.minX} ${sharedMinY} ${width} ${height}`);
      e.svg.setAttribute('width', String(width));
      e.svg.setAttribute('height', String(height));
      e.svg.style.width = `${width}px`;
      e.svg.style.height = `${height}px`;
    }
    e.el.dataset.engravedWidth = String(width);
    e.el.dataset.engravedHeight = String(height);
  }
  return height;
}

/**
 * Ordered (sequence-preserving) system packer for traditional landscape pages.
 * Minimizes stack height (so prefers ≤ {@link TRADITIONAL_LANDSCAPE_TARGET_SYSTEMS}
 * when width allows). On ties: fewer systems, then more balanced counts (e.g. 4+4
 * over 3+5), then a fuller last system.
 */
export function packMeasuresIntoRowsMinHeight(
  measures: readonly SizedMeasure[],
  maxWidth: number,
  gapPx: number = TRADITIONAL_A4_ROW_GAP_PX
): SizedMeasure[][] {
  const n = measures.length;
  if (n === 0) return [];
  const maxW = Math.max(1, maxWidth);
  const gap = Math.max(0, gapPx);

  interface Node {
    prev: number;
    rowH: number;
    totalH: number;
    rows: number;
    lastCount: number;
    /** Smallest system occupancy along this path (balance signal). */
    minCount: number;
  }
  const best: Array<Node | null> = Array.from({ length: n + 1 }, () => null);
  best[0] = { prev: -1, rowH: 0, totalH: 0, rows: 0, lastCount: 0, minCount: 0 };

  for (let i = 1; i <= n; i++) {
    let used = 0;
    let rowMaxH = 0;
    for (let j = i - 1; j >= 0; j--) {
      const m = measures[j]!;
      used += Math.max(1, m.width);
      if (used > maxW + 0.5) break;
      rowMaxH = Math.max(rowMaxH, Math.max(1, m.height));
      const prev = best[j];
      if (!prev) continue;
      const totalH = prev.rows === 0 ? rowMaxH : prev.totalH + gap + rowMaxH;
      const rows = prev.rows + 1;
      const lastCount = i - j;
      const minCount = prev.rows === 0 ? lastCount : Math.min(prev.minCount, lastCount);
      const cand: Node = { prev: j, rowH: rowMaxH, totalH, rows, lastCount, minCount };
      const cur = best[i];
      const better =
        !cur ||
        cand.totalH < cur.totalH - 0.5 ||
        (Math.abs(cand.totalH - cur.totalH) <= 0.5 &&
          (cand.rows < cur.rows ||
            (cand.rows === cur.rows &&
              (cand.minCount > cur.minCount ||
                (cand.minCount === cur.minCount && cand.lastCount > cur.lastCount)))));
      if (better) best[i] = cand;
    }
  }

  if (!best[n]) {
    // Fallback: greedy (should only happen if a single measure exceeds maxW).
    return packMeasuresIntoRows(measures, maxW);
  }

  // Reconstruct via prev pointers: best[i].prev is the start index of the last row ending at i.
  const ends: number[] = [];
  for (let i = n; i > 0; i = best[i]!.prev) ends.push(i);
  ends.reverse();
  const rows: SizedMeasure[][] = [];
  let start = 0;
  for (const end of ends) {
    rows.push(measures.slice(start, end));
    start = end;
  }
  return rows;
}

export function measureRangeLabel(numbers: readonly number[]): string {
  if (numbers.length === 0) return '—';
  const first = numbers[0]!;
  const last = numbers[numbers.length - 1]!;
  return first === last ? `M${first}` : `M${first}–M${last}`;
}

export function createA4Page(options: {
  notation: 'midgard' | 'traditional';
  pageIndex: number;
  pageCount: number;
  measureNumbers: readonly number[];
}): HTMLElement {
  const page = document.createElement('div');
  page.className = 'a4-page';
  page.dataset.notation = options.notation;
  page.dataset.pageIndex = String(options.pageIndex);
  if (options.notation === 'midgard') {
    page.classList.add('a4-page--midgard-vertical');
  } else {
    page.classList.add('a4-page--traditional-landscape');
  }
  page.setAttribute(
    'aria-label',
    `${options.notation === 'midgard' ? 'midGard portrait' : 'Traditional landscape'} A4 page ${options.pageIndex + 1} of ${options.pageCount}, ${measureRangeLabel(options.measureNumbers)}`
  );

  const meta = document.createElement('div');
  meta.className = 'a4-page-meta';
  meta.textContent = `${measureRangeLabel(options.measureNumbers)} · p. ${options.pageIndex + 1}/${options.pageCount}`;

  const body = document.createElement('div');
  body.className = 'a4-page-body';

  if (options.notation === 'midgard') {
    // Far-left margin text (rotated in CSS); out of document flow — no header row.
    meta.classList.add('a4-page-meta--midgard-side');
    page.append(body, meta);
  } else {
    // Far-right margin text (rotated in CSS); out of flow — no top header row.
    meta.classList.add('a4-page-meta--traditional-side');
    page.append(body, meta);
  }
  return page;
}

function buildTraditionalMeasuresRow(rowMeasures: readonly SizedMeasure[]): {
  row: HTMLElement;
  height: number;
  width: number;
} {
  const row = document.createElement('div');
  row.className = 'a4-measures-row measures-row';
  row.setAttribute('role', 'group');
  const nums = rowMeasures.map((m) => m.measureNumber);
  row.dataset.measureNumbers = nums.join(',');
  row.setAttribute(
    'aria-label',
    nums.length === 1 ? `Measure ${nums[0]}` : `Measures ${nums[0]}–${nums[nums.length - 1]}`
  );
  let rowH = 0;
  let rowW = 0;
  for (const m of rowMeasures) {
    row.appendChild(m.element);
    rowH = Math.max(rowH, Math.max(1, m.height));
    rowW += Math.max(1, m.width);
  }
  return { row, height: rowH, width: rowW };
}

/**
 * Build a column of A4 pages from already-engraved measure elements (traditional horizontal).
 * Legacy independent packer — prefer {@link buildTraditionalA4ColumnFromPageRanges} for Étude sync.
 */
export function buildA4PageColumn(options: {
  notation: 'midgard' | 'traditional';
  measures: SizedMeasure[];
  printableWidthPx?: number;
  printableHeightPx?: number;
}): { column: HTMLElement; pageCount: number; rowCount: number } {
  const maxW = options.printableWidthPx ?? a4PrintableWidthPx();
  const maxH = options.printableHeightPx ?? a4BodyHeightPx();

  const packedRows = packMeasuresIntoRows(options.measures, maxW);
  const rowEls: HTMLElement[] = [];
  const rowHeights: number[] = [];

  for (const rowMeasures of packedRows) {
    const built = buildTraditionalMeasuresRow(rowMeasures);
    rowEls.push(built.row);
    rowHeights.push(built.height);
  }

  const pageGroups = packRowsIntoPages(rowEls, rowHeights, maxH);
  const column = document.createElement('div');
  column.className = `a4-page-column a4-page-column--${options.notation}`;
  column.dataset.notation = options.notation;
  column.setAttribute(
    'aria-label',
    options.notation === 'midgard' ? 'midGard A4 pages' : 'Traditional A4 pages'
  );

  pageGroups.forEach((rows, pageIndex) => {
    const nums = rows.flatMap((r) =>
      (r.dataset.measureNumbers ?? '')
        .split(',')
        .filter(Boolean)
        .map((s) => Number(s))
    );
    const page = createA4Page({
      notation: options.notation,
      pageIndex,
      pageCount: pageGroups.length,
      measureNumbers: nums,
    });
    const body = page.querySelector('.a4-page-body')!;
    for (const row of rows) body.appendChild(row);
    column.appendChild(page);
  });

  return { column, pageCount: pageGroups.length, rowCount: rowEls.length };
}

/**
 * Traditional landscape A4 pages locked to midGard page measure ranges.
 * Within each page: tight-fit ink → pack ordered systems by landscape printable
 * width (prefer ≤2 balanced systems) → try 100% with gap 0 → if still overflow,
 * apply the smallest uniform fit scale to that page’s music only (A4 + label stay
 * full size). Scaled footprint is reserved in the grid (shell box = unscaled×scale);
 * surplus uses space-evenly. Never moves measures to another page.
 */
export function buildTraditionalA4ColumnFromPageRanges(options: {
  measures: readonly SizedMeasure[];
  pageRanges: readonly (readonly number[])[];
  printableWidthPx?: number;
  bodyHeightPx?: number;
  rowGapPx?: number;
  inkMarginPx?: number;
  fitEdgeClearancePx?: number;
}): {
  column: HTMLElement;
  pageCount: number;
  fitIssues: TraditionalPageFitIssue[];
  pageRanges: number[][];
} {
  const maxW = options.printableWidthPx ?? a4LandscapePrintableWidthPx();
  const maxH = options.bodyHeightPx ?? a4TraditionalSyncedBodyHeightPx();
  const gap = options.rowGapPx ?? TRADITIONAL_A4_ROW_GAP_PX;
  const inkMargin = options.inkMarginPx ?? TRADITIONAL_A4_INK_MARGIN_PX;
  const fitClearance = options.fitEdgeClearancePx ?? TRADITIONAL_A4_FIT_EDGE_CLEARANCE_PX;
  const byNumber = new Map(options.measures.map((m) => [m.measureNumber, m]));
  const fitIssues: TraditionalPageFitIssue[] = [];
  const resolvedRanges: number[][] = [];

  const column = document.createElement('div');
  column.className =
    'a4-page-column a4-page-column--traditional a4-page-column--traditional-synced a4-page-column--traditional-landscape';
  column.dataset.notation = 'traditional';
  column.dataset.pageSync = 'midgard';
  column.dataset.pageOrientation = 'landscape';
  column.setAttribute('aria-label', 'Traditional landscape A4 pages (synced to midGard)');

  // Engraved measures may still sit on a detached host; SVG getBBox needs a
  // document-attached rendering tree (same pattern as engraveSong staging).
  const staging = document.createElement('div');
  staging.setAttribute('aria-hidden', 'true');
  staging.style.cssText =
    'position:absolute;left:-10000px;top:0;width:auto;height:auto;overflow:visible;pointer-events:none;';
  document.body.appendChild(staging);
  for (const m of options.measures) {
    staging.appendChild(m.element);
  }

  const pageCount = options.pageRanges.length;

  try {
  options.pageRanges.forEach((range, pageIndex) => {
    const nums = [...range];
    resolvedRanges.push(nums);
    const pageMeasures: SizedMeasure[] = [];
    for (const n of nums) {
      const m = byNumber.get(n);
      if (!m) {
        throw new Error(`Traditional A4 sync: missing measure ${n} for page ${pageIndex + 1}`);
      }
      pageMeasures.push(m);
    }

    // Drop empty SVG padding left by earlier cross-row vertical alignment so
    // packing uses each measure’s own ink (+ ledger/stem margin) at 1:1.
    const tightMeasures: SizedMeasure[] = pageMeasures.map((m) => {
      const fitted = tightFitTraditionalMeasureElement(m.element, inkMargin);
      return {
        ...m,
        width: fitted.width,
        height: fitted.height,
      };
    });

    const packedRows = packMeasuresIntoRowsMinHeight(tightMeasures, maxW, gap);
    const rowEls: HTMLElement[] = [];
    const rowHeights: number[] = [];
    const rowWidths: number[] = [];
    let maxRowWidth = 0;
    for (const rowMeasures of packedRows) {
      const built = buildTraditionalMeasuresRow(rowMeasures);
      // Keep the row in the document tree so align getBBox sees real ink.
      staging.appendChild(built.row);
      const alignedH = alignTraditionalMeasureRowElements(
        rowMeasures.map((m) => m.element),
        inkMargin
      );
      let rowW = 0;
      for (const m of rowMeasures) {
        const w = Number(m.element.dataset.engravedWidth) || m.width;
        const h = Number(m.element.dataset.engravedHeight) || alignedH;
        m.width = w;
        m.height = h;
        rowW += Math.max(1, w);
      }
      rowEls.push(built.row);
      rowHeights.push(alignedH);
      rowWidths.push(rowW);
      maxRowWidth = Math.max(maxRowWidth, rowW);
    }

    const requiredH = sumRowStackHeight(rowHeights, gap);
    const shortfallAt100 = Math.max(0, requiredH - maxH);
    const rowCounts = packedRows.map((r) => r.length);
    const scale = traditionalLandscapeFitScale({
      requiredWidthPx: maxRowWidth,
      requiredHeightPx: requiredH,
      availableWidthPx: maxW,
      availableHeightPx: maxH,
      edgeClearancePx: fitClearance,
    });
    const scaledH = requiredH * scale;
    const scaledW = maxRowWidth * scale;

    // Report for review when the uniform reduction is substantial (any Song/page).
    if (scale < TRADITIONAL_A4_SUBSTANTIAL_SCALE_BELOW - 1e-9) {
      fitIssues.push({
        pageIndex,
        measureNumbers: nums,
        requiredHeightPx: requiredH,
        availableHeightPx: maxH,
        requiredWidthPx: maxRowWidth,
        availableWidthPx: maxW,
        scaleApplied: scale,
        shortfallPx: shortfallAt100,
        rowCounts,
        message: `Traditional page ${pageIndex + 1} (${measureRangeLabel(nums)}): fit scale ${(scale * 100).toFixed(1)}% — unscaled ${requiredH.toFixed(1)}×${maxRowWidth.toFixed(1)}px into ${maxH.toFixed(1)}×${maxW.toFixed(1)}px (rows [${rowCounts.join(',')}])`,
      });
    }

    const page = createA4Page({
      notation: 'traditional',
      pageIndex,
      pageCount,
      measureNumbers: nums,
    });
    page.classList.add('a4-page--traditional-synced');
    page.dataset.fitScale = String(Math.round(scale * 10000) / 10000);
    page.dataset.rowCounts = rowCounts.join(',');
    page.dataset.requiredHeight = String(Math.round(requiredH));
    page.dataset.scaledHeight = String(Math.round(scaledH));
    page.dataset.systemCount = String(rowEls.length);
    if (shortfallAt100 > 0.5) {
      page.dataset.fitShortfallAt100 = String(Math.round(shortfallAt100));
    }
    const body = page.querySelector('.a4-page-body') as HTMLElement;
    body.classList.add('a4-page-body--traditional-synced');
    // After fit scale the reserved footprint fits; balance surplus with space-evenly.
    body.dataset.gridAlign = 'space-evenly';
    body.style.gap = '0px';
    body.style.setProperty('--trad-fit-scale', String(scale));

    for (let i = 0; i < rowEls.length; i++) {
      const row = rowEls[i]!;
      const h = rowHeights[i]!;
      const w = rowWidths[i]!;
      row.classList.add('a4-traditional-system');

      // Shell reserves the scaled layout box so the grid does not keep the
      // unscaled transform overflow as occupied space.
      const shell = document.createElement('div');
      shell.className = 'a4-traditional-system-shell';
      shell.style.width = `${Math.max(1, w * scale)}px`;
      shell.style.height = `${Math.max(1, h * scale)}px`;
      shell.dataset.unscaledWidth = String(Math.round(w));
      shell.dataset.unscaledHeight = String(Math.round(h));
      shell.dataset.fitScale = page.dataset.fitScale;

      const inner = document.createElement('div');
      inner.className = 'a4-traditional-system-inner';
      inner.style.width = `${Math.max(1, w)}px`;
      inner.style.height = `${Math.max(1, h)}px`;
      if (scale < 1 - 1e-9) {
        inner.style.transform = `scale(${scale})`;
        inner.style.transformOrigin = 'top left';
      }
      inner.appendChild(row);
      shell.appendChild(inner);
      body.appendChild(shell);
    }

    // Sanity: scaled stack must not exceed available height (within 1 px).
    if (scaledH > maxH + 1 || scaledW > maxW + 1) {
      page.dataset.fitVerifyFail = '1';
      console.warn(
        `[traditional A4 sync] page ${pageIndex + 1}: scaled footprint ${scaledW.toFixed(1)}×${scaledH.toFixed(1)} exceeds ${maxW.toFixed(1)}×${maxH.toFixed(1)}`
      );
    }

    // Screen-only portrait footprint (210×297): rotate the full landscape page
    // 90° CW for side-by-side comparison with midGard. Print clears this wrap.
    const screenWrap = document.createElement('div');
    screenWrap.className = 'a4-traditional-screen-wrap';
    screenWrap.dataset.pageIndex = String(pageIndex);
    screenWrap.setAttribute(
      'aria-label',
      `Traditional landscape page ${pageIndex + 1} (rotated 90° clockwise on screen)`
    );
    screenWrap.appendChild(page);
    column.appendChild(screenWrap);
  });
  } finally {
    staging.remove();
  }

  if (fitIssues.length) {
    column.dataset.fitIssues = String(fitIssues.length);
    (
      window as unknown as { __midgardTraditionalA4FitIssues?: TraditionalPageFitIssue[] }
    ).__midgardTraditionalA4FitIssues = fitIssues;
    console.warn(
      '[traditional A4 sync]',
      fitIssues.map((i) => i.message).join('\n')
    );
  } else {
    delete (
      window as unknown as { __midgardTraditionalA4FitIssues?: TraditionalPageFitIssue[] }
    ).__midgardTraditionalA4FitIssues;
  }

  return { column, pageCount, fitIssues, pageRanges: resolvedRanges };
}

/**
 * Rotated footprint for one midGard measure (CSS rotation does not reserve layout space).
 * Engraved width → vertical extent (musical time). Engraved height → cross-column extent (pitch).
 */
export function midgardRotatedFootprint(m: SizedMeasure): {
  timeExtentPx: number;
  crossExtentPx: number;
} {
  // Packing/slot height uses packTimeExtentPx when set (e.g. M0 = one full slot).
  // Ordinary bars: engraved width == slot height. No slot pad — shaded margins meet.
  const cross = Math.max(m.height, m.heightMax ?? m.height);
  return {
    timeExtentPx: Math.max(1, m.packTimeExtentPx ?? m.width),
    crossExtentPx: Math.max(1, cross),
  };
}

/**
 * Wrap a horizontally engraved midGard measure for 90° CW reading.
 * Slot reserves the packing footprint (one column slot for ordinary / M0);
 * inner keeps the engraved SVG size (true-time width may be shorter than the slot for M0).
 */
export function wrapMidgardMeasureRotated(
  m: SizedMeasure,
  columnCrossExtentPx: number
): HTMLElement {
  const { timeExtentPx } = midgardRotatedFootprint(m);
  const yOffset = m.yOffset ?? 0;
  const topPad = m.topPad ?? 0;
  const engravedH = Math.max(m.height, m.heightMax ?? m.height);
  // Shared frame: X0 - absoluteY. Natural after CW+translateX(H): H - absoluteY - yOffset - topPad.
  // deltaX = X0 - H + yOffset + topPad, with X0 = columnCrossExtent (full-staff aligned right edge).
  const pitchAlignX = columnCrossExtentPx - engravedH + yOffset + topPad;

  const slot = document.createElement('div');
  slot.className = 'a4-midgard-rotate-slot';
  slot.dataset.measure = String(m.measureNumber);
  slot.style.width = `${columnCrossExtentPx}px`;
  slot.style.height = `${timeExtentPx}px`;
  slot.style.setProperty('--midgard-time-extent', `${m.width}px`);
  slot.style.setProperty('--midgard-cross-extent', `${engravedH}px`);
  slot.style.setProperty('--midgard-pitch-align', `${pitchAlignX}px`);

  const inner = document.createElement('div');
  inner.className = 'a4-midgard-rotate-inner';
  inner.style.width = `${m.width}px`;
  inner.style.height = `${engravedH}px`;
  inner.appendChild(m.element);
  slot.appendChild(inner);
  return slot;
}

interface VerticalPageDraft {
  left: SizedMeasure[];
  right: SizedMeasure[];
  leftUsed: number;
  rightUsed: number;
  /** Blank title-space blocks at top of left column (page 1 only). */
  titleSpaceBlocks: number;
}

function newVerticalPage(titleSpaceBlocks = 0): VerticalPageDraft {
  return {
    left: [],
    right: [],
    leftUsed: titleSpaceReservePx(titleSpaceBlocks),
    rightUsed: 0,
    titleSpaceBlocks,
  };
}

/**
 * Pack midGard measures into portrait pages: two equal columns, fill left then right,
 * reading order top→bottom (after 90° CW rotation of each measure).
 * Page 1 left column may reserve fixed blank title-space blocks (layout only).
 */
export function packMidgardVerticalPages(
  measures: readonly SizedMeasure[],
  options?: {
    printableWidthPx?: number;
    bodyHeightPx?: number;
    /** Blank DIVs at top of page-1 left column (0–4). Default 0. */
    titleSpaceBlocks?: number;
  }
): { pages: VerticalPageDraft[]; overflows: MidgardLayoutOverflow[]; columnWidthPx: number } {
  const printableW = options?.printableWidthPx ?? a4PrintableWidthPx();
  const bodyH = options?.bodyHeightPx ?? a4MidgardBodyHeightPx();
  const titleSpaceBlocks = Math.max(0, Math.min(4, Math.floor(options?.titleSpaceBlocks ?? 0)));
  const columnWidthPx = midgardColumnWidthPx(printableW);
  const overflows: MidgardLayoutOverflow[] = [];
  const pages: VerticalPageDraft[] = [];

  let page: VerticalPageDraft = newVerticalPage(titleSpaceBlocks);

  const flush = () => {
    if (page.left.length || page.right.length || page.titleSpaceBlocks > 0) pages.push(page);
    // Later pages never carry title-space blocks.
    page = newVerticalPage(0);
  };

  for (const m of measures) {
    const { timeExtentPx, crossExtentPx } = midgardRotatedFootprint(m);

    if (crossExtentPx > columnWidthPx + 0.5) {
      overflows.push({
        measureNumber: m.measureNumber,
        dimension: 'cross-column-pitch',
        neededPx: crossExtentPx,
        availablePx: columnWidthPx,
        message: `Measure ${m.measureNumber}: rotated pitch extent ${crossExtentPx.toFixed(1)}px exceeds column width ${columnWidthPx.toFixed(1)}px`,
      });
    }
    if (timeExtentPx > bodyH + 0.5) {
      overflows.push({
        measureNumber: m.measureNumber,
        dimension: 'vertical-time',
        neededPx: timeExtentPx,
        availablePx: bodyH,
        message: `Measure ${m.measureNumber}: rotated time extent ${timeExtentPx.toFixed(1)}px exceeds page body height ${bodyH.toFixed(1)}px`,
      });
    }

    // Once the right column has started, never backfill the left (preserves source order).
    const usingRight = page.right.length > 0;
    const leftEmptyOfMusic = page.left.length === 0;
    const leftFits =
      !usingRight &&
      (leftEmptyOfMusic
        ? page.leftUsed + (page.leftUsed > 0 ? MIDGARD_MEASURE_GAP_PX : 0) + timeExtentPx <= bodyH
        : page.leftUsed + MIDGARD_MEASURE_GAP_PX + timeExtentPx <= bodyH);
    if (leftFits) {
      if (page.leftUsed > 0) page.leftUsed += MIDGARD_MEASURE_GAP_PX;
      page.left.push(m);
      page.leftUsed += timeExtentPx;
      continue;
    }
    const rightFits =
      page.rightUsed === 0 || page.rightUsed + MIDGARD_MEASURE_GAP_PX + timeExtentPx <= bodyH;
    if (rightFits) {
      if (page.rightUsed > 0) page.rightUsed += MIDGARD_MEASURE_GAP_PX;
      page.right.push(m);
      page.rightUsed += timeExtentPx;
      continue;
    }
    // New page — resume at top of left column (no title space).
    flush();
    page.left.push(m);
    page.leftUsed = timeExtentPx;
  }
  flush();

  return { pages, overflows, columnWidthPx };
}

/**
 * Build midGard A4 pages with vertical reading (two columns, measures rotated 90° CW).
 */
export function buildMidgardVerticalA4Column(options: {
  measures: SizedMeasure[];
  printableWidthPx?: number;
  bodyHeightPx?: number;
  /** Blank DIVs at top of page-1 left column (0–4). Default 0. */
  titleSpaceBlocks?: number;
}): {
  column: HTMLElement;
  pageCount: number;
  overflows: MidgardLayoutOverflow[];
  columnWidthPx: number;
  titleSpaceBlocks: number;
  /** Ordered measure ids per page (left then right) — traditional page-break authority. */
  pageRanges: number[][];
} {
  const titleSpaceBlocks = Math.max(0, Math.min(4, Math.floor(options.titleSpaceBlocks ?? 0)));
  const { pages, overflows, columnWidthPx } = packMidgardVerticalPages(options.measures, {
    printableWidthPx: options.printableWidthPx,
    bodyHeightPx: options.bodyHeightPx,
    titleSpaceBlocks,
  });
  const pageRanges = pages.map((p) => measureNumbersForVerticalPage(p));

  const column = document.createElement('div');
  column.className = 'a4-page-column a4-page-column--midgard a4-page-column--midgard-vertical';
  column.dataset.notation = 'midgard';
  column.dataset.reading = 'vertical';
  column.dataset.titleSpaceBlocks = String(titleSpaceBlocks);
  column.setAttribute('aria-label', 'midGard A4 pages (vertical reading)');

  // Pitch frame uses full chromatic staff height so min/max modes share absolute X.
  const pitchFrame = Math.max(columnWidthPx, FULL_STAFF_LAYOUT.staffHeight + MIDGARD_SLOT_PAD_PX * 2);

  pages.forEach((draft, pageIndex) => {
    const nums = pageRanges[pageIndex]!;
    const page = createA4Page({
      notation: 'midgard',
      pageIndex,
      pageCount: pages.length,
      measureNumbers: nums,
    });
    const body = page.querySelector('.a4-page-body')!;
    body.classList.add('a4-page-body--midgard-vertical');

    const twin = document.createElement('div');
    twin.className = 'a4-midgard-twin-columns';
    twin.style.gap = `${MIDGARD_COLUMN_GAP_PX}px`;

    const makeCol = (
      items: SizedMeasure[],
      side: 'left' | 'right',
      blankBlocks: number
    ) => {
      const col = document.createElement('div');
      col.className = `a4-midgard-reading-column a4-midgard-reading-column--${side}`;
      col.style.width = `${columnWidthPx}px`;
      col.dataset.side = side;
      if (side === 'left' && blankBlocks > 0) {
        for (let i = 0; i < blankBlocks; i++) {
          col.appendChild(createTitleSpaceBlock(i));
        }
      }
      for (const m of items) {
        col.appendChild(wrapMidgardMeasureRotated(m, Math.min(columnWidthPx, pitchFrame)));
      }
      return col;
    };

    twin.append(
      makeCol(draft.left, 'left', draft.titleSpaceBlocks),
      makeCol(draft.right, 'right', 0)
    );
    body.appendChild(twin);
    column.appendChild(page);
  });

  if (overflows.length) {
    column.dataset.layoutOverflows = String(overflows.length);
    (window as unknown as { __midgardA4Overflows?: MidgardLayoutOverflow[] }).__midgardA4Overflows =
      overflows;
    console.warn('[midGard A4 vertical]', overflows.map((o) => o.message).join('\n'));
  }

  return {
    column,
    pageCount: pages.length,
    overflows,
    columnWidthPx,
    titleSpaceBlocks,
    pageRanges,
  };
}

/** True when the Song should use portrait A4 page composition. */
export function songUsesA4Portrait(song: { header: { extras?: Record<string, unknown> } }): boolean {
  return song.header.extras?.pageLayout === 'a4-portrait';
}
