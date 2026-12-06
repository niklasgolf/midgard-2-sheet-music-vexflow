/**
 * midGard Special Staff — Measure 0 (signatures once on the unified chromatic staff).
 * Type A: signatures only (compact width).
 * Type B: full ordinary-slot SVG — clefs/key/meter at left; pickup true-time window
 * right-aligned to the measure end (actual span duration, not stretched).
 * Reserved shaded margins (MIDGARD_MARGIN_WIDTH), no vertical chrome.
 */

import {
  Category,
  Clef,
  Element,
  Factory,
  Glyphs,
  MeasureHost,
  Metrics,
  Stave,
  TimeSignature,
  type Note,
  type SVGContext,
  type Voice,
} from '../engine';
import { Tables } from '../engine/tables';
import type { MeasureContext } from '../engraving/context';
import { makeVoiceFromSpec } from '../engraving/ordinaryMeasure';
import { collectNoteById } from '../engraving/noteIds';
import { applyPreFormatAttachments, type MeasureDecorationContext } from '../engraving/applyDecorations';
import type { GraceGroupSpec, SerializableCompositionSpec, SerializableMeasureSpec } from '../song/types';
import {
  MIDI_F3,
  MIDI_G4,
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_PAPER,
  MIDGARD_SEMITONE,
} from './geometry';
import { SPECIAL_STAFF_INTRO_COLOR } from './handColors';
import { keySignatureAnchors } from './keySignatureAnchors';
import { consolidateSameKeyHolds } from './consolidateSameKeyHolds';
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
  inkRespectsMargins,
  measureMusicalInk,
  paintMidgardStaffChrome,
  stripUnwantedVerticalLines,
  widthFromInk,
} from './staffChrome';
import {
  FULL_STAFF_LAYOUT,
  layoutNoteY,
  layoutStaveOriginY,
  type StaffLayout,
} from './staffLayout';
import {
  applyMidgardTrueTimeAnchors,
  durationQuartersFromMeter,
  midgardMusicTimeWidth,
  midgardOrdinaryHostWidth,
  MIDGARD_TRUE_TIME_EDGE_PAD,
} from './trueTime';

export interface EngraveMidgardMeasure0Options {
  parent: HTMLElement;
  context: MeasureContext;
  /** Staff group range / Y offset for this engraving pass. */
  layout?: StaffLayout;
  /**
   * Type B anacrusis: pickup music from composition[pickupIndex].
   * When omitted, Measure 0 is signatures-only (Type A).
   */
  trebleMeasure?: SerializableMeasureSpec;
  bassMeasure?: SerializableMeasureSpec;
  /**
   * When set, force the finished measure width so a minimized pass matches
   * the full-staff horizontal geometry exactly.
   */
  forcedWidth?: number;
  /** Optional full composition — used only to read fingering noteAttachments. */
  composition?: SerializableCompositionSpec;
  graceOverrides?: ReadonlyMap<string, GraceGroupSpec | null>;
}

export interface EngraveMidgardMeasure0Result {
  host: MeasureHost;
  width: number;
  height: number;
  voices?: Voice[];
  noteById?: Map<string, Note>;
}

/**
 * Ab major key-signature flats in traditional order (Bb, Eb, Ab, Db).
 * Octave placement: Bb4, Eb5, Ab4, Db5 — approved in F3; do not change.
 */
export const MIDGARD_AB_FLAT_MIDIS = [70, 75, 68, 73] as const;

const INTRO_GAP_AFTER_CLEF = 8;
const INTRO_GAP_AFTER_ACCIDENTAL = 4;
const INTRO_GAP_BEFORE_MUSIC = 10;
const INTRO_INNER_PAD = 4;

function accidentalGlyph(type: string): string {
  if (type.startsWith('b')) {
    return type.length > 1 ? Glyphs.accidentalDoubleFlat : Glyphs.accidentalFlat;
  }
  if (type.startsWith('#')) {
    return type.length > 1 ? Glyphs.accidentalDoubleSharp : Glyphs.accidentalSharp;
  }
  return Glyphs.accidentalNatural;
}

