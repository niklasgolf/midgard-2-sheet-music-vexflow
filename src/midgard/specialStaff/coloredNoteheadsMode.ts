/**
 * midGard notehead appearance mode (presentation only — not Song data).
 * ON  = quiet black engraving + fingering-colored opaque head centers (default).
 * OFF = classic G4 hand-ink engraving (green LH / purple RH, hollow half/whole).
 */

export type ColoredNoteheadsMode = 'on' | 'off';

/** Default ON so the current fingering-color design remains visible on startup. */
const DEFAULT_MODE: ColoredNoteheadsMode = 'on';

let currentMode: ColoredNoteheadsMode = DEFAULT_MODE;

export function getColoredNoteheadsMode(): ColoredNoteheadsMode {
  return currentMode;
}

export function setColoredNoteheadsMode(mode: ColoredNoteheadsMode): void {
  currentMode = mode === 'off' ? 'off' : 'on';
}

export function isColoredNoteheadsOn(): boolean {
  return currentMode === 'on';
}
