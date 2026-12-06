/**
 * midGard true-time placement — horizontal SVG before 90° CW rotation.
 *
 *   absoluteX = timeOriginX + onsetInQuarterNotes × MIDGARD_UNITS_PER_QUARTER
 *
 * Same-onset heads share that X. Traditional multi-voice column x_shifts are
 * suppressed so the chromatic pitch axis alone separates simultaneous heads.
 * Clefs / key / meter on Measure 0 sit outside the proportional time area.
 *
 * UPQ is derived so one ordinary 2/4 bar fills one of MIDGARD_SLOTS_PER_COLUMN
 * equal column slots (5 mm top/bottom page margins; zero inter-slot gaps).
 */

import type { FormatterOptions } from '../engine';
import { GraceNoteGroup, isStaveNote, Modifier, type Note } from '../engine';
import { Fraction } from '../engine/fraction';
import { Tables } from '../engine/tables';
import {
  midgardSlotHeightPx,
  MIDGARD_SLOTS_PER_COLUMN,
} from '../layout/a4Pages';
import { MIDGARD_MARGIN_WIDTH } from './geometry';

/** Explicit pad before onset 0 and after the bar end (not part of musical time). */
export const MIDGARD_TRUE_TIME_EDGE_PAD = 12;

/**
 * Fixed per-bar time-axis chrome, counted once:
 * left shaded margin + leading edge pad + trailing edge pad + right shaded margin.
 * Inter-bar CSS/slot gaps are 0 — adjacent shaded margins form the seam.
 */
export function midgardOrdinaryBarChromePx(
  marginWidth: number = MIDGARD_MARGIN_WIDTH,
  edgePad: number = MIDGARD_TRUE_TIME_EDGE_PAD
): number {
  return 2 * marginWidth + 2 * edgePad;
}

/**
 * Derive SVG px per quarter so one ordinary bar of `durationQuarters` fills one
 * column slot (slot = floor(bodyH / MIDGARD_SLOTS_PER_COLUMN)).
 *
 *   slotPx = chrome + durationQuarters × UPQ
 *   UPQ    = (slotPx − chrome) / durationQuarters
 *
 * Chrome counted once per bar: 2× shaded margin + 2× edge pad. Gaps between slots = 0.
 */
export function deriveMidgardUnitsPerQuarter(
  durationQuarters: number = 2,
  _slotsPerColumn: number = MIDGARD_SLOTS_PER_COLUMN
): number {
  void _slotsPerColumn;
  const slotPx = midgardSlotHeightPx();
  const chrome = midgardOrdinaryBarChromePx();
  return (slotPx - chrome) / durationQuarters;
}

/**
 * Shared true-time scale for the whole midGard score (pickup + tuplets included).
 * Derived so an ordinary 2/4 bar occupies one of four equal column slots.
 */
export const MIDGARD_UNITS_PER_QUARTER = deriveMidgardUnitsPerQuarter();

/** Formatter options (optional; midGard applies frozen anchors after format). */
export function midgardTrueTimeFormatterDetails(
  unitsPerQuarter: number = MIDGARD_UNITS_PER_QUARTER
): FormatterOptions {
  return {
    spacing: {
      mode: 'proportional',
      pixelsPerQuarter: unitsPerQuarter,
    },
  };
}

/** Parse `2/4`, `1/8`, … into quarter-note length. */
export function durationQuartersFromMeter(meter: string): number {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(meter.trim());
  if (!m) {
    throw new Error(`midGard true-time: cannot parse meter/span "${meter}"`);
  }
  const num = Number(m[1]);
  const den = Number(m[2]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) {
    throw new Error(`midGard true-time: invalid meter/span "${meter}"`);
  }
  return (num * 4) / den;
}

/** Musical time-axis width (pads + duration×scale), excluding side margins / intro. */
export function midgardMusicTimeWidth(
  durationQuarters: number,
  unitsPerQuarter: number = MIDGARD_UNITS_PER_QUARTER,
  edgePad: number = MIDGARD_TRUE_TIME_EDGE_PAD
): number {
  return edgePad + durationQuarters * unitsPerQuarter + edgePad;
}

/** Ordinary-measure host width (no opening clef/key/meter). Equal duration ⇒ equal width. */
export function midgardOrdinaryHostWidth(durationQuarters: number): number {
  return MIDGARD_MARGIN_WIDTH + midgardMusicTimeWidth(durationQuarters) + MIDGARD_MARGIN_WIDTH;
}

/** Frozen absolute X per note — survives TickContext mutations during draw/beams. */
const absXByNote = new WeakMap<object, number>();

