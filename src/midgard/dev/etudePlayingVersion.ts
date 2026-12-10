import type { PlayingVersionEdit, SongHeader } from '../song/types';

const ETUDE_M16_OMISSIONS_SEEDED = 'etudeM16OmissionsSeeded';
const ETUDE_M29_EDITS_SEEDED = 'etudeM29EditsSeeded';
const ETUDE_M32_EDITS_SEEDED = 'etudeM32EditsSeeded';
const ETUDE_M33_OMISSIONS_SEEDED = 'etudeM33OmissionsSeeded';
const ETUDE_M36_M37_OMISSIONS_SEEDED = 'etudeM36M37OmissionsSeeded';
const ETUDE_M41_EDITS_SEEDED = 'etudeM41EditsSeeded';
const ETUDE_M43_OMISSIONS_SEEDED = 'etudeM43OmissionsSeeded';
const ETUDE_M45_OMISSIONS_SEEDED = 'etudeM45OmissionsSeeded';
const ETUDE_M46_M53_EDITS_SEEDED = 'etudeM46M53EditsSeeded';

const M16_OMISSIONS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r16-0-5', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r16-0-6', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r16-0-7', headIndex: 1 },
];

const M29_EDITS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'l29-0-5', headIndex: 0 },
  { kind: 'add-notehead', noteId: 'l29-0-5', headIndex: 0, originalPitch: 'd/4', pitch: 'd/3', finger: '3' },
];

const M32_EDITS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r32-0-0', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r32-0-0', headIndex: 2 },
  { kind: 'add-notehead', noteId: 'r32-0-0', headIndex: 1, originalPitch: 'e/4', pitch: 'g/4', finger: '2' },
];

const M33_OMISSIONS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r33-0-5', headIndex: 0 },
  { kind: 'omit-notehead', noteId: 'r33-0-6', headIndex: 0 },
];

const M36_M37_OMISSIONS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r36-0-0', headIndex: 2 },
  { kind: 'omit-notehead', noteId: 'r37-0-5', headIndex: 0 },
  { kind: 'omit-notehead', noteId: 'r37-0-6', headIndex: 0 },
];

const M41_EDITS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'l41-0-7', headIndex: 1 },
  { kind: 'add-notehead', noteId: 'l41-0-7', headIndex: 1, originalPitch: 'f#/2', pitch: 'g/2', finger: '1' },
];

const M43_OMISSIONS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r43-0-3', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r43-0-7', headIndex: 1 },
];

const M45_OMISSIONS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r45-0-3', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r45-0-7', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r45-0-7', headIndex: 2 },
];

const M46_M53_EDITS: readonly PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'r46-0-0', headIndex: 0 },
  { kind: 'octave-change', firstMeasure: 46, lastMeasure: 53, octaves: -1, exceptNoteIds: ['r46-0-0', 'l46-0-0'] },
];

export const ETUDE_PLAYING_VERSION_EDITS: readonly PlayingVersionEdit[] = [
  // M15, right-hand F#4 on the third sixteenth-note onset.
  { kind: 'omit-notehead', noteId: 'r15-1-2', headIndex: 0 },
  ...M16_OMISSIONS,
  ...M29_EDITS,
  ...M32_EDITS,
  ...M33_OMISSIONS,
  ...M36_M37_OMISSIONS,
  ...M41_EDITS,
  ...M43_OMISSIONS,
  ...M45_OMISSIONS,
  ...M46_M53_EDITS,
];

export function seedEtudePlayingVersion(header: SongHeader): SongHeader {
  const saved = header.playingVersionEdits;
  const m16Seeded = header.extras?.[ETUDE_M16_OMISSIONS_SEEDED] === true;
  const m29Seeded = header.extras?.[ETUDE_M29_EDITS_SEEDED] === true;
  const m32Seeded = header.extras?.[ETUDE_M32_EDITS_SEEDED] === true;
  const m33Seeded = header.extras?.[ETUDE_M33_OMISSIONS_SEEDED] === true;
  const m36M37Seeded = header.extras?.[ETUDE_M36_M37_OMISSIONS_SEEDED] === true;
  const m41Seeded = header.extras?.[ETUDE_M41_EDITS_SEEDED] === true;
  const m43Seeded = header.extras?.[ETUDE_M43_OMISSIONS_SEEDED] === true;
  const m45Seeded = header.extras?.[ETUDE_M45_OMISSIONS_SEEDED] === true;
  const m46M53Seeded = header.extras?.[ETUDE_M46_M53_EDITS_SEEDED] === true;
  if (saved && m16Seeded && m29Seeded && m32Seeded && m33Seeded && m36M37Seeded && m41Seeded && m43Seeded && m45Seeded && m46M53Seeded) return header;

  const pending = [
    ...(m16Seeded ? [] : M16_OMISSIONS),
    ...(m29Seeded ? [] : M29_EDITS),
    ...(m32Seeded ? [] : M32_EDITS),
    ...(m33Seeded ? [] : M33_OMISSIONS),
    ...(m36M37Seeded ? [] : M36_M37_OMISSIONS),
    ...(m41Seeded ? [] : M41_EDITS),
    ...(m43Seeded ? [] : M43_OMISSIONS),
    ...(m45Seeded ? [] : M45_OMISSIONS),
    ...(m46M53Seeded ? [] : M46_M53_EDITS),
  ];
  return {
    ...header,
    extras: {
      ...header.extras,
      [ETUDE_M16_OMISSIONS_SEEDED]: true,
      [ETUDE_M29_EDITS_SEEDED]: true,
      [ETUDE_M32_EDITS_SEEDED]: true,
      [ETUDE_M33_OMISSIONS_SEEDED]: true,
      [ETUDE_M36_M37_OMISSIONS_SEEDED]: true,
      [ETUDE_M41_EDITS_SEEDED]: true,
      [ETUDE_M43_OMISSIONS_SEEDED]: true,
      [ETUDE_M45_OMISSIONS_SEEDED]: true,
      [ETUDE_M46_M53_EDITS_SEEDED]: true,
    },
    playingVersionEdits: saved
      ? [...saved, ...pending.filter((edit) => !saved.some((entry) =>
          entry.kind === 'octave-change' && edit.kind === 'octave-change'
            ? entry.firstMeasure === edit.firstMeasure && entry.lastMeasure === edit.lastMeasure
            : 'noteId' in entry && 'noteId' in edit &&
              entry.kind === edit.kind && entry.noteId === edit.noteId && entry.headIndex === edit.headIndex))]
      : ETUDE_PLAYING_VERSION_EDITS,
  };
}
