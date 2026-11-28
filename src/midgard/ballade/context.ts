/**
 * Musical context vs graphical display for independently rendered measures.
 * midGard: knowing signatures ≠ drawing them.
 */

export type ClefName = 'treble' | 'bass' | 'alto' | 'tenor' | string;

export interface StaffClefContext {
  clef: ClefName;
}

export interface MeasureContext {
  /** Active clef for the upper (treble) staff. */
  trebleClef: ClefName;
  /** Active clef for the lower (bass) staff. */
  bassClef: ClefName;
  /** Tonal key name understood by VexFlow KeySignature / applyAccidentals (e.g. 'Ab'). */
  key: string;
  /** Time signature string (e.g. '6/8'). */
  timeSignature: string;
}

/** What an independent measure SVG should draw from its context. */
export interface MeasureDisplayOptions {
  showClefs: boolean;
  showKeySignature: boolean;
  showTimeSignature: boolean;
  showBrace: boolean;
  /** Closing (right) barline. */
  showRightBarline: boolean;
  /** Opening (left) barline — usually false when abutting Measure 0. */
  showLeftBarline: boolean;
}

export const BALLADE_OPENING_CONTEXT: MeasureContext = {
  trebleClef: 'treble',
  bassClef: 'bass',
  key: 'Ab',
  timeSignature: '6/8',
};

/** Measure 0 Type A: show all introductory graphics; no notes. */
export const MEASURE_0_DISPLAY: MeasureDisplayOptions = {
  showClefs: true,
  showKeySignature: true,
  showTimeSignature: true,
  showBrace: true,
  showRightBarline: false,
  // Match VF System.addStave default (leftBar: false) used by ballade.js.
  showLeftBarline: false,
};

/** Ordinary measure 1: music only; context known but signatures not redrawn. */
export const MEASURE_1_DISPLAY: MeasureDisplayOptions = {
  showClefs: false,
  showKeySignature: false,
  showTimeSignature: false,
  showBrace: false,
  showRightBarline: true,
  showLeftBarline: false,
};
