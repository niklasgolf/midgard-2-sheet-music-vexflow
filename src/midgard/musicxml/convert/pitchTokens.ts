/**
 * Pitch / key / clef tokens for MusicXML IR → EasyScore Song conversion.
 */

import type { MusicXmlClefIR, MusicXmlPitchIR } from '../types';

const FIFTHS_TO_MAJOR: Record<number, string> = {
  [-7]: 'Cb',
  [-6]: 'Gb',
  [-5]: 'Db',
  [-4]: 'Ab',
  [-3]: 'Eb',
  [-2]: 'Bb',
  [-1]: 'F',
  0: 'C',
  1: 'G',
  2: 'D',
  3: 'A',
  4: 'E',
  5: 'B',
  6: 'F#',
  7: 'C#',
};

/** MusicXML fifths → EasyScore major key name. */
export function keyFromFifths(fifths: number | undefined | null): string {
  if (fifths === undefined || fifths === null) return 'C';
  return FIFTHS_TO_MAJOR[fifths] ?? 'C';
}

/** MusicXML alter → EasyScore accidental letters. */
export function accidentalFromAlter(alter: number): string {
  if (alter === 0) return '';
  if (alter === 1) return '#';
  if (alter === 2) return '##';
  if (alter === -1) return 'b';
  if (alter === -2) return 'bb';
  // Non-standard alters (quarter-tones, etc.) are not representable in EasyScore keys.
  throw new Error(`Unsupported pitch alter ${alter}`);
}

/** EasyScore key token, e.g. D#4, Bb3. */
export function easyScorePitch(pitch: MusicXmlPitchIR): string {
  return `${pitch.step}${accidentalFromAlter(pitch.alter)}${pitch.octave}`;
}

/** Compact pitch label for diagnostics (same spelling as EasyScore). */
export function pitchLabel(pitch: MusicXmlPitchIR | null | undefined): string | undefined {
  return pitch ? easyScorePitch(pitch) : undefined;
}

/** Map MusicXML clef to VF EasyScore clef name. */
export function clefFromMusicXml(clef: MusicXmlClefIR | undefined, fallback: string): string {
  if (!clef) return fallback;
  const sign = clef.sign.toUpperCase();
  if (sign === 'G' && clef.line === 2) return 'treble';
  if (sign === 'F' && clef.line === 4) return 'bass';
  if (sign === 'C' && clef.line === 3) return 'alto';
  if (sign === 'C' && clef.line === 4) return 'tenor';
  if (sign === 'G') return 'treble';
  if (sign === 'F') return 'bass';
  return fallback;
}
