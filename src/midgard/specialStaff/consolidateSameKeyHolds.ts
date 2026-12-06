/**
 * midGard chromatic engraving: same hand + same onset + same sounding key →
 * draw only the longer hold; omit the shorter (no replacement rest).
 * Song data and traditional engraving are not modified.
 */

import {
  Category,
  Fraction,
  GhostNote,
  isStaveNote,
  type Note,
  type StemmableNote,
  type Voice,
} from '../engine';
import { midiFromKey } from './pitch';
import type { SpecialStaffHand } from './handColors';

export const MIDGARD_OMITTED_ATTR = 'data-midgard-omitted';
export const MIDGARD_OMITTED_SAME_KEY_HOLD = 'same-key-hold';

interface HeadLocation {
  note: StemmableNote;
  index: number;
}

const transferredHeads = new WeakMap<StemmableNote, Map<number, HeadLocation>>();
const removedHeadIndexes = new WeakMap<StemmableNote, ReadonlySet<number>>();

/** Resolve an original Song head to its visible head after consolidation. */
export function resolveMidgardVisibleHead(note: StemmableNote, index: number): HeadLocation {
  const transferred = transferredHeads.get(note)?.get(index);
  const target = transferred ?? { note, index };
  const removed = removedHeadIndexes.get(target.note);
  const offset = removed ? [...removed].filter((removedIndex) => removedIndex < target.index).length : 0;
  return { note: target.note, index: target.index - offset };
}

/** True when a note was silenced by same-key-hold consolidation. */
export function isMidgardOmittedHold(note: StemmableNote): boolean {
  return note.getAttribute(MIDGARD_OMITTED_ATTR) === MIDGARD_OMITTED_SAME_KEY_HOLD;
}

/** Modifiers that encode a distinct physical / playing instruction. */
const DISTINCT_INSTRUCTION_CATEGORIES = new Set<string>([
  Category.Articulation,
  Category.Ornament,
  Category.Stroke,
  Category.Tremolo,
  Category.StringNumber,
  Category.Annotation,
  Category.GraceNoteGroup,
]);

export interface SameKeyHoldTieSpan {
  kind: string;
  from: string;
  to: string;
}

export interface ConsolidateSameKeyHoldsOptions {
  /** All voices belonging to one hand (same midGard color). */
  voices: Voice[];
  /** Parallel note arrays from makeVoiceFromSpec (updated in place when notes are ghosted). */
  noteLists: StemmableNote[][];
  hand: SpecialStaffHand;
  clef: string;
  /** Continuous/composition ties used only to detect continuations past the longer hold. */
  tieSpans?: readonly SameKeyHoldTieSpan[];
}

interface PitchEvent {
  note: StemmableNote;
  voice: Voice;
  noteList: StemmableNote[];
  keyIndex: number;
  midi: number;
  onset: Fraction;
  duration: Fraction;
  end: Fraction;
}

function onsetByTickable(voice: Voice): Map<Note, Fraction> {
  const map = new Map<Note, Fraction>();
  const cursor = new Fraction(0, 1);
  for (const tickable of voice.getTickables()) {
    map.set(tickable as Note, cursor.clone());
    cursor.add(tickable.getTicks());
  }
  return map;
}

function collectPitchEvents(
  voices: Voice[],
  noteLists: StemmableNote[][],
  clef: string
): PitchEvent[] {
  const events: PitchEvent[] = [];
  for (let vi = 0; vi < voices.length; vi++) {
    const voice = voices[vi]!;
    const noteList = noteLists[vi]!;
    const onsets = onsetByTickable(voice);
    for (const note of noteList) {
      if (note instanceof GhostNote) continue;
      if (!isStaveNote(note) || note.isRest()) continue;
      const onset = onsets.get(note);
      if (!onset) continue;
      const duration = note.getTicks().clone();
      if (duration.value() <= 0) continue;
      const end = onset.clone().add(duration);
      for (let keyIndex = 0; keyIndex < note.keys.length; keyIndex++) {
        const key = note.keys[keyIndex]!;
        events.push({
          note,
          voice,
          noteList,
          keyIndex,
          midi: midiFromKey(key, clef),
          onset: onset.clone(),
          duration: duration.clone(),
          end,
        });
      }
    }
  }
  return events;
}

function groupKey(onset: Fraction, midi: number): string {
  const o = onset.clone().simplify();
  return `${o.numerator}/${o.denominator}|${midi}`;
}

function distinctInstructions(note: StemmableNote): ReturnType<StemmableNote['getModifiers']> {
  return note.getModifiers().filter((m) => DISTINCT_INSTRUCTION_CATEGORIES.has(m.getCategory()));
}

