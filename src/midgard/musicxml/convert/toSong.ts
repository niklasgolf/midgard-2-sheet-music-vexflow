/**
 * MusicXML IR → midGard Song converter (Phase G3, conversion milestone).
 *
 * Deterministic and piece-agnostic: no branches on title, filename, or opus.
 * Preview range is caller-selected via openingMeasureCount (opening measures only).
 */

import type {
  Measure0Policy,
  SerializableCompositionSpec,
  SerializableContinuousSpan,
  SerializableMeasureSpec,
  SerializableStaveSpec,
  SerializableVoiceSpec,
  Song,
} from '../../song/types';
import { SONG_SCHEMA_VERSION } from '../../song/types';
import { validateSong } from '../../song/validate';
import {
  R,
  rAdd,
  rCmp,
  rEq,
  rToString,
  type Rational,
} from '../rational';
import { isTypeBAnacrusisCandidate } from '../interpret';
import type {
  MusicXmlAttributesIR,
  MusicXmlMeasureIR,
  MusicXmlNoteEventIR,
  MusicXmlPitchIR,
  MusicXmlScoreIR,
} from '../types';
import { easyScoreDurationToken, spanTokenFromRational, timeSignatureToken } from './durationTokens';
import { clefFromMusicXml, easyScorePitch, keyFromFifths, pitchLabel } from './pitchTokens';

export interface ConvertToSongOptions {
  /**
   * Number of opening measures (document order) from the selected part.
   * Étude M0–M1 preview uses `2`.
   */
  openingMeasureCount: number;
  /** When true (default), label the Song as a preview in title / extras / id. */
  preview?: boolean;
  partIndex?: number;
  songId?: string;
  now?: string;
}

export interface ConversionDiagnostic {
  code: string;
  message: string;
  measureNumber?: string;
  staff?: number;
  voice?: string;
  noteId?: string;
  pitch?: string;
  /** 0-based index within a chord group when applicable. */
  chordMemberIndex?: number;
  /** Present when a matching endpoint was found outside the selected opening. */
  endpointMeasureNumber?: string;
  endpointOutsideSelection?: boolean;
}

export interface ConvertToSongResult {
  song: Song;
  diagnostics: ConversionDiagnostic[];
}

export class ConversionError extends Error {
  readonly diagnostics: ConversionDiagnostic[];

  constructor(message: string, diagnostics: ConversionDiagnostic[] = []) {
    super(message);
    this.name = 'ConversionError';
    this.diagnostics = diagnostics;
  }
}

interface StaffState {
  clef: string;
  key: string;
  time: string;
}

interface TimedGroup {
  onset: Rational;
  duration: Rational;
  type: string | null;
  dots: number;
  rest: boolean;
  members: MusicXmlNoteEventIR[];
}

interface BuiltNoteRef {
  noteId: string;
  measureNumber: string;
  measureIndexInPart: number;
  staff: number;
  voice: string;
  pitch: MusicXmlPitchIR | null;
  chordMemberIndex: number;
  tieStart: boolean;
  tieStop: boolean;
  /** EasyScore event index within the voice (chord = one event). */
  eventIndex: number;
}

function slugify(text: string): string {
  const s = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return s || 'untitled';
}

function restPitchForClef(clef: string): string {
  return clef === 'bass' ? 'D3' : 'B4';
}

function stemForVoice(events: MusicXmlNoteEventIR[], voiceIndex: number, voiceCount: number): 'auto' | 'up' | 'down' {
  const explicit = events.map((e) => e.stem).find((s) => s === 'up' || s === 'down');
  if (explicit === 'up' || explicit === 'down') return explicit;
  if (voiceCount > 1) return voiceIndex === 0 ? 'up' : 'down';
  return 'auto';
}

function applyAttributes(
  measure: MusicXmlMeasureIR,
  staffStates: Map<number, StaffState>,
  diagnostics: ConversionDiagnostic[]
): void {
  for (const attrs of measure.attributes) {
    applyAttributesAt(attrs, staffStates, diagnostics, measure.number);
  }
}

