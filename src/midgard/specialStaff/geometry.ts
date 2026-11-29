/**
 * midGard Special Staff geometry — derived from the traditional VF engraving engine.
 *
 * Authoritative sources (shared with traditional staves / noteheads / glyphs):
 *   Tables.STAVE_LINE_DISTANCE  → midGard whole-tone staff space
 *   Tables.STAVE_LINE_THICKNESS → midGard horizontal rule stroke
 *   Metrics.fontSize / Bravura   → noteheads, clefs, accidentals, time sigs, etc.
 *
 * Relative Version 1 layout is preserved (6×4-line groups, 3-space gaps, chromatic
 * semitone = half space); only the absolute unit is taken from traditional engraving.
 */

import { Tables } from '../engine/tables';

/** Center-to-center distance between adjacent midGard staff lines (= traditional line spacing). */
export const MIDGARD_SPACE = Tables.STAVE_LINE_DISTANCE;

/** One semitone = half a staff space (chromatic step). */
export const MIDGARD_SEMITONE = MIDGARD_SPACE / 2;

/** Horizontal staff-line stroke thickness (= traditional stave line thickness). */
export const MIDGARD_STROKE = Tables.STAVE_LINE_THICKNESS;

/** Native blank-measure width (template only; engraved measures size from content). */
export const MIDGARD_NATIVE_MEASURE_WIDTH = 400;

/**
 * Native blank-measure height (six groups + white gaps).
 * (PAIR_COUNT × PAIR_SPACES + (PAIR_COUNT − 1) × GAP_SPACES) × SPACE + STROKE
 */
export const MIDGARD_STAFF_HEIGHT =
  (3 * 9 + 2 * 3) * MIDGARD_SPACE + MIDGARD_STROKE;

/** Shaded side margin width (native units; not scaled with measure width). */
export const MIDGARD_MARGIN_WIDTH = 28;

export const MIDGARD_PINK = '#FEEFEE';
export const MIDGARD_BLUE = '#ECF3FD';
export const MIDGARD_LINE = '#888888';
export const MIDGARD_MARGIN_FILL = 'rgba(128, 128, 128, 0.10)';
export const MIDGARD_PAPER = '#FFFFFF';

/** MIDI number of middle C. */
export const MIDI_C4 = 60;
export const MIDI_G4 = 67;
export const MIDI_F3 = 53;

const LINES_PER_GROUP = 4;
const ZONE_SPACES = LINES_PER_GROUP - 1; // 3 — lines 1→4 span 3 spaces
const GAP_SPACES = 3; // white gap equals one four-line group height
const PAIR_SPACES = ZONE_SPACES + GAP_SPACES + ZONE_SPACES; // 9
const PAIR_COUNT = 3;

export const MIDGARD_GROUP_COUNT = PAIR_COUNT * 2; // 6

/** Top → bottom: pink, pink, blue, blue, pink, pink. */
export const MIDGARD_GROUP_COLORS = [
  MIDGARD_PINK,
  MIDGARD_PINK,
  MIDGARD_BLUE,
  MIDGARD_BLUE,
  MIDGARD_PINK,
  MIDGARD_PINK,
] as const;

/** Four-line group height in native units (lines 1–4 = 3 × SPACE). */
export const MIDGARD_GROUP_HEIGHT = ZONE_SPACES * MIDGARD_SPACE;

/** White gap between groups (= group height). */
export const MIDGARD_GROUP_GAP = GAP_SPACES * MIDGARD_SPACE;

/** Top line of a colored pair (pair 0 = uppermost). */
export function midgardPairTop(index: number): number {
  return MIDGARD_STROKE / 2 + index * (PAIR_SPACES + GAP_SPACES) * MIDGARD_SPACE;
}

/** Top line of one four-line group (group 0 = uppermost). */
export function midgardGroupTop(index: number): number {
  const pair = Math.floor(index / 2);
  const lower = index % 2 === 1;
  return midgardPairTop(pair) + (lower ? (ZONE_SPACES + GAP_SPACES) * MIDGARD_SPACE : 0);
}

/** Four line centers, top → bottom. */
export function midgardGroupLines(index: number): number[] {
  const top = midgardGroupTop(index);
  return [0, 1, 2, 3].map((line) => top + line * MIDGARD_SPACE);
}

/** Bottom edge of the lowest staff line (center Y). */
export function midgardStaffBottom(): number {
  const lines = midgardGroupLines(MIDGARD_GROUP_COUNT - 1);
  return lines[lines.length - 1] ?? midgardGroupTop(0);
}

/** Canonical group tops (computed from traditional spacing). */
export const MIDGARD_GROUP_TOPS = [0, 1, 2, 3, 4, 5].map((i) => midgardGroupTop(i));

/**
 * Vertical center of a MIDI pitch.
 * C4 sits at STROKE/2 + 17.5×SPACE. Each semitone is MIDGARD_SEMITONE.
 * Enharmonic spellings that share a MIDI number share this Y.
 */
export function midgardNoteY(midi: number): number {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
    throw new RangeError(`MIDI note ${midi} is outside 0–127.`);
  }
  const middleC = MIDGARD_STROKE / 2 + 17.5 * MIDGARD_SPACE;
  return middleC - (midi - MIDI_C4) * MIDGARD_SEMITONE;
}

/**
 * Short ledger Y centers for midGard gaps.
 * C → two ledgers; C♯/D♯ → one on the note; D → pair around the note.
 */
export function midgardLedgerYs(midi: number): number[] {
  const y = midgardNoteY(midi);
  const pitchClass = midi % 12;
  if (pitchClass === 0) return [y - MIDGARD_SEMITONE, y - 3 * MIDGARD_SEMITONE];
  if (pitchClass === 1 || pitchClass === 3) return [y];
  if (pitchClass === 2) return [y - MIDGARD_SEMITONE, y + MIDGARD_SEMITONE];
  return [];
}

/**
 * VF StaveNote “line” for a MIDI pitch when the midGard stave uses:
 *   spacingBetweenLinesPx = MIDGARD_SEMITONE
 *   spaceAboveStaffLn = 0
 *   stave.y = midgardNoteY(MIDI_C4)
 * so getYForNote(midgardStaveLine(midi)) === midgardNoteY(midi).
 */
export function midgardStaveLine(midi: number): number {
  return midi - 55;
}

/** stave.y that makes midgardStaveLine + getYForNote match midgardNoteY. */
export function midgardStaveOriginY(): number {
  return midgardNoteY(MIDI_C4);
}
