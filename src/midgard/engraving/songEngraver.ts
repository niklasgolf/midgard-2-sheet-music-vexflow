/**
 * General-purpose midGard piano engraver: Song → Measure 0 + ordinary measures.
 * ONE MEASURE = ONE DIV = ONE SVG. No ContinuousLayout page reflow.
 */

import { activeMeasureRows } from '../song/measureRows';
import type { Song } from '../song/types';
import type { MeasureHost, Voice } from '../engine';
import { MEASURE_0_DISPLAY, ORDINARY_MEASURE_DISPLAY, type MeasureContext } from './context';
import {
  compositionIndexForOrdinaryMeasure,
  measurePairAt,
  openingContextFromSong,
  ordinaryMeasureEdgeWidthHint,
  spaceBetweenStaves,
} from './fromComposition';
import { layoutMeasureRows } from './measureLayout';
import { renderSignaturesMeasure0 } from './measure0';
import { renderOrdinaryMeasure } from './ordinaryMeasure';
import { alignMeasureRowVertically } from './rowStaffAlignment';

export interface SongEngraveOptions {
  parent: HTMLElement;
  /** Highest ordinary measure number to engrave (C5: 24 — completes fifth Song row / opening page). */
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
  noteIds?: string[];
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
  const composition = song.music.composition;

  const m0Policy = song.music.measure0;

  // Stage in a document-attached offscreen node so SVG getBBox() works during fitToContent.
  // (Detached SVGs return empty bounds — that previously left ink overflowing the grey frame.)
  const staging = document.createElement('div');
  staging.setAttribute('data-midgard-staging', '');
  // Must remain layout-visible (not display:none / visibility:hidden) for accurate getBBox.
  staging.style.cssText = 'position:absolute;left:-10000px;top:0;pointer-events:none;';
  document.body.appendChild(staging);

  try {
    let m0ContentWidth: number;

    if (m0Policy.kind === 'signatures-only') {
      const m0 = renderSignaturesMeasure0({
        parent: staging,
        context,
        display: MEASURE_0_DISPLAY,
        spaceBetweenStaves: spacing,
        paddingY,
      });
      m0ContentWidth = m0.contentWidth;
      measures.push({
        host: m0.host,
        width: m0.width,
        height: m0.height,
        measureNumber: 0,
        durationTicks: m0.durationTicks,
        contentWidth: m0.contentWidth,
      });
    } else if (m0Policy.kind === 'anacrusis') {
      // Type B: signatures + pickup music from composition[pickupIndex] in one DIV/SVG.
      const pickupIndex = m0Policy.compositionMeasureIndex ?? 0;
      const pair = measurePairAt(composition, pickupIndex);
      const m0 = renderOrdinaryMeasure({
        parent: staging,
        measureNumber: 0,
        context,
        trebleMeasure: pair.treble,
        bassMeasure: pair.bass,
        spaceBetweenStaves: spacing,
        display: MEASURE_0_DISPLAY,
        // Extra left pad so clef ink is less likely to clip after fitToContent / row align.
        paddingX: 36,
        paddingY,
        // Natural width from signatures + span (do not force full-bar width).
        composition,
      });
      m0ContentWidth = m0.host.getWidth();
      measures.push({
        host: m0.host,
        width: m0.width,
        height: m0.height,
        measureNumber: 0,
        durationTicks: m0.durationTicks,
        contentWidth: m0ContentWidth,
        voices: m0.voices,
        noteIds: [...m0.noteById.keys()],
      });
    } else {
      throw new Error(`Unsupported Measure 0 policy: ${(m0Policy as { kind: string }).kind}`);
    }

    for (let ordinary = 1; ordinary <= maxOrdinary; ordinary++) {
      const index = compositionIndexForOrdinaryMeasure(song, ordinary);
      const pair = measurePairAt(composition, index);
      const hint = ordinaryMeasureEdgeWidthHint(song, ordinary);

      let edgeWidth: number | undefined;
      if (ordinary === 1 && hint !== undefined) {
        edgeWidth = Math.max(120, hint - m0ContentWidth);
      } else if (hint !== undefined) {
        edgeWidth = Math.max(120, hint);
      }
      // else undefined → System autoWidth (natural content width)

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
        composition,
      });
      measures.push({
        host: m.host,
        width: m.width,
        height: m.height,
        measureNumber: ordinary,
        durationTicks: m.durationTicks,
        voices: m.voices,
        noteIds: [...m.noteById.keys()],
      });
    }

    // Per-measure horizontal fit first (independent widths). Vertical geometry is
    // then unified per row so treble/bass screen Y match (shared viewBox.y + height).
    for (const m of measures) {
      const fitted = m.host.fitToContent(4);
      m.width = fitted.width;
      m.height = fitted.height;
    }

    const measureByNumber = new Map(measures.map((m) => [m.measureNumber, m]));
    const rowPlan = song.header.measureRows;
    if (!Array.isArray(rowPlan) || rowPlan.length === 0) {
      throw new Error(`Song "${song.header.id}" is missing header.measureRows`);
    }
    const activeRows = activeMeasureRows(
      rowPlan,
      measures.map((m) => m.measureNumber)
    );

    for (const numbers of activeRows) {
      const row = numbers.map((n) => {
        const m = measureByNumber.get(n);
        if (!m) throw new Error(`Missing engraved measure ${n} for row alignment`);
        return m;
      });
      alignMeasureRowVertically(
        row.map((m) => m.host),
        4
      );
      for (const m of row) {
        m.height = m.host.getHeight();
        m.width = m.host.getWidth();
      }
    }

    layoutMeasureRows(
      options.parent,
      activeRows,
      new Map(measures.map((m) => [m.measureNumber, m.host.element]))
    );
  } finally {
    staging.remove();
  }

  return { song, context, measures };
}
