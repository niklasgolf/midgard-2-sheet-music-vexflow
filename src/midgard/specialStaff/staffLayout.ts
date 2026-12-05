/**
 * Adaptive midGard staff range — which colored groups a musical row needs.
 *
 * Rules:
 *   - Groups 2 and 3 (pastel blue) always remain.
 *   - Outer pastel red groups (0, 1 and/or 4, 5) may be dropped.
 *   - Never remove an intermediate group; the kept set is always contiguous.
 *   - Never compress gaps or change pitch↔Y mapping — only crop and translate.
 */

import {
  MIDI_F3,
  MIDI_G4,
  MIDGARD_GROUP_COUNT,
  MIDGARD_STAFF_HEIGHT,
  MIDGARD_STROKE,
  midgardGroupLines,
  midgardGroupTop,
  midgardNoteY,
  midgardStaffBottom,
} from './geometry';
import { keySignatureMidis } from './keySignatureAnchors';
import { midgardLedgerYs } from './ledgerLines';
import { midiFromKey } from './pitch';
import {
  compositionIndexForOrdinaryMeasure,
  measurePairAt,
  openingContextFromSong,
} from '../engraving/fromComposition';
import type {
  SerializableEasyScoreContent,
  SerializableMeasureSpec,
  SerializableVoiceSpec,
  Song,
} from '../song/types';

/** Inclusive group index 0…5 (top → bottom). */
export type MidgardGroupIndex = 0 | 1 | 2 | 3 | 4 | 5;

/** Permanent blue core. */
export const MIDGARD_CORE_GROUPS: readonly MidgardGroupIndex[] = [2, 3];

/**
 * Layout for one Special Staff engraving pass.
 * Absolute pitch geometry (`midgardNoteY`) is unchanged; `yOffset` shifts into SVG space.
 */
export interface StaffLayout {
  /** Contiguous groups painted in this version. */
  readonly groups: readonly MidgardGroupIndex[];
  readonly firstGroup: MidgardGroupIndex;
  readonly lastGroup: MidgardGroupIndex;
  /** Add to canonical absolute Y → SVG-local Y. */
  readonly yOffset: number;
  /** Staff chrome height (no external pads). */
  readonly staffHeight: number;
  readonly kind: 'full' | 'minimized';
}

function staffHeightForGroups(first: number, last: number): number {
  const top = midgardGroupTop(first);
  const bottom = midgardGroupLines(last)[3]!;
  return bottom - top + MIDGARD_STROKE;
}

function yOffsetForFirstGroup(first: number): number {
  // Keep the same top-line convention as the full staff (STROKE/2).
  return midgardGroupTop(0) - midgardGroupTop(first);
}

function makeLayout(
  first: MidgardGroupIndex,
  last: MidgardGroupIndex,
  kind: StaffLayout['kind']
): StaffLayout {
  const groups: MidgardGroupIndex[] = [];
  for (let g = first; g <= last; g++) groups.push(g as MidgardGroupIndex);
  return {
    groups,
    firstGroup: first,
    lastGroup: last,
    yOffset: yOffsetForFirstGroup(first),
    staffHeight: staffHeightForGroups(first, last),
    kind,
  };
}

/** Complete six-group staff (canonical coordinates, yOffset 0). */
export const FULL_STAFF_LAYOUT: StaffLayout = makeLayout(0, 5, 'full');

/** Layout that paints only the given inclusive group range (for tests / hypothetics). */
export function staffLayoutForGroupRange(
  first: MidgardGroupIndex,
  last: MidgardGroupIndex,
  kind: StaffLayout['kind'] = 'minimized'
): StaffLayout {
  if (first > last) throw new RangeError(`Invalid group range ${first}…${last}`);
  if (first > 2 || last < 3) {
    throw new RangeError('Staff layout must always include blue core groups 2 and 3');
  }
  return makeLayout(first, last, kind);
}

export function layoutY(absoluteY: number, layout: StaffLayout): number {
  return absoluteY + layout.yOffset;
}

export function layoutNoteY(midi: number, layout: StaffLayout): number {
  return layoutY(midgardNoteY(midi), layout);
}

export function layoutGroupLines(index: number, layout: StaffLayout): number[] {
  return midgardGroupLines(index).map((y) => layoutY(y, layout));
}

