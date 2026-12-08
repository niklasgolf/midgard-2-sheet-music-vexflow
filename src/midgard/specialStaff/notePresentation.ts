/**
 * midGard notehead / stem presentation — classic hand ink or quiet fingering-colored heads.
 * Shared by every Special Staff Song; traditional engravers never call this.
 */

import {
  Category,
  type Element as EngravingElement,
  GhostNote,
  GraceNoteGroup,
  Glyphs,
  Stem,
  isGraceNote,
  isStaveNote,
  type StemmableNote,
} from '../engine';
import { Tables } from '../engine/tables';
import {
  buildFingeringDisplayLookup,
  type FingeringSourceMode,
} from '../song/fingering';
import type { NoteAttachment, Song } from '../song/types';
import { isMidgardOmittedHold } from './consolidateSameKeyHolds';
import { isColoredFingeringDisplay } from './fingeringDisplayMode';
import { getFingeringSourceMode } from './fingeringSourceMode';
import {
  MIDGARD_MUSICAL_INK,
  MIDGARD_NOTEHEAD_INSET_RIM,
  MIDGARD_NOTEHEAD_OUTLINE,
  MIDGARD_NOTEHEAD_OUTLINE_WIDTH,
  MIDGARD_STEM_BEAM_INK_LEFT,
  MIDGARD_STEM_BEAM_INK_RIGHT,
  MIDGARD_STEM_COLORS,
  isMidgardHandInkFill,
  midgardFingerFill,
  midgardStemBeamInk,
  type SpecialStaffHand,
} from './handColors';
import { isFingeringLikeText } from './textPlacement';

export interface MidgardFingeringLookup {
  /** noteId → headIndex → finger digit */
  byNoteHead: Map<string, Map<number, string>>;
}

/** Build lookup from legacy noteAttachments only (fingering digits 1–5). */
export function buildMidgardFingeringLookupFromAttachments(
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
    const idx = att.headIndex;
    if (idx === undefined) {
      heads.set(-1, finger);
      if (att.position === 'above') heads.set(-2, finger);
      else heads.set(-3, finger);
    } else {
      heads.set(idx, finger);
    }
  }
  return { byNoteHead };
}

/**
 * Preferred lookup: composition.fingerings via shared resolver + legacy single-digit fallback.
 */
