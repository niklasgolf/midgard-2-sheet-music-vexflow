/**
 * midGard Special Staff — Measure 0 (signatures once on the unified chromatic staff).
 * Reserved shaded margins (MIDGARD_MARGIN_WIDTH), no vertical chrome, compact content width.
 */

import {
  Clef,
  Element,
  Glyphs,
  MeasureHost,
  Metrics,
  Stave,
  TimeSignature,
  type SVGContext,
} from '../engine';
import { Tables } from '../engine/tables';
import type { MeasureContext } from '../engraving/context';
import {
  MIDI_F3,
  MIDI_G4,
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_PAPER,
} from './geometry';
import { SPECIAL_STAFF_INTRO_COLOR } from './handColors';
import {
  inkRespectsMargins,
  measureMusicalInk,
  paintMidgardStaffChrome,
  stripUnwantedVerticalLines,
  widthFromInk,
} from './staffChrome';
import { FULL_STAFF_LAYOUT, layoutNoteY, type StaffLayout } from './staffLayout';

export interface EngraveMidgardMeasure0Options {
  parent: HTMLElement;
  context: MeasureContext;
  /** Staff group range / Y offset for this engraving pass. */
  layout?: StaffLayout;
}

export interface EngraveMidgardMeasure0Result {
  host: MeasureHost;
  width: number;
  height: number;
}

/**
 * Ab major key-signature flats in traditional order (Bb, Eb, Ab, Db).
 * Octave placement: Bb4, Eb5, Ab4, Db5 — approved in F3; do not change.
 */
export const MIDGARD_AB_FLAT_MIDIS = [70, 75, 68, 73] as const;

const INTRO_GAP_AFTER_CLEF = 8;
const INTRO_GAP_AFTER_FLAT = 4;
const INTRO_INNER_PAD = 4;

function drawFlat(ctx: SVGContext, x: number, midi: number, layout: StaffLayout): number {
  const flat = new Element();
  flat.setFont(Metrics.get('fontFamily'), Metrics.get('Accidental.fontSize') || 20);
  flat.setText(Glyphs.accidentalFlat);
  flat.setStyle({ fillStyle: SPECIAL_STAFF_INTRO_COLOR, strokeStyle: SPECIAL_STAFF_INTRO_COLOR });
  flat.setX(x);
  flat.setY(layoutNoteY(midi, layout));
  flat.setContext(ctx);
  flat.renderText(ctx, 0, 0);
  return flat.getWidth();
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
 * Key and time appear once each.
 */
function drawIntroSymbols(
  ctx: SVGContext,
  timeSignature: string,
  contentLeft: number,
  layout: StaffLayout
): { gClef: Clef; fClef: Clef; contentRight: number } {
  const clefX = contentLeft;
  const gClef = drawAnchoredClef(ctx, 'treble', clefX, layoutNoteY(MIDI_G4, layout));
  const fClef = drawAnchoredClef(ctx, 'bass', clefX, layoutNoteY(MIDI_F3, layout));
  const afterClefX =
    clefX + Math.max(gClef.getWidth(), fClef.getWidth()) + INTRO_GAP_AFTER_CLEF;

  // Key signature beside the G-clef (unchanged pitch positions).
  let keyX = afterClefX;
  for (const midi of MIDGARD_AB_FLAT_MIDIS) {
    const w = drawFlat(ctx, keyX, midi, layout);
    keyX += w + INTRO_GAP_AFTER_FLAT;
  }
  const keyRight = keyX - INTRO_GAP_AFTER_FLAT;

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

  const timeSig = new TimeSignature(timeSignature);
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
 * Engrave midGard Measure 0: G-clef @ G4, F-clef @ F3, one Ab key signature, one 6/8.
 */
export function engraveMidgardMeasure0(
  options: EngraveMidgardMeasure0Options
): EngraveMidgardMeasure0Result {
  const layout = options.layout ?? FULL_STAFF_LAYOUT;
  const staffHeight = layout.staffHeight;
  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: 0,
    width: 320,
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

  // Pass 1 — draw intro on a temporary wide canvas to measure ink.
  ctx.clear();
  paintMidgardStaffChrome(svg, 320, layout);
  const contentLeft = MIDGARD_MARGIN_WIDTH + INTRO_INNER_PAD;
  drawIntroSymbols(ctx, options.context.timeSignature, contentLeft, layout);
  stripUnwantedVerticalLines(svg);

  const ink = measureMusicalInk(svg);
  let finalWidth = ink ? widthFromInk(ink, 2) : MIDGARD_MARGIN_WIDTH * 2 + 120;
  // Keep a little air after the time signature inside the content band.
  if (ink) {
    finalWidth = Math.max(finalWidth, Math.ceil(ink.right + 2 + MIDGARD_MARGIN_WIDTH));
  }

  // Pass 2 — rebuild at compact width.
  host.resize(finalWidth, staffHeight);
  ctx.clear();
  paintMidgardStaffChrome(svg, finalWidth, layout);
  drawIntroSymbols(ctx, options.context.timeSignature, contentLeft, layout);
  stripUnwantedVerticalLines(svg);

  const ink2 = measureMusicalInk(svg);
  if (ink2 && !inkRespectsMargins(ink2, finalWidth)) {
    // Shift was insufficient (glyph overhang left of anchor) — pad left content start.
    const overflowLeft = Math.max(0, MIDGARD_MARGIN_WIDTH - ink2.x);
    const overflowRight = Math.max(0, ink2.right - (finalWidth - MIDGARD_MARGIN_WIDTH));
    if (overflowLeft > 0 || overflowRight > 0) {
      const nextLeft = contentLeft + Math.ceil(overflowLeft);
      finalWidth = Math.ceil(finalWidth + overflowLeft + overflowRight);
      host.resize(finalWidth, staffHeight);
      ctx.clear();
      paintMidgardStaffChrome(svg, finalWidth, layout);
      drawIntroSymbols(ctx, options.context.timeSignature, nextLeft, layout);
      stripUnwantedVerticalLines(svg);
    }
  }

  return { host, width: host.getWidth(), height: staffHeight };
}
