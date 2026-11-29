/**
 * Engrave midGard Special Staff measures 0–1 from the selected Song.
 */

import type { MeasureHost } from '../engine';
import { openingContextFromSong, measurePairAt, compositionIndexForOrdinaryMeasure } from '../engraving/fromComposition';
import type { Song } from '../song/types';
import { engraveMidgardMeasure0 } from './engraveMeasure0';
import { engraveMidgardMeasure1 } from './engraveMeasure1';

export interface MidgardEngraveResult {
  song: Song;
  hosts: MeasureHost[];
  widths: number[];
}

/**
 * Render Special Staff Measure 0 + Measure 1 from the same Song used by traditional engraving.
 */
export function engraveMidgardSpecialStaff(
  song: Song,
  parent: HTMLElement
): MidgardEngraveResult {
  const context = openingContextFromSong(song);
  const composition = song.music.composition;

  const staging = document.createElement('div');
  staging.setAttribute('data-midgard-special-staging', '');
  staging.style.cssText = 'position:absolute;left:-10000px;top:0;pointer-events:none;';
  document.body.appendChild(staging);

  try {
    const m0 = engraveMidgardMeasure0({ parent: staging, context });
    const index = compositionIndexForOrdinaryMeasure(song, 1);
    const pair = measurePairAt(composition, index);
    const m1 = engraveMidgardMeasure1({
      parent: staging,
      context,
      trebleMeasure: pair.treble,
      bassMeasure: pair.bass,
      composition,
    });

    parent.append(m0.host.element, m1.host.element);
    return {
      song,
      hosts: [m0.host, m1.host],
      widths: [m0.width, m1.width],
    };
  } finally {
    staging.remove();
  }
}
