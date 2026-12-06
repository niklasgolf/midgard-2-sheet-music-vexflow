/**
 * midGard Special Staff — ordinary measures (both hands on one chromatic staff).
 * Phase F4: any ordinary measure in the first musical row; text placed into white zones.
 */

import {
  Category,
  Factory,
  isStaveNote,
  MeasureHost,
  Stem,
  type Note,
  type SVGContext,
  type Voice,
} from '../engine';
import type { MeasureContext } from '../engraving/context';
import { makeVoiceFromSpec } from '../engraving/ordinaryMeasure';
import { collectNoteById } from '../engraving/noteIds';
import {
  applyIntraMeasureSpans,
  applyPreFormatAttachments,
  drawMeasureOssias,
  placeHairpinBaselines,
  placePedalBaselines,
  type MeasureDecorationContext,
} from '../engraving/applyDecorations';
import type {
  GraceGroupSpec,
  SerializableCompositionSpec,
  SerializableMeasureSpec,
} from '../song/types';
import {
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_PAPER,
  MIDGARD_SEMITONE,
} from './geometry';
import { paintMidgardStaffChrome, stripUnwantedVerticalLines } from './staffChrome';
import { relocateMidgardOssiasBelow } from './ossiaBelow';
import {
  collectTieSpansForConsolidation,
  consolidateSameKeyHolds,
} from './consolidateSameKeyHolds';
import {
  buildMidgardFingeringLookup,
  colorHandNotes,
  forceLeftHandStemsDown,
  midgardLeftHandVoiceSpec,
  polishMidgardNoteheadOutlines,
  remapMeasureHandsToMidgard,
} from './remapToMidgard';
import { placeSpecialStaffRestsAfterDraw } from './restPlacement';
import {
  FULL_STAFF_LAYOUT,
  layoutStaffBottom,
  layoutStaveOriginY,
  type StaffLayout,
} from './staffLayout';
import {
  placeSpecialStaffText,
  type TextPlacementConflict,
  type TextPlacementResult,
} from './textPlacement';
import {
  applyMidgardTrueTimeAnchors,
  durationQuartersFromMeter,
  midgardOrdinaryHostWidth,
  MIDGARD_TRUE_TIME_EDGE_PAD,
} from './trueTime';

export interface EngraveMidgardOrdinaryOptions {
  parent: HTMLElement;
  context: MeasureContext;
  ordinaryMeasure: number;
  trebleMeasure: SerializableMeasureSpec;
  bassMeasure: SerializableMeasureSpec;
  composition?: SerializableCompositionSpec;
  graceOverrides?: ReadonlyMap<string, GraceGroupSpec | null>;
  /** When false, skip text placement (row orchestrator may run it later). Default true. */
  placeText?: boolean;
  /** Beam starts selected in the playing-copy data. */
  leftwardBeamStarts?: ReadonlySet<string>;
  hiddenRestIds?: ReadonlySet<string>;
  /** Staff group range / Y offset for this engraving pass. */
  layout?: StaffLayout;
  /**
   * When set, force the finished measure width (and stave width) so a minimized
   * pass matches the full-staff horizontal geometry exactly.
   */
  forcedWidth?: number;
}

export interface EngraveMidgardOrdinaryResult {
  host: MeasureHost;
  width: number;
  height: number;
  voices: Voice[];
  noteById: Map<string, Note>;
  textPlacement: TextPlacementResult | null;
}

/** @deprecated Use EngraveMidgardOrdinaryOptions — kept for F3 call sites. */
export type EngraveMidgardMeasure1Options = Omit<EngraveMidgardOrdinaryOptions, 'ordinaryMeasure'> & {
  ordinaryMeasure?: number;
};

/**
 * Engrave one ordinary measure into one midGard SVG (RH + LH share the chromatic staff).
 */
