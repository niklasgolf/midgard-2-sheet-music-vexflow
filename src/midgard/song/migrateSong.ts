/**
 * In-place Song document migrations (does not recreate IndexedDB).
 * Preserves music and user-edited catalogue fields.
 */

import { migrateLegacyFingeringAttachments } from './fingering';
import { cloneSong } from './serialize';
import { BALLADE_MEASURE_ROWS, BALLADE_SONG_ID } from './seed/balladeOp47';
import type { SerializableVoiceSpec, Song } from './types';
import { SONG_SCHEMA_VERSION } from './types';
import { maxOrdinaryMeasureInSong, validateMeasureRows } from './measureRows';

/**
 * Fix Ballade Measure 22 RH grace chord to match VF 5.11.0 decorate():
 * GraceNoteGroup({ notes: [GraceNote({ keys: ['eb/5','ab/5','eb/6'], … })] })
 * — one grace chord, not three monophonic grace notes.
 * Returns null when no patch is needed.
 */
function patchBalladeMeasure22GraceChord(song: Song): Song | null {
  if (song.header.id !== BALLADE_SONG_ID) return null;
  const treble = song.music.composition.staves.find((s) => s.id === 'treble');
  if (!treble || treble.measures.length < 22) return null;
  const measure = treble.measures[21]; // ordinary measure 22
  const voice = measure?.voices[0] as SerializableVoiceSpec | undefined;
  if (!voice || !Array.isArray(voice.notes)) return null;

  const hostId = 'r22-0-5';
  const expectedKeys = ['eb/5', 'ab/5', 'eb/6'];
  let hostIndex = -1;
  for (let i = 0; i < voice.notes.length; i++) {
    const item = voice.notes[i];
    if (
      typeof item === 'object' &&
      item !== null &&
      'note' in item &&
      'grace' in item &&
      (item as { id?: string }).id === hostId
    ) {
      hostIndex = i;
      break;
    }
  }
  if (hostIndex < 0) return null;

  const host = voice.notes[hostIndex] as {
    note: unknown;
    id?: string;
    grace?: { side: string; notes: { keys: string[]; duration: string; slash?: boolean; clef?: string }[]; slur?: boolean };
  };
  const graceNotes = host.grace?.notes ?? [];
  const alreadyCorrect =
    graceNotes.length === 1 &&
    Array.isArray(graceNotes[0]?.keys) &&
    graceNotes[0].keys.length === 3 &&
    expectedKeys.every((k, i) => graceNotes[0].keys[i] === k);

  if (alreadyCorrect) return null;

  const next = cloneSong(song);
  const nextTreble = next.music.composition.staves.find((s) => s.id === 'treble')!;
  const nextMeasure = { ...nextTreble.measures[21]! };
  const nextVoices = nextMeasure.voices.map((v, vi) => {
    if (vi !== 0 || !Array.isArray(v.notes)) return v;
    const notes = v.notes.map((item, i) => {
      if (i !== hostIndex || typeof item !== 'object' || item === null || !('grace' in item)) {
        return item;
      }
      const wrapped = item as {
        note: unknown;
        id?: string;
        grace: { side: 'before' | 'after'; notes: unknown[]; slur?: boolean; beam?: boolean };
      };
      return {
        ...wrapped,
        grace: {
          side: 'before' as const,
          notes: [
            {
              keys: [...expectedKeys],
              duration: '8',
              slash: true,
              clef: 'treble',
            },
          ],
          slur: true,
        },
      };
    });
    return { ...v, notes };
  });
  nextMeasure.voices = nextVoices;
  const measures = nextTreble.measures.slice();
  measures[21] = nextMeasure;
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
 * Also patches verified Ballade conversion errors in place (M14 tuplet, M22 grace chord).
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
  if (tupletPatch) working = tupletPatch;

  const gracePatch = patchBalladeMeasure22GraceChord(working);
  if (gracePatch) working = gracePatch;

  // v3: lift single-digit legacy noteAttachments into composition.fingerings[].
  // Multi-digit / ambiguous strings stay on noteAttachments (listed in extras).
  if (working.header.schemaVersion < SONG_SCHEMA_VERSION || !working.header.extras?.fingeringLegacyMigrated) {
    const { song: lifted, skippedAmbiguous } = migrateLegacyFingeringAttachments(working);
    if (
      lifted !== working ||
      working.header.schemaVersion < SONG_SCHEMA_VERSION ||
      !working.header.extras?.fingeringLegacyMigrated
    ) {
      const next = lifted === working ? cloneSong(working) : lifted;
      next.header.schemaVersion = Math.max(next.header.schemaVersion, SONG_SCHEMA_VERSION);
      next.header.extras = {
        ...(next.header.extras ?? {}),
        fingeringLegacyMigrated: true,
        ...(skippedAmbiguous.length ? { fingeringLegacyAmbiguous: skippedAmbiguous } : {}),
      };
      working = next;
    }
  }

  return working;
}

/** True when migrateSongDocument would change the stored document. */
export function songNeedsMigration(song: Song): boolean {
  return migrateSongDocument(song) !== song;
}
