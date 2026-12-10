import { GraceNoteGroup, isStaveNote, type EasyScoreComposition, type StaveNote } from '../midgard/engine';
import { barFromNoteId } from '../midgard/engraving/noteIds';
import type { OctaveRangeEdit, PlayingVersionEdit, Song } from '../midgard/song/types';

export const OMITTED_HEAD_INK = '#8B5CF6';
export const OMITTED_HEAD_HALO_INK = '#7BFF40';
export const OCTAVE_HEAD_HALO_INK = '#62666D';

type AddedHead = Extract<PlayingVersionEdit, { kind: 'add-notehead' }>;

export function addedHeads(song: Song): Map<string, Map<number, AddedHead>> {
  const added = new Map<string, Map<number, AddedHead>>();
  const omitted = omittedHeads(song);
  for (const edit of song.header.playingVersionEdits ?? []) {
    if (edit.kind !== 'add-notehead' || !omitted.get(edit.noteId)?.has(edit.headIndex)) continue;
    const heads = added.get(edit.noteId) ?? new Map<number, AddedHead>();
    heads.set(edit.headIndex, edit);
    added.set(edit.noteId, heads);
  }
  return added;
}

export function prepareAddedHeads(score: EasyScoreComposition, added: ReturnType<typeof addedHeads>): void {
  if (!added.size) return;
  for (const note of score.notes.flat(3)) {
    if (!isStaveNote(note) || note.isRest()) continue;
    const heads = added.get(note.getAttribute('id'));
    if (!heads) continue;
    note.keys = note.keys.map((key, index) => heads.get(index)?.pitch ?? key);
  }
}

export function octaveRangeEdits(song: Song): OctaveRangeEdit[] {
  return (song.header.playingVersionEdits ?? []).filter((edit) => edit.kind === 'octave-change');
}

export function octaveShiftForNote(noteId: string, ranges: readonly OctaveRangeEdit[]): number {
  const measure = barFromNoteId(noteId);
  if (measure === undefined) return 0;
  const hostId = noteId.replace(/-g\d+$/, '');
  return ranges.find(({ firstMeasure, lastMeasure, exceptNoteIds }) =>
    measure >= firstMeasure && measure <= lastMeasure &&
    !exceptNoteIds?.includes(noteId) && !exceptNoteIds?.includes(hostId)
  )?.octaves ?? 0;
}

export function prepareOctaveChanges(score: EasyScoreComposition, ranges: readonly OctaveRangeEdit[]): void {
  if (!ranges.length) return;
  const shift = (note: StaveNote) => {
    const octaves = octaveShiftForNote(note.getAttribute('id'), ranges);
    if (octaves && !note.isRest()) {
      note.keys = note.keys.map((key) => key.replace(/\/(-?\d+)(?=\/|$)/, (_, octave) => '/' + (Number(octave) + octaves)));
    }
    for (const modifier of note.getModifiers()) {
      if (!(modifier instanceof GraceNoteGroup)) continue;
      for (const grace of modifier.getGraceNotes()) if (isStaveNote(grace)) shift(grace);
    }
  };
  for (const note of score.notes.flat(3)) if (isStaveNote(note)) shift(note);
}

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

export function prepareOmittedInk(score: EasyScoreComposition, omitted: ReadonlyMap<string, ReadonlySet<number>>): void {
  if (!omitted.size) return;
  const ink = { fillStyle: OMITTED_HEAD_INK, strokeStyle: OMITTED_HEAD_INK };
  for (const note of score.notes.flat(3)) {
    if (!isStaveNote(note) || note.isRest()) continue;
    const indexes = omitted.get(note.getAttribute('id'));
    if (!indexes?.size) continue;
    if (note.hasStem() && note.keys.every((_, index) => indexes.has(index))) {
      note.setStemStyle({ ...note.getStemStyle(), ...ink });
    }

    const ledgersForHead = note.ledgerLinesForHead;
    if (!ledgersForHead) continue;
    const ghostLines = new Set<number>();
    const playableLines = new Set<number>();
    note.keys.forEach((_, index) => {
      const lines = indexes.has(index) ? ghostLines : playableLines;
      for (const line of ledgersForHead(index)) lines.add(line);
    });
    for (const line of playableLines) ghostLines.delete(line);
    if (!ghostLines.size) continue;
    const existingStyle = note.ledgerLineStyleAtY;
    note.ledgerLineStyleAtY = (y) => {
      const stave = note.checkStave();
      for (const line of ghostLines) {
        if (stave.getYForNote(line) === y) return ink;
      }
      return existingStyle?.(y);
    };
  }
}