export function engraveMidgardOrdinaryMeasure(
  options: EngraveMidgardOrdinaryOptions
): EngraveMidgardOrdinaryResult {
  const ordinaryMeasure = options.ordinaryMeasure;
  const layout = options.layout ?? FULL_STAFF_LAYOUT;
  const staffHeight = layout.staffHeight;
  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: ordinaryMeasure,
    width: 520,
    height: staffHeight,
    className: 'special-staff-measure',
    background: MIDGARD_PAPER,
  });
  host.element.dataset.specialMeasure = String(ordinaryMeasure);
  host.element.dataset.staffKind = layout.kind;
  host.element.setAttribute('aria-label', `midGard Special Staff measure ${ordinaryMeasure}`);

  const ctx = host.getContext() as SVGContext;
  const svg = host.getSvg();
  svg.classList.add('special-staff-svg');
  svg.setAttribute('data-notation', 'midgard');
  svg.setAttribute('data-staff-kind', layout.kind);
  svg.style.stroke = 'none';
  svg.style.overflow = 'visible';
  svg.setAttribute('overflow', 'visible');

  const factory = new Factory({
    renderer: { elementId: null, width: 520, height: staffHeight },
  });
  factory.setContext(ctx);

  const score = factory.EasyScore({ throwOnError: true });
  score.set({ time: options.context.timeSignature });

  const originY = layoutStaveOriginY(layout);

  // Pickup / anacrusis (and any short bar): voice fill uses measure.span when set.
  const voiceTime =
    options.trebleMeasure.span ??
    options.bassMeasure.span ??
    options.context.timeSignature;
  const durationQuarters = durationQuartersFromMeter(voiceTime);
  const trueTimeHostWidth = midgardOrdinaryHostWidth(durationQuarters);
  const systemX = MIDGARD_MARGIN_WIDTH;
  const timeOriginX = systemX + MIDGARD_TRUE_TIME_EDGE_PAD;

  // Format joins voices / builds tick contexts / beams; true-time X is applied
  // afterward so traditional column packing cannot move attacks on the time axis.
  const system = factory.System({
    x: systemX,
    y: originY,
    width: trueTimeHostWidth - MIDGARD_MARGIN_WIDTH,
    spaceBetweenStaves: 0,
    noPadding: true,
    autoWidth: false,
    noJustification: true,
  });

  const rhBuilt = options.trebleMeasure.voices.map((v) =>
    makeVoiceFromSpec(
      factory,
      score,
      v,
      options.context.trebleClef,
      options.context.timeSignature,
      voiceTime,
      options.graceOverrides
    )
  );
  const lhBuilt = options.bassMeasure.voices.map((v) =>
    makeVoiceFromSpec(
      factory,
      score,
      midgardLeftHandVoiceSpec(v),
      options.context.bassClef,
      options.context.timeSignature,
      voiceTime,
      options.graceOverrides
    )
  );

  for (const { notes } of rhBuilt) {
    for (const note of notes) {
      if (!options.leftwardBeamStarts?.has(note.getAttribute('id'))) continue;
      const beam = note.getBeam();
      if (beam?.getNotes()[0] === note) beam.setStemDirection(Stem.DOWN);
    }
  }

  // Same hand + onset + sounding key: keep longer hold only (GhostNote keeps rhythm).
  const tieSpans = collectTieSpansForConsolidation(options.composition);
  consolidateSameKeyHolds({
    voices: rhBuilt.map((b) => b.voice),
    noteLists: rhBuilt.map((b) => b.notes),
    hand: 'right',
    clef: options.context.trebleClef,
    tieSpans,
  });
  consolidateSameKeyHolds({
    voices: lhBuilt.map((b) => b.voice),
    noteLists: lhBuilt.map((b) => b.notes),
    hand: 'left',
    clef: options.context.bassClef,
    tieSpans,
  });

  const allNotes = [...rhBuilt.flatMap((b) => b.notes), ...lhBuilt.flatMap((b) => b.notes)];
  // Keep the rest's ticks, but exclude it from drawing and collision formatting.
  for (const note of allNotes) {
    if (isStaveNote(note) && note.isRest() && options.hiddenRestIds?.has(note.getAttribute('id'))) {
      note.renderOptions.draw = false;
    }
  }

  const occupiedYs = remapMeasureHandsToMidgard(
    rhBuilt.flatMap((b) => b.notes),
    lhBuilt.flatMap((b) => b.notes),
    layout
  );
  const fingeringLookup = buildMidgardFingeringLookup(options.composition);
  const applyPresentation = () => {
    for (const b of rhBuilt) colorHandNotes(b.notes, 'right', fingeringLookup);
    for (const b of lhBuilt) colorHandNotes(b.notes, 'left', fingeringLookup);
  };
  applyPresentation();

  const allVoices = [...rhBuilt.map((b) => b.voice), ...lhBuilt.map((b) => b.voice)];

  // Mid-song / mid-measure traditional clef changes stay in the voice for MIDI
  // parsing, but must not draw on the unified chromatic staff (pitch is already
  // encoded by vertical position). Width cleared so they do not steal horizontal space.
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) {
      if (tickable.getCategory() !== Category.ClefNote) continue;
      tickable.setWidth(0);
      tickable.draw = () => {
        tickable.setRendered();
      };
    }
  }

  const stave = system.addStave({
    voices: allVoices,
    options: {
      leftBar: false,
      rightBar: false,
      numLines: 5,
      spacingBetweenLinesPx: MIDGARD_SEMITONE,
      spaceAboveStaffLn: 0,
      spaceBelowStaffLn: 0,
      clef: 'treble',
    },
  });
  stave.setConfigForLines(Array.from({ length: 5 }, () => ({ visible: false })));
  stave.draw = () => {
    stave.setRendered();
  };

  const noteById = collectNoteById(allNotes);
  const staffBottom = layoutStaffBottom(layout);

  const decorationCtx: MeasureDecorationContext | undefined = options.composition
    ? {
        factory,
        noteById,
        composition: options.composition,
        ordinaryMeasure,
        key: options.context.key,
        staves: { treble: stave, bass: stave },
      }
    : undefined;

  let spanResult: ReturnType<typeof applyIntraMeasureSpans> = { hairpins: [], pedals: [] };
  if (decorationCtx) {
    applyPreFormatAttachments(decorationCtx);
    spanResult = applyIntraMeasureSpans(decorationCtx, false);
  }

  ctx.clear();
  system.setContext(ctx).format();
  // Formatter collision logic may flip stems; re-assert green LH down stems.
  forceLeftHandStemsDown(lhBuilt.flatMap((b) => b.notes));
  applyPresentation();
  stave.setY(originY);
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) tickable.setStave(stave);
  }
  if (decorationCtx) {
    placeHairpinBaselines(spanResult.hairpins, { treble: stave, bass: stave });
    placePedalBaselines(spanResult.pedals, { bass: stave });
  }

  const finalWidth = options.forcedWidth ?? trueTimeHostWidth;
  host.resize(finalWidth, staffHeight);
  ctx.clear();
  paintMidgardStaffChrome(svg, finalWidth, layout);
  stave.setWidth(finalWidth - MIDGARD_MARGIN_WIDTH);
  stave.setY(originY);
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) tickable.setStave(stave);
  }

  forceLeftHandStemsDown(lhBuilt.flatMap((b) => b.notes));
  applyPresentation();
  // True-time last before draw so presentation / stem passes cannot restore column shifts.
  applyMidgardTrueTimeAnchors(allNotes, { timeOriginX });

  const finishDraw = () => {
    if (decorationCtx) {
      drawMeasureOssias(decorationCtx, ctx);
      relocateMidgardOssiasBelow(svg, { staffBottom, staffHeight });
    }
    placeSpecialStaffRestsAfterDraw(allNotes, layout, occupiedYs);
    stripUnwantedVerticalLines(svg);
    polishMidgardNoteheadOutlines(svg);
  };

  factory.draw({ retain: true });
  finishDraw();

  let textPlacement: TextPlacementResult | null = null;
  if (options.placeText !== false) {
    textPlacement = placeSpecialStaffText(svg, {
      measureNumber: ordinaryMeasure,
      layout,
    });
  }

  return {
    host,
    width: host.getWidth(),
    height: staffHeight,
    voices: allVoices,
    noteById,
    textPlacement,
  };
}

/** Engrave Measure 1 (compat wrapper). */
export function engraveMidgardMeasure1(
  options: EngraveMidgardMeasure1Options
): EngraveMidgardOrdinaryResult {
  return engraveMidgardOrdinaryMeasure({
    ...options,
    ordinaryMeasure: options.ordinaryMeasure ?? 1,
  });
}

export type { TextPlacementConflict, TextPlacementResult };