function applyAttributesAt(
  attrs: MusicXmlAttributesIR,
  staffStates: Map<number, StaffState>,
  diagnostics: ConversionDiagnostic[],
  measureNumber: string
): void {
  if (attrs.keyFifths !== undefined && attrs.keyFifths !== null) {
    const key = keyFromFifths(attrs.keyFifths);
    for (const state of staffStates.values()) state.key = key;
  }
  if (attrs.timeBeats && attrs.timeBeatType) {
    const time = timeSignatureToken(attrs.timeBeats, attrs.timeBeatType);
    for (const state of staffStates.values()) state.time = time;
  }
  for (const clef of attrs.clefs) {
    let state = staffStates.get(clef.staff);
    if (!state) {
      state = { clef: 'treble', key: 'C', time: '4/4' };
      staffStates.set(clef.staff, state);
    }
    try {
      state.clef = clefFromMusicXml(clef, state.clef);
    } catch (err) {
      diagnostics.push({
        code: 'unsupported-clef',
        message: err instanceof Error ? err.message : String(err),
        measureNumber,
        staff: clef.staff,
      });
      throw new ConversionError(`Unsupported clef in measure ${measureNumber}`, diagnostics);
    }
  }
  if (attrs.staves) {
    for (let s = 1; s <= attrs.staves; s++) {
      if (!staffStates.has(s)) {
        staffStates.set(s, {
          clef: s === 1 ? 'treble' : 'bass',
          key: [...staffStates.values()][0]?.key ?? 'C',
          time: [...staffStates.values()][0]?.time ?? '4/4',
        });
      }
    }
  }
}

/**
 * EasyScore / SerializableStaveNoteStruct chords use one duration for all keys.
 * Unequal MusicXML chord-member durations therefore cannot be preserved exactly.
 */
function rejectUnequalChordDurations(
  members: MusicXmlNoteEventIR[],
  ctx: { measureNumber: string; staff: number; voice: string },
  diagnostics: ConversionDiagnostic[]
): void {
  if (members.length <= 1) return;
  const head = members[0]!;
  for (let i = 1; i < members.length; i++) {
    const member = members[i]!;
    if (rEq(member.duration, head.duration)) continue;
    const durations = members.map((m) => rToString(m.duration)).join(', ');
    const d: ConversionDiagnostic = {
      code: 'unequal-chord-durations',
      message:
        `Chord members in measure ${ctx.measureNumber} staff ${ctx.staff} voice ${ctx.voice} ` +
        `share an onset but have unequal durations [${durations}]; ` +
        `Song chords cannot preserve per-member durations`,
      measureNumber: ctx.measureNumber,
      staff: ctx.staff,
      voice: ctx.voice,
      pitch: pitchLabel(member.pitch),
      chordMemberIndex: i,
    };
    diagnostics.push(d);
    throw new ConversionError(d.message, diagnostics);
  }
}

function groupVoiceEvents(
  events: MusicXmlNoteEventIR[],
  ctx: { measureNumber: string; staff: number; voice: string },
  diagnostics: ConversionDiagnostic[]
): TimedGroup[] {
  const groups: TimedGroup[] = [];
  let i = 0;
  while (i < events.length) {
    const head = events[i]!;
    const members: MusicXmlNoteEventIR[] = [head];
    i++;
    while (i < events.length && events[i]!.chord) {
      const next = events[i]!;
      if (!rEq(next.onset, head.onset)) {
        throw new Error(
          `Chord member onset ${rToString(next.onset)} does not match head ${rToString(head.onset)}`
        );
      }
      members.push(next);
      i++;
    }
    rejectUnequalChordDurations(members, ctx, diagnostics);
    groups.push({
      onset: head.onset,
      duration: head.duration,
      type: head.type,
      dots: head.dots,
      rest: head.kind === 'rest',
      members,
    });
  }
  return groups;
}

function insertGapRests(
  groups: TimedGroup[],
  fillTo: Rational,
  voice: string,
  staff: number,
  divisions: number
): TimedGroup[] {
  const out: TimedGroup[] = [];
  let cursor = R(0, 1);
  for (const g of groups) {
    if (rCmp(g.onset, cursor) < 0) {
      throw new Error(
        `Overlapping events in staff ${staff} voice ${voice} at ${rToString(g.onset)}`
      );
    }
    if (rCmp(g.onset, cursor) > 0) {
      out.push(makeRestGroup(cursor, rSubSafe(g.onset, cursor), divisions));
    }
    out.push(g);
    cursor = rAdd(g.onset, g.duration);
  }
  if (rCmp(fillTo, cursor) > 0) {
    out.push(makeRestGroup(cursor, rSubSafe(fillTo, cursor), divisions));
  } else if (rCmp(fillTo, cursor) < 0) {
    throw new Error(
      `Voice staff=${staff} voice=${voice} exceeds fill ${rToString(fillTo)} (ends ${rToString(cursor)})`
    );
  }
  return out;
}