export function layoutGroupTop(index: number, layout: StaffLayout): number {
  return layoutY(midgardGroupTop(index), layout);
}

export function layoutStaffBottom(layout: StaffLayout): number {
  if (layout.kind === 'full' && layout.firstGroup === 0 && layout.lastGroup === 5) {
    return layoutY(midgardStaffBottom(), layout);
  }
  return layoutGroupLines(layout.lastGroup, layout)[3]!;
}

export function layoutStaveOriginY(layout: StaffLayout): number {
  return layoutNoteY(60, layout); // C4
}

/** True when `y` (canonical) falls on a colored group band. */
export function groupIndexForCanonicalY(y: number, epsilon = 0.51): MidgardGroupIndex | null {
  for (let g = 0; g < MIDGARD_GROUP_COUNT; g++) {
    const lines = midgardGroupLines(g);
    const top = lines[0]!;
    const bottom = lines[3]!;
    if (y >= top - epsilon && y <= bottom + epsilon) return g as MidgardGroupIndex;
  }
  return null;
}

/**
 * Groups required by sounding pitches (noteheads + their midGard ledger Ys).
 * Blue core is always included. Result is expanded to a contiguous inclusive range.
 */
export function computeRequiredGroupRange(midis: readonly number[]): {
  first: MidgardGroupIndex;
  last: MidgardGroupIndex;
  midisUsed: number[];
} {
  const needed = new Set<MidgardGroupIndex>(MIDGARD_CORE_GROUPS);
  const midisUsed: number[] = [];

  for (const midi of midis) {
    if (!Number.isInteger(midi) || midi < 0 || midi > 127) continue;
    midisUsed.push(midi);
    const ys = [midgardNoteY(midi), ...midgardLedgerYs(midi)];
    for (const y of ys) {
      const g = groupIndexForCanonicalY(y);
      if (g !== null) needed.add(g);
    }
  }

  let first = Math.min(...needed) as MidgardGroupIndex;
  let last = Math.max(...needed) as MidgardGroupIndex;
  // Never drop the blue core even if somehow missing.
  first = Math.min(first, 2) as MidgardGroupIndex;
  last = Math.max(last, 3) as MidgardGroupIndex;
  return { first, last, midisUsed };
}

export function computeMinimizedStaffLayout(midis: readonly number[]): StaffLayout {
  const { first, last } = computeRequiredGroupRange(midis);
  if (first === 0 && last === 5) return FULL_STAFF_LAYOUT;
  return makeLayout(first, last, 'minimized');
}

// ——— Song pitch collection (row-wide) ———

function isRestKey(key: string): boolean {
  return /^r\b/i.test(key.trim()) || key.trim().toLowerCase() === 'r';
}

