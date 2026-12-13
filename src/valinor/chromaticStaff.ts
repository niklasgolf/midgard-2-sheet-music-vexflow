import { Barline, BarlineType, Category, Dot, GraceNoteGroup, isStaveNote, type Stave, type StaveNote } from '../midgard/engine';
import { Tables } from '../midgard/engine/tables';
import type { EasyScoreComposition } from '../midgard/engine/easyscore/composition';
import { MIDI_F3, MIDI_G4 } from '../midgard/specialStaff/geometry';
import { midgardLedgerKind } from '../midgard/specialStaff/ledgerLines';
import { midiFromKey } from '../midgard/specialStaff/pitch';

const PITCHES_PER_OCTAVE = 12;
const F = 5;
export const DEFAULT_STAFF_COLOR_LEVEL = 5;
export const VALINOR_STAFF_PALETTES = [
  { treble: '#E9E9FF', bass: '#FFE7E7', extension: '#FFF8E0' },
  { treble: '#E1E3FF', bass: '#FFDDDE', extension: '#FFF3CC' },
  { treble: '#D8DDFF', bass: '#FFD2D5', extension: '#FFEDB7' },
  { treble: '#DADEF5', bass: '#F4D6D8', extension: '#F9EDCB' },
  { treble: '#DCDEEA', bass: '#E9D9DA', extension: '#F4EDDD' },
] as const;

type StaffPalette = (typeof VALINOR_STAFF_PALETTES)[number];
const CAMELOT_BAND_FILL = '#DDF1DB';
const STAFF_LINE_INK = '#000000';
const LEDGER_END_PADDING = 7;
const LEDGER_LINE_WIDTH = 2.4;
const DURATION_DOT_CLEARANCE = 4;
const DURATION_DOT_SCALE = 1.2;
const BARLINE_COLOR = '#A4C8A0';
const BARLINE_WIDTH = 4;
const BAND_EDGE_REACH_SEMITONES = 1;
const LEDGER_LINES_BETWEEN_STAVES = 6;
const COMPACT_LEDGER_LINES = 2;
const BASS_OCTAVE = Math.floor(MIDI_F3 / PITCHES_PER_OCTAVE);
const TREBLE_OCTAVE = Math.floor(MIDI_G4 / PITCHES_PER_OCTAVE);