function rSubSafe(a: Rational, b: Rational): Rational {
  return R(a.n * b.d - b.n * a.d, a.d * b.d);
}

function makeRestGroup(onset: Rational, duration: Rational, _divisions: number): TimedGroup {
  return {
    onset,
    duration,
    type: null,
    dots: 0,
    rest: true,
    members: [],
  };
}

function buildEasyScoreToken(
  group: TimedGroup,
  clef: string,
  noteId: string
): string {
  const dur = easyScoreDurationToken(group.duration, group.type, group.dots);
  if (group.rest || group.members.length === 0) {
    return `${restPitchForClef(clef)}/${dur}/r[id="${noteId}"]`;
  }
  if (group.members.length === 1) {
    const p = group.members[0]!.pitch;
    if (!p) throw new Error('Note event missing pitch');
    return `${easyScorePitch(p)}/${dur}[id="${noteId}"]`;
  }
  const keys = group.members.map((m) => {
    if (!m.pitch) throw new Error('Chord member missing pitch');
    return easyScorePitch(m.pitch);
  });
  return `(${keys.join(' ')})/${dur}[id="${noteId}"]`;
}

function pitchesEqual(a: MusicXmlPitchIR | null, b: MusicXmlPitchIR | null): boolean {
  if (!a || !b) return false;
  return a.step === b.step && a.alter === b.alter && a.octave === b.octave;
}

/** Locate a matching tie-stop in measures after the selected opening (same staff/voice/pitch). */
function findTieStopOutsideSelection(
  partMeasures: MusicXmlMeasureIR[],
  selectedCount: number,
  staff: number,
  voice: string,
  pitch: MusicXmlPitchIR
): MusicXmlMeasureIR | null {
  for (let mi = selectedCount; mi < partMeasures.length; mi++) {
    const measure = partMeasures[mi]!;
    for (const e of measure.events) {
      if (e.grace) continue;
      if (e.staff !== staff || e.voice !== voice) continue;
      if (!e.tieStop || !pitchesEqual(e.pitch, pitch)) continue;
      return measure;
    }
  }
  return null;
}

function selectOpeningMeasures(
  score: MusicXmlScoreIR,
  options: ConvertToSongOptions
): { partIndex: number; measures: MusicXmlMeasureIR[]; partMeasures: MusicXmlMeasureIR[] } {
  const partIndex = options.partIndex ?? 0;
  const part = score.parts[partIndex];
  if (!part) throw new ConversionError('MusicXML score has no parts to convert');
  const count = options.openingMeasureCount;
  if (!Number.isInteger(count) || count < 1) {
    throw new ConversionError(`openingMeasureCount must be a positive integer (got ${count})`);
  }
  if (count > part.measures.length) {
    throw new ConversionError(
      `openingMeasureCount ${count} exceeds part length ${part.measures.length}`
    );
  }
  return {
    partIndex,
    measures: part.measures.slice(0, count),
    partMeasures: part.measures,
  };
}

function rejectUnconvertibleEvents(
  measures: MusicXmlMeasureIR[],
  diagnostics: ConversionDiagnostic[]
): void {
  for (const m of measures) {
    for (const e of m.events) {
      if (e.grace) {
        const d: ConversionDiagnostic = {
          code: 'unsupported-grace',
          message: `Grace note cannot be converted without altering timing (measure ${m.number}, staff ${e.staff}, voice ${e.voice})`,
          measureNumber: m.number,
          staff: e.staff,
          voice: e.voice,
          pitch: pitchLabel(e.pitch),
        };
        diagnostics.push(d);
        throw new ConversionError(d.message, diagnostics);
      }
      if (e.timeModification) {
        const d: ConversionDiagnostic = {
          code: 'unsupported-tuplet',
          message: `Tuplet / time-modification cannot be converted without altering timing (measure ${m.number}, staff ${e.staff}, voice ${e.voice})`,
          measureNumber: m.number,
          staff: e.staff,
          voice: e.voice,
          pitch: pitchLabel(e.pitch),
        };
        diagnostics.push(d);
        throw new ConversionError(d.message, diagnostics);
      }
    }
  }
}

