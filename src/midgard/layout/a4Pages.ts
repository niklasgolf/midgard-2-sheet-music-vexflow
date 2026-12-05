/**
 * Portrait A4 page composition for Phase G4.
 * Traditional: pack by engraved width into horizontal rows, then pages by height.
 * midGard: pack into two equal columns with measures rotated 90° CW (time top→bottom).
 */

import { FULL_STAFF_LAYOUT } from '../specialStaff/staffLayout';

/** ISO 216 portrait A4. */
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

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

export function a4PrintableWidthPx(): number {
  return (A4_WIDTH_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

export function a4PrintableHeightPx(): number {
  return (A4_HEIGHT_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

/** Meta strip + body gap reserved inside traditional pages (must match CSS). */
export const A4_META_RESERVE_PX = 28;

export function a4BodyHeightPx(): number {
  return a4PrintableHeightPx() - A4_META_RESERVE_PX;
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
  maxHeight: number
): HTMLElement[][] {
  const pages: HTMLElement[][] = [];
  let current: HTMLElement[] = [];
  let used = 0;
  const gap = 8;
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
  }
  page.setAttribute(
    'aria-label',
    `${options.notation === 'midgard' ? 'midGard' : 'Traditional'} A4 page ${options.pageIndex + 1} of ${options.pageCount}, ${measureRangeLabel(options.measureNumbers)}`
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
    page.append(meta, body);
  }
  return page;
}

/**
 * Build a column of A4 pages from already-engraved measure elements (traditional horizontal).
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
    for (const m of rowMeasures) {
      row.appendChild(m.element);
      rowH = Math.max(rowH, m.height);
    }
    rowEls.push(row);
    rowHeights.push(rowH);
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
} {
  const titleSpaceBlocks = Math.max(0, Math.min(4, Math.floor(options.titleSpaceBlocks ?? 0)));
  const { pages, overflows, columnWidthPx } = packMidgardVerticalPages(options.measures, {
    printableWidthPx: options.printableWidthPx,
    bodyHeightPx: options.bodyHeightPx,
    titleSpaceBlocks,
  });

  const column = document.createElement('div');
  column.className = 'a4-page-column a4-page-column--midgard a4-page-column--midgard-vertical';
  column.dataset.notation = 'midgard';
  column.dataset.reading = 'vertical';
  column.dataset.titleSpaceBlocks = String(titleSpaceBlocks);
  column.setAttribute('aria-label', 'midGard A4 pages (vertical reading)');

  // Pitch frame uses full chromatic staff height so min/max modes share absolute X.
  const pitchFrame = Math.max(columnWidthPx, FULL_STAFF_LAYOUT.staffHeight + MIDGARD_SLOT_PAD_PX * 2);

  pages.forEach((draft, pageIndex) => {
    const nums = [...draft.left, ...draft.right].map((m) => m.measureNumber);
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

  return { column, pageCount: pages.length, overflows, columnWidthPx, titleSpaceBlocks };
}

/** True when the Song should use portrait A4 page composition. */
export function songUsesA4Portrait(song: { header: { extras?: Record<string, unknown> } }): boolean {
  return song.header.extras?.pageLayout === 'a4-portrait';
}