interface StaffBands {
  anchorPitch: number;
  anchorLine: number;
  first: number;
  last: number;
  pitches: number[];
  omittedLow: boolean;
  omittedHigh: boolean;
  omittedBlue: boolean;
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

const SPARSE_BAND_MAX_HEADS = 2;
const EMERGENCY_MAX_LEDGER_LINES = 4;

/** Draw the intervening chromatic lines only beside the pitch they explain. */
function exteriorLedgers(midi: number, edge: number, direction: -1 | 1): number[] {
  const end = midi + (midi % 12 === 2 ? direction : 0);
  const ledgers: number[] = [];
  for (let p = edge + direction; direction * (end - p) >= 0; p += direction) {
    if (p % 12 % 2 === 1) ledgers.push(p);
  }
  return ledgers;
}

function omitSparseOuterBands(bands: StaffBands, color: 'red' | 'blue'): void {
  const maxHeads = color === 'blue' ? 1 : SPARSE_BAND_MAX_HEADS;
  const clefOctave = Math.floor(bands.anchorPitch / PITCHES_PER_OCTAVE);
  const canOmit = (octave: number) =>
    octave !== clefOctave && (octave === BASS_OCTAVE || octave === TREBLE_OCTAVE) === (color === 'blue');
  const first = bands.first;
  const last = bands.last;
  if (bands.first < bands.last && canOmit(bands.first)) {
    const nextEdge = (bands.first + 1) * PITCHES_PER_OCTAVE + F;
    const demand = bands.pitches.filter((midi) => midi <= bands.first * PITCHES_PER_OCTAVE + F + 7);
    if (demand.length <= maxHeads &&
        demand.every((midi) => exteriorLedgers(midi, nextEdge, -1).length <= EMERGENCY_MAX_LEDGER_LINES)) {
      bands.first++;
      bands.omittedLow = true;
    }
  }
  if (bands.last > bands.first && canOmit(bands.last)) {
    const nextEdge = (bands.last - 1) * PITCHES_PER_OCTAVE + F + 6;
    const demand = bands.pitches.filter((midi) => midi >= bands.last * PITCHES_PER_OCTAVE + F - 1);
    if (demand.length <= maxHeads &&
        demand.every((midi) => exteriorLedgers(midi, nextEdge, 1).length <= EMERGENCY_MAX_LEDGER_LINES)) {
      bands.last--;
      bands.omittedHigh = true;
    }
  }
  if (color === 'blue' && (bands.first !== first || bands.last !== last)) bands.omittedBlue = true;
}

function ledgerLinesForPitch(bands: StaffBands, midi: number): readonly number[] {
  const line = pitchLine(bands, midi);
  const lowestBandLine = bands.first * PITCHES_PER_OCTAVE + F;
  const highestBandLine = bands.last * PITCHES_PER_OCTAVE + F + 6;
  if (bands.omittedLow && midi < lowestBandLine)
    return exteriorLedgers(midi, lowestBandLine, -1).map((p) => pitchLine(bands, p));
  if (bands.omittedHigh && midi > highestBandLine)
    return exteriorLedgers(midi, highestBandLine, 1).map((p) => pitchLine(bands, p));

  const kind = midgardLedgerKind(midi);
  if (kind === 'none') return [];
  if (kind === 'pair') return [line - 0.5, line + 0.5];
  const pitchClass = midi % 12;
  if (pitchClass === 3 && midi > highestBandLine) return [line, line - 1];
  if (pitchClass === 1 && midi < lowestBandLine) return [line, line + 1];
  return [line];
}

function remapNote(note: StaveNote, bands: StaffBands): void {
  const pitches: number[] = [];
  if (!note.isRest()) {
    const duration = Tables.sanitizeDuration(note.getDuration());
    // The column rotation turns the renderer's X axis into the reading direction.
    note.solidNoteheadWidthScale = duration === '2' ? 1.5 : duration === '1' ? 2 : 1;
    for (const [index, key] of note.keys.entries()) {
      const midi = midiFromKey(key);
      pitches.push(midi);
      bands.pitches.push(midi);
      note.setKeyLine(index, pitchLine(bands, midi));
      // Count the notehead reaching the edge from the adjacent semitone space.
      const bottomPitch = midi - BAND_EDGE_REACH_SEMITONES;
      const topPitch = midi + BAND_EDGE_REACH_SEMITONES;
      bands.first = Math.min(bands.first, Math.ceil((bottomPitch - F - 6) / PITCHES_PER_OCTAVE));
      bands.last = Math.max(bands.last, Math.floor((topPitch - F) / PITCHES_PER_OCTAVE));
    }
  }

  note.renderOptions.strokePx = LEDGER_END_PADDING;
  note.setLedgerLineStyle({ ...note.getLedgerLineStyle(), lineWidth: LEDGER_LINE_WIDTH });
  // Read the band range after all heads on this staff have contributed to it.
  note.ledgerLinesForHead = (index) => {
    const midi = pitches[index];
    return midi === undefined ? [] : ledgerLinesForPitch(bands, midi);
  };
  const modifiers = note.getModifiers();
  for (let i = modifiers.length - 1; i >= 0; i--) {
    const modifier = modifiers[i];
    if (modifier.getCategory() === Category.Accidental) modifiers.splice(i, 1);
    if (modifier instanceof Dot && !note.isRest()) {
      modifier.setAppearance(DURATION_DOT_CLEARANCE, DURATION_DOT_SCALE);
    }
    if (modifier instanceof GraceNoteGroup) {
      for (const grace of modifier.getGraceNotes()) {
        if (isStaveNote(grace)) remapNote(grace, bands);
      }
    }
  }
}

function paintBands(stave: Stave, bands: StaffBands, palette: StaffPalette, camelot: boolean, treble: boolean): void {
  const context = stave.checkContext();
  context.save();
  const group = context.openGroup('valinor-chromatic-staff');
  if (bands.omittedLow || bands.omittedHigh) group?.setAttribute('data-emergency-ledgers', '');
  if (bands.omittedBlue) group?.setAttribute('data-emergency-blue-ledgers', '');
  const greenOctave = treble ? TREBLE_OCTAVE - 1 : BASS_OCTAVE + 1;
  const first = camelot && treble ? Math.min(bands.first, greenOctave) : bands.first;
  for (let octave = first; octave <= bands.last; octave++) {
    // The treble stave paints the shared middle band once for both hands.
    if (camelot && !treble && octave === greenOctave) continue;
    const low = octave * PITCHES_PER_OCTAVE + F;
    const { x, y, w, h } = bandBounds(stave, bands, low);
    const fill = camelot && octave === greenOctave ? CAMELOT_BAND_FILL
      : octave === BASS_OCTAVE ? palette.bass
      : octave === TREBLE_OCTAVE ? palette.treble
      : palette.extension;
    context.setFillStyle(fill);
    context.fillRect(x, y, w, h);
    context.setStrokeStyle(STAFF_LINE_INK);
    context.setLineWidth(0.65);
    for (let midi = low; midi <= low + 6; midi += 2) {
      const lineY = pitchY(stave, bands, midi);
      context.beginPath().moveTo(x, lineY).lineTo(x + w, lineY).stroke();
    }
  }
  context.closeGroup();
  context.restore();
}

function innerStaffLine(stave: Stave, bands: StaffBands, treble: boolean): number {
  const pitch = (treble ? bands.first : bands.last) * PITCHES_PER_OCTAVE + F + (treble ? 0 : 6);
  return pitchY(stave, bands, pitch);
}

function replacePlainBarlines(
  score: EasyScoreComposition,
  measureIndex: number,
  staffBands: WeakMap<Stave, StaffBands>
): void {
  const [upper, lower] = score.staves[measureIndex];
  for (const stave of [upper, lower]) {
    const [opening, closing] = stave.getModifiers(undefined, Category.Barline);
    for (const bar of [opening, closing]) {
      if (!(bar instanceof Barline)) continue;
      const draw = bar.draw.bind(bar);
      bar.draw = () => {
        const type = bar.getType();
        if (type !== BarlineType.SINGLE) draw();
        if (stave !== upper) return;

        const measure = measureIndex + 1;
        const row = score.sheet.getContinuousLayout()?.rows.find(({ measures }) => measures.includes(measure));
        const isOpening = bar === opening;
        const isColumnEdge = isOpening ? row?.measures[0] === measure : row?.measures.at(-1) === measure;
        if (isOpening ? !isColumnEdge : !isColumnEdge && type !== BarlineType.SINGLE) return;

        let top = innerStaffLine(upper, staffBands.get(upper)!, true);
        let bottom = innerStaffLine(lower, staffBands.get(lower)!, false);
        if (!isColumnEdge && row?.measures.includes(measure + 1)) {
          // A shared bar touches the nearest band on either side of the boundary.
          const [nextUpper, nextLower] = score.staves[measureIndex + 1];
          top = Math.max(top, innerStaffLine(nextUpper, staffBands.get(nextUpper)!, true));
          bottom = Math.min(bottom, innerStaffLine(nextLower, staffBands.get(nextLower)!, false));
        }
        const x = isOpening
          ? upper.getX()
          : upper.getX() + upper.getWidth() - (isColumnEdge ? BARLINE_WIDTH : BARLINE_WIDTH / 2);
        const context = upper.checkContext();
        context.save();
        const group = context.openGroup('valinor-barline');
        group?.setAttribute('data-barline-edge', isOpening ? 'top' : isColumnEdge ? 'bottom' : 'between');
        if (!isOpening) group?.setAttribute('data-closes-measure', String(measure));
        context.setFillStyle(BARLINE_COLOR);
        context.fillRect(x, top, BARLINE_WIDTH, bottom - top);
        context.closeGroup();
        context.restore();
      };
    }
  }
}

export function createChromaticStaves(palette: StaffPalette, camelot: boolean) {
  const staffBands = new WeakMap<Stave, StaffBands>();

  function innerLineOffset(stave: Stave, treble: boolean): number {
    return innerStaffLine(stave, staffBands.get(stave)!, treble) - stave.getY();
  }

  function camelotStaffDistance(upper: readonly Stave[], lower: readonly Stave[]): number {
    const treble = upper[0];
    const bass = lower[0];
    const trebleEdge = pitchY(treble, staffBands.get(treble)!, TREBLE_OCTAVE * PITCHES_PER_OCTAVE + F) - treble.getY();
    const bassEdge = pitchY(bass, staffBands.get(bass)!, BASS_OCTAVE * PITCHES_PER_OCTAVE + F + 6) - bass.getY();
    // Two intervening lines on either side of a four-line center band.
    const gap = 2 * (COMPACT_LEDGER_LINES + 1) + 3;
    return trebleEdge - bassEdge + gap * treble.getSpacingBetweenLines();
  }

  return {
    fixedStaffDistance: camelot ? camelotStaffDistance : undefined,
    minimumStaffDistance(upper: readonly Stave[], lower: readonly Stave[]): number {
      const upperEdge = Math.max(...upper.map((stave) => innerLineOffset(stave, true)));
      const lowerEdge = Math.min(...lower.map((stave) => innerLineOffset(stave, false)));
      return upperEdge - lowerEdge + (LEDGER_LINES_BETWEEN_STAVES + 1) * upper[0].getSpacingBetweenLines();
    },
    compactStaffDistance(upper: readonly Stave[], lower: readonly Stave[]): number {
      // Both arrays follow the same measure slots. Compare only staff bands that face each other.
      return Math.max(...upper.map((stave, index) =>
        innerLineOffset(stave, true) - innerLineOffset(lower[index], false) +
        (COMPACT_LEDGER_LINES + 1) * stave.getSpacingBetweenLines()
      ));
    },
    prepareScore(score: EasyScoreComposition, emergencyMeasures: Readonly<Partial<Record<'red' | 'blue', ReadonlySet<number>>>>): void {
      for (const [measureIndex, staves] of score.staves.entries()) {
        staves.forEach((stave, index) => {
          const treble = index === 0;
          const clefOctave = treble ? TREBLE_OCTAVE : BASS_OCTAVE;
          const bands = {
            anchorPitch: treble ? MIDI_G4 : MIDI_F3,
            anchorLine: treble ? 3 : 1,
            first: clefOctave,
            last: clefOctave,
            pitches: [],
            omittedLow: false,
            omittedHigh: false,
            omittedBlue: false,
          };
          staffBands.set(stave, bands);
          stave.setConfigForLines(stave.getConfigForLines().map(() => ({ visible: false })));
          const nativeDraw = stave.draw.bind(stave);
          stave.draw = () => {
            paintBands(stave, bands, palette, camelot, treble);
            nativeDraw();
          };
        });
        if (staves.length === 2) replacePlainBarlines(score, measureIndex, staffBands);
      }
      for (const measure of score.notes) {
        for (const note of measure.flat(2)) {
          if (!isStaveNote(note)) continue;
          const stave = note.getStave();
          const bands = stave && staffBands.get(stave);
          if (bands) remapNote(note, bands);
        }
      }
      for (const color of ['red', 'blue'] as const) {
        for (const measure of emergencyMeasures[color] ?? []) {
          for (const stave of score.staves[measure - 1]) omitSparseOuterBands(staffBands.get(stave)!, color);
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
