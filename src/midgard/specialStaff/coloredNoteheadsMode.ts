/**
 * Compatibility shim — “Colored noteheads ON” ≡ either fingering-colored display
 * (New colors or Classic colors). Prefer fingeringDisplayMode for new code.
 */

import {
  getFingeringDisplayMode,
  isColoredFingeringDisplay,
  setFingeringDisplayMode,
  type FingeringDisplayMode,
} from './fingeringDisplayMode';

/** @deprecated Use FingeringDisplayMode — 'on' ≡ colored display; 'off' ≡ numbers. */
export type ColoredNoteheadsMode = 'on' | 'off';

export function getColoredNoteheadsMode(): ColoredNoteheadsMode {
  return isColoredFingeringDisplay() ? 'on' : 'off';
}

export function setColoredNoteheadsMode(mode: ColoredNoteheadsMode): void {
  // Legacy toggle only knew on/off; map on → new-colors (the default colored palette).
  setFingeringDisplayMode(mode === 'on' ? 'new-colors' : 'numbers');
}

export function isColoredNoteheadsOn(): boolean {
  return isColoredFingeringDisplay();
}

export type { FingeringDisplayMode };
