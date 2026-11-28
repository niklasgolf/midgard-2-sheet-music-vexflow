/**
 * Ballade layout hints retained for Phase B verify helpers.
 * Full 24-bar musical data now lives in Song seed (song/seed/balladeBars.ts).
 */

import { BALLADE_BARS } from '../song/seed/balladeBars';
import { balladeFirstMeasureSpan, balladeSpaceBetweenStaves, BALLADE_LAYOUT_HINTS } from '../song/seed/balladeOp47';

/** First measure only — kept for verifyMusical bars[0] check (IDs stripped comparison elsewhere). */
export const bars: Array<[string | string[], string | string[]]> = BALLADE_BARS.slice(0, 6) as Array<
  [string | string[], string | string[]]
>;

export const balladeLayout = {
  scale: BALLADE_LAYOUT_HINTS.scale,
  row1Top: BALLADE_LAYOUT_HINTS.row1Top,
  row1Bass: BALLADE_LAYOUT_HINTS.row1Bass,
  row1Edges: BALLADE_LAYOUT_HINTS.row1Edges,
};

export function system1SpaceBetweenStaves(): number {
  return balladeSpaceBetweenStaves();
}

export { balladeFirstMeasureSpan };