function collectKeysFromEasyScoreToken(token: string): string[] {
  const trimmed = token.trim();
  if (!trimmed || trimmed.startsWith('#')) return [];
  // Duration / chord forms: "C#5/8", "(C4 E4)/4", "r/8", "Bb3/16."
  if (/^r\b/i.test(trimmed)) return [];
  const chord = /^\(([^)]+)\)/.exec(trimmed);
  if (chord) {
    return chord[1]!
      .split(/\s+/)
      .map((k) => k.trim())
      .filter((k) => k && !isRestKey(k));
  }
  const m = /^([A-Ga-g][b#n]*\/?\d+)/.exec(trimmed);
  if (m) return [m[1]!.includes('/') ? m[1]! : m[1]!];
  // EasyScore "Eb4/8" without slash between letter and octave already handled above.
  const bare = /^([A-Ga-g][b#n]*)(\d+)/.exec(trimmed);
  if (bare) return [`${bare[1]}/${bare[2]}`];
  return [];
}

function splitEasyScoreVoiceString(notes: string): string[] {
  // Lightweight split on commas — Ballade seeds use comma-separated events.
  return notes
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function collectMidisFromVoice(voice: SerializableVoiceSpec, defaultClef: string): number[] {
  const out: number[] = [];
  let clef = defaultClef;

  const pushKeys = (keys: readonly string[] | undefined, keyClef: string) => {
    if (!keys) return;
    for (const key of keys) {
      if (!key || isRestKey(key)) continue;
      try {
        out.push(midiFromKey(key, keyClef));
      } catch {
        /* ignore unresolvable */
      }
    }
  };

  const walkContent = (item: SerializableEasyScoreContent) => {
    if (typeof item === 'string') {
      for (const token of splitEasyScoreVoiceString(item)) {
        if (token.startsWith(';') && token.endsWith(';')) {
          const inner = token.slice(1, -1).trim();
          if (inner === 'treble' || inner === 'bass') clef = inner;
          continue;
        }
        pushKeys(collectKeysFromEasyScoreToken(token), clef);
      }
      return;
    }
    const rec = item as Record<string, unknown>;
    if (rec.change && typeof rec.change === 'object') {
      const ch = rec.change as { clef?: string };
      if (ch.clef === 'treble' || ch.clef === 'bass') clef = ch.clef;
      return;
    }
    if ('skip' in rec || 'direction' in rec) return;

    if (rec.note && typeof rec.note === 'object') {
      const note = rec.note as { keys?: string[]; clef?: string };
      const noteClef = note.clef === 'bass' || note.clef === 'treble' ? note.clef : clef;
      pushKeys(note.keys, noteClef);
      const grace = rec.grace as
        | { notes?: { keys?: string[]; clef?: string }[] }
        | undefined;
      if (grace?.notes) {
        for (const g of grace.notes) {
          const gClef = g.clef === 'bass' || g.clef === 'treble' ? g.clef : noteClef;
          pushKeys(g.keys, gClef);
        }
      }
      return;
    }

    // Bare StaveNoteStruct
    if (typeof rec.duration === 'string') {
      const noteClef = rec.clef === 'bass' || rec.clef === 'treble' ? rec.clef : clef;
      pushKeys(rec.keys as string[] | undefined, noteClef);
    }
  };

  if (typeof voice.notes === 'string') {
    walkContent(voice.notes);
  } else {
    for (const item of voice.notes) walkContent(item);
  }
  return out;
}

function collectMidisFromMeasure(
  measure: SerializableMeasureSpec,
  defaultClef: string
): number[] {
  const out: number[] = [];
  for (const voice of measure.voices) {
    out.push(...collectMidisFromVoice(voice, defaultClef));
  }
  return out;
}

/**
 * Sounding MIDI numbers for every ordinary measure in a row (both hands,
 * all voices, chords, grace notes). Measure 0 contributes clef / key-signature
 * anchors (and Type B pickup pitches) so minimize keeps them correctly placed.
 */
export function collectRowSoundingMidis(
  song: Song,
  measureNumbers: readonly number[]
): number[] {
  const composition = song.music.composition;
  const context = openingContextFromSong(song);
  const midis: number[] = [];

  for (const n of measureNumbers) {
    if (n === 0) {
      midis.push(MIDI_G4, MIDI_F3, ...keySignatureMidis(context.key));
      const m0 = song.music.measure0;
      if (m0.kind === 'anacrusis') {
        try {
          const pickupIndex = m0.compositionMeasureIndex ?? 0;
          const pair = measurePairAt(composition, pickupIndex);
          midis.push(...collectMidisFromMeasure(pair.treble, 'treble'));
          midis.push(...collectMidisFromMeasure(pair.bass, 'bass'));
        } catch {
          /* pickup missing — skip */
        }
      }
      continue;
    }
    try {
      const index = compositionIndexForOrdinaryMeasure(song, n);
      const pair = measurePairAt(composition, index);
      midis.push(...collectMidisFromMeasure(pair.treble, 'treble'));
      midis.push(...collectMidisFromMeasure(pair.bass, 'bass'));
    } catch {
      /* measure missing — skip */
    }
  }
  return midis;
}

/** Minimize layout for a Song row (general — any future row / song). */
export function minimizeStaffLayoutForRow(
  song: Song,
  measureNumbers: readonly number[]
): StaffLayout {
  return computeMinimizedStaffLayout(collectRowSoundingMidis(song, measureNumbers));
}

/** Assert FULL_STAFF_LAYOUT height matches the historical constant. */
export function assertFullStaffHeight(): boolean {
  return Math.abs(FULL_STAFF_LAYOUT.staffHeight - MIDGARD_STAFF_HEIGHT) < 0.01;
}
