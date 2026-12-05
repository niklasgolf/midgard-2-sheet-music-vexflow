/**
 * Compile VexFlow Ballade No. 3 (24-measure opening) into a midGard Song.
 */

import type {
  NoteAttachment,
  SerializableCompositionSpec,
  SerializableMeasureSpec,
  SerializableStaveSpec,
  SerializableVoiceSpec,
  Song,
} from '../types';
import { SONG_SCHEMA_VERSION } from '../types';
import { BALLADE_BARS, type BalladeHand } from './balladeBars';
import {
  balladeArticulationAttachments,
  balladeContinuousSpans,
  balladeExpressionAttachments,
  balladeFingeringAttachments,
  balladeGraceHosts,
  balladeHairpinSpans,
  balladeOssia,
  balladeStrokeAttachments,
} from './balladeDecorations';
import {
  injectIdsIntoEasyScoreString,
  isQuietRestToken,
  noteId,
  quietRestDuration,
  splitEasyScoreEvents,
} from './easyScoreIds';

export const BALLADE_SONG_ID = 'chopin-ballade-op47-opening';

/**
 * First printed page systems from VexFlow 5.11.0 `tests/demos/ballade.ts` /
 * `tests/scores/ballade.js` rows, with midGard Measure 0 prepended to row 1.
 *
 * VF ordinary systems: [1–6], [7–12], [13–16], [17–20], [21–24].
 */
export const BALLADE_MEASURE_ROWS: number[][] = [
  [0, 1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
  [21, 22, 23, 24],
];

/** Ballade page layout constants (display hints only — not musical authority). */
export const BALLADE_LAYOUT_HINTS = {
  scale: 1.5,
  row1Top: 164,
  row1Bass: 242,
  row1Edges: [102, 288, 380, 506, 600, 721, 828] as const,
};

export function balladeSpaceBetweenStaves(): number {
  const { scale, row1Top, row1Bass } = BALLADE_LAYOUT_HINTS;
  return ((row1Bass - row1Top) * scale) / 10;
}

export function balladeFirstMeasureSpan(): number {
  const { scale, row1Edges } = BALLADE_LAYOUT_HINTS;
  return (row1Edges[1] - row1Edges[0]) * scale;
}

function stemFor(hand: number, bar1: number, partIndex: number, partCount: number): 'auto' | 'up' | 'down' {
  if (partCount > 1) return partIndex === 0 ? 'up' : 'down';
  if ((hand === 1 && bar1 >= 9 && bar1 <= 20) || (hand === 0 && bar1 === 14)) return 'up';
  return 'auto';
}

/**
 * Build one voice: inject IDs; convert quiet rests to typed skip content when present.
 * Grace hosts are recorded separately and merged via noteAttachments / content rewrite later.
 */
function compileVoice(
  hand: 'r' | 'l',
  bar1: number,
  voiceIndex: number,
  music: string,
  stem: 'auto' | 'up' | 'down',
  flourish: boolean
): SerializableVoiceSpec {
  const idFor = (noteIndex: number) => noteId(hand, bar1, voiceIndex, noteIndex);

  // If any quiet rests, materialize typed content for this voice (single authority).
  const segments = music.split(/\s*;treble;\s*/);
  const hasQuiet = segments.some((seg) => splitEasyScoreEvents(seg).some(isQuietRestToken));

  if (hasQuiet) {
    const content: SerializableVoiceSpec['notes'] = [];
    const contentArr: Array<string | { skip: string; id: string } | { change: { clef: string } }> = [];
    let noteIndex = 0;
    segments.forEach((segment, segIdx) => {
      if (segIdx > 0) contentArr.push({ change: { clef: 'treble' } });
      for (const token of splitEasyScoreEvents(segment)) {
        const id = idFor(noteIndex++);
        if (isQuietRestToken(token)) {
          contentArr.push({ skip: quietRestDuration(token), id });
        } else {
          // Keep as one-event EasyScore string with id.
          const withId = token.includes('[')
            ? token.replace(/\[([^\]]*)\]/, (_, opts: string) =>
                /\bid\s*=/.test(opts) ? `[${opts}]` : `[${opts ? opts + ', ' : ''}id="${id}"]`
              )
            : `${token}[id="${id}"]`;
          contentArr.push(withId);
        }
      }
    });
    const voice: SerializableVoiceSpec = {
      notes: contentArr,
      stem,
      autoBeam: flourish ? false : { groups: [{ n: 3, d: 8 }] },
    };
    if (flourish) {
      // VF makeVoice(flourish): Tuplet(notes.slice(2), { numNotes: 7, notesOccupied: 5 })
      // — all timed events from index 2 through the end (8 events), ratio 7:5.
      voice.tuplets = [{ start: 2, count: 8, options: { numNotes: 7, notesOccupied: 5 } }];
      voice.beams = [{ start: 2, count: 8 }];
      voice.stemOverrides = [{ index: 0, direction: 'down' }];
    }
    return voice;
  }

  const { text } = injectIdsIntoEasyScoreString(music, idFor);
  const voice: SerializableVoiceSpec = {
    notes: text,
    stem,
    autoBeam: flourish ? false : { groups: [{ n: 3, d: 8 }] },
  };
  if (flourish) {
    // Bar 14 RH: VF uses notes.slice(2) (8 events) with display/tick ratio 7:5.
    voice.tuplets = [{ start: 2, count: 8, options: { numNotes: 7, notesOccupied: 5 } }];
    voice.beams = [{ start: 2, count: 8 }];
    voice.autoBeam = false;
    // VF: notes[0].setStemDirection(-1) while the voice stem remains up for the run.
    voice.stemOverrides = [{ index: 0, direction: 'down' }];
  }
  return voice;
}

