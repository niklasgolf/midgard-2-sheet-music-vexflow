/**
 * midGard Special Staff ledger lines.
 *
 * Geometry (which ledgers, which Y): midGard chromatic rules.
 * Rendering (stroke, length, order): VexFlow StaveNote.drawLedgerLines /
 * getLedgerLines width math — same as traditional notation.
 */

import { isStaveNote, StaveNote, type NoteHead, type StemmableNote } from '../engine';
import { isColoredNoteheadsOn } from './coloredNoteheadsMode';
import { MIDGARD_SEMITONE, midgardNoteY } from './geometry';
import {
  MIDGARD_MUSICAL_INK,
  MIDGARD_NOTEHEAD_OUTLINE_WIDTH,
  type SpecialStaffHand,
} from './handColors';
import { midiFromKey } from './pitch';

/**
 * Extra horizontal extension past the colored-mode outer notehead rim (each end).
 * Outer rim already sits ~OUTLINE_WIDTH/2 outside the glyph; this is the visible
 * stub beyond that rim at A4. OFF / traditional keep VF strokePx only.
 */
export const MIDGARD_LEDGER_PAST_OUTER_RIM_PX = 3.25;

export type MidgardLedgerKind = 'none' | 'center' | 'pair';

/**
 * Within the normal six-group staff, only three chromatic pitch classes need ledgers:
 *   C♯ / D♭ → one ledger through the notehead center
 *   D       → one ledger above + one below (no center line)
 *   D♯ / E♭ → one ledger through the notehead center
 *
 * Determined from sounding MIDI (enharmonics share a pitch class).
 */
export function midgardLedgerKind(midi: number): MidgardLedgerKind {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) return 'none';
  const pc = ((midi % 12) + 12) % 12;
  if (pc === 1 || pc === 3) return 'center';
  if (pc === 2) return 'pair';
  return 'none';
}

/**
 * Vertical ledger centers for one sounding pitch.
 * Pair ledgers sit on the adjacent C♯ and D♯ chromatic positions.
 */
export function midgardLedgerYs(midi: number): number[] {
  const kind = midgardLedgerKind(midi);
  if (kind === 'none') return [];
  const y = midgardNoteY(midi);
  if (kind === 'center') return [y];
  // D: above = D♯ position, below = C♯ position (same as ± one semitone).
  return [y - MIDGARD_SEMITONE, y + MIDGARD_SEMITONE];
}

function midiForHead(note: StaveNote, headIndex: number, hand: SpecialStaffHand): number | null {
  const raw = note.getAttribute(`data-midi-${headIndex}`);
  if (raw !== undefined && raw !== null && raw !== '') {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  const key = note.keys[headIndex];
  if (!key) return null;
  const clef = hand === 'right' ? 'treble' : 'bass';
  try {
    return midiFromKey(key, clef);
  } catch {
    return null;
  }
}

function handForNote(note: StaveNote): SpecialStaffHand {
  // Color was applied as presentation style; prefer data attribute if present.
  const attr = note.getAttribute('data-special-hand');
  if (attr === 'left' || attr === 'right') return attr;
  const fill = note.getStyle()?.fillStyle;
  if (typeof fill === 'string' && fill.toLowerCase() === '#185c37') return 'left';
  return 'right';
}

interface MidgardLedgerSegment {
  x: number;
  y: number;
  width: number;
  headIndexes: number[];
}

/**
 * Build VF-compatible ledger segments for one StaveNote using midGard Y rules
 * and traditional notehead span / strokePx padding (StaveNote.getLedgerLines).
 * `yOffset` shifts canonical midGard Y into the active StaffLayout SVG space.
 */
export function computeMidgardLedgerSegments(
  note: StaveNote,
  yOffset = 0
): MidgardLedgerSegment[] {
  if (note.isRest()) return [];
  const strokePx = note.renderOptions.strokePx ?? 3;
  // Colored ON: heads carry a wide black outer rim — extend past that rim so the
  // ledger stubs read at A4. OFF keeps traditional strokePx padding only.
  const endPad = isColoredNoteheadsOn()
    ? MIDGARD_NOTEHEAD_OUTLINE_WIDTH / 2 + MIDGARD_LEDGER_PAST_OUTER_RIM_PX
    : strokePx;
  const hand = handForNote(note);
  const heads = note.noteHeads;

  // Group heads that require each ledger Y.
  const byY = new Map<number, NoteHead[]>();
  for (let i = 0; i < heads.length; i++) {
    const head = heads[i]!;
    const midi = midiForHead(note, i, hand);
    if (midi === null) continue;
    for (const absY of midgardLedgerYs(midi)) {
      const y = absY + yOffset;
      // Quantize lightly to merge enharmonic / float noise.
      const key = Math.round(y * 1000) / 1000;
      const list = byY.get(key) ?? [];
      list.push(head);
      byY.set(key, list);
    }
  }

  const beginX = note.getNoteHeadBeginX();
  const lines: MidgardLedgerSegment[] = [];
  for (const [yKey, yHeads] of byY) {
    if (!yHeads.length) continue;
    const left = Math.min(...yHeads.map((h) => h.getDisplacementX()));
    const right = Math.max(...yHeads.map((h) => h.getDisplacementX() + h.getWidth()));
    lines.push({
      x: beginX + left - endPad,
      y: yKey,
      width: right - left + 2 * endPad,
      headIndexes: yHeads.map((head) => heads.indexOf(head)),
    });
  }
  return lines;
}

/**
 * Install midGard ledger geometry on a note while keeping VexFlow's
 * StaveNote.drawLedgerLines rendering (thickness, stroke, draw order).
 *
 * Stroke is forced to traditional black so hand-colored note styles do not
 * tint the ledgers (drawWithStyle would otherwise leave a colored stroke).
 */
export function installMidgardLedgerDrawing(note: StemmableNote, yOffset = 0): void {
  if (!isStaveNote(note)) return;
  note.getLedgerLines = () => computeMidgardLedgerSegments(note, yOffset);
  // Force ledger ink independent of note style (finger fills / classic hand colors).
  // Colored ON: pure black musical foreground; classic OFF: VF default #444.
  const ledgerInk = isColoredNoteheadsOn() ? MIDGARD_MUSICAL_INK : '#444';
  note.setLedgerLineStyle({
    lineWidth: 2,
    strokeStyle: ledgerInk,
    fillStyle: ledgerInk,
  });
  // Group the native ledger paths so a tie can target them independently of stems.
  note.drawLedgerLines = () => {
    if (!note.getLedgerLines().length) return;
    const ctx = note.checkContext();
    ctx.openGroup('midgard-ledgers');
    try {
      StaveNote.prototype.drawLedgerLines.call(note);
    } finally {
      ctx.closeGroup();
    }
  };
}

/** Tag the note with hand so ledger MIDI resolution stays reliable after coloring. */
export function tagSpecialStaffHand(note: StemmableNote, hand: SpecialStaffHand): void {
  if (!isStaveNote(note)) return;
  note.setAttribute('data-special-hand', hand);
}
