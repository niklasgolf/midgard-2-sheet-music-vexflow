import { mergeImportedSongPreservingUserFingers, seedUserFingersFromAttachments } from '../midgard/song/fingering';
import type { NoteAttachment, PlayingVersionEdit, Song } from '../midgard/song/types';

// Transcribed from reference-new/etude-10-4-fingering-page-01.JPG.
// Each row is one voice. Digits within a chord run from low to high pitch.
// A dash is a rest, including the leading alignment rest in M3's second voice.
const pageOneVoices = [
  ['r0-0', '5 4 3 2'],
  ['r0-1', '1'],
  ['l0-0', '51'],
  ['r1-0', '15 2 1 2 3 4 1 2 3 4 1 2 3 4 1 2'],
  ['l1-0', '51 - 31 - 42 - 42 -'],
  ['r2-0', '3 4 3 5 2 3 2 5 1 2 1 5 1 2 1 5'],
  ['l2-0', '31 - 531 - 531 - 521 -'],
  ['r3-0', '1 2 5 2 1 2 5 3 1 2 5 3 1 2 5 2'],
  ['r3-1', '- 2 - 2 - 2 - 2'],
  ['l3-0', '531 - 521 - 541 - 51 -'],
] as const;

// Transcribed from reference-new/etude-10-4-fingering-page-02.JPG.
// An underscore skips a head whose color comes from a tie or a playing edit.
const pageTwoVoices = [
  ['r4-0', '15 1 5 1 5 1 5 1 5 1 5 _123_'],
  ['l4-0', '51 51 51 51 51 51 5_ 1 2 3'],
  ['r5-0', '1245 - 235 - 135 - 135 -'],
  ['l5-0', '4 3 5 4 3 2 5 4 3 2 5 4 3 2 5 4'],
  ['r6-0', '135 - 135 - 25 - 125 -'],
  ['l6-0', '3 2 3 1 4 3 4 1 5 4 5 1 5 4 5 1'],
  ['r7-0', '1245 - 135 _24 - 135'],
  ['l7-0', '5 2 1 3 5 2 1 3 5 2 1 3 5 2 1 3'],
  ['l7-1', '- 2 - 2 - 2 - 2 -'],
  ['r8-0', '_24 1 3 2 4 1 3 2 4 1 3 2 4 1 3'],
  ['r8-1', '- 1 2 1 2 1 2 1'],
  ['l8-0', '51 1 3 1 3 1 2 531'],
  ['r9-0', '2 3 1 2 3 4 1 2 3 4 1 2 3 4 1 2'],
  ['l9-0', '42 - 31 - 42 - 42 -'],
] as const;

const measureFourEdits: PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'l4-0-6', headIndex: 1 },
  { kind: 'omit-notehead', noteId: 'r4-0-11', headIndex: 0 },
  { kind: 'omit-notehead', noteId: 'r4-0-11', headIndex: 4 },
  { kind: 'add-notehead', noteId: 'r4-0-11', headIndex: 4, originalPitch: 'c#/5', pitch: 'd/5', finger: '5' },
];

// Transcribed from reference-new/etude-10-4-fingering-page-03.JPG.
const pageThreeVoices = [
  ['r10-0', '3 4 3 5 2 3 2 5 1 2 1 5 1 2 1 5'],
  ['l10-0', '31 - 531 - 531 - 521 -'],
  ['r11-0', '1 2 5 2 1 2 5 3 1 2 5 3 1 2 5 2'],
  ['r11-1', '- 2 - 2 - 2 - 2'],
  ['l11-0', '531 - 521 - 5_1 - 521_'],
  ['r12-0', '1 2 5 2 1 2 5 4 2 1 4 2 1 4 2 1'],
  ['l12-0', '5421 51 51 51 51 51 51'],
  ['r13-0', '5 5 4 5'],
  ['r13-1', '12 13'],
  ['l13-0', '4 3 5 4 3 2 5 4 3 2 5 4 3 2 3 2'],
  ['r14-0', '5 5 4 5'],
  ['r14-1', '12 2'],
  ['l14-0', '4 3 5 4 3 2 5 4 3 2 5 4 3 2 3 2'],
  ['r15-0', '5 5 4 5'],
  ['r15-1', '12 13'],
  ['l15-0', '1 2 5 4 3 2 5 4 3 2 5 4 3 2 5 4'],
] as const;

const measureElevenEdits: PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'l11-0-4', headIndex: 1 }, // E3
  { kind: 'omit-notehead', noteId: 'l11-0-6', headIndex: 3 }, // E♯4 (F4)
];

// Transcribed from reference-new/etude-10-4-fingering-page-04.jpg.
const pageFourVoices = [
  ['r16-0', '3_ 24 135 - 15'],
  ['r16-1', '1'],
  ['l16-0', '3 2 4 3 2 1 2 3 1 2 3 1 2 3 1 2'],
  ['r17-0', '2 3 1 2 3 4 1 2 3 4 1 2 3 4 1 2'],
  ['l17-0', '3 - 42 - 42 - 31 -'],
  ['r18-0', '3 4 1 5 1 2 1 5 1 2 1 5 1 2 1 5'],
  ['l18-0', '531 - 531 - 521 - 51'],
  ['r19-0', '145 - 145 - 145 - 135 -'],
  ['l19-0', '4 3 5 4 3 2 5 4 3 2 5 4 3 2 5 4'],
  ['r20-0', '145 - 135 - 125 - 15'],
  ['l20-0', '3 2 4 1 5 4 5 1 5 4 5 1 5 4 5 1'],
  ['r21-0', '2 3 1 2 3 4 1 2 3 4 1 2 3 4 1 2'],
  ['l21-0', '51 - 41 - 42 - 42 -'],
] as const;