/** Place the group immediately before its timing anchor, without moving the timed host. */
function anchorGraceNotes(children: readonly Note[], anchor: number, leftLimit: number): void {
  const pitched = children.filter(isStaveNote);
  if (!pitched.length) return;
  const width = pitched.reduce((sum, grace) => sum + grace.getGlyphWidth(), 0);
  const gap = Math.max(0, Math.min(4, (anchor - leftLimit - width) / pitched.length));
  let right = anchor - gap;
  for (const grace of pitched.reverse()) {
    const tick = grace.getTickContext();
    const left = right - grace.getGlyphWidth();
    tick.setXOffset(tick.getXOffset() + left - grace.getNoteHeadBeginX());
    right = left - gap;
  }
}

/**
 * Snap attacks to true time and freeze getAbsoluteX / getNoteHeadBeginX to that
 * value so later Formatter/Beam passes cannot move heads on the time axis.
 *
 * Onset uses exact Fraction tick accumulation per voice (not TickContext tickID
 * numerators, which embed the resolution multiplier).
 */
export function applyMidgardTrueTimeAnchors(
  notes: readonly Note[],
  options: {
    timeOriginX: number;
    unitsPerQuarter?: number;
  }
): void {
  const upq = options.unitsPerQuarter ?? MIDGARD_UNITS_PER_QUARTER;
  const timeOriginX = options.timeOriginX;
  const ticksPerQuarter = Tables.RESOLUTION / 4;

  const voices = new Set<{ getTickables: () => Iterable<Note> }>();
  for (const note of notes) {
    const voice = note.getVoice?.();
    if (voice) voices.add(voice as unknown as { getTickables: () => Iterable<Note> });
  }

  // Voice walk: exact onset from cumulative getTicks().value().
  for (const voice of voices) {
    let elapsed = new Fraction(0, 1);
    for (const tickable of voice.getTickables()) {
      if (tickable.shouldIgnoreTicks()) {
        tickable.setXShift?.(0);
        continue;
      }
      const onsetQuarters = elapsed.value() / ticksPerQuarter;
      const abs = timeOriginX + onsetQuarters * upq;
      absXByNote.set(tickable, abs);
      try {
        tickable.checkTickContext().setX(abs);
      } catch {
        /* tick context optional for freeze map */
      }
      tickable.setXShift?.(0);
      elapsed = elapsed.clone().add(tickable.getTicks());
    }
  }

  for (const note of notes) {
    note.setXShift(0);
    const frozen = absXByNote.get(note);
    if (frozen === undefined && !note.shouldIgnoreTicks()) {
      // Notes not reached via getVoice() — fall back to TickContext tick value.
      try {
        const tc = note.checkTickContext();
        // tickID numerator may include resolutionMultiplier; prefer value via ticks.
        const abs = timeOriginX; // onset unknown — leave TC; still suppress shift
        void abs;
        void tc;
      } catch {
        /* ignore */
      }
    }

    const sn = note as unknown as {
      getAbsoluteX: () => number;
      getNoteHeadBeginX?: () => number;
      noteHeads?: Array<{
        preFormatted: boolean;
        x: number;
        setX: (x: number) => unknown;
        getAbsoluteX: () => number;
        getDisplacementX?: () => number;
      }>;
      _noteHeads?: Array<{
        preFormatted: boolean;
        x: number;
        setX: (x: number) => unknown;
        getAbsoluteX: () => number;
        getDisplacementX?: () => number;
      }>;
    };

    const abs = absXByNote.get(note);
    if (abs !== undefined) {
      sn.getAbsoluteX = function midgardFrozenAbsX() {
        return absXByNote.get(this) ?? abs;
      };
      if (typeof sn.getNoteHeadBeginX === 'function') {
        sn.getNoteHeadBeginX = function midgardFrozenHeadX() {
          return absXByNote.get(this) ?? abs;
        };
      }

      for (const modifier of note.getModifiers()) {
        if (!(modifier instanceof GraceNoteGroup)) continue;
        const after = modifier.getPosition() === Modifier.Position.RIGHT;
        const anchor = after ? abs + note.getTicks().value() / ticksPerQuarter * upq : abs;
        const leftLimit = after && isStaveNote(note) ? abs + note.getGlyphWidth() : 1;
        modifier.setGracePositioner((children) => anchorGraceNotes(children, anchor, leftLimit));
      }

      const heads = sn.noteHeads ?? sn._noteHeads ?? [];
      for (const head of heads) {
        head.preFormatted = false;
        head.setX(abs);
        head.getAbsoluteX = function midgardFrozenNoteHeadAbsX(this: {
          getDisplacementX?: () => number;
        }) {
          return abs + (this.getDisplacementX?.() ?? 0);
        };
      }
    }
  }
}
