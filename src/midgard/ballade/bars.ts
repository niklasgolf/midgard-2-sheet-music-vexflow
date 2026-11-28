/**
 * Frédéric Chopin — Ballade No. 3 in A-flat major, Op. 47
 * Musical measure data adapted from VexFlow 5.11.0 tests/scores/ballade.js.
 *
 * Index 0 = measure 1. Measure 0 (signatures) is architectural and is not in this array.
 */

export const bars: Array<[string | string[], string | string[]]> = [
  // First system.
  ['Eb4/q, F4/8, (Eb4 G4)/8, (Eb4 Ab4)/8, (Eb4 Bb4)/8', 'D3/q/r, D4/8, Db4/8, C4/8, G3/8'],
  ['(Eb4 C5)/q, (F4 Ab4 F5)/8, (Eb4 Ab4 Eb5)/q.', 'Ab3/q, (Eb3 B3 D4)/8, (Eb3 C4)/q.'],
  [['Eb5/h.', '(Eb4 G4)/q., (Eb4 G4 Db5)/q.'], 'Db4/8, C4/8, Bb3/8, Bb3/8, A3/8, Bb3/8'],
  ['(Eb4 Ab4 C5 Eb5)/h.', 'C4/8, Ab3/8., Eb3/16, Eb3/q.'],
  [['Eb4/h.', 'G3/q, Ab3/8, Bb3/8, C4/8, G3/8', 'Db4/q., B4/q/r.[quiet="yes"]'], 'Eb2/q, F2/8, G2/8, Ab2/8, Bb2/8'],
  ['(Ab3 Eb4)/q, (Ab3 B3 D4)/8, (Ab3 C4 Eb4)/q.', 'C3/q, F3/8, Eb3/q.'],
];

/** Ballade page layout constants from upstream ballade.js (system 1). */
export const balladeLayout = {
  scale: 1.5,
  /** Unscaled page Y of treble staff (system 1). */
  row1Top: 164,
  /** Unscaled page Y of bass staff (system 1). */
  row1Bass: 242,
  /** Unscaled system-1 barline x positions. */
  row1Edges: [102, 288, 380, 506, 600, 721, 828] as const,
};

/** Stave spacing in VF "stave spaces" for system 1. */
export function system1SpaceBetweenStaves(): number {
  const { scale, row1Top, row1Bass } = balladeLayout;
  return ((row1Bass - row1Top) * scale) / 10;
}
