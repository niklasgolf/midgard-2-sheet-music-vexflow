/**
 * Pitch helpers for midGard Special Staff engraving.
 * Sounding MIDI comes from EasyScore/VF key strings (accidentals already in the spelling).
 */

import { Tables } from '../engine/tables';
import { midgardNoteY, midgardStaveLine } from './geometry';

/** Resolve sounding MIDI from a VF key string such as `Eb/4` or `C#/5`. */
export function midiFromKey(key: string, clef = 'treble'): number {
  const props = Tables.keyProperties(normalizeKey(key), clef);
  if (props.intValue === undefined) {
    throw new Error(`Cannot resolve MIDI for key "${key}"`);
  }
  return props.intValue;
}

function normalizeKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.includes('/')) return trimmed;
  // EasyScore sometimes yields "Eb4" without a slash after parsing into keys[] as "eb/4".
  const m = /^([A-Ga-g][b#n]*)(\d+)$/.exec(trimmed);
  if (m) return `${m[1]}/${m[2]}`;
  return trimmed;
}

/** Enharmonic equality is MIDI equality. */
export function pitchesEnharmonicEqual(a: string, b: string, clef = 'treble'): boolean {
  return midiFromKey(a, clef) === midiFromKey(b, clef);
}

export function midgardYFromKey(key: string, clef = 'treble'): number {
  return midgardNoteY(midiFromKey(key, clef));
}

export function midgardLineFromKey(key: string, clef = 'treble'): number {
  return midgardStaveLine(midiFromKey(key, clef));
}
