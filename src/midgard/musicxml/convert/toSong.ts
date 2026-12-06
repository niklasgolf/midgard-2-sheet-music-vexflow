/**
 * MusicXML IR → midGard Song converter (Phase G3, conversion milestone).
 *
 * Deterministic and piece-agnostic: no branches on title, filename, or opus.
 * Preview range is caller-selected via openingMeasureCount (opening measures only).
 */

import type {
  GraceGroupSpec,
  HeadFingering,
  Measure0Policy,
  SerializableCompositionSpec,
  SerializableContinuousSpan,
  SerializableEasyScoreContent,
  SerializableMeasureSpec,
  SerializableStaveNoteStruct,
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
  MusicXmlTimeModificationIR,
} from '../types';
import {
  easyScoreDurationToken,
  easyScoreGraphicalDurationToken,
  spanTokenFromRational,
  timeSignatureToken,
} from './durationTokens';
import { clefFromMusicXml, easyScorePitch, keyFromFifths, pitchLabel } from './pitchTokens';

export interface ConvertToSongOptions {
  /**
   * Number of opening measures (document order) from the selected part.
   * Étude M0–M1 preview uses `2`. Omit (or pass the part length) for the full part.
   */
  openingMeasureCount?: number;
  /** When true (default), label the Song as a preview in title / extras / id. */
  preview?: boolean;
  partIndex?: number;
  songId?: string;
  now?: string;
  /**
   * Soft page-layout hint stored on the Song (renderers stay composition-agnostic;
   * G4 A4 mounting keys off this extras flag).
   */
  pageLayout?: 'a4-portrait' | 'rows';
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
  timeModification: MusicXmlTimeModificationIR | null;
  /** Grace notes that attach before this sounding group (same voice). */
  graceBefore: MusicXmlNoteEventIR[];
  /** Grace notes that attach after this sounding group (e.g. end-of-bar appoggiaturas). */
  graceAfter: MusicXmlNoteEventIR[];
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
  /** MusicXML fingering digit 1–5 when present and supported. */
  fingering: number | null;
  fingeringUnsupported: boolean;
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
      timeModification: head.timeModification,
      graceBefore: [],
      graceAfter: [],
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
    timeModification: null,
    graceBefore: [],
    graceAfter: [],
  };
}

function durationTokenForGroup(group: TimedGroup): string {
  // Tuplet members: emit graphical type; VF Tuplet scales ticks to the sounding length.
  if (group.timeModification) {
    const graphical = easyScoreGraphicalDurationToken(group.type, group.dots);
    if (graphical) return graphical;
  }
  return easyScoreDurationToken(group.duration, group.type, group.dots);
}

/**
 * EasyScore rests need dots after `/r` (`D3/q/r.`), not on the duration (`D3/q./r`).
 * Sounding notes keep dotted duration tokens (`D3/q.`).
 */
function easyScoreRestToken(clef: string, dur: string, noteId: string): string {
  const m = /^([A-Za-z0-9]+)(\.*)$/.exec(dur);
  const base = m?.[1] ?? dur;
  const dots = m?.[2] ?? '';
  return `${restPitchForClef(clef)}/${base}/r${dots}[id="${noteId}"]`;
}

