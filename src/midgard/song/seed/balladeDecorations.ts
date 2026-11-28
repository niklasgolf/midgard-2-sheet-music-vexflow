/**
 * Ballade No. 3 musical decorations from VexFlow 5.11.0 tests/scores/ballade.js,
 * expressed with stable note IDs (r|l){bar}-{voice}-{noteIndex} — not index triples.
 *
 * Excludes page pixel baselines, system-break partial-tie geometry, and title block coords.
 */

import type {
  NoteAttachment,
  SerializableComposeSpan,
  SerializableContinuousSpan,
  SerializableInlineOssia,
} from '../types';
import { noteId } from './easyScoreIds';

const r = (bar: number, i: number, v = 0) => noteId('r', bar, v, i);
const l = (bar: number, i: number, v = 0) => noteId('l', bar, v, i);

/** Continuous / compose relationship spans (musical). */
export function balladeContinuousSpans(): SerializableContinuousSpan[] {
  const spans: SerializableContinuousSpan[] = [];
  let n = 0;
  const slur = (from: string, to: string, side: 'above' | 'below') => {
    spans.push({ kind: 'slur', id: `slur-${n++}`, from, to, side });
  };
  const tie = (from: string, to: string, fromHead?: number, toHead?: number) => {
    const s: SerializableContinuousSpan = {
      kind: 'tie',
      id: `tie-${n++}`,
      from,
      to,
      ...(fromHead !== undefined ? { fromHead } : {}),
      ...(toHead !== undefined ? { toHead } : {}),
    };
    spans.push(s);
  };

  // From decorate() — phrase slurs / ties (logical endpoints; system-break splitting deferred to Phase D).
  slur(r(1, 0), r(2, 2), 'above');
  slur(l(1, 0), l(2, 2), 'below');
  tie(r(2, 2), r(3, 0), 2, 0);
  tie(r(3, 0), r(4, 0), 0, 3);
  slur(l(3, 0), l(4, 3), 'above');
  slur(r(5, 0), r(6, 2), 'above');
  tie(r(5, 0), r(6, 0), 0, 1);
  slur(l(5, 0), l(6, 2), 'below');
  // chordTie(6, 2, 0, [0,1,2]) → logical tie across bars 6→7
  tie(r(6, 2), r(7, 0), 0, 0);
  tie(r(6, 2), r(7, 0), 1, 1);
  tie(r(6, 2), r(7, 0), 2, 2);
  // left hand partial ties around system edge bars 6–7 — store logical continuity
  tie(l(6, 2), l(7, 0), 0, 0);
  tie(l(7, 0), l(7, 1), 0, 0);
  slur(r(7, 0), r(8, 2), 'above');
  slur(l(7, 2), l(8, 2), 'above');

  for (let bar = 9; bar <= 24; bar++) {
    if (bar <= 16) slur(l(bar, 2), l(bar, bar === 13 || bar === 14 ? 4 : 3), 'above');
    else if (bar <= 20) slur(l(bar, 2), l(bar, 3), 'below');
    else slur(l(bar, 3), l(bar, 4), 'above');
  }

  slur(r(10, 0), r(10, 3), 'above');
  slur(r(11, 1), r(12, 5), 'above');
  slur(r(14, 0), r(14, 9), 'above');
  slur(r(15, 0), r(16, 5), 'above');
  slur(r(17, 2), r(18, 4), 'above');
  slur(r(19, 0), r(20, 5, 1), 'above');
  slur(r(21, 3), r(21, 6), 'above');
  slur(r(22, 2), r(22, 5), 'above');
  slur(r(23, 0, 1), r(24, 5, 1), 'above');

  for (const [bar, last] of [
    [15, 5],
    [16, 5],
  ] as const) {
    tie(r(bar, last), r(bar + 1, 0), 0, 0);
    tie(r(bar, last), r(bar + 1, 0), 1, 1);
  }

  for (const [bar, a, b] of [
    [10, 2, 3],
    [11, 1, 2],
    [11, 4, 5],
    [12, 1, 2],
    [12, 4, 5],
    [18, 1, 2],
    [21, 5, 6],
  ] as const) {
    slur(r(bar, a), r(bar, b), 'above');
  }

  tie(r(14, 9), r(15, 0), 0, 0);
  tie(r(14, 9), r(15, 0), 1, 1);
  tie(r(17, 2), r(17, 3), 0, 0);
  tie(r(17, 2), r(17, 3), 1, 1);
  tie(r(19, 2), r(19, 3), 0, 0);
  tie(r(21, 3), r(21, 4), 0, 0);
  tie(r(21, 3), r(21, 4), 1, 1);
  tie(r(21, 3), r(21, 4), 2, 2);
  tie(r(22, 2), r(22, 3), 0, 0);
  tie(r(22, 2), r(22, 3), 1, 1);
  tie(r(22, 2), r(22, 3), 2, 2);
  tie(r(23, 1), r(23, 2), 0, 0);

  // Pedals bars 9–24 (musical endpoints; layout baselines excluded).
  for (let bar = 9; bar <= 24; bar++) {
    const beforeRelease = bar === 13 || bar === 14 || bar >= 21 ? 3 : 2;
    spans.push({
      kind: 'pedal',
      id: `pedal-${bar}`,
      from: l(bar, 0),
      to: l(bar, beforeRelease),
      text: 'Ped.',
      pedalStyle: 'text',
    });
  }

  return spans;
}

