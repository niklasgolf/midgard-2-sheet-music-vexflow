/**
 * midGard Special Staff presentation colors (not Song data).
 *
 * All midGard fingering display modes — stems / beams / flags use hand ink:
 *   left  Fresh fern #318348; right Medium-light gray #858585.
 * Numbers keeps black noteheads + visible digits; only stem/beam/flag ink is hand-colored.
 *
 * Colored modes (New colors / Classic colors) — quiet engraving:
 * black rests/clefs/ledgers/rims; hand-colored stems/beams/flags; color only in
 * opaque notehead centers (fingering). Palette is chosen at render time only.
 *
 * New colors (default) — redesigned palette:
 *   1 violet; 2 light blue; 3 green; 4 orange; 5 crimson; 0 pure white.
 *
 * Classic colors — Brightest 2–5 + silver-gray thumb (both hands):
 *   1 silver gray; 2 pure white; 3 bright blue; 4 bright saffron; 5 scarlet; 0 white.
 *   0 and 2 look the same on screen; Song values stay distinct.
 */

import { getFingeringDisplayMode, isColoredFingeringDisplay } from './fingeringDisplayMode';

export type SpecialStaffHand = 'left' | 'right';

/** Classic G4 left-hand ink (green) — reserved for the unused green/purple path. */
export const CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR = '#185C37';
/** Classic G4 right-hand ink (purple) — reserved for the unused green/purple path. */
export const CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR = '#502568';

/**
 * Legacy colored-mode hand-stem hues (pre–quiet redesign).
 * Retained as named constants for docs / verification; ON mode uses black ink.
 */
export const SPECIAL_STAFF_LEFT_HAND_COLOR = '#2F6FED';
export const SPECIAL_STAFF_RIGHT_HAND_COLOR = '#2E9B4F';

/** Black musical foreground for rests, clefs, ledgers, rims, Numbers noteheads. */
export const MIDGARD_MUSICAL_INK = '#000000';

/** Left-hand stem / beam / flag ink (Fresh fern). */
export const MIDGARD_STEM_BEAM_INK_LEFT = '#318348';
/** Right-hand stem / beam / flag ink (Medium-light gray). */
export const MIDGARD_STEM_BEAM_INK_RIGHT = '#858585';

/**
 * @deprecated Prefer MIDGARD_STEM_BEAM_INK_LEFT / _RIGHT.
 * Kept as the right-hand gray for older call sites.
 */
export const MIDGARD_STEM_BEAM_INK = MIDGARD_STEM_BEAM_INK_RIGHT;

export const SPECIAL_STAFF_INTRO_COLOR = '#000000';

/** Stem / beam / flag ink for a midGard hand (all fingering display modes). */
export function midgardStemBeamInk(hand: SpecialStaffHand): string {
  return hand === 'left' ? MIDGARD_STEM_BEAM_INK_LEFT : MIDGARD_STEM_BEAM_INK_RIGHT;
}

/** New colors — fingering → opaque notehead-center fill (same palette both hands). */
export const MIDGARD_FINGER_FILL: Readonly<Record<'1' | '2' | '3' | '4' | '5', string>> = {
  '1': '#8A2BE2', // thumb — violet (old photo dark gray → redesigned)
  '2': '#B6DDFE', // index — light blue (old photo white → redesigned)
  '3': '#36C236', // middle — green (old photo blue → redesigned)
  '4': '#FFA51F', // ring — orange (old photo yellow → redesigned)
  '5': '#DC143C', // little — crimson (old photo red → redesigned)
};

/**
 * Classic colors — old printed-score finger fills (same both hands).
 * Sampled from reference/old-sheet-music-11.jpg; finger 2 forced to pure white.
 */
export const CLASSIC_MIDGARD_FINGER_FILL: Readonly<Record<'1' | '2' | '3' | '4' | '5', string>> = {
  '1': '#757B83', // thumb — silver gray
  '2': '#FFFFFF', // index — pure white
  '3': '#009FE3', // middle — brightest blue
  '4': '#FFB800', // ring — brightest saffron
  '5': '#EF3B36', // little — brightest scarlet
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
 * Stem–beam–flag ink by hand with half-note thickness cue (all display modes).
 * Ordinary width matches VexFlow Stem.WIDTH (1.5).
 */
export const MIDGARD_STEM_COLORS: Readonly<Record<SpecialStaffHand, MidgardStemStyle>> = {
  left: {
    ordinary: MIDGARD_STEM_BEAM_INK_LEFT,
    half: MIDGARD_STEM_BEAM_INK_LEFT,
    ordinaryWidth: 1.5,
    halfWidth: 3.35,
  },
  right: {
    ordinary: MIDGARD_STEM_BEAM_INK_RIGHT,
    half: MIDGARD_STEM_BEAM_INK_RIGHT,
    ordinaryWidth: 1.5,
    halfWidth: 3.35,
  },
};

/** Active hand/musical ink for rests / uniform classic coloring. */
export function specialStaffHandColor(hand: SpecialStaffHand): string {
  if (isColoredFingeringDisplay()) {
    return MIDGARD_MUSICAL_INK;
  }
  return hand === 'left'
    ? CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR
    : CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR;
}

/** Active finger-fill palette for the current display mode (render-time only). */
export function activeFingerFillPalette(): Readonly<Record<'1' | '2' | '3' | '4' | '5', string>> {
  return getFingeringDisplayMode() === 'classic-colors'
    ? CLASSIC_MIDGARD_FINGER_FILL
    : MIDGARD_FINGER_FILL;
}

/** Map a Song fingering digit or an undecided head to the active palette. */
export function midgardFingerFill(finger: string | null | undefined): string {
  return fingerFillForPalette(finger, getFingeringDisplayMode() === 'classic-colors' ? 'classic-colors' : 'new-colors');
}

export function fingerFillForPalette(
  finger: string | null | undefined,
  palette: 'classic-colors' | 'new-colors'
): string {
  const key = String(finger ?? '').trim();
  const classic = palette === 'classic-colors';
  if (key === '1' || key === '2' || key === '3' || key === '4' || key === '5') {
    return (classic ? CLASSIC_MIDGARD_FINGER_FILL : MIDGARD_FINGER_FILL)[key];
  }
  return classic ? '#DCF59F' : MIDGARD_UNDECIDED_FINGER_FILL;
}

/** True when a fill is musical/rest ink (classic hand colors, black, or legacy stem hues). */
export function isMidgardHandInkFill(fill: string | null | undefined): boolean {
  if (!fill) return false;
  const f = fill.trim().toLowerCase();
  if (f === MIDGARD_MUSICAL_INK.toLowerCase() || f === '#000' || f === 'black') return true;
  if (
    f === MIDGARD_STEM_BEAM_INK_LEFT.toLowerCase() ||
    f === MIDGARD_STEM_BEAM_INK_RIGHT.toLowerCase() ||
    f === '#595959' // pre–hand-stem gray
  ) {
    return true;
  }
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
