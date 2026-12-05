/**
 * midGard notehead / stem presentation — classic hand ink or quiet fingering-colored heads.
 * Shared by every Special Staff Song; traditional engravers never call this.
 */

import {
  Category,
  GhostNote,
  Glyphs,
  isStaveNote,
  type StemmableNote,
} from '../engine';
import { Tables } from '../engine/tables';
import type { NoteAttachment } from '../song/types';
import { isColoredNoteheadsOn } from './coloredNoteheadsMode';
import { isMidgardOmittedHold } from './consolidateSameKeyHolds';
import {
  MIDGARD_MUSICAL_INK,
  MIDGARD_NOTEHEAD_OUTLINE,
  MIDGARD_NOTEHEAD_OUTLINE_WIDTH,
  MIDGARD_STEM_COLORS,
  MIDGARD_UNDECIDED_FINGER_FILL,
  isMidgardHandInkFill,
  midgardFingerFill,
  specialStaffHandColor,
  type SpecialStaffHand,
} from './handColors';
import { isFingeringLikeText } from './textPlacement';

export interface MidgardFingeringLookup {
  /** noteId → headIndex → finger digit */
  byNoteHead: Map<string, Map<number, string>>;
}

/** Build lookup from Song noteAttachments (fingering only; no invention). */
export function buildMidgardFingeringLookup(
  attachments: readonly NoteAttachment[] | undefined
): MidgardFingeringLookup {
  const byNoteHead = new Map<string, Map<number, string>>();
  for (const att of attachments ?? []) {
    if (att.kind !== 'fingering') continue;
    const finger = String(att.finger ?? '').trim();
    if (!/^[1-5]$/.test(finger)) continue;
    let heads = byNoteHead.get(att.noteId);
    if (!heads) {
      heads = new Map();
      byNoteHead.set(att.noteId, heads);
    }
    // headIndex omitted → resolved per note when applying (above→top, else 0).
    const idx = att.headIndex;
    if (idx === undefined) {
      // Sentinel: apply as default for unresolved heads on this note.
      heads.set(-1, finger);
      // Also record position hint via negative keys: -2 above, -3 below.
      if (att.position === 'above') heads.set(-2, finger);
      else heads.set(-3, finger);
    } else {
      heads.set(idx, finger);
    }
  }
  return { byNoteHead };
}

function normalizeNoteId(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  // SVG registry may prefix ids with `vf-`; Song attachments use bare r|l… ids.
  return raw.startsWith('vf-') ? raw.slice(3) : raw;
}

function fingerFromModifiers(note: StemmableNote, headIndex: number): string | undefined {
  if (!isStaveNote(note)) return undefined;
  for (const mod of note.getModifiers()) {
    if (mod.getCategory() !== Category.FretHandFinger) continue;
    try {
      if (mod.checkIndex() !== headIndex) continue;
    } catch {
      continue;
    }
    const t = String(mod.getText() ?? '').trim();
    if (/^[1-5]$/.test(t)) return t;
  }
  return undefined;
}

function fingerFromLookup(
  lookup: MidgardFingeringLookup | undefined,
  noteId: string | undefined,
  headIndex: number,
  headCount: number
): string | undefined {
  if (!lookup || !noteId) return undefined;
  const heads =
    lookup.byNoteHead.get(noteId) ??
    lookup.byNoteHead.get(normalizeNoteId(noteId) ?? '') ??
    undefined;
  if (!heads) return undefined;
  if (heads.has(headIndex)) return heads.get(headIndex);
  // Omitted headIndex defaults: above → top head, otherwise lowest.
  if (heads.has(-2)) {
    const top = Math.max(0, headCount - 1);
    if (headIndex === top) return heads.get(-2);
  }
  if (heads.has(-3) && headIndex === 0) return heads.get(-3);
  if (heads.has(-1) && headCount === 1) return heads.get(-1);
  if (heads.has(-1) && headIndex === 0 && !heads.has(-2)) return heads.get(-1);
  return undefined;
}

function resolveFinger(
  note: StemmableNote,
  headIndex: number,
  lookup: MidgardFingeringLookup | undefined
): string | undefined {
  const fromMod = fingerFromModifiers(note, headIndex);
  if (fromMod) return fromMod;
  const noteId = normalizeNoteId(note.getAttribute('id') as string | undefined);
  const headCount = isStaveNote(note) ? note.keys.length : 1;
  return fingerFromLookup(lookup, noteId, headIndex, headCount);
}

