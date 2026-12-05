/**
 * Portrait A4 page composition for Phase G4.
 * Traditional: pack by engraved width into horizontal rows, then pages by height.
 * midGard: pack into two equal columns with measures rotated 90° CW (time top→bottom).
 */

import { FULL_STAFF_LAYOUT } from '../specialStaff/staffLayout';

/** ISO 216 portrait A4. */
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

/** Consistent inner margin on all four sides (printable area). */
export const A4_MARGIN_MM = 12;

/** Approximate CSS px per mm at 96dpi — used only for packing math before layout. */
export const CSS_PX_PER_MM = 96 / 25.4;

/** Gap between the two midGard reading columns on one page. */
export const MIDGARD_COLUMN_GAP_PX = 10;

/** Vertical gap between stacked rotated midGard measures. */
export const MIDGARD_MEASURE_GAP_PX = 6;

/** Horizontal/vertical padding inside a rotated midGard measure slot. */
export const MIDGARD_SLOT_PAD_PX = 4;

/**
 * Fixed physical height of one blank title-space block on midGard page 1 left column.
 * Layout-only (future upright title / composer); not a musical measure.
 */
export const TITLE_SPACE_BLOCK_HEIGHT_MM = 40;

/** Pixel height used for packing (matches CSS `height: 40mm` at 96dpi). */
export const TITLE_SPACE_BLOCK_HEIGHT_PX = TITLE_SPACE_BLOCK_HEIGHT_MM * CSS_PX_PER_MM;

export type TitleSpaceBlocks = 0 | 1 | 2 | 3 | 4;

/** Vertical reserve for N title-space blocks (including flex gaps between them). */
export function titleSpaceReservePx(blocks: number): number {
  const n = Math.max(0, Math.floor(blocks));
  if (n <= 0) return 0;
  return n * TITLE_SPACE_BLOCK_HEIGHT_PX + (n - 1) * MIDGARD_MEASURE_GAP_PX;
}

/** Blank layout DIV — never numbered, never in Song / Data Inspector. */
export function createTitleSpaceBlock(index: number): HTMLElement {
  const el = document.createElement('div');
  el.className = 'a4-title-space-block';
  el.dataset.titleSpaceIndex = String(index);
  el.setAttribute('aria-hidden', 'true');
  el.style.height = `${TITLE_SPACE_BLOCK_HEIGHT_MM}mm`;
  return el;
}

export function a4PrintableWidthPx(): number {
  return (A4_WIDTH_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

export function a4PrintableHeightPx(): number {
  return (A4_HEIGHT_MM - 2 * A4_MARGIN_MM) * CSS_PX_PER_MM;
}

/** Meta strip + body gap reserved inside the page (must match CSS). */
export const A4_META_RESERVE_PX = 28;

export function a4BodyHeightPx(): number {
  return a4PrintableHeightPx() - A4_META_RESERVE_PX;
}

export function midgardColumnWidthPx(printableWidthPx = a4PrintableWidthPx()): number {
  return (printableWidthPx - MIDGARD_COLUMN_GAP_PX) / 2;
}

export interface SizedMeasure {
  measureNumber: number;
  width: number;
  height: number;
  element: HTMLElement;
  /** Optional second height (e.g. full staff) — packing uses max for cross-extent. */
  heightMax?: number;
  yOffset?: number;
  topPad?: number;
  bottomPad?: number;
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

  page.append(meta, body);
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
  // Time stack uses measure gap between slots; light pad for stems inside the slot.
  const timePad = MIDGARD_SLOT_PAD_PX;
  const cross = Math.max(m.height, m.heightMax ?? m.height);
  return {
    timeExtentPx: Math.max(1, m.width) + timePad,
    // Cross-column extent is the engraved staff height (rotation maps height → width).
    crossExtentPx: Math.max(1, cross),
  };
}

/**
 * Wrap a horizontally engraved midGard measure for 90° CW reading.
 * Slot reserves the rotated footprint; inner is rotated as a unit.
 * Pitch alignment shifts the content so absolute midgardNoteY maps to a shared column X.
 */
export function wrapMidgardMeasureRotated(
  m: SizedMeasure,
  columnCrossExtentPx: number
): HTMLElement {
  const { timeExtentPx, crossExtentPx } = midgardRotatedFootprint(m);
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
  const bodyH = options?.bodyHeightPx ?? a4BodyHeightPx();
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
