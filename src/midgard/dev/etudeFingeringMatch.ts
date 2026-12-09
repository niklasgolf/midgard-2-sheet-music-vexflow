/**
 * Match Étude fingering transcription JSON (page files) to Song heads.
 * Dev-only; used by etudePersistence backfill for userFinger seeding.
 *
 * Color map (same as page 1): grey=1, white=2, blue=3, yellow=4, red=5.
 * null color → no fingering written; pitch still consumes the row slot.
 */

import { applyDots, R, rAdd, rCmp, rEq, rMul, rToString, type Rational } from '../musicxml/rational';
import confirmedFingerings from './etudeConfirmedFingerings.json';
import { buildFingeringDisplayLookup, seedUserFingersFromAttachments } from '../song/fingering';
import { midiFromKey } from '../specialStaff/pitch';
import type {
  GraceGroupSpec,
  NoteAttachment,
  SerializableCompositionSpec,
  SerializableEasyScoreContent,
  SerializableMeasureSpec,
  SerializableStaveNoteStruct,
  SerializableVoiceSpec,
  Song,
} from '../song/types';

export const ETUDE_FINGERING_COLOR_TO_FINGER: Readonly<Record<string, 1 | 2 | 3 | 4 | 5>> = {
  grey: 1,
  white: 2,
  blue: 3,
  yellow: 4,
  red: 5,
};

export type EtudeFingeringColor = keyof typeof ETUDE_FINGERING_COLOR_TO_FINGER | null;

export type EtudeFingeringNoteEntry = readonly [pitch: string, color: EtudeFingeringColor];

export interface EtudeFingeringGraceSpec {
  onsetInQuarterNotes: string;
  notes: readonly EtudeFingeringNoteEntry[];
}

export interface EtudeFingeringMeasureSpec {
  heldAtStart?: readonly EtudeFingeringNoteEntry[];
  rows?: readonly (readonly EtudeFingeringNoteEntry[])[];
  graceNotes?: readonly EtudeFingeringGraceSpec[];
}

/** One page file: measure keys → measure block (or null). */
export type EtudeFingeringPageJson = Record<string, EtudeFingeringMeasureSpec | null>;

export type MatchedFingeringAttachment = Extract<NoteAttachment, { kind: 'fingering' }> & {
  _meta?: {
    measure: number;
    pitch: string;
    onset: string;
    source: string;
    page?: number;
  };
};

export interface UnresolvedFingering {
  measure: number;
  pitch: string;
  onset: string;
  reason: string;
  page?: number;
  color?: EtudeFingeringColor;
}

export interface EtudeFingeringMatchPageStats {
  page: number;
  measureFrom: number;
  measureTo: number;
  /** Colored source entries in the page JSON. */
  sourceColored: number;
  /** Null-color source entries (alignment only). */
  sourceNull: number;
  /** Stored head records that received a matched finger attachment. */
  matchedHeads: number;
  unresolved: number;
}

export interface EtudeFingeringMatchResult {
  attachments: MatchedFingeringAttachment[];
  unresolved: UnresolvedFingering[];
  pageStats: EtudeFingeringMatchPageStats[];
  sourceColoredTotal: number;
  sourceNullTotal: number;
}

interface SongHead {
  measure: number;
  noteId: string;
  headIndex: number;
  pitch: string;
  midi: number;
  onset: Rational;
  duration: Rational;
  hand: 'LH' | 'RH';
  voice: number;
  rest: boolean;
  isGrace: boolean;
}

interface TimedEvent {
  id: string;
  keys: string[];
  durationToken: string;
  rest: boolean;
  grace?: GraceGroupSpec;
  timedIndex: number;
}

function parseDurationToken(tok: string): Rational {
  const cleaned = tok.replace(/\/r\.?$/, '');
  const m = /^(w|h|q|128|64|32|16|8)(\.*)$/.exec(cleaned);
  if (!m) throw new Error(`Bad duration token "${tok}"`);
  const baseMap: Record<string, Rational> = {
    w: R(1, 1),
    h: R(1, 2),
    q: R(1, 4),
    '8': R(1, 8),
    '16': R(1, 16),
    '32': R(1, 32),
    '64': R(1, 64),
    '128': R(1, 128),
  };
  const base = baseMap[m[1]!]!;
  return applyDots(base, m[2]?.length ?? 0);
}

