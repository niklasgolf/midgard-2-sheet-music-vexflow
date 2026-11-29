/**
 * Engrave midGard Special Staff measures for the first Song.header.measureRows row.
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
import { MIDGARD_STAFF_HEIGHT } from './geometry';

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

/**
 * Render the Special Staff first musical row from the same Song used by traditional engraving.
 */
export function engraveMidgardSpecialStaff(
  song: Song,
  parent: HTMLElement
): MidgardEngraveResult {
  const context = openingContextFromSong(song);
  const composition = song.music.composition;
  const measureNumbers = specialStaffRowMeasures(song);

  const staging = document.createElement('div');
  staging.setAttribute('data-midgard-special-staging', '');
  staging.style.cssText = 'position:absolute;left:-10000px;top:0;pointer-events:none;';
  document.body.appendChild(staging);

  const hosts: MeasureHost[] = [];
  const widths: number[] = [];
  const textPlacement: TextPlacementResult[] = [];
  const textConflicts: TextPlacementConflict[] = [];

  try {
    for (const n of measureNumbers) {
      if (n === 0) {
        const m0 = engraveMidgardMeasure0({ parent: staging, context });
        hosts.push(m0.host);
        widths.push(m0.width);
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
      });
      hosts.push(engraved.host);
      widths.push(engraved.width);
    }

    // Place text after all measures exist so we can unify external pads.
    for (const host of hosts) {
      const n = Number(host.element.dataset.specialMeasure);
      if (!Number.isFinite(n) || n === 0) continue; // M0: signatures stay; no ordinary text
      const svg = host.getSvg();
      const result = placeSpecialStaffText(svg, { measureNumber: n });
      textPlacement.push(result);
      textConflicts.push(...result.conflicts);
    }

    // Final row height from actual ink (notes, ledgers, stems, ossia, placed text).
    // Do not trust inflated SMuFL font boxes — measureContentVerticalOverflow uses
    // tight glyph spans so external white space stays minimal.
    let topPad = 0;
    let bottomPad = 0;
    for (const host of hosts) {
      const overflow = measureContentVerticalOverflow(host.getSvg(), MIDGARD_STAFF_HEIGHT, 4);
      topPad = Math.max(topPad, overflow.topPad);
      bottomPad = Math.max(bottomPad, overflow.bottomPad);
    }

    const svgs = hosts.map((h) => h.getSvg());
    applySpecialStaffRowPads(svgs, topPad, bottomPad, MIDGARD_STAFF_HEIGHT);

    // Sync MeasureHost pixel bookkeeping with padded SVG size.
    for (const host of hosts) {
      const svg = host.getSvg();
      const w = Number(svg.getAttribute('width')) || host.getWidth();
      const h = Number(svg.getAttribute('height')) || MIDGARD_STAFF_HEIGHT;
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
    (window as unknown as { __midgardSpecialTextConflicts?: TextPlacementConflict[] }).__midgardSpecialTextConflicts =
      textConflicts;

    return {
      song,
      hosts,
      widths: hosts.map((h) => h.getWidth()),
      measureNumbers,
      textPlacement,
      textConflicts,
      topPad,
      bottomPad,
    };
  } finally {
    staging.remove();
  }
}
