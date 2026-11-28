/**
 * Read MeasureContext and measure slices from a SerializableCompositionSpec.
 */

import type {
  SerializableCompositionSpec,
  SerializableMeasureSpec,
  SerializableStaveSpec,
  Song,
} from '../song/types';
import type { MeasureContext } from './context';

export function pianoStaves(composition: SerializableCompositionSpec): {
  treble: SerializableStaveSpec;
  bass: SerializableStaveSpec;
} {
  const treble = composition.staves.find((s) => s.id === 'treble') ?? composition.staves[0];
  const bass = composition.staves.find((s) => s.id === 'bass') ?? composition.staves[1];
  if (!treble || !bass) throw new Error('Piano composition requires two staves');
  return { treble, bass };
}

/** Opening signatures from stave state (before any measure music). */
export function openingContextFromSong(song: Song): MeasureContext {
  const { treble, bass } = pianoStaves(song.music.composition);
  return {
    trebleClef: treble.clef ?? 'treble',
    bassClef: bass.clef ?? 'bass',
    key: treble.key ?? bass.key ?? 'C',
    timeSignature: treble.time ?? bass.time ?? '4/4',
  };
}

/**
 * Map ordinary measure number (1-based display) → composition measure index.
 * Type A signatures-only: ordinary 1 → composition[0].
 * Type B anacrusis: ordinary 1 → composition[1] (composition[0] lives in Measure 0).
 */
export function compositionIndexForOrdinaryMeasure(song: Song, ordinaryMeasureNumber: number): number {
  const m0 = song.music.measure0;
  if (m0.kind === 'signatures-only') {
    return ordinaryMeasureNumber - 1;
  }
  const pickupIndex = m0.compositionMeasureIndex ?? 0;
  // Ordinary measure 1 is the first full bar after pickup.
  return pickupIndex + ordinaryMeasureNumber;
}

export function measurePairAt(
  composition: SerializableCompositionSpec,
  index: number
): { treble: SerializableMeasureSpec; bass: SerializableMeasureSpec } {
  const { treble, bass } = pianoStaves(composition);
  if (index < 0 || index >= treble.measures.length || index >= bass.measures.length) {
    throw new Error(`Composition measure index ${index} out of range`);
  }
  return { treble: treble.measures[index], bass: bass.measures[index] };
}

export function spaceBetweenStaves(song: Song, fallback = 12): number {
  const sys = song.music.composition.system;
  const v = sys && typeof sys.spaceBetweenStaves === 'number' ? sys.spaceBetweenStaves : fallback;
  return v;
}

export function firstMeasureWidthHint(song: Song): number | undefined {
  const sheet = song.music.composition.sheet as
    | { midgardLayoutHints?: { firstMeasureSpan?: number } }
    | undefined;
  return sheet?.midgardLayoutHints?.firstMeasureSpan;
}