function isHalfDuration(duration: string): boolean {
  return Tables.sanitizeDuration(duration) === '2';
}

function isWholeDuration(duration: string): boolean {
  const d = Tables.sanitizeDuration(duration);
  return d === '1' || d === '1/2'; // whole or breve — stemless filled contour
}

/**
 * Classic G4 appearance: uniform green LH / purple RH ink on notes, stems,
 * beams, flags, dots, and rests. Original hollow half/whole heads; default stem width.
 */
function colorHandNotesClassic(notes: StemmableNote[], hand: SpecialStaffHand): void {
  const color = specialStaffHandColor(hand);
  const style = { fillStyle: color, strokeStyle: color };
  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    if (isMidgardOmittedHold(note)) continue;
    note.setStyle(style);
    note.getBeam()?.setStyle(style);
    if (isStaveNote(note)) {
      for (const mod of note.getModifiers()) {
        const cat = mod.getCategory();
        if (cat === Category.Dot || cat === Category.Flag) {
          mod.setStyle(style);
        }
      }
    }
  }
}

/**
 * Quiet colored-noteheads: black musical ink (stems/beams/flags/dots/rests);
 * opaque fingering fills only on pitched head centers; thicker black half stems;
 * filled half/whole glyphs for opaque centers.
 */
function colorHandNotesColored(
  notes: StemmableNote[],
  hand: SpecialStaffHand,
  lookup?: MidgardFingeringLookup
): void {
  const stemPalette = MIDGARD_STEM_COLORS[hand];
  const ink = MIDGARD_MUSICAL_INK;

  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    if (isMidgardOmittedHold(note)) continue;

    if (!isStaveNote(note)) {
      note.setStyle({ fillStyle: ink, strokeStyle: ink });
      continue;
    }

    if (note.isRest()) {
      note.setStyle({ fillStyle: ink, strokeStyle: ink });
      note.setAttribute('data-midgard-rest', '1');
      continue;
    }

    const duration = note.getDuration();
    const half = isHalfDuration(duration);
    const stemWidth = half ? stemPalette.halfWidth : stemPalette.ordinaryWidth;
    const stemStyle = {
      fillStyle: ink,
      strokeStyle: ink,
      lineWidth: stemWidth,
    };

    if (note.hasStem()) {
      note.setStemStyle(stemStyle);
    }
    note.setFlagStyle({ fillStyle: ink, strokeStyle: ink });
    note.getBeam()?.setStyle({ fillStyle: ink, strokeStyle: ink });

    for (const mod of note.getModifiers()) {
      const cat = mod.getCategory();
      if (cat === Category.Dot || cat === Category.Flag) {
        mod.setStyle({ fillStyle: ink, strokeStyle: ink });
      }
    }

    const whole = isWholeDuration(duration);
    const heads = note.noteHeads;
    for (let i = 0; i < heads.length; i++) {
      const head = heads[i]!;
      const finger = resolveFinger(note, i, lookup);
      const fill = midgardFingerFill(finger);

      // Opaque centers: use filled SMuFL twins for hollow durations (contour preserved).
      if (half) {
        head.setText(Glyphs.noteheadHalfFilled);
      } else if (whole) {
        head.setText(Glyphs.noteheadWholeFilled);
      }

      // Fill = fingering color; stroke left for polish to draw the tight black rim.
      note.setKeyStyle(i, { fillStyle: fill, strokeStyle: fill });
      head.setAttribute('data-midgard-finger-fill', fill);
      if (finger) head.setAttribute('data-midgard-finger', finger);
      else head.setAttribute('data-midgard-finger', '');
    }
  }
}

/**
 * Apply the active midGard notehead/stem presentation for this hand.
 * Fingering lookup is used in colored mode only; Song assignments are unchanged.
 */
export function colorHandNotes(
  notes: StemmableNote[],
  hand: SpecialStaffHand,
  lookup?: MidgardFingeringLookup
): void {
  if (isColoredNoteheadsOn()) {
    colorHandNotesColored(notes, hand, lookup);
  } else {
    colorHandNotesClassic(notes, hand);
  }
}

