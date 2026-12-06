/**
 * Which fingering layer drives midGard / traditional digit & color presentation.
 * Presentation only — never writes Song fingering values.
 */

import type { FingeringSourceMode } from '../song/fingering';

export type { FingeringSourceMode };

/** Default “My choices” so the Étude colored sample (userFinger seed) shows on first load. */
const DEFAULT_SOURCE: FingeringSourceMode = 'user';

let currentSource: FingeringSourceMode = DEFAULT_SOURCE;

export function getFingeringSourceMode(): FingeringSourceMode {
  return currentSource;
}

export function setFingeringSourceMode(mode: FingeringSourceMode): void {
  currentSource = mode === 'original' ? 'original' : 'user';
}