export function buildMidgardFingeringLookup(
  input?:
    | readonly NoteAttachment[]
    | Song
    | { composition: import('../song/types').SerializableCompositionSpec }
    | import('../song/types').SerializableCompositionSpec
    | null,
  source?: FingeringSourceMode
): MidgardFingeringLookup {
  const src = source ?? getFingeringSourceMode();
  if (!input) return { byNoteHead: new Map() };
  if (Array.isArray(input)) {
    return buildMidgardFingeringLookupFromAttachments(input);
  }
  if (typeof input === 'object' && 'header' in input && 'music' in input) {
    return { byNoteHead: buildFingeringDisplayLookup(input as Song, src) };
  }
  if (typeof input === 'object' && 'composition' in input) {
    return {
      byNoteHead: buildFingeringDisplayLookup(
        (input as { composition: import('../song/types').SerializableCompositionSpec }).composition,
        src
      ),
    };
  }
  if (typeof input === 'object' && 'staves' in input) {
    return {
      byNoteHead: buildFingeringDisplayLookup(
        input as import('../song/types').SerializableCompositionSpec,
        src
      ),
    };
  }
  return { byNoteHead: new Map() };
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
  const noteId = normalizeNoteId(note.getAttribute('data-song-grace-id') ?? note.getAttribute('id'));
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

const MIDGARD_LEFTWARD_RIGHT_HAND_CLASS = 'midgard-right-hand-leftward';
const MIDGARD_LEFTWARD_RIGHT_HAND_OPACITY = '0.6';

function tagLeftwardRightHand(element: EngravingElement, fades: boolean): void {
  if (fades) element.addClass(MIDGARD_LEFTWARD_RIGHT_HAND_CLASS);
  else element.removeClass(MIDGARD_LEFTWARD_RIGHT_HAND_CLASS);
}

function tagHandLayer(element: EngravingElement, hand: SpecialStaffHand): void {
  const otherHand = hand === 'left' ? 'right' : 'left';
  element.removeClass(`midgard-hand-${otherHand}`);
  element.addClass(`midgard-hand-${hand}`);
}

/** Tag engraving objects for the midGard SVG presentation pass. */
function tagMidgardHand(note: StemmableNote, hand: SpecialStaffHand): void {
  note.setAttribute('data-midgard-hand', hand);
  tagHandLayer(note, hand);
  for (const tuplet of note.getTupletStack()) tagHandLayer(tuplet, hand);

  // A down stem in the SVG points left after the page's clockwise rotation.
  const stem = note.getStem();
  const fades = hand === 'right' && !!stem && note.getStemDirection() === Stem.DOWN;
  tagLeftwardRightHand(note, fades);
  if (stem) tagLeftwardRightHand(stem, fades);

  if (isGraceNote(note)) note.addClass('midgard-grace-note');

  const beam = note.getBeam();
  if (!beam) return;
  beam.setAttribute('data-midgard-hand', hand);
  tagHandLayer(beam, hand);
  tagLeftwardRightHand(beam, hand === 'right' && beam.getStemDirection() === Stem.DOWN);
}

/**
 * Quiet colored-noteheads: black rests; hand-colored stems/beams/flags; black dots;
 * opaque fingering fills only on pitched head centers; thicker half stems;
 * filled half/whole glyphs for opaque centers.
 * Palette (New vs Classic) is selected inside midgardFingerFill at render time.
 */
function colorHandNotesColored(
  notes: StemmableNote[],
  hand: SpecialStaffHand,
  lookup?: MidgardFingeringLookup
): void {
  const stemPalette = MIDGARD_STEM_COLORS[hand];
  const ink = MIDGARD_MUSICAL_INK;
  const stemInk = stemPalette.ordinary;

  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    if (isMidgardOmittedHold(note)) continue;

    if (!isStaveNote(note)) {
      note.setStyle({ fillStyle: ink, strokeStyle: ink });
      continue;
    }

    tagMidgardHand(note, hand);

    if (note.isRest()) {
      note.setStyle({ fillStyle: ink, strokeStyle: ink });
      note.setAttribute('data-midgard-rest', '1');
      continue;
    }

    const duration = note.getDuration();
    const half = isHalfDuration(duration);
    const stemWidth = half ? stemPalette.halfWidth : stemPalette.ordinaryWidth;
    const stemStyle = {
      fillStyle: stemInk,
      strokeStyle: stemInk,
      lineWidth: stemWidth,
    };

    if (note.hasStem()) {
      note.setStemStyle(stemStyle);
    }
    note.setFlagStyle({ fillStyle: stemInk, strokeStyle: stemInk });
    note.getBeam()?.setStyle({ fillStyle: stemInk, strokeStyle: stemInk });

    for (const mod of note.getModifiers()) {
      const cat = mod.getCategory();
      if (cat === Category.Flag) {
        mod.setStyle({ fillStyle: stemInk, strokeStyle: stemInk });
      } else if (cat === Category.Dot) {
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
      if (isGraceNote(note)) {
        // Grace heads have no printed fingering modifier for the SVG polish to read.
        for (const digit of ['1', '2', '3', '4', '5']) {
          const cls = `midgard-grace-finger-${digit}`;
          if (digit === finger) head.addClass(cls);
          else head.removeClass(cls);
        }
      }
      if (finger) head.setAttribute('data-midgard-finger', finger);
      else head.setAttribute('data-midgard-finger', '');
    }
  }
}

/**
 * Numbers display: black noteheads + visible digits; hand-colored stems/beams/flags only.
 */
function colorHandNotesNumbers(notes: StemmableNote[], hand: SpecialStaffHand): void {
  const ink = MIDGARD_MUSICAL_INK;
  const headStyle = { fillStyle: ink, strokeStyle: ink };
  const stemPalette = MIDGARD_STEM_COLORS[hand];
  const stemInk = stemPalette.ordinary;

  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    if (isMidgardOmittedHold(note)) continue;

    if (!isStaveNote(note)) {
      note.setStyle(headStyle);
      continue;
    }

    tagMidgardHand(note, hand);

    if (note.isRest()) {
      note.setStyle(headStyle);
      note.setAttribute('data-midgard-rest', '1');
      continue;
    }

    const duration = note.getDuration();
    const half = isHalfDuration(duration);
    const stemWidth = half ? stemPalette.halfWidth : stemPalette.ordinaryWidth;
    const stemStyle = {
      fillStyle: stemInk,
      strokeStyle: stemInk,
      lineWidth: stemWidth,
    };

    // Heads / overall note stay black; stem / flag / beam take hand ink.
    note.setStyle(headStyle);
    if (note.hasStem()) {
      note.setStemStyle(stemStyle);
    }
    note.setFlagStyle({ fillStyle: stemInk, strokeStyle: stemInk });
    note.getBeam()?.setStyle({ fillStyle: stemInk, strokeStyle: stemInk });

    for (const mod of note.getModifiers()) {
      const cat = mod.getCategory();
      if (cat === Category.Flag) {
        mod.setStyle({ fillStyle: stemInk, strokeStyle: stemInk });
      } else if (cat === Category.Dot) {
        mod.setStyle(headStyle);
      }
    }
  }
}