function scientificToVfKey(pitch: string): string {
  const m = /^([A-Ga-g])([#b]*)(\d+)$/.exec(pitch.trim());
  if (!m) return pitch;
  return `${m[1]!.toLowerCase()}${m[2]}/${m[3]}`;
}

function vfOrEasyKeyToScientific(key: string): string {
  const trimmed = key.trim();
  if (trimmed.includes('/')) {
    const m = /^([a-gA-G])([#bn]*)\/(\d+)$/.exec(trimmed);
    if (!m) return trimmed;
    const letter = m[1]!.toUpperCase();
    const acc = (m[2] ?? '').replace(/n/g, '');
    return `${letter}${acc}${m[3]}`;
  }
  const m = /^([A-Ga-g])([#bn]*)(\d+)$/.exec(trimmed);
  if (!m) return trimmed;
  const letter = m[1]!.toUpperCase();
  const acc = (m[2] ?? '').replace(/n/g, '');
  return `${letter}${acc}${m[3]}`;
}

function pitchMidi(pitch: string): number {
  return midiFromKey(scientificToVfKey(pitch));
}

function parseFractionString(s: string): Rational {
  const trimmed = s.trim();
  const frac = /^(-?\d+)\s*\/\s*(-?\d+)$/.exec(trimmed);
  if (frac) return R(Number(frac[1]), Number(frac[2]));
  // Integer quarters (e.g. "0", "1", "2") — whole-number numerator over 1.
  if (/^-?\d+$/.test(trimmed)) return R(Number(trimmed), 1);
  throw new Error(`Bad fraction "${s}"`);
}

/** Quarters → whole notes. */
function quartersToWhole(q: Rational): Rational {
  return rMul(q, R(1, 4));
}

function splitEasyScoreEvents(notes: string): string[] {
  const events: string[] = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < notes.length; i++) {
    const ch = notes[i]!;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      const piece = notes.slice(start, i).trim();
      if (piece) events.push(piece);
      start = i + 1;
    }
  }
  const last = notes.slice(start).trim();
  if (last) events.push(last);
  return events;
}

function parseEasyScoreToken(token: string): Omit<TimedEvent, 'timedIndex' | 'grace'> {
  const idMatch = /id\s*=\s*"([^"]+)"/.exec(token);
  const id = idMatch?.[1] ?? '';
  const body = token.replace(/\[[^\]]*\]\s*$/, '').trim();
  const rest = /\/r\.?$/.test(body) || /\/r\./.test(body);
  const chord = /^\(([^)]+)\)\/([^/]+)/.exec(body);
  if (chord) {
    return {
      id,
      keys: chord[1]!.trim().split(/\s+/),
      durationToken: chord[2]!.replace(/\/r\.?$/, ''),
      rest: false,
    };
  }
  const single = /^([^/]+)\/([^/]+)(?:\/r)?/.exec(body);
  if (!single) throw new Error(`Cannot parse EasyScore token: ${token}`);
  return {
    id,
    keys: rest ? [] : [single[1]!],
    durationToken: single[2]!,
    rest,
  };
}

function isNoteItem(
  item: SerializableEasyScoreContent
): item is {
  note: SerializableStaveNoteStruct;
  id?: string;
  stave?: string;
  grace?: GraceGroupSpec;
} {
  return typeof item === 'object' && item !== null && 'note' in item;
}

function isSkipItem(
  item: SerializableEasyScoreContent
): item is { skip: string | { duration: string; dots?: number }; id?: string } {
  return typeof item === 'object' && item !== null && 'skip' in item;
}