/**
 * Hide FretHandFinger digits in the midGard SVG (colored mode).
 * Targets fingering modifiers specifically — not meter, tuplet, or other numbers.
 */
export function hideMidgardFingeringDigits(svg: SVGSVGElement): void {
  for (const g of svg.querySelectorAll('g.vf-FretHandFinger')) {
    (g as SVGGElement).style.display = 'none';
  }
  // Bare FretHandFinger.renderText digits live inside notehead groups (M0; pre-wrap).
  for (const text of svg.querySelectorAll('g.vf-notehead text')) {
    if (isFingeringLikeText(text)) {
      (text as SVGTextElement).style.display = 'none';
    }
  }
}

/** SMuFL rest range (restMaxima … rest* variants), not pitched noteheads. */
function isRestGlyphText(text: Element): boolean {
  const raw = text.textContent ?? '';
  for (const ch of raw) {
    const cp = ch.codePointAt(0);
    if (cp != null && cp >= 0xe4e0 && cp <= 0xe4ff) return true;
  }
  return false;
}

/** Clear any pitched-notehead outline attrs from a rest glyph. */
function clearNoteheadOutline(text: Element): void {
  text.setAttribute('stroke', 'none');
  text.removeAttribute('stroke-width');
  text.removeAttribute('paint-order');
  text.removeAttribute('stroke-linejoin');
  text.removeAttribute('stroke-linecap');
  (text as SVGElement).style.removeProperty('vector-effect');
  (text as SVGElement).style.removeProperty('filter');
}

/**
 * After SVG draw (colored mode only): opaque pitched fills + tight black glyph rim.
 * Skips rests (solid black, no rim). Hides fingering digits.
 */
export function polishMidgardNoteheadOutlines(svg: SVGSVGElement): void {
  if (!isColoredNoteheadsOn()) return;

  for (const group of svg.querySelectorAll('g.vf-notehead')) {
    const staveNote = group.closest('g.vf-stavenote');
    const digitEl = [...group.querySelectorAll('text')].find((t) =>
      /^[1-5]$/.test((t.textContent ?? '').trim())
    );
    const digit = digitEl ? (digitEl.textContent ?? '').trim() : '';
    const fillFromDigit = digit ? midgardFingerFill(digit) : null;

    for (const text of group.querySelectorAll('text')) {
      const content = (text.textContent ?? '').trim();
      // FretHandFinger digits are plain 1–5; SMuFL heads are private-use / other.
      if (/^[1-5]$/.test(content)) continue;
      if (!content) continue;

      const existing = text.getAttribute('fill');
      const restGlyph = isRestGlyphText(text);
      const isRestInk = restGlyph || isMidgardHandInkFill(existing);

      // Solid black rest — never rim.
      // VF often puts ink fill on the parent stavenote while the glyph text is bare.
      if (isRestInk) {
        const parentFill = staveNote?.getAttribute('fill') ?? null;
        if (restGlyph) {
          const ink =
            parentFill && isMidgardHandInkFill(parentFill) ? parentFill : MIDGARD_MUSICAL_INK;
          text.setAttribute('fill', ink);
        }
        clearNoteheadOutline(text);
        continue;
      }

      if (fillFromDigit) {
        text.setAttribute('fill', fillFromDigit);
      } else if (
        !existing ||
        existing === 'none' ||
        isMidgardHandInkFill(existing)
      ) {
        // Opaque white undecided when no finger; keep existing finger-palette fills.
        text.setAttribute('fill', MIDGARD_UNDECIDED_FINGER_FILL);
      }

      // Tight black rim from the glyph contour itself (stroke under fill).
      // No blur; stroke scales with the glyph through CSS rotation like VF ink.
      text.setAttribute('stroke', MIDGARD_NOTEHEAD_OUTLINE);
      text.setAttribute('stroke-width', String(MIDGARD_NOTEHEAD_OUTLINE_WIDTH));
      text.setAttribute('paint-order', 'stroke fill');
      text.setAttribute('stroke-linejoin', 'round');
      text.setAttribute('stroke-linecap', 'round');
      (text as SVGElement).style.removeProperty('vector-effect');
      (text as SVGElement).style.removeProperty('filter');
    }
  }

  hideMidgardFingeringDigits(svg);
}