function drawAccidental(
  ctx: SVGContext,
  x: number,
  midi: number,
  type: string,
  layout: StaffLayout
): number {
  const el = new Element();
  el.setFont(Metrics.get('fontFamily'), Metrics.get('Accidental.fontSize') || 20);
  el.setText(accidentalGlyph(type));
  el.setStyle({ fillStyle: SPECIAL_STAFF_INTRO_COLOR, strokeStyle: SPECIAL_STAFF_INTRO_COLOR });
  el.setX(x);
  el.setY(layoutNoteY(midi, layout));
  el.setContext(ctx);
  el.renderText(ctx, 0, 0);
  return el.getWidth();
}

function drawAnchoredClef(
  ctx: SVGContext,
  type: 'treble' | 'bass',
  x: number,
  anchorY: number
): Clef {
  const geom = new Stave(x, 0, 60, {
    leftBar: false,
    rightBar: false,
    numLines: 1,
    spacingBetweenLinesPx: Tables.STAVE_LINE_DISTANCE,
    spaceAboveStaffLn: 0,
    spaceBelowStaffLn: 0,
  });
  geom.setContext(ctx);
  geom.setConfigForLines([{ visible: false }]);
  geom.getYForLine = () => anchorY;
  // Never draw this geometry stave (would risk VF barline/pointer chrome).
  geom.draw = () => {
    geom.setRendered();
  };

  const clef = new Clef(type);
  clef.setStave(geom);
  clef.setX(x);
  clef.setStyle({ fillStyle: SPECIAL_STAFF_INTRO_COLOR, strokeStyle: SPECIAL_STAFF_INTRO_COLOR });
  clef.setContext(ctx);
  clef.draw();
  return clef;
}

/**
 * General midGard Measure 0 intro layout:
 *   G-clef @ G4 + key signature beside it (upper).
 *   F-clef @ F3 + time signature to its right, vertically centered on the F-clef.
 * Key and time appear once each. Key accidentals come from context.key.
 */
function drawIntroSymbols(
  ctx: SVGContext,
  context: MeasureContext,
  contentLeft: number,
  layout: StaffLayout
): { gClef: Clef; fClef: Clef; contentRight: number } {
  const clefX = contentLeft;
  const gClef = drawAnchoredClef(ctx, 'treble', clefX, layoutNoteY(MIDI_G4, layout));
  const fClef = drawAnchoredClef(ctx, 'bass', clefX, layoutNoteY(MIDI_F3, layout));
  const afterClefX =
    clefX + Math.max(gClef.getWidth(), fClef.getWidth()) + INTRO_GAP_AFTER_CLEF;

  // Key signature beside the G-clef (traditional order / chromatic Y).
  let keyX = afterClefX;
  const anchors = keySignatureAnchors(context.key);
  for (const anchor of anchors) {
    const w = drawAccidental(ctx, keyX, anchor.midi, anchor.type, layout);
    keyX += w + INTRO_GAP_AFTER_ACCIDENTAL;
  }
  const keyRight = anchors.length > 0 ? keyX - INTRO_GAP_AFTER_ACCIDENTAL : afterClefX;

  // Time signature to the right of the F-clef, centered vertically on F3.
  // TimeSignature maps numerator/denominator via stave lines; line 2 is the
  // visual middle of a 5-line stack → place that line on the F-clef anchor.
  const timeX = afterClefX;
  const fAnchorY = layoutNoteY(MIDI_F3, layout);
  const timeGeom = new Stave(timeX, 0, 80, {
    leftBar: false,
    rightBar: false,
    numLines: 5,
    spacingBetweenLinesPx: Tables.STAVE_LINE_DISTANCE,
    spaceAboveStaffLn: 0,
    spaceBelowStaffLn: 0,
  });
  timeGeom.setContext(ctx);
  timeGeom.setConfigForLines(Array.from({ length: 5 }, () => ({ visible: false })));
  timeGeom.draw = () => {
    timeGeom.setRendered();
  };
  const tsTop = fAnchorY - Tables.STAVE_LINE_DISTANCE; // so getYForLine(2) === fAnchorY
  timeGeom.getYForLine = (line: number): number =>
    tsTop + (line - 1) * Tables.STAVE_LINE_DISTANCE;

  const timeSig = new TimeSignature(context.timeSignature);
  timeSig.setStave(timeGeom);
  timeSig.setX(timeX);
  timeSig.setStyle({ fillStyle: SPECIAL_STAFF_INTRO_COLOR, strokeStyle: SPECIAL_STAFF_INTRO_COLOR });
  timeSig.setContext(ctx);
  timeSig.draw();

  return {
    gClef,
    fClef,
    contentRight: Math.max(keyRight, timeX + timeSig.getWidth()),
  };
}