function tryTransferInstructions(from: StemmableNote, to: StemmableNote, toKeyIndex: number): boolean {
  const mods = distinctInstructions(from);
  if (mods.length === 0) return true;
  // Only transfer when the longer note does not already carry the same category.
  const existing = new Set(distinctInstructions(to).map((m) => m.getCategory()));
  for (const mod of mods) {
    if (existing.has(mod.getCategory())) return false;
  }
  const fromMods = from.getModifiers();
  for (const mod of mods) {
    const idx = fromMods.indexOf(mod);
    if (idx >= 0) fromMods.splice(idx, 1);
    to.addModifier(mod, toKeyIndex);
  }
  return true;
}

function noteId(note: StemmableNote): string | undefined {
  const id = note.getAttribute('id');
  return id || undefined;
}

/**
 * True when an outgoing tie from the shorter note continues at/after the longer
 * hold releases — the shorter then carries a continuation the longer does not cover.
 */
function tieExtendsBeyondLonger(
  short: PitchEvent,
  longerEnd: Fraction,
  tieSpans: readonly SameKeyHoldTieSpan[],
  onsetById: Map<string, Fraction>
): boolean {
  const id = noteId(short.note);
  if (!id || tieSpans.length === 0) return false;
  for (const span of tieSpans) {
    if (span.kind !== 'tie') continue;
    if (span.from !== id) continue;
    const toOnset = onsetById.get(span.to);
    if (!toOnset) return true; // unresolved endpoint — keep the candidate
    if (toOnset.greaterThanEquals(longerEnd)) return true;
  }
  return false;
}

function clearBeamRef(note: StemmableNote): void {
  // Note.setBeam requires a Beam; midGard omission needs a hard clear.
  (note as unknown as { beam?: unknown }).beam = undefined;
}

/**
 * Keep the tickable for rhythmic alignment, but draw nothing and leave no
 * beam/stem/flag fragments. Does not insert a rest glyph.
 */
function silenceNoteKeepDuration(note: StemmableNote): void {
  note.setWidth(0);
  note.setAttribute(MIDGARD_OMITTED_ATTR, MIDGARD_OMITTED_SAME_KEY_HOLD);
  note.draw = () => {
    note.setRendered();
  };
  note.postFormat = function postFormatOmitted(this: StemmableNote) {
    this.postFormatted = true;
    return this;
  };
  // Beam membership is scrubbed in scrubOmittedNotesFromBeams after all omits.
  clearBeamRef(note);
}

/** Remove silenced notes from every beam in the hand; dissolve beams with < 2 members. */
function scrubOmittedNotesFromBeams(noteLists: StemmableNote[][]): void {
  const beams = new Set<{ getNotes: () => StemmableNote[] }>();
  for (const list of noteLists) {
    for (const note of list) {
      const beam = note.getBeam();
      if (beam) beams.add(beam);
    }
  }
  for (const beam of beams) {
    const members = beam.getNotes();
    for (let i = members.length - 1; i >= 0; i--) {
      const member = members[i]!;
      if (isMidgardOmittedHold(member)) {
        members.splice(i, 1);
        clearBeamRef(member);
      }
    }
    if (members.length < 2) {
      const leftover = members.splice(0, members.length);
      for (const m of leftover) {
        clearBeamRef(m);
        if (!(m instanceof GhostNote) && !isMidgardOmittedHold(m) && m.hasFlag()) {
          m.buildFlag();
        }
      }
      // Factory may still hold this Beam for draw — neutralize empty/dissolved beams.
      const dissolved = beam as {
        draw?: () => void;
        postFormat?: () => unknown;
        setRendered?: () => void;
      };
      dissolved.draw = () => {
        dissolved.setRendered?.();
      };
      dissolved.postFormat = () => dissolved;
    }
  }
  // Omitted notes may have lost getBeam() already; ensure no stale back-ref.
  for (const list of noteLists) {
    for (const note of list) {
      if (isMidgardOmittedHold(note)) clearBeamRef(note);
    }
  }
}

function rebuildAfterKeyRemoval(note: StemmableNote): void {
  if (!isStaveNote(note)) return;
  const mutable = note as unknown as {
    keyProps: unknown[];
    sortedKeyProps: unknown[];
    calculateKeyProps: () => void;
    reset: () => void;
  };
  mutable.keyProps = [];
  mutable.sortedKeyProps = [];
  mutable.calculateKeyProps();
  mutable.reset();
}

/**
 * Within one hand, omit shorter same-onset same-MIDI holds.
 * Mutates voice tickables / note lists (GhostNote placeholders) and chord keys.
 */
