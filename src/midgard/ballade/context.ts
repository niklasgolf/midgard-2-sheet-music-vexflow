/**
 * Re-exports + Ballade opening context constants (Phase B compatibility).
 */

export {
  MEASURE_0_DISPLAY,
  ORDINARY_MEASURE_DISPLAY as MEASURE_1_DISPLAY,
  type ClefName,
  type MeasureContext,
  type MeasureDisplayOptions,
} from '../engraving/context';

import type { MeasureContext } from '../engraving/context';

export const BALLADE_OPENING_CONTEXT: MeasureContext = {
  trebleClef: 'treble',
  bassClef: 'bass',
  key: 'Ab',
  timeSignature: '6/8',
};