function compileHand(hand: 'r' | 'l', bar1: number, music: BalladeHand): SerializableMeasureSpec {
  const handIndex = hand === 'r' ? 0 : 1;
  const parts = Array.isArray(music) ? music : [music];
  const voices = parts.map((part, i) =>
    compileVoice(hand, bar1, i, part, stemFor(handIndex, bar1, i, parts.length), bar1 === 14 && hand === 'r')
  );
  return { voices };
}

function rewriteVoiceWithGrace(
  voice: SerializableVoiceSpec,
  hand: 'r' | 'l',
  bar1: number,
  voiceIndex: number,
  graceByNoteIndex: Map<number, { keys: string[]; clef: string }>
): SerializableVoiceSpec {
  if (graceByNoteIndex.size === 0) return voice;

  const materialize = (music: string): SerializableVoiceSpec['notes'] => {
    const segments = music.split(/\s*;treble;\s*/);
    const out: Array<
      | string
      | { change: { clef: string } }
      | {
          note: { keys: string[]; duration: string; clef?: string };
          id: string;
          grace: {
            side: 'before';
            notes: { keys: string[]; duration: string; slash: boolean; clef: string }[];
            slur: boolean;
          };
        }
    > = [];
    let noteIndex = 0;
    segments.forEach((segment, segIdx) => {
      if (segIdx > 0) out.push({ change: { clef: 'treble' } });
      for (const token of splitEasyScoreEvents(segment)) {
        const idMatch = /id\s*=\s*"([^"]+)"/.exec(token);
        const id = idMatch?.[1] ?? noteId(hand, bar1, voiceIndex, noteIndex);
        const grace = graceByNoteIndex.get(noteIndex);
        if (grace) {
          const base = token.replace(/\[[^\]]*\]/, '').trim();
          const pm = /^(\([^)]+\)|[A-Ga-g][b#]?\d+)\/([0-9a-z]+)(\.*)/i.exec(base);
          let keys: string[] = ['c/4'];
          let duration = 'q';
          if (pm) {
            duration = pm[2] + (pm[3] ?? '');
            if (pm[1].startsWith('(')) {
              keys = pm[1]
                .slice(1, -1)
                .trim()
                .split(/\s+/)
                .map((p) => p.replace(/^([A-Ga-g])([b#]?)(\d+)$/, (_, n, a, o) => `${n.toLowerCase()}${a}/${o}`));
            } else {
              keys = [pm[1].replace(/^([A-Ga-g])([b#]?)(\d+)$/, (_, n, a, o) => `${n.toLowerCase()}${a}/${o}`)];
            }
          }
          // VF 5.11.0: GraceNoteGroup({ notes: [GraceNote({ keys, … })] }) — one chord, not N notes.
          out.push({
            note: { keys, duration, clef: hand === 'r' ? 'treble' : 'bass' },
            id,
            grace: {
              side: 'before',
              notes: [
                {
                  keys: [...grace.keys],
                  duration: '8',
                  slash: true,
                  clef: grace.clef,
                },
              ],
              slur: true,
            },
          });
        } else {
          out.push(token);
        }
        noteIndex++;
      }
    });
    return out;
  };

  if (typeof voice.notes === 'string') {
    return { ...voice, notes: materialize(voice.notes) };
  }
  return voice;
}

function buildStaves(): SerializableStaveSpec[] {
  const trebleMeasures: SerializableMeasureSpec[] = [];
  const bassMeasures: SerializableMeasureSpec[] = [];

  for (let i = 0; i < BALLADE_BARS.length; i++) {
    const bar1 = i + 1;
    trebleMeasures.push(compileHand('r', bar1, BALLADE_BARS[i][0]));
    bassMeasures.push(compileHand('l', bar1, BALLADE_BARS[i][1]));
  }

  const staves: SerializableStaveSpec[] = [
    {
      id: 'treble',
      clef: 'treble',
      key: 'Ab',
      time: '6/8',
      name: 'Piano',
      shortName: 'Pno.',
      measures: trebleMeasures,
    },
    {
      id: 'bass',
      clef: 'bass',
      key: 'Ab',
      time: '6/8',
      measures: bassMeasures,
    },
  ];

  // Apply grace hosts.
  for (const g of balladeGraceHosts()) {
    const hand = g.hostId[0] as 'r' | 'l';
    const [bar1, voice, noteIndex] = g.hostId.slice(1).split('-').map(Number);
    const stave = staves[hand === 'r' ? 0 : 1];
    const measure = { ...stave.measures[bar1 - 1] };
    const voices = measure.voices.map((v, vi) => {
      if (vi !== voice) return v;
      return rewriteVoiceWithGrace(v, hand, bar1, voice, new Map([[noteIndex, { keys: g.keys, clef: g.clef }]]));
    });
    const newMeasures = stave.measures.slice();
    newMeasures[bar1 - 1] = { ...measure, voices };
    staves[hand === 'r' ? 0 : 1] = { ...stave, measures: newMeasures };
  }

  return staves;
}

export function buildBalladeSong(now = new Date().toISOString()): Song {
  const staves = buildStaves();
  const attachments: NoteAttachment[] = [
    ...balladeArticulationAttachments(),
    ...balladeStrokeAttachments(),
    ...balladeFingeringAttachments(),
    ...balladeExpressionAttachments(),
  ];

  const composition: SerializableCompositionSpec = {
    accidentals: 'key-aware',
    stemPolicy: 'active-voices',
    staves,
    system: {
      spaceBetweenStaves: balladeSpaceBetweenStaves(),
    },
    sheet: {
      midgardLayoutHints: {
        firstMeasureSpan: balladeFirstMeasureSpan(),
        scale: BALLADE_LAYOUT_HINTS.scale,
        row1Edges: [...BALLADE_LAYOUT_HINTS.row1Edges],
      },
    },
    continuous: {
      groups: [{ first: 'treble', last: 'bass', type: 'brace', barlines: true }],
      spans: balladeContinuousSpans(),
      ossias: [balladeOssia()],
    },
    spans: balladeHairpinSpans(),
    noteAttachments: attachments,
  };

  return {
    header: {
      schemaVersion: SONG_SCHEMA_VERSION,
      id: BALLADE_SONG_ID,
      title: '3ᵐᵉ Ballade.',
      composer: 'Fr. Chopin',
      opus: 'Op. 47',
      compositionNumber: 'No. 3',
      instrument: 'piano',
      createdAt: now,
      modifiedAt: now,
      keyHint: 'Ab',
      timeSignatureHint: '6/8',
      tempoMarking: 'Allegretto.',
      dedication: 'À Mˡˡᵉ Pauline de Noailles.',
      measureRows: BALLADE_MEASURE_ROWS.map((row) => [...row]),
      extras: {
        source: 'vexflow-5.11.0/tests/scores/ballade.js',
        excerpt: 'opening-24-measures',
        completeWork: false,
      },
    },
    music: {
      composition,
      measure0: { kind: 'signatures-only' },
    },
  };
}

/** Checklist rows for plans-and-reports/PHASE-C0-REPORT / runtime verification. */
export const BALLADE_CONVERSION_CHECKLIST: Array<{ item: string; status: 'complete' | 'partial' | 'excluded'; notes: string }> = [
  { item: '24 measures × 2 staves × voices', status: 'complete', notes: 'Compiled from BALLADE_BARS' },
  { item: 'Stable note IDs', status: 'complete', notes: 'r|l{bar}-{voice}-{index} injected into EasyScore / typed content' },
  { item: 'Multi-voice measures', status: 'complete', notes: 'String arrays → multiple voices' },
  { item: 'Mid-measure clef (;treble;)', status: 'complete', notes: 'Preserved in EasyScore strings / {change}' },
  { item: 'Quiet rests → skip', status: 'complete', notes: 'Typed skip with same duration + id' },
  { item: 'Stem directions', status: 'complete', notes: 'voice.stem from Ballade makeVoice rules' },
  { item: 'Beaming / bar-14 tuplet', status: 'complete', notes: 'VF slice(2) = 8 events @ 7:5; stemOverrides first down; explicit beam' },
  { item: 'Slurs / ties', status: 'complete', notes: 'continuous.spans; system-break partial ties → logical ties' },
  { item: 'Grace notes', status: 'complete', notes: 'Typed grace on host notes (bars 3, 22); M22 = one GraceNote chord × 3 keys (VF-faithful)' },
  { item: 'Fingerings', status: 'complete', notes: 'noteAttachments fingering' },
  { item: 'Articulations', status: 'complete', notes: 'noteAttachments articulation' },
  { item: 'Arpeggios (Stroke)', status: 'complete', notes: 'noteAttachments stroke' },
  { item: 'Hairpins', status: 'complete', notes: 'composition.spans hairpin; baselines excluded' },
  { item: 'Pedals', status: 'complete', notes: 'continuous pedal spans; baselines excluded' },
  { item: 'Dynamics / expression', status: 'complete', notes: 'noteAttachments dynamic/expression' },
  { item: 'Ossia m3', status: 'complete', notes: 'continuous.ossias + mordent mark' },
  { item: 'Title / dedication / tempo', status: 'complete', notes: 'header fields' },
  { item: 'Page rows (measureRows)', status: 'complete', notes: 'header.measureRows mirrors VF 5.11.0 systems + Measure 0' },
  { item: 'Page edges/scale Y', status: 'excluded', notes: 'Absolute page Y/edges — not music; firstMeasureSpan hint only' },
  { item: 'Absolute hairpin/pedal baselines', status: 'excluded', notes: 'Computed engraving layout' },
  { item: 'Bass short stem heuristic (bars 9–20)', status: 'complete', notes: 'stem=up stored; engraver applies length 16 + Stem.DOWN on low bass entrance' },
];
