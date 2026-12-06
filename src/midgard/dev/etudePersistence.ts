/**
 * Dev Étude ↔ IndexedDB: same-edition reopen preserves userFinger choices;
 * M0–M5 transcription seeds userFinger once only.
 */

import {
  mergeImportedSongPreservingUserFingers,
  seedUserFingersFromAttachments,
} from '../song/fingering';
import { migrateSongDocument } from '../song/migrateSong';
import type { SongRepository } from '../song/repository';
import type { Song } from '../song/types';
import { ETUDE_OPENING_FINGERINGS } from './etudeOpeningFingerings';
import { ETUDE_COMPLETE_SONG_ID, loadLocalEtudeComplete } from './localEtudePreview';

/** Extras flag: M0–M5 playing-copy transcription applied to userFinger once. */
export const ETUDE_USER_FINGER_SEED_KEY = 'etudeUserFingerSeed';
export const ETUDE_USER_FINGER_SEED_VALUE = 'm0-m5-v1';

/**
 * Load/convert the local Étude MXL, merge with any saved Song for the same id,
 * seed userFinger once from the transcribed sample, and persist.
 */
export async function loadAndPersistEtudeSong(repo: SongRepository): Promise<Song | null> {
  const imported = await loadLocalEtudeComplete();
  if (!imported) return null;

  const existing = await repo.get(ETUDE_COMPLETE_SONG_ID);
  let song: Song;
  if (existing && existing.header.id === ETUDE_COMPLETE_SONG_ID) {
    // Same edition id: refresh music/originalFinger from MXL; keep user choices.
    song = mergeImportedSongPreservingUserFingers(existing, imported);
  } else {
    song = imported;
  }

  song = migrateSongDocument(song);

  const seeded = song.header.extras?.[ETUDE_USER_FINGER_SEED_KEY] === ETUDE_USER_FINGER_SEED_VALUE;
  if (!seeded) {
    const { song: withUser } = seedUserFingersFromAttachments(song, ETUDE_OPENING_FINGERINGS, true);
    song = withUser;
    song = {
      ...song,
      header: {
        ...song.header,
        extras: {
          ...(song.header.extras ?? {}),
          [ETUDE_USER_FINGER_SEED_KEY]: ETUDE_USER_FINGER_SEED_VALUE,
        },
        modifiedAt: new Date().toISOString(),
      },
    };
  }

  if (existing) {
    await repo.update(song);
  } else {
    try {
      await repo.create(song);
    } catch {
      // Race / already created — update instead.
      await repo.update(song);
    }
  }

  return (await repo.get(ETUDE_COMPLETE_SONG_ID)) ?? song;
}
