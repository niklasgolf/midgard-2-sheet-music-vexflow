/**
 * Engrave midGard Special Staff for every Song.header.measureRows row.
 * Each row gets independent adaptive geometry and dual full/minimized versions.
 */

import type { MeasureHost } from '../engine';
import {
  openingContextFromSong,
  measurePairAt,
  compositionIndexForOrdinaryMeasure,
} from '../engraving/fromComposition';
import type { GraceGroupSpec, Song } from '../song/types';
import { drawMidgardTies, indexMidgardTies } from './crossMeasureTies';
import { resolveMidgardGraceOverrides } from './playingCopy';
import { engraveMidgardMeasure0 } from './engraveMeasure0';
import { engraveMidgardOrdinaryMeasure } from './engraveMeasure1';
import { isColoredNoteheadsOn } from './coloredNoteheadsMode';
import { hideMidgardFingeringDigits } from './notePresentation';
import {
  applySpecialStaffRowPads,
  placeSpecialStaffText,
  type TextPlacementConflict,
  type TextPlacementResult,
} from './textPlacement';
import { measureContentVerticalOverflow } from './staffChrome';
import {
  FULL_STAFF_LAYOUT,
  minimizeStaffLayoutForRow,
  type StaffLayout,
} from './staffLayout';

export interface MidgardEngraveResult {
  song: Song;
  hosts: MeasureHost[];
  widths: number[];
  /** Measure numbers engraved in order (e.g. [0,1,2,3,4,5,6]). */
  measureNumbers: number[];
  textPlacement: TextPlacementResult[];
  textConflicts: TextPlacementConflict[];
  topPad: number;
  bottomPad: number;
  layout: StaffLayout;
  /** Absolute rendered SVG height after pads (staffHeight + topPad + bottomPad). */
  renderedHeight: number;
}

export interface DualMidgardEngraveResult {
  song: Song;
  rowIndex: number;
  measureNumbers: number[];
  full: MidgardEngraveResult;
  minimized: MidgardEngraveResult;
  /** Groups dropped relative to the full staff (outer red only). */
  removedGroups: number[];
}

export interface AllRowsDualEngraveResult {
  song: Song;
  rows: DualMidgardEngraveResult[];
}

/**
 * All musical rows from Song.header.measureRows (authoritative for Ballade / row layout).
 * For A4 portrait Songs, returns one measure per row so widths can be packed independently.
 * Optional `available` filters to measures already engraved traditionally.
 */
export function specialStaffAllRows(
  song: Song,
  available?: Iterable<number>
): number[][] {
  const set = available
    ? available instanceof Set
      ? available
      : new Set(available)
    : null;

  if (song.header.extras?.pageLayout === 'a4-portrait') {
    const nums = set
      ? [...set].filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
      : (() => {
          const planned = song.header.measureRows ?? [];
          return planned.flat().map(Number).filter((n) => Number.isFinite(n));
        })();
    return nums.map((n) => [n]);
  }

  const planned = song.header.measureRows;
  const rows =
    Array.isArray(planned) && planned.length > 0
      ? planned.map((row) => row.map((n) => Number(n)).filter((n) => Number.isFinite(n)))
      : [[0, 1]];
  if (!set) return rows;
  return rows.map((row) => row.filter((n) => set.has(n))).filter((row) => row.length > 0);
}

/**
 * One musical row (default: first). Prefer {@link specialStaffAllRows} for F6+.
 */
export function specialStaffRowMeasures(song: Song, rowIndex = 0): number[] {
  const rows = specialStaffAllRows(song);
  return rows[rowIndex] ?? rows[0] ?? [0, 1];
}