/**
 * Apply the active midGard notehead/stem presentation for this hand.
 * Fingering lookup is used in both colored modes; palette is chosen at fill time.
 * Song data is never written here.
 */
export function colorHandNotes(
  notes: StemmableNote[],
  hand: SpecialStaffHand,
  lookup?: MidgardFingeringLookup
): void {
  const allNotes = [...notes];
  for (const note of notes) {
    if (isMidgardOmittedHold(note)) continue;
    for (const modifier of note.getModifiers()) {
      if (modifier instanceof GraceNoteGroup) {
        allNotes.push(...modifier.getGraceNotes().filter(isStaveNote));
      }
    }
  }
  if (isColoredFingeringDisplay()) {
    colorHandNotesColored(allNotes, hand, lookup);
  } else {
    colorHandNotesNumbers(allNotes, hand);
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
  text.removeAttribute('clip-path');
  text.removeAttribute('data-midgard-rim-overlay');
  text.removeAttribute('data-midgard-rim-base');
  (text as SVGElement).style.removeProperty('vector-effect');
  (text as SVGElement).style.removeProperty('filter');
}

const SVG_NS = 'http://www.w3.org/2000/svg';
let midgardRimClipSeq = 0;

function ensureSvgDefs(svg: SVGSVGElement): SVGDefsElement {
  let defs = svg.querySelector(':scope > defs');
  if (!defs) {
    defs = document.createElementNS(SVG_NS, 'defs');
    svg.insertBefore(defs, svg.firstChild);
  }
  return defs as SVGDefsElement;
}

/**
 * ClipPath lives under <defs> and does not inherit VF font-size from the stave
 * subtree. Copy computed typeface metrics so the clip glyph matches the head
 * (M0 noteheads often omit font-size on the <text> and rely on inheritance).
 */
function stampExplicitTextFont(source: SVGTextElement, target: SVGTextElement): void {
  const cs = getComputedStyle(source);
  const fontSize = source.getAttribute('font-size') || cs.fontSize;
  const fontFamily = source.getAttribute('font-family') || cs.fontFamily;
  if (fontSize) target.setAttribute('font-size', fontSize);
  if (fontFamily) target.setAttribute('font-family', fontFamily);
  const fontStyle = source.getAttribute('font-style') || cs.fontStyle;
  const fontWeight = source.getAttribute('font-weight') || cs.fontWeight;
  if (fontStyle && fontStyle !== 'normal') target.setAttribute('font-style', fontStyle);
  if (fontWeight && fontWeight !== '400' && fontWeight !== 'normal') {
    target.setAttribute('font-weight', fontWeight);
  }
}

/**
 * Outer silhouette unchanged (stroke width OUTLINE_WIDTH); thicker black rim
 * only inside the glyph via a clipped 2× inset stroke under the finger/white fill.
 */
export function applyInwardNoteheadRim(text: SVGTextElement, centerFill: string, scale: number): void {
  const group = text.parentElement;
  if (!group) return;
  const svg = text.ownerSVGElement;
  if (!svg) return;

  // Drop prior overlays from a previous polish pass on this head.
  for (const prev of group.querySelectorAll('text[data-midgard-rim-overlay="1"]')) {
    prev.remove();
  }
  const prevClipId = text.getAttribute('data-midgard-rim-clip');
  if (prevClipId) {
    svg.querySelector(`#${CSS.escape(prevClipId)}`)?.remove();
  }

  const clipId = `mg-nh-clip-${++midgardRimClipSeq}`;
  const defs = ensureSvgDefs(svg);
  const clipPath = document.createElementNS(SVG_NS, 'clipPath');
  clipPath.setAttribute('id', clipId);
  clipPath.setAttribute('clipPathUnits', 'userSpaceOnUse');
  const clipText = text.cloneNode(true) as SVGTextElement;
  clipText.removeAttribute('stroke');
  clipText.removeAttribute('stroke-width');
  clipText.removeAttribute('paint-order');
  clipText.removeAttribute('clip-path');
  clipText.removeAttribute('data-midgard-rim-base');
  clipText.removeAttribute('data-midgard-rim-overlay');
  clipText.removeAttribute('data-midgard-rim-clip');
  clipText.setAttribute('fill', '#000');
  // Critical: defs clip does not inherit stave font-size — stamp it explicitly.
  stampExplicitTextFont(text, clipText);
  clipPath.appendChild(clipText);
  defs.appendChild(clipPath);

  // Base: black fill + existing outer stroke → footprint edge stays put.
  text.setAttribute('fill', MIDGARD_NOTEHEAD_OUTLINE);
  text.setAttribute('stroke', MIDGARD_NOTEHEAD_OUTLINE);
  text.setAttribute('stroke-width', String(MIDGARD_NOTEHEAD_OUTLINE_WIDTH * scale));
  text.setAttribute('paint-order', 'stroke fill');
  text.setAttribute('stroke-linejoin', 'round');
  text.setAttribute('stroke-linecap', 'round');
  text.setAttribute('data-midgard-rim-base', '1');
  text.setAttribute('data-midgard-rim-clip', clipId);
  text.style.removeProperty('vector-effect');
  text.style.removeProperty('filter');

  // Overlay: finger/white center + inward-only black rim (outer half of stroke clipped away).
  const overlay = text.cloneNode(true) as SVGTextElement;
  overlay.removeAttribute('data-midgard-rim-base');
  overlay.setAttribute('data-midgard-rim-overlay', '1');
  overlay.setAttribute('fill', centerFill);
  overlay.setAttribute('stroke', MIDGARD_NOTEHEAD_OUTLINE);
  overlay.setAttribute('stroke-width', String(MIDGARD_NOTEHEAD_INSET_RIM * 2 * scale));
  overlay.setAttribute('paint-order', 'stroke fill');
  overlay.setAttribute('stroke-linejoin', 'round');
  overlay.setAttribute('stroke-linecap', 'round');
  overlay.setAttribute('clip-path', `url(#${clipId})`);
  overlay.style.removeProperty('vector-effect');
  overlay.style.removeProperty('filter');
  group.appendChild(overlay);
}

/**
 * Resolve hand stem/flag ink from presentation tags or noteId (r… / l…).
 * Beams are handled separately — they often sit outside the stavenote.
 */
function resolveMidgardStemInk(el: Element): string {
  const tagged =
    el.getAttribute('data-midgard-hand') ||
    el.closest('[data-midgard-hand]')?.getAttribute('data-midgard-hand') ||
    '';
  if (tagged === 'left' || tagged === 'right') return midgardStemBeamInk(tagged);

  const staveNote = el.closest('g.vf-stavenote');
  if (staveNote?.classList.contains('midgard-hand-left')) return MIDGARD_STEM_BEAM_INK_LEFT;
  if (staveNote?.classList.contains('midgard-hand-right')) return MIDGARD_STEM_BEAM_INK_RIGHT;
  const id = staveNote?.id ?? '';
  // Stable Song ids: vf-r1-0-0 (right) / vf-l1-0-0 (left).
  if (/^vf-l/i.test(id)) return MIDGARD_STEM_BEAM_INK_LEFT;
  if (/^vf-r/i.test(id)) return MIDGARD_STEM_BEAM_INK_RIGHT;

  return MIDGARD_STEM_BEAM_INK_RIGHT;
}

function paintStemBeamFlagGroup(g: Element, ink: string): void {
  g.setAttribute('fill', ink);
  g.setAttribute('stroke', ink);
  for (const el of g.querySelectorAll('path, line, rect, polygon, text')) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'text' && /^[1-5]$/.test((el.textContent ?? '').trim())) continue;
    if (el.hasAttribute('fill') && el.getAttribute('fill') !== 'none') {
      el.setAttribute('fill', ink);
    }
    if (el.hasAttribute('stroke') && el.getAttribute('stroke') !== 'none') {
      el.setAttribute('stroke', ink);
    }
    // Beams/stems often inherit; set both when present as geometry.
    if (tag === 'path' || tag === 'line' || tag === 'rect' || tag === 'polygon') {
      if (el.hasAttribute('fill') && el.getAttribute('fill') !== 'none') {
        el.setAttribute('fill', ink);
      }
      el.setAttribute('stroke', ink);
      if (tag === 'path' || tag === 'polygon' || tag === 'rect') {
        el.setAttribute('fill', ink);
      }
    }
  }
}

