import type { GraceGroupSpec, Song } from '../song/types';
import { collectNoteIds } from '../song/validate';

/** Resolve display-only grace placements against stable IDs in the imported score. */
export function resolveMidgardGraceOverrides(song: Song): Map<string, GraceGroupSpec | null> {
  const overrides = new Map<string, GraceGroupSpec | null>();
  const placements = song.header.midgardEngraving?.gracePlacements;
  if (!placements?.length) return overrides;

  const composition = song.music.composition;
  const noteIds = collectNoteIds(composition);
  const groups = new Map<string, GraceGroupSpec>();
  for (const stave of composition.staves) {
    for (const measure of stave.measures) {
      for (const voice of measure.voices) {
        if (typeof voice.notes === 'string') continue;
        for (const item of voice.notes) {
          if (typeof item === 'object' && item && 'grace' in item && item.grace && typeof item.id === 'string') {
            groups.set(item.id, item.grace as GraceGroupSpec);
          }
        }
      }
    }
  }

  for (const { graceNoteIds, beforeNoteId } of placements) {
    if (!noteIds.has(beforeNoteId) || groups.has(beforeNoteId) || overrides.has(beforeNoteId)) continue;
    const source = [...groups].find(([id, grace]) =>
      !overrides.has(id) && grace.notes.length === graceNoteIds.length &&
      grace.notes.every((note, i) => note.id === graceNoteIds[i])
    );
    if (!source) continue;

    const [sourceId, grace] = source;
    overrides.set(sourceId, null);
    overrides.set(beforeNoteId, { ...grace, side: 'before' });
  }
  return overrides;
}
