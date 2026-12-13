/**
 * midGard Song fingering — original edition vs player choices.
 *
 * Storage (sparse): composition.fingerings[] keyed by stable noteId + headIndex.
 *   originalFinger: 0–5 (omit / missing → resolve as 0)
 *   userFinger:     0–5 when set; omit = unset (fall back to original)
 * Explicit user 0 is stored and is distinct from unset.
 *
 * Legacy noteAttachments kind:'fingering' remain for multi-digit / traditional
 * glyphs; single-digit legacy rows migrate into fingerings without claiming
 * MusicXML provenance.
 */

import { cloneSong } from './serialize';
import type {
  HeadFingering,
  NoteAttachment,
  SerializableCompositionSpec,
  Song,
} from './types';
import { collectNoteIds } from './validate';

export type { HeadFingering };

/** Supported pitched-head fingering digits including undecided (0). */
export type FingerDigit = 0 | 1 | 2 | 3 | 4 | 5;

/** Provenance of originalFinger — never invent MusicXML when unknown. */
export type OriginalFingerProvenance = NonNullable<HeadFingering['originalProvenance']>;

export type FingeringSourceMode = 'original' | 'user';

export interface FingeringResolveOptions {
  source: FingeringSourceMode;
}

export interface FingeringWriteResult {
  ok: boolean;
  song: Song;
  error?: string;
}

const FINGER_SET = new Set([0, 1, 2, 3, 4, 5]);

export function isFingerDigit(value: unknown): value is FingerDigit {
  return typeof value === 'number' && Number.isInteger(value) && FINGER_SET.has(value);
}

export function parseFingerDigit(raw: string | number | null | undefined): FingerDigit | null {
  if (typeof raw === 'number') return isFingerDigit(raw) ? raw : null;
  const t = String(raw ?? '').trim();
  if (!/^[0-5]$/.test(t)) return null;
  return Number(t) as FingerDigit;
}

/** Single MusicXML/legacy digit 1–5 only (0 is not a printed source digit). */
export function parseSourceFingerDigit(raw: string | null | undefined): FingerDigit | null {
  const t = String(raw ?? '').trim();
  if (!/^[1-5]$/.test(t)) return null;
  return Number(t) as FingerDigit;
}

export function fingeringKey(noteId: string, headIndex: number): string {
  return `${noteId}#${headIndex}`;
}

export function listHeadFingerings(song: Song): readonly HeadFingering[] {
  return song.music.composition.fingerings ?? [];
}

function indexFingerings(rows: readonly HeadFingering[]): Map<string, HeadFingering> {
  const map = new Map<string, HeadFingering>();
  for (const row of rows) {
    map.set(fingeringKey(row.noteId, row.headIndex), row);
  }
  return map;
}

export function getHeadFingering(
  song: Song,
  noteId: string,
  headIndex: number
): HeadFingering | undefined {
  return indexFingerings(listHeadFingerings(song)).get(fingeringKey(noteId, headIndex));
}

/** Missing original → 0. */
export function resolveOriginalFinger(song: Song, noteId: string, headIndex: number): FingerDigit {
  const row = getHeadFingering(song, noteId, headIndex);
  const v = row?.originalFinger;
  return isFingerDigit(v) ? v : 0;
}

/**
 * Shared display resolver.
 * original source → originalFinger alone (missing = 0).
 * user source → userFinger when set, else originalFinger.
 */
export function resolveDisplayFinger(
  song: Song,
  noteId: string,
  headIndex: number,
  options: FingeringResolveOptions
): FingerDigit {
  const row = getHeadFingering(song, noteId, headIndex);
  const original = isFingerDigit(row?.originalFinger) ? row!.originalFinger! : 0;
  if (options.source === 'original') return original;
  if (row && 'userFinger' in row && isFingerDigit(row.userFinger)) return row.userFinger!;
  return original;
}

export function resolveDisplayFingerString(
  song: Song,
  noteId: string,
  headIndex: number,
  options: FingeringResolveOptions
): string | undefined {
  const d = resolveDisplayFinger(song, noteId, headIndex, options);
  return d === 0 ? undefined : String(d);
}

