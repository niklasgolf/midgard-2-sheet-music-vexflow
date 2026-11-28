/**
 * Musical context vs graphical display for independently rendered measures.
 * midGard: knowing signatures ≠ drawing them.
 */

export type ClefName = 'treble' | 'bass' | 'alto' | 'tenor' | string;

export interface MeasureContext {
  trebleClef: ClefName;
  bassClef: ClefName;
  key: string;
  timeSignature: string;
}

export interface MeasureDisplayOptions {
  showClefs: boolean;
  showKeySignature: boolean;
  showTimeSignature: boolean;
  showBrace: boolean;
  showRightBarline: boolean;
  showLeftBarline: boolean;
}

/** Measure 0 Type A: introductory signatures; no notes. */
export const MEASURE_0_DISPLAY: MeasureDisplayOptions = {
  showClefs: true,
  showKeySignature: true,
  showTimeSignature: true,
  showBrace: true,
  showRightBarline: false,
  showLeftBarline: false,
};

/** Ordinary measure after Measure 0: music only. */
export const ORDINARY_MEASURE_DISPLAY: MeasureDisplayOptions = {
  showClefs: false,
  showKeySignature: false,
  showTimeSignature: false,
  showBrace: false,
  showRightBarline: true,
  showLeftBarline: false,
};
