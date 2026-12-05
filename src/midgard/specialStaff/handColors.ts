/**
 * midGard Special Staff presentation colors (not Song data).
 *
 * Classic mode (Colored noteheads OFF) — G4 checkpoint:
 *   left green #185C37, right purple #502568; uniform note/stem ink.
 *
 * Colored mode (ON) — quiet VexFlow-like engraving: black rests/clefs/ledgers;
 * dark-gray stems/beams/flags; color only in opaque notehead centers (fingering).
 *   Fingering palette aligned to reference/old-sheet-music-11.jpg (old→new):
 *     old dark gray → 1 violet; old white → 2 light blue;
 *     old blue → 3 green; old yellow → 4 orange; old red → 5 crimson.
 *   New white (#FFFFFF) means undecided (pen at the piano) — not old finger 2.
 */

import { isColoredNoteheadsOn } from './coloredNoteheadsMode';

export type SpecialStaffHand = 'left' | 'right';

/** Classic G4 left-hand ink (green). */
export const CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR = '#185C37';
/** Classic G4 right-hand ink (purple). */
export const CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR = '#502568';

/**
 * Legacy colored-mode hand-stem hues (pre–quiet redesign).
 * Retained as named constants for docs / verification; ON mode uses black ink.
 */
export const SPECIAL_STAFF_LEFT_HAND_COLOR = '#2F6FED';
export const SPECIAL_STAFF_RIGHT_HAND_COLOR = '#2E9B4F';

/** Black musical foreground for Colored noteheads ON (rests, clefs, ledgers, rims). */
export const MIDGARD_MUSICAL_INK = '#000000';

/**
 * Stem / beam / flag ink for Colored noteheads ON (not rests/clefs).
 * Chosen at A4 reading size for contrast on pastel staff bands without rivalling heads.
 */
export const MIDGARD_STEM_BEAM_INK = '#595959';

export const SPECIAL_STAFF_INTRO_COLOR = '#000000';

/** Fingering → opaque notehead-center fill (same palette both hands; colored mode). */
export const MIDGARD_FINGER_FILL: Readonly<Record<'1' | '2' | '3' | '4' | '5', string>> = {
  '1': '#8A2BE2', // thumb — violet (old photo dark gray)
  '2': '#B6DDFE', // index — light blue (old photo white)
  '3': '#36C236', // middle — green (old photo blue)
  '4': '#FFA51F', // ring — orange (old photo yellow)
  '5': '#DC143C', // little — crimson (old photo red)
};

/** Undecided / absent fingering — opaque white for pen at the piano. */
export const MIDGARD_UNDECIDED_FINGER_FILL = '#FFFFFF';

/** Pure-black notehead rim (colored mode). */
export const MIDGARD_NOTEHEAD_OUTLINE = '#000000';
/**
 * Outer silhouette stroke (user units on the glyph text).
 * paint-order stroke→fill: outer half of this stroke defines the footprint edge.
 * Do not raise this — it would expand the outer silhouette.
 */
export const MIDGARD_NOTEHEAD_OUTLINE_WIDTH = 5.0;

/**
 * Extra pure-black rim drawn only inside the glyph contour (clipped stroke).
 * Visible inward thickness ≈ this value; outer edge stays at OUTLINE_WIDTH/2 outside the path.
 * Kept modest so finger/white centers (e.g. M0 finger-2 #B6DDFE) still read at A4.
 */
export const MIDGARD_NOTEHEAD_INSET_RIM = 1.25;

/** Alternate rim trial weight (kept for comparison notes in reports). */
export const MIDGARD_NOTEHEAD_OUTLINE_WIDTH_TRIAL_A = 3.5;

export interface MidgardStemStyle {
  /** Quarter notes and shorter (ordinary thickness). */
  ordinary: string;
  /** Half notes — same ink; thickness carries the half-note cue. */
  half: string;
  ordinaryWidth: number;
  /** Visibly thicker than ordinary; thickness carries the half-note cue at print size. */
  halfWidth: number;
}

/**
 * Colored-mode stem–beam–flag ink (dark gray) with half-note thickness cue.
 * Ordinary width matches VexFlow Stem.WIDTH (1.5).
 */
export const MIDGARD_STEM_COLORS: Readonly<Record<SpecialStaffHand, MidgardStemStyle>> = {
  left: {
    ordinary: MIDGARD_STEM_BEAM_INK,
    half: MIDGARD_STEM_BEAM_INK,
    ordinaryWidth: 1.5,
    halfWidth: 3.35,
  },
  right: {
    ordinary: MIDGARD_STEM_BEAM_INK,
    half: MIDGARD_STEM_BEAM_INK,
    ordinaryWidth: 1.5,
    halfWidth: 3.35,
  },
};

/** Active hand/musical ink for rests / uniform classic coloring. */
export function specialStaffHandColor(hand: SpecialStaffHand): string {
  if (isColoredNoteheadsOn()) {
    return MIDGARD_MUSICAL_INK;
  }
  return hand === 'left'
    ? CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR
    : CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR;
}

/** Map a Song fingering digit to a fill; anything else → white (no guessing). */
export function midgardFingerFill(finger: string | null | undefined): string {
  const key = String(finger ?? '').trim();
  if (key === '1' || key === '2' || key === '3' || key === '4' || key === '5') {
    return MIDGARD_FINGER_FILL[key];
  }
  return MIDGARD_UNDECIDED_FINGER_FILL;
}

/** True when a fill is musical/rest ink (classic hand colors, black, or legacy stem hues). */
export function isMidgardHandInkFill(fill: string | null | undefined): boolean {
  if (!fill) return false;
  const f = fill.trim().toLowerCase();
  if (f === MIDGARD_MUSICAL_INK.toLowerCase() || f === '#000' || f === 'black') return true;
  if (f === MIDGARD_STEM_BEAM_INK.toLowerCase()) return true;
  if (
    f === CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR.toLowerCase() ||
    f === CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR.toLowerCase()
  ) {
    return true;
  }
  // Legacy blue/green stem hues (pre–quiet redesign) still count as rest/stem ink.
  if (f === SPECIAL_STAFF_LEFT_HAND_COLOR.toLowerCase() || f === SPECIAL_STAFF_RIGHT_HAND_COLOR.toLowerCase()) {
    return true;
  }
  if (f === '#7aa6ff' || f === '#6bcf7a') return true;
  return false;
}