/**
 * Paint beams from the midgard-hand-* class stamped in tagMidgardHand
 * (Beam.draw openGroup includes attrs.class — covers partial beam strips).
 */
function polishMidgardBeamInk(svg: SVGSVGElement): void {
  for (const beam of svg.querySelectorAll('g.vf-beam, g.vf-Beam')) {
    const cls = beam.getAttribute('class') ?? '';
    let hand: SpecialStaffHand | null = null;
    if (/\bmidgard-hand-left\b/.test(cls)) hand = 'left';
    else if (/\bmidgard-hand-right\b/.test(cls)) hand = 'right';
    if (!hand) {
      const tagged = beam.getAttribute('data-midgard-hand');
      if (tagged === 'left' || tagged === 'right') hand = tagged;
    }
    if (!hand) {
      const existing = (beam.getAttribute('fill') ?? '').trim().toLowerCase();
      if (existing === MIDGARD_STEM_BEAM_INK_LEFT.toLowerCase()) hand = 'left';
      else if (existing === MIDGARD_STEM_BEAM_INK_RIGHT.toLowerCase()) hand = 'right';
    }
    if (hand) paintStemBeamFlagGroup(beam, midgardStemBeamInk(hand));
    if (beam.classList.contains(MIDGARD_LEFTWARD_RIGHT_HAND_CLASS)) {
      // Beam groups also own stem groups. Fade the strips independently.
      for (const strip of beam.querySelectorAll(':scope > path')) {
        strip.setAttribute('opacity', MIDGARD_LEFTWARD_RIGHT_HAND_OPACITY);
      }
    }
  }
}