export function consolidateSameKeyHolds(options: ConsolidateSameKeyHoldsOptions): void {
  const { voices, noteLists, clef, tieSpans = [] } = options;
  if (voices.length === 0) return;

  const events = collectPitchEvents(voices, noteLists, clef);
  if (events.length < 2) return;

  const onsetById = new Map<string, Fraction>();
  for (const ev of events) {
    const id = noteId(ev.note);
    if (id) onsetById.set(id, ev.onset);
  }

  const groups = new Map<string, PitchEvent[]>();
  for (const ev of events) {
    const key = groupKey(ev.onset, ev.midi);
    const list = groups.get(key);
    if (list) list.push(ev);
    else groups.set(key, [ev]);
  }

  /** note → key indexes to strip; empty after strip → ghost whole note */
  const omitIndexes = new Map<StemmableNote, Set<number>>();
  const noteMeta = new Map<StemmableNote, { voice: Voice; noteList: StemmableNote[] }>();

  for (const group of groups.values()) {
    if (group.length < 2) continue;

    let maxDur = group[0]!.duration;
    for (let i = 1; i < group.length; i++) {
      if (group[i]!.duration.greaterThan(maxDur)) maxDur = group[i]!.duration;
    }
    // Equal durations only: do not apply.
    const hasShorter = group.some((ev) => ev.duration.lessThan(maxDur));
    if (!hasShorter) continue;

    const longers = group.filter((ev) => ev.duration.equals(maxDur));
    const longerEnd = longers[0]!.end;
    const longerForTransfer = longers[0]!;

    for (const ev of group) {
      if (!ev.duration.lessThan(maxDur)) continue;

      if (tieExtendsBeyondLonger(ev, longerEnd, tieSpans, onsetById)) continue;

      const instructions = distinctInstructions(ev.note);
      if (instructions.length > 0) {
        const transferred = tryTransferInstructions(
          ev.note,
          longerForTransfer.note,
          longerForTransfer.keyIndex
        );
        if (!transferred) continue;
      }

      noteMeta.set(ev.note, { voice: ev.voice, noteList: ev.noteList });
      let set = omitIndexes.get(ev.note);
      if (!set) {
        set = new Set();
        omitIndexes.set(ev.note, set);
      }
      set.add(ev.keyIndex);
      let transfers = transferredHeads.get(ev.note);
      if (!transfers) {
        transfers = new Map();
        transferredHeads.set(ev.note, transfers);
      }
      transfers.set(ev.keyIndex, { note: longerForTransfer.note, index: longerForTransfer.keyIndex });
    }
  }

  for (const [note, indexes] of omitIndexes) {
    const meta = noteMeta.get(note);
    if (!meta || !isStaveNote(note)) continue;

    removedHeadIndexes.set(note, indexes);
    if (indexes.size >= note.keys.length) {
      silenceNoteKeepDuration(note);
      continue;
    }

    // Omit only redundant chord members; rebuild heads/stem geometry.
    const sorted = [...indexes].sort((a, b) => b - a);
    const mods = note.getModifiers();
    for (const keyIndex of sorted) {
      for (let mi = mods.length - 1; mi >= 0; mi--) {
        const mod = mods[mi]!;
        const modIndex =
          typeof (mod as { getIndex?: () => number }).getIndex === 'function'
            ? (mod as { getIndex: () => number }).getIndex()
            : undefined;
        if (modIndex === keyIndex) {
          mods.splice(mi, 1);
        } else if (modIndex !== undefined && modIndex > keyIndex) {
          (mod as { setIndex: (i: number) => void }).setIndex(modIndex - 1);
        }
      }
      note.keys.splice(keyIndex, 1);
    }
    rebuildAfterKeyRemoval(note);
  }

  if (omitIndexes.size > 0) {
    scrubOmittedNotesFromBeams(noteLists);
  }
}

/** Collect tie spans from composition continuous + compose spans (midGard-only helper). */
export function collectTieSpansForConsolidation(composition?: {
  continuous?: { spans?: readonly { kind: string; from?: string; to?: string }[] };
  spans?: readonly { kind: string; from?: string; to?: string }[];
}): SameKeyHoldTieSpan[] {
  if (!composition) return [];
  const out: SameKeyHoldTieSpan[] = [];
  for (const span of composition.continuous?.spans ?? []) {
    if (span.kind === 'tie' && span.from && span.to) {
      out.push({ kind: span.kind, from: span.from, to: span.to });
    }
  }
  for (const span of composition.spans ?? []) {
    if (span.kind === 'tie' && span.from && span.to) {
      out.push({ kind: span.kind, from: span.from, to: span.to });
    }
  }
  return out;
}
