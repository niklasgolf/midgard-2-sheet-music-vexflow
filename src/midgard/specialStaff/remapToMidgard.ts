/**
 * Remap VF StaveNotes onto the midGard chromatic staff (shared by M0 + ordinary).
 */

import {
  Category,
  GhostNote,
  GraceNoteGroup,
  isStaveNote,
  Stem,
  type StemmableNote,
} from '../engine';
import type { SerializableVoiceSpec } from '../song/types';
import { isMidgardOmittedHold } from './consolidateSameKeyHolds';
import { midgardStaveLine } from './geometry';
import type { SpecialStaffHand } from './handColors';
import { installMidgardLedgerDrawing, tagSpecialStaffHand } from './ledgerLines';
import { midiFromKey } from './pitch';
import {
  buildMidgardFingeringLookup,
  colorHandNotes,
  polishMidgardNoteheadOutlines,
  type MidgardFingeringLookup,
} from './notePresentation';
import { chooseRestMidi } from './restPlacement';
import { layoutNoteY, type StaffLayout } from './staffLayout';

export {
  buildMidgardFingeringLookup,
  colorHandNotes,
  polishMidgardNoteheadOutlines,
  type MidgardFingeringLookup,
};

/**
 * midGard-only: left-hand (green) voices always engrave with downward stems.
 * Clears Song stemOverrides so no traditional up-stem preference leaks through.
 * Traditional engravers never call this — Song data stays unchanged.
 */
export function midgardLeftHandVoiceSpec(
  voice: SerializableVoiceSpec
): SerializableVoiceSpec {
  return { ...voice, stem: 'down', stemOverrides: undefined };
}

/**
 * Force every stemmed left-hand note/chord downward.
 * Preserves beams (setStemDirection clears them) so flags/beams stay attached.
 * Stemless notes (whole notes, etc.) and rests are left alone.
 */
export function forceLeftHandStemsDown(notes: StemmableNote[]): void {
  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    if (isMidgardOmittedHold(note)) continue;
    if (!isStaveNote(note) || note.isRest() || !note.hasStem()) continue;
    const beam = note.getBeam();
    note.setStemDirection(Stem.DOWN, /* autoStem */ false);
    if (beam) note.setBeam(beam);
  }
}

function stripAccidentals(note: StemmableNote): void {
  if (!isStaveNote(note)) return;
  const mods = note.getModifiers();
  for (let i = mods.length - 1; i >= 0; i--) {
    if (mods[i]?.getCategory() === Category.Accidental) {
      mods.splice(i, 1);
    }
  }
}

/**
 * Remap one note/rest onto midGard lines.
 * Pitched notes append their layout Y to `occupiedYs` for rest avoidance.
 */
export function remapNoteToMidgard(
  note: StemmableNote,
  hand: SpecialStaffHand,
  layout: StaffLayout,
  occupiedYs: number[]
): void {
  if (note instanceof GhostNote) return;
  if (isMidgardOmittedHold(note)) return;
  if (!isStaveNote(note)) return;

  if (note.isRest()) {
    const restMidi = chooseRestMidi({ layout, hand, occupiedYs });
    note.setKeyLine(0, midgardStaveLine(restMidi));
    note.setAttribute('data-rest-midi', String(restMidi));
    stripAccidentals(note);
    note.getLedgerLines = () => [];
    tagSpecialStaffHand(note, hand);
    return;
  }

  const clef = hand === 'right' ? 'treble' : 'bass';
  for (let i = 0; i < note.keys.length; i++) {
    const key = note.keys[i]!;
    const midi = midiFromKey(key, clef);
    note.setKeyLine(i, midgardStaveLine(midi));
    note.setAttribute(`data-midi-${i}`, String(midi));
    occupiedYs.push(layoutNoteY(midi, layout));
  }
  stripAccidentals(note);
  tagSpecialStaffHand(note, hand);
  installMidgardLedgerDrawing(note, layout.yOffset);
  for (const modifier of note.getModifiers()) {
    if (!(modifier instanceof GraceNoteGroup)) continue;
    modifier.setSlurVisible(false);
    for (const grace of modifier.getGraceNotes()) {
      if (!isStaveNote(grace)) continue;
      remapNoteToMidgard(grace, hand, layout, occupiedYs);
      if (hand === 'left') forceLeftHandStemsDown([grace]);
    }
  }
}

/** Remap RH then LH so rests see already-placed pitched note Ys. */
export function remapMeasureHandsToMidgard(
  rhNotes: StemmableNote[],
  lhNotes: StemmableNote[],
  layout: StaffLayout
): number[] {
  const occupiedYs: number[] = [];
  for (const n of rhNotes) remapNoteToMidgard(n, 'right', layout, occupiedYs);
  for (const n of lhNotes) remapNoteToMidgard(n, 'left', layout, occupiedYs);
  // Reinforce green-voice stem policy after remap (beams already built).
  forceLeftHandStemsDown(lhNotes);
  return occupiedYs;
}