/** Force stem / beam / flag SVG ink to each hand’s color (presentation only). */
function polishMidgardStemBeamInk(svg: SVGSVGElement): void {
  for (const sel of ['g.vf-stem', 'g.vf-Stem', 'g.vf-flag', 'g.vf-Flag']) {
    for (const g of svg.querySelectorAll(sel)) {
      paintStemBeamFlagGroup(g, resolveMidgardStemInk(g));
      const directionOwner = sel.toLowerCase() === 'g.vf-flag'
        ? g.closest('g.vf-stavenote')
        : g;
      if (directionOwner?.classList.contains(MIDGARD_LEFTWARD_RIGHT_HAND_CLASS)) {
        g.setAttribute('opacity', MIDGARD_LEFTWARD_RIGHT_HAND_OPACITY);
      }
    }
  }
  polishMidgardBeamInk(svg);
}

/** Keep each hand's internal order while placing right-hand graphics below left-hand graphics. */
function orderMidgardHandLayers(svg: SVGSVGElement): void {
  const firstLeftByParent = new Map<Element, Element>();
  for (const group of svg.querySelectorAll('g.midgard-hand-left, g.midgard-hand-right')) {
    const parent = group.parentElement;
    if (!parent) continue;

    const firstLeft = firstLeftByParent.get(parent);
    if (group.classList.contains('midgard-hand-left')) {
      if (!firstLeft) firstLeftByParent.set(parent, group);
    } else if (firstLeft) {
      parent.insertBefore(group, firstLeft);
    }
  }
}

