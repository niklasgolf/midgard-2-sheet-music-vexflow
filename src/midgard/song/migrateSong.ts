/**
 * In-place Song document migrations (does not recreate IndexedDB).
 * Preserves music and user-edited catalogue fields.
 */

import { cloneSong } from './serialize';
import { BALLADE_MEASURE_ROWS, BALLADE_SONG_ID } from './seed/balladeOp47';
import type { Song } from './types';
import { SONG_SCHEMA_VERSION } from './types';
import { maxOrdinaryMeasureInSong, validateMeasureRows } from './measureRows';

/**
 * Ensure Ballade (and future Songs) carry a valid header.measureRows.
 * - Never overwrites music.
 * - Never overwrites an already-valid measureRows plan.
 * - For the Ballade seed id only, fills the canonical VF page-1 plan when missing/invalid.
 * Returns the same song reference when no change is needed.
 */
export function migrateSongDocument(song: Song): Song {
  const maxOrdinary = maxOrdinaryMeasureInSong(song);
  const rowsOk =
    Array.isArray(song.header.measureRows) &&
    validateMeasureRows(song.header.measureRows, maxOrdinary).length === 0;
  const schemaOk = song.header.schemaVersion >= SONG_SCHEMA_VERSION;

  if (rowsOk && schemaOk) return song;

  const next = cloneSong(song);

  if (!rowsOk) {
    if (next.header.id === BALLADE_SONG_ID) {
      next.header.measureRows = BALLADE_MEASURE_ROWS.map((row) => [...row]);
    } else if (!Array.isArray(next.header.measureRows) || next.header.measureRows.length === 0) {
      // Generic fallback: one row with Measure 0 + every ordinary measure in order.
      const row: number[] = [];
      for (let n = 0; n <= maxOrdinary; n++) row.push(n);
      next.header.measureRows = [row];
    }
  }

  if (next.header.schemaVersion < SONG_SCHEMA_VERSION) {
    next.header.schemaVersion = SONG_SCHEMA_VERSION;
  }

  return next;
}

/** True when migrateSongDocument would change the stored document. */
export function songNeedsMigration(song: Song): boolean {
  return migrateSongDocument(song) !== song;
}
