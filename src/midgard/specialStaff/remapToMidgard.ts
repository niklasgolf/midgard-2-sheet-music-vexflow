/**
 * Remap VF StaveNotes onto the midGard chromatic staff (shared by M0 + ordinary).
 */

import {
  Category,
  GhostNote,
  isStaveNote,
  type StemmableNote,
} from '../engine';
import { midgardStaveLine } from './geometry';
import { specialStaffHandColor, type SpecialStaffHand } from './handColors';
import { installMidgardLedgerDrawing, tagSpecialStaffHand } from './ledgerLines';
import { midiFromKey } from './pitch';
import { chooseRestMidi } from './restPlacement';
import { layoutNoteY, type StaffLayout } from './staffLayout';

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
}

export function colorHandNotes(notes: StemmableNote[], hand: SpecialStaffHand): void {
  const color = specialStaffHandColor(hand);
  const style = { fillStyle: color, strokeStyle: color };
  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    note.setStyle(style);
    note.getBeam()?.setStyle(style);
    if (isStaveNote(note)) {
      for (const mod of note.getModifiers()) {
        const cat = mod.getCategory();
        if (cat === Category.Dot || cat === Category.Flag) {
          mod.setStyle(style);
        }
      }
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
  return occupiedYs;
}