// Transcribed from reference-new/etude-10-4-fingering-page-05.jpg.
const pageFiveVoices = [
  ['r22-0', '3 4 1 5 1 2 1 5 1 2 1 5 1 2 1 5'],
  ['l22-0', '531 - 521 - 521 - 51'],
  ['r23-0', '145 - 145 - 145 - 135 -'],
  ['l23-0', '4 3 5 _ 3 2 5 4 3 2 5 4 3 2 5 4'],
  ['r24-0', '145 - 145 - 135 - 124 -'],
  ['l24-0', '3 2 5 4 3 2 5 4 3 2 5 4 3 2 4 3'],
  ['r25-0', '3 4 2 3 4 5 2 3 4 5 2 3 15 4 2 3'],
  ['r25-1', '1 - 1 - 1'],
  ['l25-0', '41 - 41 - 41 - 51'],
  ['r26-0', '_ 4 2 3 4 5 2 3 4 5 2 3 15 4 2 3'],
  ['r26-1', '1 - 1 - 1'],
  ['l26-0', '41 - 41 - 41 - 51'],
  ['r27-0', '_ 4 2 3 4 5 2 3 4 5 2 3 4 5 2 3'],
  ['r27-1', '1 1 1 1'],
  ['l27-0', '41 51 51 51'],
] as const;

const pageFiveEdits: PlayingVersionEdit[] = [
  { kind: 'omit-notehead', noteId: 'l23-0-3', headIndex: 0 },
  { kind: 'add-notehead', noteId: 'l23-0-3', headIndex: 0, originalPitch: 'ab/2', pitch: 'a/2', finger: '4' },
  { kind: 'add-tie', from: 'r25-0-15', to: 'r26-0-0', fromHead: 0, toHead: 0 },
  { kind: 'add-tie', from: 'r26-0-15', to: 'r27-0-0', fromHead: 0, toHead: 0 },
];

function attachmentsFor(voices: readonly (readonly [string, string])[]): NoteAttachment[] {
  return voices.flatMap(([voice, sequence]) =>
    sequence.split(' ').flatMap((fingers, event) =>
      fingers === '-' ? [] : [...fingers].flatMap((finger, headIndex) => finger === '_' ? [] : [{
        kind: 'fingering',
        noteId: `${voice}-${event}`,
        headIndex,
        finger,
        position: voice.startsWith('l') ? 'below' : 'above',
      }])
    )
  );
}

export function loadTorrentFingerings(imported: Song, stored: Song | null): Song {
  let song = stored ? mergeImportedSongPreservingUserFingers(stored, imported) : imported;
  const extras = { ...song.header.extras, ...stored?.header.extras };
  if (!extras.torrentPageOneFingeringSeeded) {
    song = seedUserFingersFromAttachments(song, attachmentsFor(pageOneVoices)).song;
    extras.torrentPageOneFingeringSeeded = true;
  }
  if (!extras.torrentPageTwoFingeringSeeded) {
    song = seedUserFingersFromAttachments(song, attachmentsFor(pageTwoVoices)).song;
    song.header.playingVersionEdits = [...(song.header.playingVersionEdits ?? []), ...measureFourEdits];
    extras.torrentPageTwoFingeringSeeded = true;
  }
  if (!extras.torrentPageThreeFingeringSeeded) {
    song = seedUserFingersFromAttachments(song, attachmentsFor(pageThreeVoices)).song;
    song.header.playingVersionEdits = [...(song.header.playingVersionEdits ?? []), ...measureElevenEdits];
    extras.torrentPageThreeFingeringSeeded = true;
  }
  if (!extras.torrentM16TieSeeded) {
    song.header.playingVersionEdits = [
      ...(song.header.playingVersionEdits ?? []),
      // Sustain C♯5 over the barline into the upper head of the opening M16 chord.
      { kind: 'add-tie', from: 'r15-0-3', to: 'r16-0-0', fromHead: 0, toHead: 1 },
    ];
    extras.torrentM16TieSeeded = true;
  }
  if (!extras.torrentPageFourFingeringSeeded) {
    song = seedUserFingersFromAttachments(song, attachmentsFor(pageFourVoices)).song;
    extras.torrentPageFourFingeringSeeded = true;
  }
  if (!extras.torrentPageFiveFingeringSeeded) {
    song = seedUserFingersFromAttachments(song, attachmentsFor(pageFiveVoices)).song;
    song.header.playingVersionEdits = [...(song.header.playingVersionEdits ?? []), ...pageFiveEdits];
    extras.torrentPageFiveFingeringSeeded = true;
  }
  song.header.extras = extras;
  return song;
}
