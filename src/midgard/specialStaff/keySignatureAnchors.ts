/**
 * midGard key-signature accidental anchors on the chromatic staff.
 *
 * Traditional treble staff lines (VF KeySignature) map to diatonic naturals,
 * then the accidental type shifts MIDI. Ab anchors match the F3-approved set
 * Bb4 / Eb5 / Ab4 / Db5 (70, 75, 68, 73).
 */

import { Tables } from '../engine/tables';

/** Naturals from E4 upward in half-line steps (treble line 4 = E4). */
const TREBLE_NATURAL_FROM_E4 = [
  64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88,
] as const;

export interface KeySignatureAnchor {
  readonly type: string;
  readonly midi: number;
}

/** Map a VF treble key-signature staff line + accidental type → sounding MIDI. */
export function midiForTrebleKeyAccidental(line: number, type: string): number {
  const steps = Math.round((4 - line) * 2);
  const natural = TREBLE_NATURAL_FROM_E4[steps];
  if (natural === undefined) {
    throw new Error(`Key accidental line ${line} out of midGard treble range`);
  }
  if (type.startsWith('b')) return natural - type.length;
  if (type.startsWith('#')) return natural + type.length;
  return natural;
}

/** Ordered key-signature anchors for a Song key (empty for C / no accidentals). */
export function keySignatureAnchors(key: string): KeySignatureAnchor[] {
  if (!Tables.hasKeySignature(key)) return [];
  return Tables.keySignature(key).map((acc) => ({
    type: acc.type,
    midi: midiForTrebleKeyAccidental(acc.line, acc.type),
  }));
}

/** MIDI-only list for layout / minimize (same order as drawn). */
export function keySignatureMidis(key: string): number[] {
  return keySignatureAnchors(key).map((a) => a.midi);
}