/**
 * Engrave midGard Measure 0: G-clef @ G4, F-clef @ F3, key from Song, meter once.
 * With treble/bass measures (Type B), also engraves pickup music using measure.span.
 */
export function engraveMidgardMeasure0(
  options: EngraveMidgardMeasure0Options
): EngraveMidgardMeasure0Result {
  const layout = options.layout ?? FULL_STAFF_LAYOUT;
  const staffHeight = layout.staffHeight;
  const hasPickup = options.trebleMeasure != null && options.bassMeasure != null;

  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: 0,
    width: hasPickup ? 520 : 320,
    height: staffHeight,
    className: 'special-staff-measure',
    background: MIDGARD_PAPER,
  });
  host.element.dataset.specialMeasure = '0';
  host.element.dataset.staffKind = layout.kind;
  host.element.setAttribute('aria-label', 'midGard Special Staff measure 0');

  const ctx = host.getContext() as SVGContext;
  const svg = host.getSvg();
  svg.classList.add('special-staff-svg');
  svg.setAttribute('data-notation', 'midgard');
  svg.setAttribute('data-staff-kind', layout.kind);
  svg.style.stroke = 'none';
  svg.style.overflow = 'visible';
  svg.setAttribute('overflow', 'visible');

  const contentLeft = MIDGARD_MARGIN_WIDTH + INTRO_INNER_PAD;

  if (!hasPickup) {
    // ——— Type A: signatures only ———
    ctx.clear();
    paintMidgardStaffChrome(svg, 320, layout);
    drawIntroSymbols(ctx, options.context, contentLeft, layout);
    stripUnwantedVerticalLines(svg);

    const ink = measureMusicalInk(svg);
    let finalWidth = ink ? widthFromInk(ink, 2) : MIDGARD_MARGIN_WIDTH * 2 + 120;
    if (ink) {
      finalWidth = Math.max(finalWidth, Math.ceil(ink.right + 2 + MIDGARD_MARGIN_WIDTH));
    }
    if (options.forcedWidth != null) finalWidth = options.forcedWidth;

    host.resize(finalWidth, staffHeight);
    ctx.clear();
    paintMidgardStaffChrome(svg, finalWidth, layout);
    drawIntroSymbols(ctx, options.context, contentLeft, layout);
    stripUnwantedVerticalLines(svg);

    const ink2 = measureMusicalInk(svg);
    if (ink2 && !inkRespectsMargins(ink2, finalWidth) && options.forcedWidth == null) {
      const overflowLeft = Math.max(0, MIDGARD_MARGIN_WIDTH - ink2.x);
      const overflowRight = Math.max(0, ink2.right - (finalWidth - MIDGARD_MARGIN_WIDTH));
      if (overflowLeft > 0 || overflowRight > 0) {
        const nextLeft = contentLeft + Math.ceil(overflowLeft);
        finalWidth = Math.ceil(finalWidth + overflowLeft + overflowRight);
        host.resize(finalWidth, staffHeight);
        ctx.clear();
        paintMidgardStaffChrome(svg, finalWidth, layout);
        drawIntroSymbols(ctx, options.context, nextLeft, layout);
        stripUnwantedVerticalLines(svg);
      }
    }

    return { host, width: host.getWidth(), height: staffHeight };
  }

  // ——— Type B: signatures + pickup music in a full ordinary-slot host ———
  const trebleMeasure = options.trebleMeasure!;
  const bassMeasure = options.bassMeasure!;
  const voiceTime =
    trebleMeasure.span ?? bassMeasure.span ?? options.context.timeSignature;
  const pickupQuarters = durationQuartersFromMeter(voiceTime);
  const fullBarQuarters = durationQuartersFromMeter(options.context.timeSignature);
  // Same physical width as a full ordinary bar of the active meter (one column slot).
  const slotHostWidth = midgardOrdinaryHostWidth(fullBarQuarters);

  const factory = new Factory({
    renderer: { elementId: null, width: Math.max(520, slotHostWidth), height: staffHeight },
  });
  factory.setContext(ctx);

  const score = factory.EasyScore({ throwOnError: true });
  score.set({ time: options.context.timeSignature });

  const originY = layoutStaveOriginY(layout);

  // Measure intro extent on a temporary pass (clefs/key/meter stay at the left).
  ctx.clear();
  paintMidgardStaffChrome(svg, Math.max(520, slotHostWidth), layout);
  const introProbe = drawIntroSymbols(ctx, options.context, contentLeft, layout);
  const musicLeft = introProbe.contentRight + INTRO_GAP_BEFORE_MUSIC;

  const finalWidth = options.forcedWidth ?? slotHostWidth;
  // Right-align the pickup's true-time window (edge + span×UPQ + edge) before the
  // right shaded margin — same end as an ordinary bar's musical time area.
  const pickupMusicBlockWidth = midgardMusicTimeWidth(pickupQuarters);
  const musicBlockLeft = finalWidth - MIDGARD_MARGIN_WIDTH - pickupMusicBlockWidth;
  const timeOriginX = musicBlockLeft + MIDGARD_TRUE_TIME_EDGE_PAD;
  if (musicLeft > musicBlockLeft + 0.5) {
    console.warn(
      `[midGard M0] intro (ends ${musicLeft.toFixed(1)}) overlaps right-aligned pickup window (starts ${musicBlockLeft.toFixed(1)})`
    );
  }

  const system = factory.System({
    x: musicLeft,
    y: originY,
    width: Math.max(40, finalWidth - MIDGARD_MARGIN_WIDTH - musicLeft),
    spaceBetweenStaves: 0,
    noPadding: true,
    autoWidth: false,
    noJustification: true,
  });

  const rhBuilt = trebleMeasure.voices.map((v) =>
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
  const lhBuilt = bassMeasure.voices.map((v) =>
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

  // Same hand + onset + sounding key: keep longer hold only (GhostNote keeps rhythm).
  consolidateSameKeyHolds({
    voices: rhBuilt.map((b) => b.voice),
    noteLists: rhBuilt.map((b) => b.notes),
    hand: 'right',
    clef: options.context.trebleClef,
  });
  consolidateSameKeyHolds({
    voices: lhBuilt.map((b) => b.voice),
    noteLists: lhBuilt.map((b) => b.notes),
    hand: 'left',
    clef: options.context.bassClef,
  });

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
  const allNotes = [...rhBuilt.flatMap((b) => b.notes), ...lhBuilt.flatMap((b) => b.notes)];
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

  const decorationCtx: MeasureDecorationContext | undefined = options.composition
    ? {
        factory,
        noteById,
        composition: options.composition,
        ordinaryMeasure: 0,
        key: options.context.key,
        staves: { treble: stave, bass: stave },
      }
    : undefined;
  if (decorationCtx) {
    applyPreFormatAttachments(decorationCtx);
  }

  const paintAndDraw = (width: number, introLeft: number) => {
    ctx.clear();
    paintMidgardStaffChrome(svg, width, layout);
    drawIntroSymbols(ctx, options.context, introLeft, layout);
    stave.setY(originY);
    for (const voice of allVoices) {
      for (const tickable of voice.getTickables()) tickable.setStave(stave);
    }
    applyPresentation();
    applyMidgardTrueTimeAnchors(allNotes, { timeOriginX });
    factory.draw({ retain: true });
    placeSpecialStaffRestsAfterDraw(allNotes, layout, occupiedYs);
    stripUnwantedVerticalLines(svg);
    polishMidgardNoteheadOutlines(svg);
  };

  // Format once (tick contexts / beams), then size and draw with true time.
  system.format();
  forceLeftHandStemsDown(lhBuilt.flatMap((b) => b.notes));
  stave.setY(originY);
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) tickable.setStave(stave);
  }

  host.resize(finalWidth, staffHeight);
  stave.setWidth(Math.max(40, finalWidth - MIDGARD_MARGIN_WIDTH - musicLeft));
  stave.setY(originY);
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) tickable.setStave(stave);
  }
  forceLeftHandStemsDown(lhBuilt.flatMap((b) => b.notes));
  paintAndDraw(finalWidth, contentLeft);

  return {
    host,
    width: host.getWidth(),
    height: staffHeight,
    voices: allVoices,
    noteById,
  };
}