/** Hairpins as compose spans (type 1 = cresc, 2 = decresc in VF StaveHairpin). */
export function balladeHairpinSpans(): SerializableComposeSpan[] {
  const CRESC = 1;
  const DECRESC = 2;
  const spans: SerializableComposeSpan[] = [];

  // Between-hand / special baselines → stored without absolute Y.
  spans.push({ kind: 'hairpin', from: l(5, 1), to: l(6, 0), type: CRESC, options: { height: 9 } });
  spans.push({ kind: 'hairpin', from: r(10, 2), to: r(10, 3), type: CRESC, options: { height: 9 } });
  spans.push({ kind: 'hairpin', from: r(18, 4), to: r(19, 1), type: CRESC, options: { height: 9 } });
  spans.push({ kind: 'hairpin', from: r(22, 4), to: r(23, 1, 1), type: CRESC, options: { height: 9 } });

  for (const [bar, a, b, growing, voice = 0] of [
    [1, 0, 4, true],
    [2, 0, 2, false],
    [7, 0, 4, true],
    [8, 0, 2, false],
    [14, 2, 7, true],
    [15, 0, 2, false],
    [16, 0, 2, false],
    [17, 1, 3, true],
    [19, 2, 3, false],
    [20, 4, 5, true, 1],
    [21, 5, 6, true],
  ] as Array<[number, number, number, boolean, number?]>) {
    spans.push({
      kind: 'hairpin',
      from: r(bar, a, voice),
      to: r(bar, b, voice),
      type: growing ? CRESC : DECRESC,
      options: { height: 8, ...(bar === 1 ? { leftShiftPx: 32 } : {}) },
    });
  }
  return spans;
}

export function balladeArticulationAttachments(): NoteAttachment[] {
  const out: NoteAttachment[] = [];
  for (let bar = 9; bar <= 24; bar++) {
    out.push({ noteId: l(bar, 0), kind: 'articulation', type: 'a.', position: 'above' });
  }
  for (const bar of [9, 10, 13, 14]) {
    out.push({ noteId: r(bar, 0), kind: 'articulation', type: 'a^', position: 'above' });
  }
  return out;
}

export function balladeStrokeAttachments(): NoteAttachment[] {
  return [
    { noteId: l(2, 2), kind: 'stroke', strokeType: 'ARPEGGIO_DIRECTIONLESS', allVoices: false },
    { noteId: r(6, 2, 0), kind: 'stroke', strokeType: 'ARPEGGIO_DIRECTIONLESS', allVoices: false },
    { noteId: r(15, 0, 0), kind: 'stroke', strokeType: 'ARPEGGIO_DIRECTIONLESS', allVoices: false },
    { noteId: r(19, 2, 1), kind: 'stroke', strokeType: 'ARPEGGIO_DIRECTIONLESS', allVoices: false },
  ];
}

/** Grace notes hosted on specific notes (musical). */
export function balladeGraceHosts(): { hostId: string; keys: string[]; clef: string }[] {
  return [
    { hostId: l(3, 3), keys: ['c/4'], clef: 'bass' },
    { hostId: r(22, 5), keys: ['eb/5', 'ab/5', 'eb/6'], clef: 'treble' },
  ];
}

