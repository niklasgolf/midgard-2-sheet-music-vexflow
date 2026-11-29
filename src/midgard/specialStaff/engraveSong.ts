/**
 * Engrave midGard Special Staff measures for the first Song.header.measureRows row.
 * Always prepares both full and minimized staff layouts in memory (instant switch).
 */

import type { MeasureHost } from '../engine';
import {
  openingContextFromSong,
  measurePairAt,
  compositionIndexForOrdinaryMeasure,
} from '../engraving/fromComposition';
import type { Song } from '../song/types';
import { engraveMidgardMeasure0 } from './engraveMeasure0';
import { engraveMidgardOrdinaryMeasure } from './engraveMeasure1';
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
}

export interface DualMidgardEngraveResult {
  song: Song;
  measureNumbers: number[];
  full: MidgardEngraveResult;
  minimized: MidgardEngraveResult;
  /** Groups dropped relative to the full staff (outer red only). */
  removedGroups: number[];
}

/**
 * First musical row from Song.header.measureRows (falls back to [0,1] if missing).
 */
export function specialStaffRowMeasures(song: Song): number[] {
  const row = song.header.measureRows?.[0];
  if (Array.isArray(row) && row.length > 0) {
    return row.map((n) => Number(n)).filter((n) => Number.isFinite(n));
  }
  return [0, 1];
}

function engraveRowWithLayout(
  song: Song,
  parent: HTMLElement,
  layout: StaffLayout,
  forcedWidths?: number[]
): MidgardEngraveResult {
  const context = openingContextFromSong(song);
  const composition = song.music.composition;
  const measureNumbers = specialStaffRowMeasures(song);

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
      // M0 is signatures-only — width comes from intro ink (nearly identical across layouts).
      // Ordinary measures accept forcedWidth so minimized matches full horizontal geometry.
      const forcedWidth = n === 0 ? undefined : forcedWidths?.[i];

      if (n === 0) {
        const m0 = engraveMidgardMeasure0({ parent: staging, context, layout });
        hosts.push(m0.host);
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
        layout,
        forcedWidth,
      });
      hosts.push(engraved.host);
    }

    let topPad = 0;
    let bottomPad = 0;

    for (const host of hosts) {
      const n = Number(host.element.dataset.specialMeasure);
      if (!Number.isFinite(n) || n === 0) continue;
      // Annotation placement uses this layout's white zones only — never the full six-group map.
      const result = placeSpecialStaffText(host.getSvg(), { measureNumber: n, layout });
      textPlacement.push(result);
      textConflicts.push(...result.conflicts);
      topPad = Math.max(topPad, result.topPad);
      bottomPad = Math.max(bottomPad, result.bottomPad);
    }

    // Final pads from actual ink bounds (notes, stems, ledgers, ossia, placed text).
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
    };
  } finally {
    staging.remove();
  }
}

/**
 * Render one Special Staff row with a specific layout into `parent`.
 * Prefer {@link engraveMidgardSpecialStaffDual} for the live UI.
 */
export function engraveMidgardSpecialStaff(
  song: Song,
  parent: HTMLElement,
  layout: StaffLayout = FULL_STAFF_LAYOUT,
  forcedWidths?: number[]
): MidgardEngraveResult {
  return engraveRowWithLayout(song, parent, layout, forcedWidths);
}

/**
 * Engrave both full and minimized versions up front into two version hosts.
 * Switching Minimize staff only toggles CSS visibility — no re-engrave.
 */
export function engraveMidgardSpecialStaffDual(
  song: Song,
  fullParent: HTMLElement,
  minimizedParent: HTMLElement
): DualMidgardEngraveResult {
  const measureNumbers = specialStaffRowMeasures(song);
  const minimizedLayout = minimizeStaffLayoutForRow(song, measureNumbers);

  const full = engraveRowWithLayout(song, fullParent, FULL_STAFF_LAYOUT);
  const minimized = engraveRowWithLayout(
    song,
    minimizedParent,
    minimizedLayout,
    full.widths
  );

  const removedGroups: number[] = [];
  for (let g = 0; g < 6; g++) {
    if (!minimizedLayout.groups.includes(g as 0 | 1 | 2 | 3 | 4 | 5)) {
      removedGroups.push(g);
    }
  }

  (window as unknown as { __midgardSpecialTextConflicts?: TextPlacementConflict[] }).__midgardSpecialTextConflicts =
    [...full.textConflicts, ...minimized.textConflicts];

  const dual: DualMidgardEngraveResult = {
    song,
    measureNumbers,
    full,
    minimized,
    removedGroups,
  };
  (window as unknown as { __midgardStaffLayouts?: DualMidgardEngraveResult }).__midgardStaffLayouts =
    dual;

  return dual;
}