function buildEasyScoreToken(
  group: TimedGroup,
  clef: string,
  noteId: string
): string {
  const dur = durationTokenForGroup(group);
  if (group.rest || group.members.length === 0) {
    return easyScoreRestToken(clef, dur, noteId);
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

function restStaveKey(clef: string): string {
  return clef === 'bass' ? 'd/3' : 'b/4';
}

function splitDurationDots(duration: string): { duration: string; dots: number } {
  const m = /^([A-Za-z0-9]+)(\.*)$/.exec(duration);
  if (!m) return { duration, dots: 0 };
  return { duration: m[1]!, dots: m[2]!.length };
}

function buildNoteStruct(group: TimedGroup, clef: string): SerializableStaveNoteStruct {
  const duration = durationTokenForGroup(group);
  if (group.rest || group.members.length === 0) {
    // StaveNoteStruct rests use undotted duration + dots count (not `q.`).
    const split = splitDurationDots(duration);
    return {
      keys: [restStaveKey(clef)],
      duration: split.duration,
      ...(split.dots ? { dots: split.dots } : {}),
      type: 'r',
      clef,
    };
  }
  const keys = group.members.map((m) => {
    if (!m.pitch) throw new Error('Note event missing pitch');
    return staveKeyFromPitch(m.pitch);
  });
  return { keys, duration, clef };
}

function pitchesEqual(a: MusicXmlPitchIR | null, b: MusicXmlPitchIR | null): boolean {
  if (!a || !b) return false;
  return a.step === b.step && a.alter === b.alter && a.octave === b.octave;
}

/** Locate a matching tie-stop in measures after the selected opening (same staff/pitch; voice may differ). */
function findTieStopOutsideSelection(
  partMeasures: MusicXmlMeasureIR[],
  selectedCount: number,
  staff: number,
  _voice: string,
  pitch: MusicXmlPitchIR
): MusicXmlMeasureIR | null {
  for (let mi = selectedCount; mi < partMeasures.length; mi++) {
    const measure = partMeasures[mi]!;
    for (const e of measure.events) {
      if (e.staff !== staff) continue;
      if (!e.tieStop || !pitchesEqual(e.pitch, pitch)) continue;
      return measure;
    }
  }
  return null;
}

function selectOpeningMeasures(
  score: MusicXmlScoreIR,
  options: ConvertToSongOptions
): {
  partIndex: number;
  measures: MusicXmlMeasureIR[];
  partMeasures: MusicXmlMeasureIR[];
  selectedCount: number;
} {
  const partIndex = options.partIndex ?? 0;
  const part = score.parts[partIndex];
  if (!part) throw new ConversionError('MusicXML score has no parts to convert');
  const count = options.openingMeasureCount ?? part.measures.length;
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
    selectedCount: count,
  };
}

function isAtMeasureStart(at: Rational): boolean {
  return at.n === 0;
}

/** EasyScore/`StaveNoteStruct` key form: `D#4` → `d#/4`. */
function staveKeyFromPitch(pitch: MusicXmlPitchIR): string {
  const easy = easyScorePitch(pitch);
  const m = /^([A-Ga-g])([b#]*)(\d+)$/.exec(easy);
  if (!m) return easy.toLowerCase();
  return `${m[1]!.toLowerCase()}${m[2]}/${m[3]}`;
}

function graceGroupFromEvents(
  events: MusicXmlNoteEventIR[],
  clef: string,
  hostNoteId: string,
  hostEventIndex: number,
  noteRefs: BuiltNoteRef[],
  measure: MusicXmlMeasureIR,
  measureIndexInPart: number,
  staff: number,
  voice: string,
  side: 'before' | 'after' = 'before'
): GraceGroupSpec {
  // Collapse consecutive grace chord members into one GracePitchSpec chord when possible.
  const notes: Array<{
    keys: string[];
    duration: string;
    slash?: boolean;
    clef?: string;
    id?: string;
  }> = [];
  let i = 0;
  let graceSerial = 0;
  while (i < events.length) {
    const head = events[i]!;
    const members = [head];
    i++;
    while (i < events.length && events[i]!.chord) {
      members.push(events[i]!);
      i++;
    }
    const keys = members.map((m) => {
      if (!m.pitch) throw new Error('Grace note missing pitch');
      return staveKeyFromPitch(m.pitch);
    });
    const duration =
      easyScoreGraphicalDurationToken(head.type, head.dots) ??
      easyScoreDurationToken(head.duration, head.type, head.dots);
    const graceId = `${hostNoteId}-g${graceSerial}`;
    // Fractional index after the host so the next principal can still use hostEventIndex + 1.
    const graceEventIndex = hostEventIndex + (graceSerial + 1) / 1000;
    graceSerial++;
    members.forEach((member, chordMemberIndex) => {
      noteRefs.push({
        noteId: graceId,
        measureNumber: measure.number,
        measureIndexInPart,
        staff,
        voice,
        pitch: member.pitch,
        chordMemberIndex,
        tieStart: member.tieStart,
        tieStop: member.tieStop,
        eventIndex: graceEventIndex,
        fingering: member.fingering,
        fingeringUnsupported: member.fingeringUnsupported,
      });
    });
    notes.push({
      keys,
      duration,
      slash: head.graceSlash || members.some((m) => m.graceSlash),
      clef,
      id: graceId,
    });
  }
  return { side, notes, slur: true };
}

/**
 * Attach grace events to sounding groups in this measure.
 * Returns graces that fall after the last principal (typical end-of-bar appoggiaturas)
 * so the caller can carry them onto the next measure's first note.
 */
function attachGraceToGroups(
  graceEvents: MusicXmlNoteEventIR[],
  groups: TimedGroup[]
): MusicXmlNoteEventIR[] {
  if (graceEvents.length === 0) return [];
  // Document order: grace notes immediately precede their host at the same onset.
  const byOnset = new Map<string, MusicXmlNoteEventIR[]>();
  for (const g of graceEvents) {
    const key = rToString(g.onset);
    const list = byOnset.get(key) ?? [];
    list.push(g);
    byOnset.set(key, list);
  }
  for (const group of groups) {
    if (group.rest && group.members.length === 0) continue;
    const key = rToString(group.onset);
    const attached = byOnset.get(key);
    if (!attached?.length) continue;
    group.graceBefore = [...group.graceBefore, ...attached];
    byOnset.delete(key);
  }
  const carryForward: MusicXmlNoteEventIR[] = [];
  // Orphan grace notes (no host at onset): prefer the next sounding group as grace-before;
  // if none remain, hang them after the previous sounding group (end-of-bar appoggiaturas).
  for (const [, orphaned] of byOnset) {
    const onset = orphaned[0]!.onset;
    const nextHost = groups.find(
      (g) => rCmp(g.onset, onset) >= 0 && !(g.rest && g.members.length === 0)
    );
    if (nextHost) {
      nextHost.graceBefore = [...nextHost.graceBefore, ...orphaned];
      continue;
    }
    const prevHosts = groups.filter(
      (g) => rCmp(g.onset, onset) < 0 && !(g.rest && g.members.length === 0)
    );
    const prevHost = prevHosts[prevHosts.length - 1];
    if (prevHost) prevHost.graceAfter = [...prevHost.graceAfter, ...orphaned];
    else carryForward.push(...orphaned);
  }
  return carryForward;
}

function midMeasureClefChanges(
  measure: MusicXmlMeasureIR,
  staff: number
): Array<{ at: Rational; clef: string }> {
  const out: Array<{ at: Rational; clef: string }> = [];
  for (const attrs of measure.attributes) {
    if (isAtMeasureStart(attrs.at)) continue;
    for (const clef of attrs.clefs) {
      if (clef.staff !== staff) continue;
      out.push({ at: attrs.at, clef: clefFromMusicXml(clef, 'treble') });
    }
  }
  out.sort((a, b) => rCmp(a.at, b.at));
  return out;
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
  diagnostics: ConversionDiagnostic[],
  pendingGrace: Map<string, MusicXmlNoteEventIR[]>
): SerializableMeasureSpec {
  const allStaffEvents = measure.events.filter((e) => e.staff === staff);
  const staffEvents = allStaffEvents.filter((e) => !e.grace);
  const graceEvents = allStaffEvents.filter((e) => e.grace);
  const clefChanges = midMeasureClefChanges(measure, staff);
  const voiceIds = [...new Set([
    ...staffEvents.map((e) => e.voice),
    ...graceEvents.map((e) => e.voice),
    ...[...pendingGrace.keys()]
      .filter((k) => k.startsWith(`${staff}:`))
      .map((k) => k.slice(String(staff).length + 1)),
  ])].sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb) && String(na) === a && String(nb) === b) {
      return na - nb;
    }
    return a.localeCompare(b);
  });

  // Empty staff: one rest filling the measure/span so piano systems stay paired.
  // Pending end-of-bar graces with no sounding host here stay pending for a later bar.
  if (voiceIds.length === 0 || (staffEvents.length === 0 && graceEvents.length === 0)) {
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
      fingering: null,
      fingeringUnsupported: false,
    });
    return {
      clef: state.clef,
      key: state.key,
      time: state.time,
      voices: [
        {
          notes: easyScoreRestToken(state.clef, dur, noteId),
          stem: 'auto',
          autoBeam: false,
        },
      ],
    };
  }

  const needsTypedContent =
    graceEvents.length > 0 ||
    clefChanges.length > 0 ||
    [...pendingGrace.keys()].some((k) => k.startsWith(`${staff}:`));
  const voices: SerializableVoiceSpec[] = [];
  voiceIds.forEach((voiceId, voiceIndex) => {
    const events = staffEvents
      .filter((e) => e.voice === voiceId)
      .slice()
      .sort((a, b) => {
        const c = rCmp(a.onset, b.onset);
        if (c !== 0) return c;
        if (a.chord !== b.chord) return a.chord ? 1 : -1;
        return 0;
      });
    const pendingKey = `${staff}:${voiceId}`;
    const carried = pendingGrace.get(pendingKey) ?? [];
    pendingGrace.delete(pendingKey);
    const voiceGrace = graceEvents
      .filter((e) => e.voice === voiceId)
      .slice()
      .sort((a, b) => rCmp(a.onset, b.onset));

    let groups = groupVoiceEvents(
      events,
      { measureNumber: measure.number, staff, voice: voiceId },
      diagnostics
    );
    // Empty voice that only carries pending graces — wait for a sounding host later.
    if (groups.length === 0) {
      if (carried.length || voiceGrace.length) {
        pendingGrace.set(pendingKey, [...carried, ...voiceGrace]);
      }
      return;
    }
    // End-of-previous-bar graces always decorate the first sounding host in this bar.
    if (carried.length) {
      const firstHost = groups.find((g) => !(g.rest && g.members.length === 0));
      if (firstHost) firstHost.graceBefore = [...carried, ...firstHost.graceBefore];
      else pendingGrace.set(pendingKey, carried);
    }
    const leftover = attachGraceToGroups(voiceGrace, groups);
    if (leftover.length) {
      const existing = pendingGrace.get(pendingKey) ?? [];
      pendingGrace.set(pendingKey, [...existing, ...leftover]);
    }
    groups = insertGapRests(
      groups,
      fillDuration,
      voiceId,
      staff,
      events[0]?.divisions ?? 1
    );

    const useTyped =
      needsTypedContent ||
      groups.some((g) => g.graceBefore.length > 0 || g.graceAfter.length > 0);
    const tokens: string[] = [];
    const content: SerializableEasyScoreContent[] = [];
    const tuplets: Array<{
      start: number;
      count: number;
      options?: { numNotes?: number; notesOccupied?: number };
    }> = [];
    let eventIndex = 0;
    let activeClef = state.clef;
    let clefChangeIdx = 0;
    let tupletRun: { start: number; count: number; actual: number; normal: number } | null = null;

    const flushTuplet = () => {
      if (!tupletRun || tupletRun.count < 2) {
        tupletRun = null;
        return;
      }
      tuplets.push({
        start: tupletRun.start,
        count: tupletRun.count,
        options: { numNotes: tupletRun.actual, notesOccupied: tupletRun.normal },
      });
      tupletRun = null;
    };

    for (const g of groups) {
      // Insert mid-measure clef changes that occur at/before this group's onset.
      while (clefChangeIdx < clefChanges.length) {
        const change = clefChanges[clefChangeIdx]!;
        if (rCmp(change.at, g.onset) > 0) break;
        if (change.clef !== activeClef) {
          content.push({ change: { clef: change.clef } });
          activeClef = change.clef;
        }
        clefChangeIdx++;
      }

      const noteId = `${hand}${displayMeasureNumber}-${voiceIndex}-${eventIndex}`;
      if (g.rest && g.members.length === 0) {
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
          fingering: null,
          fingeringUnsupported: false,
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
            fingering: member.fingering,
            fingeringUnsupported: member.fingeringUnsupported,
          });
          if (member.fingeringUnsupported) {
            diagnostics.push({
              code: 'source-unsupported',
              message: `Fingering on ${noteId} head ${chordMemberIndex} is alternate/substitution/ambiguous and was not stored as originalFinger`,
              measureNumber: measure.number,
              staff,
              voice: voiceId,
              noteId,
              chordMemberIndex,
            });
          }
        });
      }

      if (useTyped) {
        // Schema allows one grace group per host; prefer before, else after (Étude end-of-bar).
        const graceEvents = g.graceBefore.length ? g.graceBefore : g.graceAfter;
        const graceSide: 'before' | 'after' = g.graceBefore.length ? 'before' : 'after';
        if (g.graceBefore.length && g.graceAfter.length) {
          diagnostics.push({
            code: 'source-unsupported',
            message: `Measure ${measure.number}: host has both before and after grace groups; after-group deferred`,
            measureNumber: measure.number,
            staff,
            voice: voiceId,
          });
        }
        const wrapped: SerializableEasyScoreContent = {
          note: buildNoteStruct(g, activeClef),
          id: noteId,
          ...(graceEvents.length
            ? {
                grace: graceGroupFromEvents(
                  graceEvents,
                  activeClef,
                  noteId,
                  eventIndex,
                  noteRefs,
                  measure,
                  measureIndexInPart,
                  staff,
                  voiceId,
                  graceSide
                ),
              }
            : {}),
        };
        content.push(wrapped);
      } else {
        tokens.push(buildEasyScoreToken(g, activeClef, noteId));
      }

      // Tuplet runs: consecutive groups sharing the same time-modification ratio.
      const tm = g.timeModification;
      if (tm && !g.rest) {
        if (
          tupletRun &&
          tupletRun.actual === tm.actualNotes &&
          tupletRun.normal === tm.normalNotes
        ) {
          tupletRun.count++;
        } else {
          flushTuplet();
          tupletRun = {
            start: eventIndex,
            count: 1,
            actual: tm.actualNotes,
            normal: tm.normalNotes,
          };
        }
      } else {
        flushTuplet();
      }

      eventIndex++;
    }
    flushTuplet();

    // Trailing clef changes after the last note (rare) — still record for state continuity.
    while (clefChangeIdx < clefChanges.length) {
      const change = clefChanges[clefChangeIdx++]!;
      if (change.clef !== activeClef) {
        content.push({ change: { clef: change.clef } });
        activeClef = change.clef;
      }
    }

    voices.push({
      notes: useTyped ? content : tokens.join(', '),
      stem: stemForVoice(events, voiceIndex, voiceIds.length),
      autoBeam: true,
      ...(tuplets.length ? { tuplets } : {}),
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

  const { measures, partMeasures, selectedCount } = selectOpeningMeasures(score, options);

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
      ? `${slugify(baseTitle)}-opening-${selectedCount}-preview`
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

  // Initial state: attributes at the start of the first measure only.
  for (const attrs of measures[0]!.attributes) {
    if (isAtMeasureStart(attrs.at)) applyAttributesAt(attrs, staffStates, diagnostics, measures[0]!.number);
  }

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
  /** End-of-bar grace notes awaiting the next sounding host (key: `${staff}:${voice}`). */
  const pendingGrace = new Map<string, MusicXmlNoteEventIR[]>();

  compositionSource.forEach((srcMeasure, compositionIndex) => {
    // Measure-start attributes only (mid-measure clefs are emitted inside the voice).
    for (const attrs of srcMeasure.attributes) {
      if (isAtMeasureStart(attrs.at)) {
        applyAttributesAt(attrs, staffStates, diagnostics, srcMeasure.number);
      }
    }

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
          diagnostics,
          pendingGrace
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

    // Advance staff state with mid-measure attribute changes for the next bar.
    for (const attrs of srcMeasure.attributes) {
      if (!isAtMeasureStart(attrs.at)) {
        applyAttributesAt(attrs, staffStates, diagnostics, srcMeasure.number);
      }
    }
  });

  if (pendingGrace.size > 0) {
    for (const [key, events] of pendingGrace) {
      diagnostics.push({
        code: 'conversion-failed',
        message: `Unattached grace note(s) remain after final measure (voice key ${key}, ${events.length} event(s))`,
      });
    }
    throw new ConversionError(
      'Grace note(s) have no host principal note in the voice',
      diagnostics
    );
  }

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
    // Same staff + pitch; voice may differ (MusicXML often puts chord-member stops in another voice).
    const stop = noteRefs.find(
      (n) =>
        n !== start &&
        !usedStops.has(n) &&
        n.tieStop &&
        n.staff === start.staff &&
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
      selectedCount,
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
  // Soft row plan for inspectors / legacy mounts. G4 A4 mode reflows by engraved width.
  const measureRows = packMeasureRows(maxOrdinary, selectedCount > 8 ? 6 : maxOrdinary + 1);
  const pageLayout = options.pageLayout ?? (selectedCount > 8 ? 'a4-portrait' : 'rows');

  // MusicXML fingering digits → composition.fingerings[].originalFinger (provenance musicxml).
  // Heads with no source fingering are omitted (resolver treats missing original as 0).
  const fingerings: HeadFingering[] = [];
  for (const ref of noteRefs) {
    if (!ref.pitch) continue;
    if (ref.fingering == null || ref.fingering < 1 || ref.fingering > 5) continue;
    fingerings.push({
      noteId: ref.noteId,
      headIndex: ref.chordMemberIndex,
      originalFinger: ref.fingering as 1 | 2 | 3 | 4 | 5,
      originalProvenance: 'musicxml',
    });
  }

  const composition: SerializableCompositionSpec = {
    accidentals: 'literal',
    staves,
    stemPolicy: 'active-voices',
    continuous: {
      groups: [{ first: 'treble', last: 'bass', type: 'brace', barlines: true }],
      ...(continuousSpans.length ? { spans: continuousSpans } : {}),
    },
    system: { spaceBetweenStaves: 12 },
    ...(fingerings.length ? { fingerings } : {}),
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
        openingMeasureCount: selectedCount,
        sourceMeasureNumbers: measures.map((m) => m.number),
        pageLayout,
        sourceMeasureCount: partMeasures.length,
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

/** Pack measure numbers 0..maxOrdinary into rows of at most `perRow` measures. */
function packMeasureRows(maxOrdinary: number, perRow: number): number[][] {
  const rows: number[][] = [];
  const all = Array.from({ length: maxOrdinary + 1 }, (_, i) => i);
  const size = Math.max(1, perRow);
  for (let i = 0; i < all.length; i += size) {
    rows.push(all.slice(i, i + size));
  }
  return rows.length ? rows : [[0]];
}