function engraveRowWithLayout(
  song: Song,
  parent: HTMLElement,
  layout: StaffLayout,
  measureNumbers: number[],
  forcedWidths?: number[],
  graceOverrides: ReadonlyMap<string, GraceGroupSpec | null> = resolveMidgardGraceOverrides(song)
): MidgardEngraveResult {
  const context = openingContextFromSong(song);
  const composition = song.music.composition;
  const ties = indexMidgardTies(composition);
  const hiddenRestIds = new Set(song.header.midgardEngraving?.hiddenRestIds);
  const leftwardBeamStarts = new Set(song.header.midgardEngraving?.leftwardBeamStarts);

  const staging = document.createElement('div');
  staging.setAttribute('data-midgard-special-staging', '');
  staging.style.cssText = 'position:absolute;left:-10000px;top:0;pointer-events:none;';
  document.body.appendChild(staging);

  const hosts: MeasureHost[] = [];
  const textPlacement: TextPlacementResult[] = [];
  const textConflicts: TextPlacementConflict[] = [];

  try {
    for (let i = 0; i < measureNumbers.length; i++) {
      const n = measureNumbers[i]!;
      // Minimized pass mirrors full widths for every measure (including Type B M0).
      const forcedWidth = forcedWidths?.[i];

      try {
        if (n === 0) {
          const m0Policy = song.music.measure0;
          if (m0Policy.kind === 'anacrusis') {
            const pickupIndex = m0Policy.compositionMeasureIndex ?? 0;
            const pair = measurePairAt(composition, pickupIndex);
            const m0 = engraveMidgardMeasure0({
              parent: staging,
              context,
              layout,
              graceOverrides,
              trebleMeasure: pair.treble,
              bassMeasure: pair.bass,
              forcedWidth,
              composition,
            });
            hosts.push(m0.host);
            const pieces = ties.get(n);
            if (pieces && m0.noteById) {
              drawMidgardTies(m0.host.getSvg(), m0.noteById, pieces, m0.host.getWidth());
            }
          } else {
            const m0 = engraveMidgardMeasure0({
              parent: staging,
              context,
              layout,
              forcedWidth,
              composition,
            });
            hosts.push(m0.host);
          }
          continue;
        }

        const index = compositionIndexForOrdinaryMeasure(song, n);
        const pair = measurePairAt(composition, index);
        const engraved = engraveMidgardOrdinaryMeasure({
          parent: staging,
          context,
          ordinaryMeasure: n,
          trebleMeasure: pair.treble,
          bassMeasure: pair.bass,
          composition,
          placeText: false,
          leftwardBeamStarts,
          hiddenRestIds,
          graceOverrides,
          layout,
          forcedWidth,
        });
        hosts.push(engraved.host);
        const pieces = ties.get(n);
        if (pieces) {
          drawMidgardTies(engraved.host.getSvg(), engraved.noteById, pieces, engraved.host.getWidth());
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        throw new Error(`midGard engrave failed at measure ${n}: ${detail}`);
      }
    }

    let topPad = 0;
    let bottomPad = 0;

    for (const host of hosts) {
      const n = Number(host.element.dataset.specialMeasure);
      if (!Number.isFinite(n) || n === 0) continue;
      const result = placeSpecialStaffText(host.getSvg(), { measureNumber: n, layout });
      textPlacement.push(result);
      textConflicts.push(...result.conflicts);
      topPad = Math.max(topPad, result.topPad);
      bottomPad = Math.max(bottomPad, result.bottomPad);
    }

    // New colors: hide fingering digits after text placement wraps FretHandFinger groups.
    if (isColoredNoteheadsOn()) {
      for (const host of hosts) {
        hideMidgardFingeringDigits(host.getSvg());
      }
    }

    for (const host of hosts) {
      const overflow = measureContentVerticalOverflow(
        host.getSvg(),
        layout.staffHeight,
        4
      );
      topPad = Math.max(topPad, overflow.topPad);
      bottomPad = Math.max(bottomPad, overflow.bottomPad);
    }

    const svgs = hosts.map((h) => h.getSvg());
    applySpecialStaffRowPads(svgs, topPad, bottomPad, layout.staffHeight);

    for (const host of hosts) {
      const svg = host.getSvg();
      const w = Number(svg.getAttribute('width')) || host.getWidth();
      const h = Number(svg.getAttribute('height')) || layout.staffHeight;
      host.setContentViewBox(0, 0, w, h);
      host.element.dataset.engravedWidth = String(w);
      host.element.dataset.engravedHeight = String(h);
      host.element.dataset.yOffset = String(layout.yOffset);
      host.element.dataset.topPad = String(topPad);
      host.element.dataset.bottomPad = String(bottomPad);
      host.element.dataset.staffHeight = String(layout.staffHeight);
      host.element.dataset.staffKind = layout.kind;
    }

    for (const host of hosts) {
      parent.append(host.element);
    }

    if (textConflicts.length > 0) {
      console.warn(
        '[midGard Special Staff] text-placement conflicts:',
        textConflicts.map((c) => `M${c.measureNumber} “${c.text}”: ${c.reason}`)
      );
    }

    const renderedHeight = layout.staffHeight + topPad + bottomPad;

    return {
      song,
      hosts,
      widths: hosts.map((h) => h.getWidth()),
      measureNumbers,
      textPlacement,
      textConflicts,
      topPad,
      bottomPad,
      layout,
      renderedHeight,
    };
  } finally {
    staging.remove();
  }
}

/**
 * Engrave one Special Staff row with a specific layout into `parent`.
 */
export function engraveMidgardSpecialStaff(
  song: Song,
  parent: HTMLElement,
  layout: StaffLayout = FULL_STAFF_LAYOUT,
  forcedWidths?: number[],
  measureNumbers?: number[]
): MidgardEngraveResult {
  const nums = measureNumbers ?? specialStaffRowMeasures(song, 0);
  return engraveRowWithLayout(song, parent, layout, nums, forcedWidths);
}

/**
 * Engrave both full and minimized versions for one musical row.
 */
export function engraveMidgardSpecialStaffDual(
  song: Song,
  fullParent: HTMLElement,
  minimizedParent: HTMLElement,
  measureNumbers: number[],
  rowIndex = 0,
  graceOverrides: ReadonlyMap<string, GraceGroupSpec | null> = resolveMidgardGraceOverrides(song)
): DualMidgardEngraveResult {
  const minimizedLayout = minimizeStaffLayoutForRow(song, measureNumbers);

  const full = engraveRowWithLayout(song, fullParent, FULL_STAFF_LAYOUT, measureNumbers, undefined, graceOverrides);
  const minimized = engraveRowWithLayout(
    song,
    minimizedParent,
    minimizedLayout,
    measureNumbers,
    full.widths,
    graceOverrides
  );

  const removedGroups: number[] = [];
  for (let g = 0; g < 6; g++) {
    if (!minimizedLayout.groups.includes(g as 0 | 1 | 2 | 3 | 4 | 5)) {
      removedGroups.push(g);
    }
  }

  return {
    song,
    rowIndex,
    measureNumbers,
    full,
    minimized,
    removedGroups,
  };
}

/**
 * Engrave dual versions for every Song.header.measureRows row.
 */
export function engraveMidgardSpecialStaffAllRows(
  song: Song,
  rowHosts: Array<{ fullParent: HTMLElement; minimizedParent: HTMLElement }>
): AllRowsDualEngraveResult {
  const rowsPlan = specialStaffAllRows(song);
  if (rowHosts.length !== rowsPlan.length) {
    throw new Error(
      `Special Staff row host mismatch: hosts=${rowHosts.length} plan=${rowsPlan.length}`
    );
  }

  const graceOverrides = resolveMidgardGraceOverrides(song);
  const rows: DualMidgardEngraveResult[] = [];
  const allConflicts: TextPlacementConflict[] = [];

  for (let i = 0; i < rowsPlan.length; i++) {
    const hosts = rowHosts[i]!;
    const dual = engraveMidgardSpecialStaffDual(
      song,
      hosts.fullParent,
      hosts.minimizedParent,
      rowsPlan[i]!,
      i,
      graceOverrides
    );
    rows.push(dual);
    allConflicts.push(...dual.full.textConflicts, ...dual.minimized.textConflicts);
  }

  (window as unknown as { __midgardSpecialTextConflicts?: TextPlacementConflict[] }).__midgardSpecialTextConflicts =
    allConflicts;
  (window as unknown as { __midgardStaffLayoutsByRow?: DualMidgardEngraveResult[] }).__midgardStaffLayoutsByRow =
    rows;
  // Compat alias for first-row tooling.
  (window as unknown as { __midgardStaffLayouts?: DualMidgardEngraveResult }).__midgardStaffLayouts =
    rows[0];

  return { song, rows };
}
