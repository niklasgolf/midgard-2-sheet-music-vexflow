/**
 * Dev-only Étude Op. 10 No. 3 fingering sample (M0–M5), transferred from
 * public/etude-fingering-page-1.json matched to Song onsets / pitches / heads.
 *
 * Old photo color → finger → new fill:
 *   grey   → 1 → violet     #8A2BE2
 *   white  → 2 → light blue #B6DDFE
 *   blue   → 3 → green      #36C236
 *   yellow → 4 → orange     #FFA51F
 *   red    → 5 → crimson    #DC143C
 * New pure white #FFFFFF = undecided (not old finger 2).
 *
 * M6 is null in the JSON and left undecided. Same-key consolidations: both
 * Song events for one physical press carry the player's finger so the
 * retained visible head is correct.
 */

import type { NoteAttachment, Song } from '../song/types';

/** JSON-matched attachments for the M0–M5 sample (M6+ undecided). */
export const ETUDE_OPENING_FINGERINGS: readonly NoteAttachment[] = [
  // ——— M0 ———
  { noteId: 'r0-0-0', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @0/16
  // ——— M1 ———
  { noteId: 'r1-0-0', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // E4 @0/16
  { noteId: 'r1-0-1', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // D#4 @2/16
  { noteId: 'r1-0-2', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // E4 @3/16
  { noteId: 'r1-0-3', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // D#4 @4/16
  { noteId: 'r1-0-3', kind: 'fingering', finger: '5', position: 'above', headIndex: 1 }, // F#4 @4/16
  { noteId: 'r1-1-0', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @0/16
  { noteId: 'r1-1-1', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @1/16
  { noteId: 'r1-1-2', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @2/16
  { noteId: 'r1-1-3', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @3/16
  { noteId: 'r1-1-4', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @4/16
  { noteId: 'r1-1-5', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @5/16
  { noteId: 'r1-1-6', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @6/16
  { noteId: 'r1-1-7', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @7/16
  { noteId: 'l1-0-0', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @0/16
  { noteId: 'l1-0-1', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @1/16
  { noteId: 'l1-0-2', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @3/16
  { noteId: 'l1-0-3', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @4/16
  { noteId: 'l1-0-4', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @5/16
  { noteId: 'l1-0-5', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @7/16
  { noteId: 'l1-1-0', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @0/16
  { noteId: 'l1-1-1', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @4/16
  // ——— M2 ———
  { noteId: 'r2-0-0', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // held F#4
  { noteId: 'r2-0-1', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // G#4 @1/16
  { noteId: 'r2-0-2', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // G#4 @2/16
  { noteId: 'r2-0-3', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // F#4 @3/16
  { noteId: 'r2-0-4', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // E4 @4/16
  { noteId: 'r2-0-4', kind: 'fingering', finger: '5', position: 'above', headIndex: 1 }, // G#4 @4/16
  { noteId: 'r2-1-0', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @0/16
  { noteId: 'r2-1-1', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @1/16
  { noteId: 'r2-1-2', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @2/16
  { noteId: 'r2-1-3', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @3/16
  { noteId: 'r2-1-4', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @4/16
  { noteId: 'r2-1-5', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @5/16
  { noteId: 'r2-1-6', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @6/16
  { noteId: 'r2-1-7', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @7/16
  { noteId: 'r2-2-0', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // held D#4
  { noteId: 'r2-2-1', kind: 'fingering', finger: '3', position: 'above', headIndex: 0 }, // D#4 @2/16
  { noteId: 'l2-0-0', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @0/16
  { noteId: 'l2-0-1', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @1/16
  { noteId: 'l2-0-2', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @3/16
  { noteId: 'l2-0-3', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @4/16
  { noteId: 'l2-0-4', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @5/16
  { noteId: 'l2-0-5', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @7/16
  { noteId: 'l2-1-0', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @0/16
  { noteId: 'l2-1-1', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @4/16
  // ——— M3 ———
  { noteId: 'r3-0-0', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // held G#4
  { noteId: 'r3-0-1', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // A4 @1/16
  { noteId: 'r3-0-2', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // A4 @2/16
  { noteId: 'r3-0-3', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // G#4 @3/16
  { noteId: 'r3-0-4', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // C#5 @4/16
  { noteId: 'r3-0-5', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // B4 @7/16
  { noteId: 'r3-1-0', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @0/16
  { noteId: 'r3-1-1', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // E4 @1/16
  { noteId: 'r3-1-2', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @2/16
  { noteId: 'r3-1-3', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // E4 @3/16
  { noteId: 'r3-1-4', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // D#4 @4/16
  { noteId: 'r3-1-5', kind: 'fingering', finger: '3', position: 'above', headIndex: 0 }, // A4 @5/16
  { noteId: 'r3-1-6', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @6/16
  { noteId: 'r3-1-7', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // D#4 @7/16
  { noteId: 'l3-0-0', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @0/16
  { noteId: 'l3-0-1', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @1/16
  { noteId: 'l3-0-2', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @3/16
  { noteId: 'l3-0-3', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @4/16
  { noteId: 'l3-0-4', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @5/16
  { noteId: 'l3-0-5', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @7/16
  { noteId: 'l3-1-0', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @0/16
  { noteId: 'l3-1-1', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @4/16
  // ——— M4 ———
  { noteId: 'r4-0-0', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // A4 @0/16
  { noteId: 'r4-0-1', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // G#4 @1/16
  { noteId: 'r4-0-2', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // D#4 @2/16
  { noteId: 'r4-0-3', kind: 'fingering', finger: '3', position: 'above', headIndex: 0 }, // E4 @3/16
  { noteId: 'r4-0-4', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // F#4 @4/16
  { noteId: 'r4-1-0', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @0/16
  { noteId: 'r4-1-1', kind: 'fingering', finger: '3', position: 'above', headIndex: 0 }, // E4 @1/16
  { noteId: 'r4-1-2', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @2/16
  { noteId: 'r4-1-3', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @3/16
  { noteId: 'r4-1-4', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @4/16
  { noteId: 'r4-1-4', kind: 'fingering', finger: '2', position: 'above', headIndex: 1 }, // C#4 @4/16
  { noteId: 'r4-1-5', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @5/16
  { noteId: 'r4-1-5', kind: 'fingering', finger: '3', position: 'above', headIndex: 1 }, // D#4 @5/16
  { noteId: 'r4-1-6', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @6/16
  { noteId: 'r4-1-6', kind: 'fingering', finger: '2', position: 'above', headIndex: 1 }, // C#4 @6/16
  { noteId: 'r4-1-7', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @7/16
  { noteId: 'r4-1-7', kind: 'fingering', finger: '3', position: 'above', headIndex: 1 }, // D#4 @7/16
  { noteId: 'l4-0-0', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @0/16
  { noteId: 'l4-0-1', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @1/16
  { noteId: 'l4-0-2', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @3/16
  { noteId: 'l4-0-3', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @4/16
  { noteId: 'l4-0-4', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @5/16
  { noteId: 'l4-0-5', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @7/16
  { noteId: 'l4-1-0', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @0/16
  { noteId: 'l4-1-1', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @4/16
  // ——— M5 ———
  { noteId: 'r5-0-0', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // held F#4
  { noteId: 'r5-0-1', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // G#4 @1/16
  { noteId: 'r5-0-2', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // G#4 @2/16
  { noteId: 'r5-0-3', kind: 'fingering', finger: '4', position: 'above', headIndex: 0 }, // F#4 @3/16
  { noteId: 'r5-0-4', kind: 'fingering', finger: '5', position: 'above', headIndex: 0 }, // E4 @4/16
  { noteId: 'r5-1-0', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @0/16
  { noteId: 'r5-1-0', kind: 'fingering', finger: '2', position: 'above', headIndex: 1 }, // C#4 @0/16
  { noteId: 'r5-1-1', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @1/16
  { noteId: 'r5-1-1', kind: 'fingering', finger: '3', position: 'above', headIndex: 1 }, // D#4 @1/16
  { noteId: 'r5-1-2', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // A3 @2/16
  { noteId: 'r5-1-2', kind: 'fingering', finger: '2', position: 'above', headIndex: 1 }, // C#4 @2/16
  { noteId: 'r5-1-3', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // B3 @3/16
  { noteId: 'r5-1-3', kind: 'fingering', finger: '3', position: 'above', headIndex: 1 }, // D#4 @3/16
  { noteId: 'r5-1-4', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @4/16
  { noteId: 'r5-1-5', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @5/16
  { noteId: 'r5-1-6', kind: 'fingering', finger: '1', position: 'above', headIndex: 0 }, // G#3 @6/16
  { noteId: 'r5-1-7', kind: 'fingering', finger: '2', position: 'above', headIndex: 0 }, // B3 @7/16
  { noteId: 'l5-0-0', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @0/16
  { noteId: 'l5-0-1', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @1/16
  { noteId: 'l5-0-2', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @3/16
  { noteId: 'l5-0-3', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @4/16
  { noteId: 'l5-0-4', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @5/16
  { noteId: 'l5-0-5', kind: 'fingering', finger: '1', position: 'below', headIndex: 0 }, // B2 @7/16
  { noteId: 'l5-1-0', kind: 'fingering', finger: '5', position: 'below', headIndex: 0 }, // B1 @0/16
  { noteId: 'l5-1-1', kind: 'fingering', finger: '3', position: 'below', headIndex: 0 }, // E2 @4/16
];

/** Attach the opening sample without inventing fingerings beyond the JSON match. */
export function withEtudeOpeningFingerings(song: Song): Song {
  const existing = song.music.composition.noteAttachments ?? [];
  return {
    ...song,
    music: {
      ...song.music,
      composition: {
        ...song.music.composition,
        noteAttachments: [...existing, ...ETUDE_OPENING_FINGERINGS],
      },
    },
  };
}
