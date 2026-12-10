import { isStaveNote, type EasyScoreComposition } from '../midgard/engine';
import type { Song } from '../midgard/song/types';

export const OMITTED_HEAD_INK = '#8B5CF6';
export const OMITTED_HEAD_HALO_INK = '#00FF7F';

export function omittedHeads(song: Song): Map<string, Set<number>> {
  const omitted = new Map<string, Set<number>>();
  for (const edit of song.header.playingVersionEdits ?? []) {
    if (edit.kind !== 'omit-notehead') continue;
    const indexes = omitted.get(edit.noteId) ?? new Set<number>();
    indexes.add(edit.headIndex);
    omitted.set(edit.noteId, indexes);
  }
  return omitted;
}

export function prepareOmittedStems(score: EasyScoreComposition, omitted: ReadonlyMap<string, ReadonlySet<number>>): void {
  if (!omitted.size) return;
  for (const note of score.notes.flat(3)) {
    if (!isStaveNote(note) || note.isRest() || !note.hasStem()) continue;
    const indexes = omitted.get(note.getAttribute('id'));
    if (!indexes || !note.keys.every((_, index) => indexes.has(index))) continue;
    note.setStemStyle({ ...note.getStemStyle(), fillStyle: OMITTED_HEAD_INK, strokeStyle: OMITTED_HEAD_INK });
  }
}