function buildMeasureForStaff(
  measure: MusicXmlMeasureIR,
  staff: number,
  state: StaffState,
  displayMeasureNumber: number,
  fillDuration: Rational,
  hand: 'r' | 'l',
  noteRefs: BuiltNoteRef[],
  measureIndexInPart: number,
  diagnostics: ConversionDiagnostic[]
): SerializableMeasureSpec {
  const staffEvents = measure.events.filter((e) => e.staff === staff && !e.grace);
  const voiceIds = [...new Set(staffEvents.map((e) => e.voice))].sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb) && String(na) === a && String(nb) === b) {
      return na - nb;
    }
    return a.localeCompare(b);
  });

  // Empty staff: one rest filling the measure/span so piano systems stay paired.
  if (voiceIds.length === 0) {
    const noteId = `${hand}${displayMeasureNumber}-0-0`;
    const dur = easyScoreDurationToken(fillDuration, null, 0);
    noteRefs.push({
      noteId,
      measureNumber: measure.number,
      measureIndexInPart,
      staff,
      voice: '1',
      pitch: null,
      chordMemberIndex: 0,
      tieStart: false,
      tieStop: false,
      eventIndex: 0,
    });
    return {
      clef: state.clef,
      key: state.key,
      time: state.time,
      voices: [
        {
          notes: `${restPitchForClef(state.clef)}/${dur}/r[id="${noteId}"]`,
          stem: 'auto',
          autoBeam: false,
        },
      ],
    };
  }

  const voices: SerializableVoiceSpec[] = [];
  voiceIds.forEach((voiceId, voiceIndex) => {
    const events = staffEvents
      .filter((e) => e.voice === voiceId)
      .slice()
      .sort((a, b) => {
        const c = rCmp(a.onset, b.onset);
        if (c !== 0) return c;
        // Chord members follow their head in document order (chord flag).
        if (a.chord !== b.chord) return a.chord ? 1 : -1;
        return 0;
      });

    let groups = groupVoiceEvents(
      events,
      { measureNumber: measure.number, staff, voice: voiceId },
      diagnostics
    );
    groups = insertGapRests(
      groups,
      fillDuration,
      voiceId,
      staff,
      events[0]?.divisions ?? 1
    );

    const tokens: string[] = [];
    let eventIndex = 0;
    for (const g of groups) {
      const noteId = `${hand}${displayMeasureNumber}-${voiceIndex}-${eventIndex}`;
      if (g.rest && g.members.length === 0) {
        // Synthetic gap rest
        noteRefs.push({
          noteId,
          measureNumber: measure.number,
          measureIndexInPart,
          staff,
          voice: voiceId,
          pitch: null,
          chordMemberIndex: 0,
          tieStart: false,
          tieStop: false,
          eventIndex,
        });
      } else {
        g.members.forEach((member, chordMemberIndex) => {
          noteRefs.push({
            noteId,
            measureNumber: measure.number,
            measureIndexInPart,
            staff,
            voice: voiceId,
            pitch: member.pitch,
            chordMemberIndex,
            tieStart: member.tieStart,
            tieStop: member.tieStop,
            eventIndex,
          });
        });
      }
      tokens.push(buildEasyScoreToken(g, state.clef, noteId));
      eventIndex++;
    }

    voices.push({
      notes: tokens.join(', '),
      stem: stemForVoice(events, voiceIndex, voiceIds.length),
      autoBeam: true,
    });
  });

  return {
    clef: state.clef,
    key: state.key,
    time: state.time,
    voices,
  };
}

/**
 * Convert interpreted MusicXML IR into a validated midGard Song.
 */
