/**
 * Dev Étude ↔ IndexedDB: same-edition reopen preserves userFinger choices;
 * transcription seeds userFinger once (page 1, then pages 2–10 backfill).
 */

import {
  mergeImportedSongPreservingUserFingers,
  seedUserFingersFromAttachments,
  getHeadFingering,
  listHeadFingerings,
} from '../song/fingering';
import { migrateSongDocument } from '../song/migrateSong';
import type { SongRepository } from '../song/repository';
import type { MidgardEngravingOverrides, Song } from '../song/types';
import playingCopyOverrides from './etudeEngravingOverrides.json?raw';
import { seedEtudePlayingVersion } from './etudePlayingVersion';
import { ETUDE_OPENING_FINGERINGS } from './etudeOpeningFingerings';
import {
  loadEtudeFingeringPages2to10,
  matchEtudeFingeringPages,
  type EtudeFingeringMatchResult,
} from './etudeFingeringMatch';
import { ETUDE_COMPLETE_SONG_ID, loadLocalEtudeComplete } from './localEtudePreview';

/** Extras flag: M0–M5 playing-copy transcription applied to userFinger once. */
export const ETUDE_USER_FINGER_SEED_KEY = 'etudeUserFingerSeed';
export const ETUDE_USER_FINGER_SEED_VALUE = 'm0-m5-v1';

/** Extras flag: M6–M77 page 2–10 transcription backfill applied once. */
export const ETUDE_USER_FINGER_SEED_M6_M77_KEY = 'etudeUserFingerSeedM6M77';
export const ETUDE_USER_FINGER_SEED_M6_M77_VALUE = 'm6-m77-v3';

export interface EtudeFingeringBackfillPageReport {
  page: number;
  measureFrom: number;
  measureTo: number;
  sourceColored: number;
  sourceNull: number;
  matchedHeads: number;
  writtenHeads: number;
  preservedHeads: number;
  unresolved: number;
}

export interface EtudeFingeringBackfillReport {
  match: EtudeFingeringMatchResult;
  written: number;
  preservedExistingUser: number;
  skippedAlreadySet: number;
  secondPassWritten: number;
  byPage: EtudeFingeringBackfillPageReport[];
}

declare global {
  interface Window {
    __midgardEtudeFingeringBackfill?: EtudeFingeringBackfillReport;
  }
}

function countExistingUserFingers(song: Song): number {
  return listHeadFingerings(song).filter((r) => 'userFinger' in r).length;
}

/**
 * Apply pages 2–10 transcription as userFinger only where unset.
 * Idempotent: a second call with onlyIfUnset writes 0 new rows.
 */
export async function backfillEtudeFingeringPages2to10(
  song: Song,
  onlyIfUnset = true
): Promise<{ song: Song; report: EtudeFingeringBackfillReport }> {
  const pages = await loadEtudeFingeringPages2to10();
  const match = matchEtudeFingeringPages(song, pages);
  const before = countExistingUserFingers(song);

  const preservedByPage = new Map<number, number>();
  const writtenByPage = new Map<number, number>();
  let skippedAlreadySet = 0;

  for (const att of match.attachments) {
    const prev = getHeadFingering(song, att.noteId, att.headIndex ?? 0);
    const page = att._meta?.page ?? 0;
    if (prev && 'userFinger' in prev) {
      skippedAlreadySet++;
      preservedByPage.set(page, (preservedByPage.get(page) ?? 0) + 1);
    } else {
      writtenByPage.set(page, (writtenByPage.get(page) ?? 0) + 1);
    }
  }

  const { song: withUser, written } = seedUserFingersFromAttachments(
    song,
    match.attachments,
    onlyIfUnset
  );

  const byPage: EtudeFingeringBackfillPageReport[] = match.pageStats.map((ps) => {
    const preservedHeads = preservedByPage.get(ps.page) ?? 0;
    const writtenHeads = onlyIfUnset
      ? (writtenByPage.get(ps.page) ?? 0)
      : ps.matchedHeads;
    return {
      page: ps.page,
      measureFrom: ps.measureFrom,
      measureTo: ps.measureTo,
      sourceColored: ps.sourceColored,
      sourceNull: ps.sourceNull,
      matchedHeads: ps.matchedHeads,
      writtenHeads,
      preservedHeads,
      unresolved: ps.unresolved,
    };
  });

  // Idempotency probe (in-memory): second pass must write 0.
  const { written: secondPassWritten } = seedUserFingersFromAttachments(
    withUser,
    match.attachments,
    true
  );

  const report: EtudeFingeringBackfillReport = {
    match,
    written,
    preservedExistingUser: before,
    skippedAlreadySet,
    secondPassWritten,
    byPage,
  };

  if (typeof window !== 'undefined') {
    window.__midgardEtudeFingeringBackfill = report;
  }

  return { song: withUser, report };
}

/**
 * Load/convert the local Étude MXL, merge with any saved Song for the same id,
 * seed userFinger from page 1 once, backfill pages 2–10 once, and persist.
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
  const defaultEngraving = JSON.parse(playingCopyOverrides) as MidgardEngravingOverrides;
  const midgardEngraving = { ...defaultEngraving, ...song.header.midgardEngraving };
  song = {
    ...song,
    header: seedEtudePlayingVersion({ ...song.header, midgardEngraving }),
  };

  const seededPage1 = song.header.extras?.[ETUDE_USER_FINGER_SEED_KEY] === ETUDE_USER_FINGER_SEED_VALUE;
  if (!seededPage1) {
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

  const seededM6 = song.header.extras?.[ETUDE_USER_FINGER_SEED_M6_M77_KEY] === ETUDE_USER_FINGER_SEED_M6_M77_VALUE;
  if (!seededM6) {
    try {
      const backfill = await backfillEtudeFingeringPages2to10(song, true);
      song = backfill.song;
      if (backfill.report.match.unresolved.length === 0) {
        song = {
          ...song,
          header: {
            ...song.header,
            extras: {
              ...(song.header.extras ?? {}),
              [ETUDE_USER_FINGER_SEED_M6_M77_KEY]: ETUDE_USER_FINGER_SEED_M6_M77_VALUE,
            },
            modifiedAt: new Date().toISOString(),
          },
        };
      }
    } catch (err) {
      // A missing transcription file should not prevent the score from opening.
      console.warn('[etude fingering backfill]', err);
    }
  } else if (typeof window !== 'undefined' && !window.__midgardEtudeFingeringBackfill) {
    // Already seeded — still expose a dry-run match report for verification.
    try {
      await backfillEtudeFingeringPages2to10(song, true);
    } catch (err) {
      console.warn('[etude fingering backfill]', err);
    }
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
