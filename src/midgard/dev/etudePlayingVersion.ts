import type { PlayingVersionEdit, SongHeader } from '../song/types';

export const ETUDE_M16_OMISSIONS_SEEDED = 'etudeM16OmissionsSeeded';

const M16_OMISSIONS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r16-0-5', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r16-0-6', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r16-0-7', headIndex: 1 },
];

export const ETUDE_PLAYING_VERSION_EDITS: readonly PlayingVersionEdit[] = [
  // M15, right-hand F#4 on the third sixteenth-note onset.
  { kind: 'omit-notehead', noteId: 'r15-1-2', headIndex: 0 },
  ...M16_OMISSIONS,
];

export function seedEtudePlayingVersion(header: SongHeader): SongHeader {
  const saved = header.playingVersionEdits;
  if (saved && header.extras?.[ETUDE_M16_OMISSIONS_SEEDED] === true) return header;

  return {
    ...header,
    extras: { ...header.extras, [ETUDE_M16_OMISSIONS_SEEDED]: true },
    playingVersionEdits: saved
      ? [...saved, ...M16_OMISSIONS.filter((edit) => !saved.some((entry) =>
          entry.kind === edit.kind && entry.noteId === edit.noteId && entry.headIndex === edit.headIndex))]
      : ETUDE_PLAYING_VERSION_EDITS,
  };
}
