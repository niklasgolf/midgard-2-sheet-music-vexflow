/**
 * General-purpose midGard piano engraver: Song → Measure 0 + ordinary measures.
 * ONE MEASURE = ONE DIV = ONE SVG. No ContinuousLayout page reflow.
 */

import type { Song } from '../song/types';
import type { MeasureHost, Voice } from '../engine';
import { MEASURE_0_DISPLAY, ORDINARY_MEASURE_DISPLAY, type MeasureContext } from './context';
import {
  compositionIndexForOrdinaryMeasure,
  firstMeasureWidthHint,
  measurePairAt,
  openingContextFromSong,
  spaceBetweenStaves,
} from './fromComposition';
import { layoutMeasureRows } from './measureLayout';
import { renderSignaturesMeasure0 } from './measure0';
import { renderOrdinaryMeasure } from './ordinaryMeasure';

export interface SongEngraveOptions {
  parent: HTMLElement;
  /** Highest ordinary measure number to engrave (C0 demo: 1). */
  maxOrdinaryMeasure?: number;
  paddingY?: number;
}

export interface EngravedMeasure {
  host: MeasureHost;
  width: number;
  height: number;
  measureNumber: number;
  durationTicks: number;
  voices?: Voice[];
  contentWidth?: number;
}

export interface SongEngraveResult {
  song: Song;
  context: MeasureContext;
  measures: EngravedMeasure[];
}

/**
 * Render Measure 0 (per policy) and ordinary measures 1..maxOrdinaryMeasure
 * from the stored Song composition — composition-agnostic.
 */
export function engraveSong(song: Song, options: SongEngraveOptions): SongEngraveResult {
  const maxOrdinary = options.maxOrdinaryMeasure ?? 1;
  const paddingY = options.paddingY ?? 10;
  const context = openingContextFromSong(song);
  const spacing = spaceBetweenStaves(song);
  const measures: EngravedMeasure[] = [];

  const m0Policy = song.music.measure0;
  if (m0Policy.kind !== 'signatures-only') {
    throw new Error('Phase C0 engraver currently implements signatures-only Measure 0 (Type A)');
  }

  // Stage hosts in a detached element, then place into fixed 3-per-row wrappers.
  const staging = document.createElement('div');

  const m0 = renderSignaturesMeasure0({
    parent: staging,
    context,
    display: MEASURE_0_DISPLAY,
    spaceBetweenStaves: spacing,
    paddingY,
  });
  measures.push({
    host: m0.host,
    width: m0.width,
    height: m0.height,
    measureNumber: 0,
    durationTicks: m0.durationTicks,
    contentWidth: m0.contentWidth,
  });

  const spanHint = firstMeasureWidthHint(song);
  for (let ordinary = 1; ordinary <= maxOrdinary; ordinary++) {
    const index = compositionIndexForOrdinaryMeasure(song, ordinary);
    const pair = measurePairAt(song.music.composition, index);
    const edgeWidth =
      ordinary === 1 && spanHint !== undefined
        ? Math.max(120, spanHint - m0.contentWidth)
        : Math.max(160, spanHint ? spanHint * 0.7 : 220);

    const m = renderOrdinaryMeasure({
      parent: staging,
      measureNumber: ordinary,
      context,
      trebleMeasure: pair.treble,
      bassMeasure: pair.bass,
      spaceBetweenStaves: spacing,
      display: ORDINARY_MEASURE_DISPLAY,
      paddingY,
      width: edgeWidth,
    });
    measures.push({
      host: m.host,
      width: m.width,
      height: m.height,
      measureNumber: ordinary,
      durationTicks: m.durationTicks,
      voices: m.voices,
    });
  }

  // Align host heights for continuous staff baseline strip.
  const commonHeight = Math.max(...measures.map((m) => m.height));
  for (const m of measures) {
    if (m.host.getHeight() !== commonHeight) m.host.resize(m.width, commonHeight);
    m.height = commonHeight;
  }

  layoutMeasureRows(
    options.parent,
    measures.map((m) => m.host.element)
  );

  return { song, context, measures };
}