function replaceFingerings(song: Song, rows: HeadFingering[]): Song {
  const next = cloneSong(song);
  next.music = {
    ...next.music,
    composition: {
      ...next.music.composition,
      fingerings: rows,
    },
  };
  next.header = {
    ...next.header,
    modifiedAt: new Date().toISOString(),
  };
  return next;
}

function upsertRow(song: Song, patch: HeadFingering): Song {
  const map = indexFingerings(listHeadFingerings(song));
  const key = fingeringKey(patch.noteId, patch.headIndex);
  const prev = map.get(key);
  map.set(key, { ...prev, ...patch, noteId: patch.noteId, headIndex: patch.headIndex });
  return replaceFingerings(song, [...map.values()]);
}

/** Validate noteId exists and headIndex is in range for that note's keys when known. */
export function validateFingeringTarget(
  song: Song,
  noteId: string,
  headIndex: number
): string | null {
  if (!noteId || typeof noteId !== 'string') return 'noteId is required';
  if (!Number.isInteger(headIndex) || headIndex < 0) return 'headIndex must be a non-negative integer';
  const ids = collectNoteIds(song.music.composition);
  if (!ids.has(noteId)) return `unknown noteId "${noteId}"`;
  return null;
}

/** Write a player choice (including explicit 0). Never touches originalFinger. */
export function writeUserFinger(
  song: Song,
  noteId: string,
  headIndex: number,
  finger: FingerDigit
): FingeringWriteResult {
  if (!isFingerDigit(finger)) {
    return { ok: false, song, error: 'userFinger must be an integer 0–5' };
  }
  const targetErr = validateFingeringTarget(song, noteId, headIndex);
  if (targetErr) return { ok: false, song, error: targetErr };
  const prev = getHeadFingering(song, noteId, headIndex);
  return {
    ok: true,
    song: upsertRow(song, {
      noteId,
      headIndex,
      originalFinger: prev?.originalFinger,
      originalProvenance: prev?.originalProvenance,
      userFinger: finger,
    }),
  };
}

/** Clear player choice → unset (falls back to original). */
export function clearUserFinger(
  song: Song,
  noteId: string,
  headIndex: number
): FingeringWriteResult {
  const targetErr = validateFingeringTarget(song, noteId, headIndex);
  if (targetErr) return { ok: false, song, error: targetErr };
  const map = indexFingerings(listHeadFingerings(song));
  const key = fingeringKey(noteId, headIndex);
  const prev = map.get(key);
  if (!prev) return { ok: true, song };
  if (!('userFinger' in prev)) return { ok: true, song };
  const { userFinger: _removed, ...rest } = prev;
  if (
    rest.originalFinger === undefined &&
    (rest.originalProvenance === undefined || rest.originalProvenance === 'none')
  ) {
    map.delete(key);
  } else {
    map.set(key, rest);
  }
  return { ok: true, song: replaceFingerings(song, [...map.values()]) };
}

/** Set / replace MusicXML (or seed) original without touching userFinger. */
export function writeOriginalFinger(
  song: Song,
  noteId: string,
  headIndex: number,
  finger: FingerDigit,
  provenance: OriginalFingerProvenance
): FingeringWriteResult {
  if (!isFingerDigit(finger)) {
    return { ok: false, song, error: 'originalFinger must be an integer 0–5' };
  }
  const targetErr = validateFingeringTarget(song, noteId, headIndex);
  if (targetErr) return { ok: false, song, error: targetErr };
  const prev = getHeadFingering(song, noteId, headIndex);
  const next: HeadFingering = {
    noteId,
    headIndex,
    originalProvenance: provenance,
    userFinger: prev?.userFinger,
  };
  if (finger !== 0) next.originalFinger = finger;
  else if (prev && 'originalFinger' in prev) {
    // Explicit 0: store 0 so provenance remains visible.
    next.originalFinger = 0;
  }
  return { ok: true, song: upsertRow(song, next) };
}