export function convertMusicXmlScoreToSong(
  score: MusicXmlScoreIR,
  options: ConvertToSongOptions
): ConvertToSongResult {
  const diagnostics: ConversionDiagnostic[] = [];
  for (const w of score.warnings) {
    diagnostics.push({ code: 'source-warning', message: w });
  }
  for (const u of score.unsupportedSummary) {
    diagnostics.push({ code: 'source-unsupported', message: `Unsupported construct recorded: ${u}` });
  }

  const { measures, partMeasures } = selectOpeningMeasures(score, options);
  rejectUnconvertibleEvents(measures, diagnostics);

  for (const m of measures) {
    for (const u of m.unsupported) {
      diagnostics.push({
        code: 'measure-unsupported',
        message: `Measure ${m.number}: recorded unsupported construct "${u}"`,
        measureNumber: m.number,
      });
    }
  }

  const preview = options.preview !== false;
  const now = options.now ?? new Date().toISOString();
  const baseTitle = score.title?.trim() || 'Untitled';
  const composer = score.composer?.trim() || 'Unknown';
  const title = preview ? `${baseTitle} (preview)` : baseTitle;
  const songId =
    options.songId ??
    (preview
      ? `${slugify(baseTitle)}-opening-${options.openingMeasureCount}-preview`
      : slugify(`${composer}-${baseTitle}`));

  // Discover staff numbers.
  const staffNumbers = new Set<number>();
  for (const m of measures) {
    for (const a of m.attributes) {
      for (const c of a.clefs) staffNumbers.add(c.staff);
      if (a.staves) for (let s = 1; s <= a.staves; s++) staffNumbers.add(s);
    }
    for (const e of m.events) staffNumbers.add(e.staff);
  }
  if (staffNumbers.size === 0) {
    staffNumbers.add(1);
    staffNumbers.add(2);
  }
  const staffList = [...staffNumbers].sort((a, b) => a - b);

  const staffStates = new Map<number, StaffState>();
  for (const s of staffList) {
    staffStates.set(s, {
      clef: s === staffList[0] ? 'treble' : 'bass',
      key: 'C',
      time: '4/4',
    });
  }

  applyAttributes(measures[0]!, staffStates, diagnostics);

  const first = measures[0]!;
  const typeB = isTypeBAnacrusisCandidate(first);
  const measure0: Measure0Policy = typeB
    ? { kind: 'anacrusis', compositionMeasureIndex: 0 }
    : { kind: 'signatures-only' };

  // Composition measures: Type B includes pickup as [0]; Type A skips an empty signatures-only first bar.
  let compositionSource: MusicXmlMeasureIR[];
  if (typeB) {
    compositionSource = measures;
  } else {
    // Type A: if first measure has no sounding events, treat it as signatures-only and start composition at next.
    const sounding = first.events.filter((e) => !e.grace);
    if (sounding.length === 0 && measures.length > 1) {
      compositionSource = measures.slice(1);
      // Keep attributes from the signatures measure already applied.
    } else if (sounding.length === 0) {
      throw new ConversionError(
        'Type A conversion found no ordinary measures after signatures-only Measure 0',
        diagnostics
      );
    } else {
      // First measure has music but is not anacrusis — ordinary bars start at composition[0] as measure 1.
      compositionSource = measures;
      diagnostics.push({
        code: 'type-a-with-music-in-first',
        message: `measure ${first.number} has music but is not an anacrusis candidate; Measure 0 is signatures-only and composition starts at this measure as ordinary 1`,
        measureNumber: first.number,
      });
    }
  }

  if (compositionSource.length === 0) {
    throw new ConversionError('No composition measures to convert', diagnostics);
  }

  const noteRefs: BuiltNoteRef[] = [];
  const staveMeasures = new Map<number, SerializableMeasureSpec[]>();
  for (const s of staffList) staveMeasures.set(s, []);

  compositionSource.forEach((srcMeasure, compositionIndex) => {
    // Re-apply attributes for each measure (key/time/clef changes).
    applyAttributes(srcMeasure, staffStates, diagnostics);

    const isPickup = typeB && compositionIndex === (measure0.kind === 'anacrusis' ? measure0.compositionMeasureIndex ?? 0 : -1);
    const displayMeasureNumber = typeB
      ? compositionIndex === 0
        ? 0
        : compositionIndex // ordinary 1… when pickup at 0
      : compositionIndex + 1;

    const fillDuration = isPickup ? srcMeasure.timelineEnd : meterLength(staffStates);
    const measureIndexInPart = partMeasures.indexOf(srcMeasure);

    for (const staff of staffList) {
      const state = staffStates.get(staff)!;
      const hand: 'r' | 'l' = staff === staffList[0] ? 'r' : 'l';
      let spec: SerializableMeasureSpec;
      try {
        spec = buildMeasureForStaff(
          srcMeasure,
          staff,
          { ...state },
          displayMeasureNumber,
          fillDuration,
          hand,
          noteRefs,
          measureIndexInPart,
          diagnostics
        );
      } catch (err) {
        if (err instanceof ConversionError) throw err;
        const message = err instanceof Error ? err.message : String(err);
        diagnostics.push({
          code: 'conversion-failed',
          message,
          measureNumber: srcMeasure.number,
          staff,
        });
        throw new ConversionError(message, diagnostics);
      }
      if (isPickup) {
        spec = { ...spec, span: spanTokenFromRational(srcMeasure.timelineEnd) };
      }
      staveMeasures.get(staff)!.push(spec);
    }
  });

  const trebleStaff = staffList[0]!;
  const bassStaff = staffList.length > 1 ? staffList[1]! : staffList[0]!;
  const trebleState = staffStates.get(trebleStaff)!;
  const bassState = staffStates.get(bassStaff)!;

  const staves: SerializableStaveSpec[] = [
    {
      id: 'treble',
      clef: trebleState.clef,
      key: trebleState.key,
      time: trebleState.time,
      measures: staveMeasures.get(trebleStaff)!,
    },
    {
      id: 'bass',
      clef: bassState.clef,
      key: bassState.key,
      time: bassState.time,
      measures: staveMeasures.get(bassStaff)!,
    },
  ];

  // Closed ties fully inside the selection → continuous spans.
  const continuousSpans: SerializableContinuousSpan[] = [];
  let tieSerial = 0;
  const usedStops = new Set<BuiltNoteRef>();

  for (const start of noteRefs) {
    if (!start.tieStart || !start.pitch) continue;
    // Middle notes of a chain carry both stop and start on the same ref — never self-tie.
    const stop = noteRefs.find(
      (n) =>
        n !== start &&
        !usedStops.has(n) &&
        n.tieStop &&
        n.staff === start.staff &&
        n.voice === start.voice &&
        pitchesEqual(n.pitch, start.pitch) &&
        (n.measureIndexInPart > start.measureIndexInPart ||
          (n.measureIndexInPart === start.measureIndexInPart && n.eventIndex > start.eventIndex))
    );
    if (stop) {
      usedStops.add(stop);
      continuousSpans.push({
        kind: 'tie',
        id: `tie-${++tieSerial}`,
        from: start.noteId,
        to: stop.noteId,
        fromHead: start.chordMemberIndex,
        toHead: stop.chordMemberIndex,
      });
      continue;
    }

    // Open tie: look for endpoint in the full source beyond the preview.
    const endpoint = findTieStopOutsideSelection(
      partMeasures,
      measures.length,
      start.staff,
      start.voice,
      start.pitch
    );
    diagnostics.push({
      code: 'open-tie',
      message: endpoint
        ? `Tie start on ${pitchLabel(start.pitch)} (${start.noteId}) continues outside the selected opening (stop in measure ${endpoint.number})`
        : `Tie start on ${pitchLabel(start.pitch)} (${start.noteId}) has no stop inside the selected opening`,
      measureNumber: start.measureNumber,
      staff: start.staff,
      voice: start.voice,
      noteId: start.noteId,
      pitch: pitchLabel(start.pitch),
      chordMemberIndex: start.chordMemberIndex,
      endpointMeasureNumber: endpoint?.number,
      endpointOutsideSelection: endpoint ? true : undefined,
    });
  }

  const maxOrdinary = typeB ? Math.max(0, compositionSource.length - 1) : compositionSource.length;
  const measureRows: number[][] = [Array.from({ length: maxOrdinary + 1 }, (_, i) => i)];

  const composition: SerializableCompositionSpec = {
    accidentals: 'literal',
    staves,
    stemPolicy: 'active-voices',
    continuous: {
      groups: [{ first: 'treble', last: 'bass', type: 'brace', barlines: true }],
      ...(continuousSpans.length ? { spans: continuousSpans } : {}),
    },
    system: { spaceBetweenStaves: 12 },
  };

  const song: Song = {
    header: {
      schemaVersion: SONG_SCHEMA_VERSION,
      id: songId,
      title,
      composer,
      instrument: 'piano',
      createdAt: now,
      modifiedAt: now,
      keyHint: trebleState.key,
      timeSignatureHint: trebleState.time,
      measureRows,
      extras: {
        preview,
        openingMeasureCount: options.openingMeasureCount,
        sourceMeasureNumbers: measures.map((m) => m.number),
      },
    },
    music: {
      measure0,
      composition,
    },
  };

  const validation = validateSong(song);
  if (!validation.ok) {
    for (const issue of validation.issues) {
      diagnostics.push({
        code: 'validation-failed',
        message: `${issue.path}: ${issue.message}`,
      });
    }
    throw new ConversionError(
      `Converted Song failed validation: ${validation.issues.map((i) => i.message).join('; ')}`,
      diagnostics
    );
  }

  return { song, diagnostics };
}

function meterLength(staffStates: Map<number, StaffState>): Rational {
  const time = [...staffStates.values()][0]?.time ?? '4/4';
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(time.trim());
  if (!m) return R(1, 1);
  return R(Number(m[1]), Number(m[2]));
}