export function balladeFingeringAttachments(): NoteAttachment[] {
  const out: NoteAttachment[] = [];
  // Upper: finger on top head (keys.length - 1) — stored as headIndex omitted → engraver uses top;
  // we store explicit headIndex where Ballade passed a voice, else omit (top head at render).
  const upper: Array<[number, number, string, number?]> = [
    [1, 0, '3'],
    [1, 3, '5'],
    [1, 4, '3'],
    [2, 2, '45'],
    [5, 0, '5'],
    [7, 1, '5'],
    [7, 2, '5'],
    [7, 4, '4'],
    [8, 1, '4'],
    [10, 2, '4'],
    [10, 3, '5'],
    [11, 1, '4'],
    [11, 2, '5'],
    [11, 4, '4'],
    [11, 5, '5'],
    [12, 1, '4'],
    [12, 2, '5'],
    [12, 4, '4'],
    [12, 5, '5'],
    [14, 2, '5'],
    [14, 3, '4'],
    [14, 5, '3'],
    [14, 9, '5'],
    [15, 1, '4'],
    [15, 2, '5'],
    [15, 4, '4'],
    [15, 5, '5'],
    [16, 1, '4'],
    [16, 2, '5'],
    [16, 4, '4'],
    [16, 5, '5'],
    [17, 1, '2'],
    [17, 4, '4'],
    [18, 1, '4'],
    [18, 2, '5'],
    [19, 0, '5'],
    [19, 1, '4'],
    [19, 2, '5'],
    [20, 1, '4', 1],
    [20, 4, '4', 1],
    [20, 5, '3', 1],
    [21, 5, '4'],
    [22, 5, '4'],
    [23, 0, '5', 1],
    [23, 4, '3', 1],
    [23, 5, '4', 1],
    [24, 4, '4', 1],
    [24, 5, '3', 1],
  ];
  for (const [bar, i, finger, voice] of upper) {
    out.push({
      noteId: r(bar, i, voice ?? 0),
      kind: 'fingering',
      finger,
      position: 'above',
      // Omit headIndex → engraver uses top chord head (Ballade: keys.length - 1).
    });
  }
  const lower: Array<[number, number, string]> = [
    [1, 1, '1'],
    [1, 3, '1'],
    [1, 4, '4'],
    [3, 0, '2'],
    [4, 2, '4'],
    [5, 0, '3'],
    [6, 2, '21'],
    [8, 0, '4'],
    [9, 2, '3'],
    [10, 2, '4'],
    [11, 2, '4'],
    [12, 2, '5'],
    [13, 2, '4'],
    [17, 2, '4'],
    [19, 2, '4'],
    [20, 2, '4'],
  ];
  for (const [bar, i, finger] of lower) {
    out.push({ noteId: l(bar, i), kind: 'fingering', finger, position: 'below', headIndex: 0 });
  }
  return out;
}

/** Expression / dynamics from lettering() — musical text only. */
export function balladeExpressionAttachments(): NoteAttachment[] {
  const items: Array<[number, string]> = [
    [1, 'm. v.'],
    [3, 'dolce'],
    [9, 'f'],
    [10, 'meno f'],
    [11, 'p'],
    [13, 'f'],
    [14, 'meno f'],
    [15, 'p'],
    [18, 'poco cresc.'],
    [20, 'dim.'],
    [21, 'rf'],
    [24, 'poco dim.'],
  ];
  return items.map(([bar, text]) => {
    const dynamic = ['f', 'p', 'rf', 'meno f'].includes(text);
    return dynamic
      ? ({ noteId: r(bar, 0), kind: 'dynamic', text } as NoteAttachment)
      : ({ noteId: r(bar, 0), kind: 'expression', text, italic: true } as NoteAttachment);
  });
}

export function balladeOssia(): SerializableInlineOssia {
  return {
    id: 'ossia-m3',
    at: l(3, 3),
    notes: 'Bb3/8, A3/8, Bb3/8',
    clef: 'bass',
    label: 'Ossia.',
    scale: 0.63,
    side: 'above',
    beam: true,
    noteMarks: [{ noteIndex: 0, kind: 'ornament', type: 'mordent', position: 'above' }],
  };
}