/** Best-effort key count for a note id (for legacy above→top-head migration). */
function keyCountForNoteId(song: Song, noteId: string): number | null {
  const walk = (item: unknown): number | null => {
    if (!item || typeof item !== 'object') return null;
    const rec = item as Record<string, unknown>;
    if (rec.id === noteId && rec.note && typeof rec.note === 'object') {
      const keys = (rec.note as { keys?: unknown }).keys;
      return Array.isArray(keys) ? keys.length : null;
    }
    if (typeof rec.notes === 'string' && rec.notes.includes(`id="${noteId}"`)) {
      // EasyScore string token — chord `(a b)/…` or single; count unknown → 1.
      const chord = /\(([^)]+)\)/.exec(rec.notes);
      if (chord) return chord[1]!.trim().split(/\s+/).length;
      return 1;
    }
    return null;
  };
  for (const stave of song.music.composition.staves) {
    for (const measure of stave.measures) {
      for (const voice of measure.voices) {
        if (typeof voice.notes === 'string') {
          if (voice.notes.includes(`id="${noteId}"`)) {
            const chord = /\(([^)]+)\)[^[]*\[id="${noteId}"\]/.exec(voice.notes);
            if (chord) return chord[1]!.trim().split(/\s+/).length;
            return 1;
          }
          continue;
        }
        for (const item of voice.notes) {
          const n = walk(item);
          if (n != null) return n;
        }
      }
    }
  }
  return null;
}

function legacyHeadIndex(
  song: Song,
  att: Extract<NoteAttachment, { kind: 'fingering' }>
): number {
  if (att.headIndex !== undefined) return att.headIndex;
  if (att.position === 'above') {
    const n = keyCountForNoteId(song, att.noteId);
    if (n != null && n > 0) return n - 1;
  }
  return 0;
}

/**
 * Migrate legacy single-digit noteAttachments into fingerings[].
 * Multi-digit / ambiguous strings are left on noteAttachments and listed.
 * Does not claim MusicXML provenance.
 */
export function migrateLegacyFingeringAttachments(song: Song): {
  song: Song;
  migrated: number;
  skippedAmbiguous: string[];
} {
  const attachments = song.music.composition.noteAttachments ?? [];
  const skippedAmbiguous: string[] = [];
  let working = song;
  let migrated = 0;
  const existing = indexFingerings(listHeadFingerings(song));

  for (const att of attachments) {
    if (att.kind !== 'fingering') continue;
    const digit = parseSourceFingerDigit(att.finger);
    if (!digit) {
      skippedAmbiguous.push(`${att.noteId}:${att.finger}`);
      continue;
    }
    const headIndex = legacyHeadIndex(working, att);
    const key = fingeringKey(att.noteId, headIndex);
    if (existing.has(key)) continue;
    // Legacy seed / unknown provenance → originalFinger with legacy-seed tag.
    const result = writeOriginalFinger(working, att.noteId, headIndex, digit, 'legacy-seed');
    if (result.ok) {
      working = result.song;
      existing.set(key, getHeadFingering(working, att.noteId, headIndex)!);
      migrated++;
    }
  }

  return { song: working, migrated, skippedAmbiguous };
}

/** Seed userFinger values once from transcribed attachments (Étude M0–M5). */
export function seedUserFingersFromAttachments(
  song: Song,
  attachments: readonly NoteAttachment[],
  onlyIfUnset = true
): { song: Song; written: number } {
  let working = song;
  let written = 0;
  for (const att of attachments) {
    if (att.kind !== 'fingering') continue;
    const digit = parseSourceFingerDigit(att.finger);
    if (!digit) continue;
    const headIndex = att.headIndex ?? 0;
    const prev = getHeadFingering(working, att.noteId, headIndex);
    if (onlyIfUnset && prev && 'userFinger' in prev) continue;
    const result = writeUserFinger(working, att.noteId, headIndex, digit);
    if (result.ok) {
      working = result.song;
      written++;
    }
  }
  return { song: working, written };
}

/**
 * Reimport merge: keep player choices for noteId+head that still exist;
 * replace music/originalFinger from the fresh import.
 */