function timedEventsFromVoice(voice: SerializableVoiceSpec): TimedEvent[] {
  const out: TimedEvent[] = [];
  let timedIndex = 0;
  if (typeof voice.notes === 'string') {
    for (const token of splitEasyScoreEvents(voice.notes)) {
      if (/^;/.test(token.trim())) continue; // clef change markers
      const parsed = parseEasyScoreToken(token);
      out.push({ ...parsed, timedIndex: timedIndex++ });
    }
    return out;
  }
  for (const item of voice.notes) {
    if (typeof item === 'string') {
      if (/^;/.test(item.trim())) continue;
      const parsed = parseEasyScoreToken(item);
      out.push({ ...parsed, timedIndex: timedIndex++ });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    if (isSkipItem(item)) {
      const skip = item.skip;
      const dur =
        typeof skip === 'string' ? skip : skip.duration + '.'.repeat(skip.dots ?? 0);
      out.push({
        id: typeof item.id === 'string' ? item.id : '',
        keys: [],
        durationToken: dur,
        rest: true,
        timedIndex: timedIndex++,
      });
      continue;
    }
    if ('direction' in item || 'change' in item) continue;
    if (isNoteItem(item)) {
      const note = item.note;
      const keys = note.keys ?? [];
      const dots = note.dots ?? 0;
      const durationToken = note.duration + '.'.repeat(dots);
      out.push({
        id: typeof item.id === 'string' ? item.id : '',
        keys: [...keys],
        durationToken,
        rest: note.type === 'r' || /\/r/.test(note.duration),
        grace: item.grace,
        timedIndex: timedIndex++,
      });
    }
  }
  return out;
}

function tupletScaleForIndex(voice: SerializableVoiceSpec, timedIndex: number): Rational {
  for (const t of voice.tuplets ?? []) {
    if (timedIndex >= t.start && timedIndex < t.start + t.count) {
      const num = t.options?.numNotes ?? 3;
      const occ = t.options?.notesOccupied ?? 2;
      return R(occ, num);
    }
  }
  return R(1, 1);
}

function collectSongHeads(composition: SerializableCompositionSpec): {
  heads: SongHead[];
  ties: Array<{ from: string; to: string; fromHead: number; toHead: number; id: string }>;
} {
  const heads: SongHead[] = [];
  const staves = composition.staves ?? [];
  for (let si = 0; si < staves.length; si++) {
    const stave = staves[si]!;
    const hand: 'LH' | 'RH' = /bass|left|lh/i.test(stave.id) || si === 1 ? 'LH' : 'RH';
    const clef = stave.clef ?? (hand === 'LH' ? 'bass' : 'treble');
    stave.measures.forEach((measure: SerializableMeasureSpec, mi: number) => {
      measure.voices.forEach((voice, vi) => {
        const events = timedEventsFromVoice(voice);
        let cursor = R(0, 1);
        for (const ev of events) {
          const graphical = parseDurationToken(ev.durationToken);
          const scale = tupletScaleForIndex(voice, ev.timedIndex);
          const sounding = rMul(graphical, scale);
          if (ev.grace?.notes?.length) {
            // before → host attack; after → end of host sounding duration
            const graceOnset =
              ev.grace.side === 'after' ? rAdd(cursor, sounding) : cursor;
            ev.grace.notes.forEach((g, gi) => {
              const gid = g.id ?? `${ev.id}-g${gi}`;
              g.keys.forEach((key, hi) => {
                const pitch = vfOrEasyKeyToScientific(key);
                heads.push({
                  measure: mi,
                  noteId: gid,
                  headIndex: hi,
                  pitch,
                  midi: midiFromKey(key.includes('/') ? key : scientificToVfKey(pitch), clef),
                  onset: graceOnset,
                  duration: R(0, 1),
                  hand,
                  voice: vi,
                  rest: false,
                  isGrace: true,
                });
              });
            });
          }
          if (!ev.rest && ev.keys.length && ev.id) {
            ev.keys.forEach((key, hi) => {
              const pitch = vfOrEasyKeyToScientific(key);
              heads.push({
                measure: mi,
                noteId: ev.id,
                headIndex: hi,
                pitch,
                midi: midiFromKey(key.includes('/') ? key : scientificToVfKey(pitch), clef),
                onset: cursor,
                duration: sounding,
                hand,
                voice: vi,
                rest: false,
                isGrace: false,
              });
            });
          }
          cursor = rAdd(cursor, sounding);
        }
      });
    });
  }

  const ties: Array<{ from: string; to: string; fromHead: number; toHead: number; id: string }> = [];
  for (const span of composition.continuous?.spans ?? []) {
    if (span.kind !== 'tie') continue;
    ties.push({
      from: span.from,
      to: span.to,
      fromHead: span.fromHead ?? 0,
      toHead: span.toHead ?? 0,
      id: span.id,
    });
  }
  return { heads, ties };
}

function headKey(h: { noteId: string; headIndex: number }): string {
  return `${h.noteId}#${h.headIndex}`;
}

function onsetKey(onset: Rational): string {
  const s = R(onset.n, onset.d);
  return rToString(s);
}

/**
 * Unique attack onsets in a measure (pitched non-grace heads), sorted.
 * Tie continuations still have an onset at the tied-to note — they are excluded
 * when building the row map only if they were claimed via heldAtStart.
 */
function attackOnsetsForMeasure(
  heads: SongHead[],
  measure: number,
  excludeKeys: Set<string>
): Rational[] {
  const seen = new Map<string, Rational>();
  for (const h of heads) {
    if (h.measure !== measure || h.rest || h.isGrace) continue;
    if (excludeKeys.has(headKey(h))) continue;
    const k = onsetKey(h.onset);
    if (!seen.has(k)) seen.set(k, h.onset);
  }
  return [...seen.values()].sort((a, b) => rCmp(a, b));
}

/** Apply reviewed colors to undecided heads or a specific previously reviewed color. */
export function applyEtudeConfirmedFingerings(song: Song): Song {
  const { heads } = collectSongHeads(song.music.composition);
  const existing = buildFingeringDisplayLookup(song, 'user');
  const attachments: NoteAttachment[] = [];
  for (const { noteId, headIndex, pitch, color, previousColor } of confirmedFingerings) {
    const current = existing.get(noteId)?.get(headIndex);
    const previousFinger = previousColor ? ETUDE_FINGERING_COLOR_TO_FINGER[previousColor] : undefined;
    if (current !== undefined && current !== String(previousFinger)) continue;
    const finger = ETUDE_FINGERING_COLOR_TO_FINGER[color];
    const head = heads.find((h) => h.noteId === noteId && h.headIndex === headIndex
      && !h.rest && h.midi === pitchMidi(pitch));
    if (!head || !finger) continue;
    attachments.push({
      noteId,
      headIndex,
      kind: 'fingering',
      finger: String(finger),
      position: head.hand === 'LH' ? 'below' : 'above',
    });
  }
  return seedUserFingersFromAttachments(song, attachments, false).song;
}

export function matchEtudeFingeringPages(
  song: Song,
  pages: readonly { page: number; json: EtudeFingeringPageJson }[]
): EtudeFingeringMatchResult {
  const { heads, ties } = collectSongHeads(song.music.composition);
  const attachments: MatchedFingeringAttachment[] = [];
  const unresolved: UnresolvedFingering[] = [];
  const matchedKeys = new Set<string>();
  const pageStats: EtudeFingeringMatchPageStats[] = [];
  let sourceColoredTotal = 0;
  let sourceNullTotal = 0;

  const addAttach = (
    h: SongHead,
    finger: 1 | 2 | 3 | 4 | 5,
    source: string,
    page: number
  ) => {
    const key = headKey(h);
    attachments.push({
      noteId: h.noteId,
      kind: 'fingering',
      finger: String(finger),
      position: h.hand === 'LH' ? 'below' : 'above',
      headIndex: h.headIndex,
      _meta: {
        measure: h.measure,
        pitch: h.pitch,
        onset: onsetKey(h.onset),
        source,
        page,
      },
    });
    matchedKeys.add(key);
  };

  for (const { page, json } of pages) {
    let sourceColored = 0;
    let sourceNull = 0;
    let matchedBefore = attachments.length;
    let unresolvedBefore = unresolved.length;
    const measureNums: number[] = [];

    const countEntry = (color: EtudeFingeringColor) => {
      if (color == null) sourceNull++;
      else sourceColored++;
    };

    for (const [mKey, block] of Object.entries(json)) {
      if (!block || typeof block !== 'object') continue;
      if (!/^M\d+$/.test(mKey)) continue;
      const mi = Number(mKey.slice(1));
      measureNums.push(mi);
      for (const [, color] of block.heldAtStart ?? []) countEntry(color);
      for (const row of block.rows ?? []) for (const [, color] of row) countEntry(color);
      for (const g of block.graceNotes ?? []) for (const [, color] of g.notes) countEntry(color);

      const heldClaimed = new Set<string>();

      // heldAtStart → tied-into heads
      for (const [pitch, color] of block.heldAtStart ?? []) {
        const finger =
          color == null ? null : ETUDE_FINGERING_COLOR_TO_FINGER[color] ?? null;
        const midi = pitchMidi(pitch);
        const tiesInto = ties.filter((t) => {
          const to = heads.find((h) => h.noteId === t.to && h.headIndex === t.toHead);
          return to && to.measure === mi && to.midi === midi && !to.isGrace;
        });
        if (tiesInto.length === 0) {
          unresolved.push({
            measure: mi,
            pitch,
            onset: 'heldAtStart',
            reason: 'no tie into measure',
            page,
            color,
          });
          continue;
        }
        for (const t of tiesInto) {
          const to = heads.find((h) => h.noteId === t.to && h.headIndex === t.toHead);
          if (!to) continue;
          heldClaimed.add(headKey(to));
          if (finger != null) {
            addAttach(to, finger, `heldAtStart ${mKey} via ${t.id}`, page);
          }
        }
      }

      const onsets = attackOnsetsForMeasure(heads, mi, heldClaimed);
      const rows = block.rows ?? [];
      if (rows.length > 0 && rows.length !== onsets.length) {
        // Still attempt index alignment; report once.
        unresolved.push({
          measure: mi,
          pitch: '—',
          onset: 'row-map',
          reason: `row count ${rows.length} vs Song attack onsets ${onsets.length}`,
          page,
        });
      }

      rows.forEach((row, ri) => {
        const onset = onsets[ri];
        if (!onset) {
          for (const [pitch, color] of row) {
            unresolved.push({
              measure: mi,
              pitch,
              onset: `row${ri}`,
              reason: 'no Song onset for row index',
              page,
              color,
            });
          }
          return;
        }
        let pool = heads.filter(
          (h) =>
            h.measure === mi &&
            !h.isGrace &&
            !h.rest &&
            rEq(h.onset, onset) &&
            !heldClaimed.has(headKey(h))
        );

        for (const [pitch, color] of row) {
          const midi = pitchMidi(pitch);
          const finger =
            color == null ? null : ETUDE_FINGERING_COLOR_TO_FINGER[color] ?? null;
          const cands = pool.filter((h) => h.midi === midi);
          if (cands.length === 0) {
            unresolved.push({
              measure: mi,
              pitch,
              onset: onsetKey(onset),
              reason: 'no Song head at onset',
              page,
              color,
            });
            continue;
          }
          const hands = new Set(cands.map((c) => c.hand));
          if (hands.size > 1) {
            unresolved.push({
              measure: mi,
              pitch,
              onset: onsetKey(onset),
              reason: `ambiguous hands ${[...hands].join(',')}`,
              page,
              color,
            });
            // Do not assign; do not shift later notes onto these candidates.
            continue;
          }
          // Same-key consolidation: assign all same-hand same-onset same-pitch heads.
          for (const c of cands) {
            if (finger != null) {
              addAttach(c, finger, `row M${mi} onset ${onsetKey(onset)}`, page);
            } else {
              matchedKeys.add(headKey(c)); // consume for alignment without writing
            }
            pool = pool.filter((n) => !(n.noteId === c.noteId && n.headIndex === c.headIndex));
          }
        }
      });

      // Grace notes
      for (const g of block.graceNotes ?? []) {
        let hostOnset: Rational;
        try {
          hostOnset = quartersToWhole(parseFractionString(g.onsetInQuarterNotes));
        } catch {
          unresolved.push({
            measure: mi,
            pitch: '—',
            onset: g.onsetInQuarterNotes,
            reason: 'bad grace onset fraction',
            page,
          });
          continue;
        }
        for (const [pitch, color] of g.notes) {
          const finger =
            color == null ? null : ETUDE_FINGERING_COLOR_TO_FINGER[color] ?? null;
          const midi = pitchMidi(pitch);
          const cands = heads.filter(
            (h) =>
              h.measure === mi &&
              h.isGrace &&
              h.midi === midi &&
              rEq(h.onset, hostOnset)
          );
          if (cands.length === 0) {
            unresolved.push({
              measure: mi,
              pitch,
              onset: g.onsetInQuarterNotes,
              reason: 'no grace head',
              page,
              color,
            });
            continue;
          }
          if (cands.length > 1) {
            unresolved.push({
              measure: mi,
              pitch,
              onset: g.onsetInQuarterNotes,
              reason: 'ambiguous grace',
              page,
              color,
            });
            continue;
          }
          if (finger != null) {
            addAttach(cands[0]!, finger, `grace M${mi} onset ${g.onsetInQuarterNotes}`, page);
          }
        }
      }
    }

    sourceColoredTotal += sourceColored;
    sourceNullTotal += sourceNull;
    pageStats.push({
      page,
      measureFrom: measureNums.length ? Math.min(...measureNums) : -1,
      measureTo: measureNums.length ? Math.max(...measureNums) : -1,
      sourceColored,
      sourceNull,
      matchedHeads: attachments.length - matchedBefore,
      unresolved: unresolved.length - unresolvedBefore,
    });
  }

  return {
    attachments,
    unresolved,
    pageStats,
    sourceColoredTotal,
    sourceNullTotal,
  };
}

/** Fetch public/etude-fingering-page-2.json … page-10.json. */
export async function loadEtudeFingeringPages2to10(): Promise<
  { page: number; json: EtudeFingeringPageJson }[]
> {
  const out: { page: number; json: EtudeFingeringPageJson }[] = [];
  for (let page = 2; page <= 10; page++) {
    const res = await fetch(`/etude-fingering-page-${page}.json`);
    if (!res.ok) {
      throw new Error(`Failed to load etude-fingering-page-${page}.json (${res.status})`);
    }
    out.push({ page, json: (await res.json()) as EtudeFingeringPageJson });
  }
  return out;
}
