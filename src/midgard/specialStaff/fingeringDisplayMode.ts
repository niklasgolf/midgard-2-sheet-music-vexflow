/**
 * midGard fingering display (presentation only — never writes Song fingering).
 *
 * numbers         — digits visible; uncolored (black) heads
 * new-colors      — new fingering palette; digits hidden; 0 = pure white
 * classic-colors  — old printed-score finger palette on the same colored heads;
 *                   digits hidden; 0 and 2 both render white (Song values stay distinct)
 */

export type FingeringDisplayMode = 'numbers' | 'new-colors' | 'classic-colors';

/** Default keeps the current Étude New-colors sample visible. */
const DEFAULT_MODE: FingeringDisplayMode = 'new-colors';

let currentMode: FingeringDisplayMode = DEFAULT_MODE;

export function getFingeringDisplayMode(): FingeringDisplayMode {
  return currentMode;
}

export function setFingeringDisplayMode(mode: FingeringDisplayMode): void {
  if (mode === 'numbers' || mode === 'new-colors' || mode === 'classic-colors') {
    currentMode = mode;
  } else {
    currentMode = DEFAULT_MODE;
  }
}

export function isNewColorsDisplay(): boolean {
  return currentMode === 'new-colors';
}

export function isNumbersDisplay(): boolean {
  return currentMode === 'numbers';
}

export function isClassicColorsDisplay(): boolean {
  return currentMode === 'classic-colors';
}

/** True for either fingering-colored head mode (not Numbers). */
export function isColoredFingeringDisplay(): boolean {
  return currentMode === 'new-colors' || currentMode === 'classic-colors';
}