export function mergeImportedSongPreservingUserFingers(
  existing: Song,
  imported: Song
): Song {
  const importedIds = collectNoteIds(imported.music.composition);
  const preserved: HeadFingering[] = [];
  for (const row of listHeadFingerings(existing)) {
    if (!importedIds.has(row.noteId)) continue;
    if (!('userFinger' in row) || !isFingerDigit(row.userFinger)) continue;
    preserved.push({
      noteId: row.noteId,
      headIndex: row.headIndex,
      userFinger: row.userFinger,
    });
  }

  let next = cloneSong(imported);
  // Carry seed / edition markers from existing so we do not re-seed.
  next.header = {
    ...next.header,
    id: existing.header.id,
    createdAt: existing.header.createdAt,
    titleBlock: existing.header.titleBlock ?? imported.header.titleBlock,
    valinorMeasuresPerColumn: existing.header.valinorMeasuresPerColumn ?? imported.header.valinorMeasuresPerColumn,
    midgardEngraving: existing.header.midgardEngraving ?? imported.header.midgardEngraving,
    playingVersionEdits: existing.header.playingVersionEdits ?? imported.header.playingVersionEdits,
    extras: {
      ...(imported.header.extras ?? {}),
      // Preserve seed / migration markers so we never re-seed cleared choices.
      ...Object.fromEntries(
        Object.entries(existing.header.extras ?? {}).filter(([k]) =>
          k === 'etudeUserFingerSeed' ||
          k === 'etudeUserFingerSeedM6M77' ||
          k === 'etudeM16OmissionsSeeded' ||
          k === 'etudeM29EditsSeeded' ||
          k === 'etudeM32EditsSeeded' ||
          k === 'etudeM33OmissionsSeeded' ||
          k === 'etudeM36M37OmissionsSeeded' ||
          k === 'etudeM41EditsSeeded' ||
          k === 'etudeM43OmissionsSeeded' ||
          k === 'etudeM45OmissionsSeeded' ||
          k === 'etudeM46M53EditsSeeded' ||
          k === 'fingeringLegacyMigrated' ||
          k === 'fingeringLegacyAmbiguous'
        )
      ),
    },
    modifiedAt: new Date().toISOString(),
  };

  const baseMap = indexFingerings(listHeadFingerings(next));
  for (const row of preserved) {
    const key = fingeringKey(row.noteId, row.headIndex);
    const prev = baseMap.get(key);
    baseMap.set(key, {
      ...prev,
      noteId: row.noteId,
      headIndex: row.headIndex,
      userFinger: row.userFinger,
      originalFinger: prev?.originalFinger,
      originalProvenance: prev?.originalProvenance,
    });
  }
  next = replaceFingerings(next, [...baseMap.values()]);
  return next;
}

function resolveFromRow(
  row: HeadFingering | undefined,
  source: FingeringSourceMode
): FingerDigit {
  const original = isFingerDigit(row?.originalFinger) ? row!.originalFinger! : 0;
  if (source === 'original') return original;
  if (row && 'userFinger' in row && isFingerDigit(row.userFinger)) return row.userFinger!;
  return original;
}

/** Build lookup map noteId → headIndex → display digit string (1–5) for engraving. */
export function buildFingeringDisplayLookup(
  songOrComposition: Song | SerializableCompositionSpec,
  source: FingeringSourceMode
): Map<string, Map<number, string>> {
  const composition: SerializableCompositionSpec =
    'music' in songOrComposition
      ? songOrComposition.music.composition
      : songOrComposition;
  const rows = composition.fingerings ?? [];
  const byKey = indexFingerings(rows);
  const out = new Map<string, Map<number, string>>();

  for (const row of rows) {
    const digit = resolveFromRow(row, source);
    if (digit === 0) continue;
    let heads = out.get(row.noteId);
    if (!heads) {
      heads = new Map();
      out.set(row.noteId, heads);
    }
    heads.set(row.headIndex, String(digit));
  }

  for (const att of composition.noteAttachments ?? []) {
    if (att.kind !== 'fingering') continue;
    const headIndex = att.headIndex ?? 0;
    if (out.get(att.noteId)?.get(headIndex)) continue;
    if (byKey.has(fingeringKey(att.noteId, headIndex))) continue;
    if (!/^[1-5]$/.test(String(att.finger).trim())) continue;
    let heads = out.get(att.noteId);
    if (!heads) {
      heads = new Map();
      out.set(att.noteId, heads);
    }
    heads.set(headIndex, String(att.finger).trim());
  }
  return out;
}
