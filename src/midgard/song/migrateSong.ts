/**
 * In-place Song document migrations (does not recreate IndexedDB).
 * Preserves music and user-edited catalogue fields.
 */

import { cloneSong } from './serialize';
import { BALLADE_MEASURE_ROWS, BALLADE_SONG_ID } from './seed/balladeOp47';
import type { SerializableVoiceSpec, Song } from './types';
import { SONG_SCHEMA_VERSION } from './types';
import { maxOrdinaryMeasureInSong, validateMeasureRows } from './measureRows';

/**
 * Fix Ballade Measure 14 RH tuplet membership to match VF 5.11.0 makeVoice(flourish):
 * Tuplet(notes.slice(2), { numNotes: 7, notesOccupied: 5 }) — 8 timed events, ratio 7:5.
 * Also restores the first-note stem-down override.
 * Returns null when no patch is needed.
 */
function patchBalladeMeasure14Tuplet(song: Song): Song | null {
  if (song.header.id !== BALLADE_SONG_ID) return null;
  const treble = song.music.composition.staves.find((s) => s.id === 'treble');
  if (!treble || treble.measures.length < 14) return null;
  const measure = treble.measures[13]; // ordinary measure 14
  const voice = measure?.voices[0] as SerializableVoiceSpec | undefined;
  if (!voice) return null;

  const tuplet = voice.tuplets?.[0];
  const beam = voice.beams?.[0];
  const needsTuplet = !tuplet || tuplet.count !== 8 || tuplet.start !== 2;
  const needsBeam = !beam || beam.count !== 8 || beam.start !== 2;
  const needsStem =
    !voice.stemOverrides?.some((o) => o.index === 0 && o.direction === 'down');

  if (!needsTuplet && !needsBeam && !needsStem) return null;

  const next = cloneSong(song);
  const nextTreble = next.music.composition.staves.find((s) => s.id === 'treble')!;
  const nextMeasure = { ...nextTreble.measures[13]! };
  const nextVoices = nextMeasure.voices.map((v, i) => {
    if (i !== 0) return v;
    return {
      ...v,
      autoBeam: false,
      tuplets: [{ start: 2, count: 8, options: { numNotes: 7, notesOccupied: 5 } }],
      beams: [{ start: 2, count: 8 }],
      stemOverrides: [{ index: 0, direction: 'down' as const }],
    };
  });
  nextMeasure.voices = nextVoices;
  const measures = nextTreble.measures.slice();
  measures[13] = nextMeasure;
  const staves = next.music.composition.staves.map((s) =>
    s.id === 'treble' ? { ...s, measures } : s
  );
  next.music = {
    ...next.music,
    composition: { ...next.music.composition, staves },
  };
  return next;
}

/**
 * Ensure Ballade (and future Songs) carry a valid header.measureRows.
 * Also patches verified Ballade Measure 14 tuplet conversion errors in place.
 * - Never overwrites unrelated music or user catalogue edits.
 * Returns the same song reference when no change is needed.
 */
export function migrateSongDocument(song: Song): Song {
  let working = song;

  const maxOrdinary = maxOrdinaryMeasureInSong(working);
  const rowsOk =
    Array.isArray(working.header.measureRows) &&
    validateMeasureRows(working.header.measureRows, maxOrdinary).length === 0;
  const schemaOk = working.header.schemaVersion >= SONG_SCHEMA_VERSION;

  if (!rowsOk || !schemaOk) {
    const next = cloneSong(working);

    if (!rowsOk) {
      if (next.header.id === BALLADE_SONG_ID) {
        next.header.measureRows = BALLADE_MEASURE_ROWS.map((row) => [...row]);
      } else if (!Array.isArray(next.header.measureRows) || next.header.measureRows.length === 0) {
        const row: number[] = [];
        for (let n = 0; n <= maxOrdinary; n++) row.push(n);
        next.header.measureRows = [row];
      }
    }

    if (next.header.schemaVersion < SONG_SCHEMA_VERSION) {
      next.header.schemaVersion = SONG_SCHEMA_VERSION;
    }
    working = next;
  }

  const tupletPatch = patchBalladeMeasure14Tuplet(working);
  return tupletPatch ?? working;
}

/** True when migrateSongDocument would change the stored document. */
export function songNeedsMigration(song: Song): boolean {
  return migrateSongDocument(song) !== song;
}
