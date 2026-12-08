import { Category, GraceNoteGroup, isStaveNote, type Stave, type StaveNote } from '../midgard/engine';
import type { EasyScoreComposition } from '../midgard/engine/easyscore/composition';
import { MIDGARD_BLUE, MIDGARD_LINE, MIDGARD_PINK, MIDI_F3, MIDI_G4 } from '../midgard/specialStaff/geometry';
import { midgardLedgerKind } from '../midgard/specialStaff/ledgerLines';
import { midiFromKey } from '../midgard/specialStaff/pitch';

const PITCHES_PER_OCTAVE = 12;
const F = 5;
const BAND_EDGE_REACH_SEMITONES = 1;
const LEDGER_LINES_BETWEEN_STAVES = 6;
const BLUE_OCTAVES = [Math.floor(MIDI_F3 / PITCHES_PER_OCTAVE), Math.floor(MIDI_G4 / PITCHES_PER_OCTAVE)];

interface StaffBands {
  anchorPitch: number;
  anchorLine: number;
  first: number;
  last: number;
}

function pitchLine(bands: StaffBands, midi: number): number {
  return 5 - bands.anchorLine + (midi - bands.anchorPitch) / 2;
}

function pitchY(stave: Stave, bands: StaffBands, midi: number): number {
  return stave.getYForNote(pitchLine(bands, midi));
}

function bandBounds(stave: Stave, bands: StaffBands, low: number) {
  const top = pitchY(stave, bands, low + 6);
  return { x: stave.getX(), y: top, w: stave.getWidth(), h: pitchY(stave, bands, low) - top };
}

function ledgerLinesForPitch(bands: StaffBands, midi: number): readonly number[] {
  const line = pitchLine(bands, midi);
  const kind = midgardLedgerKind(midi);
  if (kind === 'none') return [];
  if (kind === 'pair') return [line - 0.5, line + 0.5];

  const pitchClass = midi % PITCHES_PER_OCTAVE;
  const lowestBandLine = bands.first * PITCHES_PER_OCTAVE + F;
  const highestBandLine = bands.last * PITCHES_PER_OCTAVE + F + 6;
  if (pitchClass === 3 && midi > highestBandLine) return [line, line - 1];
  if (pitchClass === 1 && midi < lowestBandLine) return [line, line + 1];
  return [line];
}

function remapNote(note: StaveNote, bands: StaffBands): void {
  const pitches: number[] = [];
  if (!note.isRest()) {
    for (const [index, key] of note.keys.entries()) {
      const midi = midiFromKey(key);
      pitches.push(midi);
      note.setKeyLine(index, pitchLine(bands, midi));
      // Count the notehead reaching the edge from the adjacent semitone space.
      const bottomPitch = midi - BAND_EDGE_REACH_SEMITONES;
      const topPitch = midi + BAND_EDGE_REACH_SEMITONES;
      bands.first = Math.min(bands.first, Math.ceil((bottomPitch - F - 6) / PITCHES_PER_OCTAVE));
      bands.last = Math.max(bands.last, Math.floor((topPitch - F) / PITCHES_PER_OCTAVE));
    }
  }

  // Read the band range after all heads on this staff have contributed to it.
  note.ledgerLinesForHead = (index) => {
    const midi = pitches[index];
    return midi === undefined ? [] : ledgerLinesForPitch(bands, midi);
  };
  const modifiers = note.getModifiers();
  for (let i = modifiers.length - 1; i >= 0; i--) {
    const modifier = modifiers[i];
    if (modifier.getCategory() === Category.Accidental) modifiers.splice(i, 1);
    if (modifier instanceof GraceNoteGroup) {
      for (const grace of modifier.getGraceNotes()) {
        if (isStaveNote(grace)) remapNote(grace, bands);
      }
    }
  }
}

function paintBands(stave: Stave, bands: StaffBands): void {
  const context = stave.checkContext();
  context.save();
  context.openGroup('valinor-chromatic-staff');
  for (let octave = bands.first; octave <= bands.last; octave++) {
    const low = octave * PITCHES_PER_OCTAVE + F;
    const { x, y, w, h } = bandBounds(stave, bands, low);
    context.setFillStyle(BLUE_OCTAVES.includes(octave) ? MIDGARD_BLUE : MIDGARD_PINK);
    context.fillRect(x, y, w, h);
    context.setStrokeStyle(MIDGARD_LINE);
    context.setLineWidth(0.65);
    for (let midi = low; midi <= low + 6; midi += 2) {
      const lineY = pitchY(stave, bands, midi);
      context.beginPath().moveTo(x, lineY).lineTo(x + w, lineY).stroke();
    }
  }
  context.closeGroup();
  context.restore();
}

export function createChromaticStaves() {
  const staffBands = new WeakMap<Stave, StaffBands>();

  return {
    minimumStaffDistance(upper: readonly Stave[], lower: readonly Stave[]): number {
      const upperEdge = Math.max(...upper.map((stave) => {
        const bands = staffBands.get(stave)!;
        return pitchY(stave, bands, bands.first * PITCHES_PER_OCTAVE + F) - stave.getY();
      }));
      const lowerEdge = Math.min(...lower.map((stave) => {
        const bands = staffBands.get(stave)!;
        return pitchY(stave, bands, bands.last * PITCHES_PER_OCTAVE + F + 6) - stave.getY();
      }));
      const gap = (LEDGER_LINES_BETWEEN_STAVES + 1) * upper[0].getSpacingBetweenLines();
      return upperEdge - lowerEdge + gap;
    },
    prepareScore(score: EasyScoreComposition): void {
      for (const staves of score.staves) {
        staves.forEach((stave, index) => {
          const treble = index === 0;
          const clefOctave = treble ? BLUE_OCTAVES[1] : BLUE_OCTAVES[0];
          const bands = {
            anchorPitch: treble ? MIDI_G4 : MIDI_F3,
            anchorLine: treble ? 3 : 1,
            first: clefOctave,
            last: clefOctave,
          };
          staffBands.set(stave, bands);
          stave.setConfigForLines(stave.getConfigForLines().map(() => ({ visible: false })));
          const nativeDraw = stave.draw.bind(stave);
          stave.draw = () => {
            paintBands(stave, bands);
            nativeDraw();
          };
        });
      }
      for (const measure of score.notes) {
        for (const note of measure.flat(2)) {
          if (!isStaveNote(note)) continue;
          const stave = note.getStave();
          const bands = stave && staffBands.get(stave);
          if (bands) remapNote(note, bands);
        }
      }
    },
    inkBounds(stave: Stave) {
      const bands = staffBands.get(stave);
      if (!bands) return [];
      return [bands.first, bands.last].map((octave) => bandBounds(stave, bands, octave * PITCHES_PER_OCTAVE + F));
    },
  };
}