/** Paint grace heads above their hand's beams, while keeping left-hand priority. */
function raiseMidgardGraceHeads(svg: SVGSVGElement): void {
  for (const grace of svg.querySelectorAll('g.midgard-grace-note')) {
    const host = grace.parentElement?.closest('g.vf-stavenote');
    const layer = host?.parentElement;
    if (!layer) continue;
    const firstLeft = grace.classList.contains('midgard-hand-right')
      ? layer.querySelector(':scope > g.midgard-hand-left')
      : null;
    layer.insertBefore(grace, firstLeft);
  }
}

/**
 * After SVG draw: colored modes get opaque pitched fills + inward black glyph rim
 * and hidden digits; all modes get hand-colored stems/beams/flags.
 * Skips rests (solid black, no rim).
 */
export function polishMidgardNoteheadOutlines(svg: SVGSVGElement): void {
  orderMidgardHandLayers(svg);
  raiseMidgardGraceHeads(svg);
  if (isColoredFingeringDisplay()) {
    for (const group of svg.querySelectorAll('g.vf-notehead')) {
      const staveNote = group.closest('g.vf-stavenote');
      const digitEl = [...group.querySelectorAll('text')].find((t) =>
        /^[1-5]$/.test((t.textContent ?? '').trim())
      );
      const graceDigit = /\bmidgard-grace-finger-([1-5])\b/.exec(group.getAttribute('class') ?? '')?.[1];
      const digit = graceDigit ?? digitEl?.textContent?.trim() ?? '';
      const fillFromDigit = digit ? midgardFingerFill(digit) : null;

      for (const text of [...group.querySelectorAll('text')]) {
        if (text.getAttribute('data-midgard-rim-overlay') === '1') continue;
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

        let centerFill = fillFromDigit;
        if (!centerFill) {
          if (
            !existing ||
            existing === 'none' ||
            isMidgardHandInkFill(existing) ||
            existing === MIDGARD_NOTEHEAD_OUTLINE
          ) {
            centerFill = midgardFingerFill(null);
          } else {
            centerFill = existing;
          }
        }

        const rimScale = staveNote?.classList.contains('midgard-grace-note') ? 0.6 : 1;
        applyInwardNoteheadRim(text as SVGTextElement, centerFill, rimScale);
      }
    }
    hideMidgardFingeringDigits(svg);
  }

  polishMidgardStemBeamInk(svg);
}
