/**
 * midGard rests have timing and voice color but no pitch.
 * Place the visible rest glyph entirely in a white field (never pink/blue bands).
 */

import { isStaveNote, type StemmableNote } from '../engine';
import {
  MIDI_C4,
  MIDGARD_SEMITONE,
  midgardNoteY,
} from './geometry';
import type { SpecialStaffHand } from './handColors';
import {
  FULL_STAFF_LAYOUT,
  layoutNoteY,
  type StaffLayout,
} from './staffLayout';
import {
  midgardWhiteZones,
  type Rect,
  type WhiteZone,
} from './textPlacement';

const REST_CLEARANCE = 2.5;
/** Prefer keeping the rest glyph this far from occupied note Y centers. */
const NOTE_AVOID_PAD = 8;

export interface RestPlacementContext {
  layout: StaffLayout;
  hand: SpecialStaffHand;
  /** Canonical or layout-space Y of pitched noteheads to avoid (layout space). */
  occupiedYs?: readonly number[];
}

function zoneMidY(zone: WhiteZone): number {
  return (zone.y0 + zone.y1) / 2;
}

function zoneHeight(zone: WhiteZone): number {
  return zone.y1 - zone.y0;
}

/** Scientific MIDI whose midGard Y equals `layoutY` under the active layout. */
export function midiForLayoutY(layoutY: number, layout: StaffLayout): number {
  const canonical = layoutY - layout.yOffset;
  return MIDI_C4 - (canonical - midgardNoteY(MIDI_C4)) / MIDGARD_SEMITONE;
}

function preferredGapIndex(hand: SpecialStaffHand, internalCount: number): number {
  if (internalCount <= 0) return 0;
  // Lower gaps for LH, upper gaps for RH (gaps listed top → bottom).
  if (hand === 'left') return Math.min(internalCount - 1, Math.floor(internalCount * 0.6));
  return Math.min(internalCount - 1, Math.floor(internalCount * 0.35));
}

function conflictsOccupied(midY: number, height: number, occupied: readonly number[]): boolean {
  const half = height / 2 + NOTE_AVOID_PAD;
  return occupied.some((y) => Math.abs(y - midY) < half);
}

/**
 * Choose a white-zone center Y (layout space) for a rest glyph of approximate height.
 * Prefers internal gaps; falls back to external above/below.
 */
export function chooseRestLayoutY(
  ctx: RestPlacementContext,
  glyphHeight = 14
): { y: number; zone: WhiteZone } {
  const layout = ctx.layout ?? FULL_STAFF_LAYOUT;
  const occupied = ctx.occupiedYs ?? [];
  const zones = midgardWhiteZones({
    clearance: REST_CLEARANCE,
    layout,
    topExtent: Math.max(40, glyphHeight + 8),
    bottomExtent: Math.max(40, glyphHeight + 8),
  }).filter((z) => zoneHeight(z) >= glyphHeight + 1);

  const internal = zones.filter((z) => z.kind === 'internal');
  const external = zones.filter((z) => z.kind !== 'internal');

  const rank = (list: WhiteZone[]): WhiteZone[] => {
    if (!list.length) return [];
    const prefer = preferredGapIndex(ctx.hand, list.length);
    return [...list].sort((a, b) => {
      const ia = list.indexOf(a);
      const ib = list.indexOf(b);
      const da = Math.abs(ia - prefer);
      const db = Math.abs(ib - prefer);
      if (da !== db) return da - db;
      const ca = conflictsOccupied(zoneMidY(a), glyphHeight, occupied) ? 1 : 0;
      const cb = conflictsOccupied(zoneMidY(b), glyphHeight, occupied) ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return zoneHeight(b) - zoneHeight(a);
    });
  };

  for (const zone of [...rank(internal), ...rank(external)]) {
    const y = zoneMidY(zone);
    if (zoneHeight(zone) < glyphHeight + 1) continue;
    if (conflictsOccupied(y, glyphHeight, occupied)) continue;
    return { y, zone };
  }

  // Last resort: roomiest zone center even if near a note.
  const fallback = [...zones].sort((a, b) => zoneHeight(b) - zoneHeight(a))[0];
  if (fallback) return { y: zoneMidY(fallback), zone: fallback };

  // Absolute fallback: historical LH/RH defaults (scientific MIDI).
  const midi = ctx.hand === 'right' ? 71 : 50;
  return {
    y: layoutNoteY(midi, layout),
    zone: { id: 'fallback', kind: 'internal', y0: 0, y1: layout.staffHeight },
  };
}

/** Scientific MIDI for setKeyLine / midgardStaveLine so the rest center lands on `layoutY`. */
export function chooseRestMidi(ctx: RestPlacementContext, glyphHeight = 14): number {
  const { y } = chooseRestLayoutY(ctx, glyphHeight);
  return midiForLayoutY(y, ctx.layout);
}

/**
 * SMuFL rest glyphs often report a huge em-box via getBBox().
 * Use a tight ink estimate around the glyph mid for white-field fitting.
 */
export function restInkRect(restRoot: SVGGraphicsElement): Rect | null {
  try {
    const bb = restRoot.getBBox();
    if (!(bb.width > 0 || bb.height > 0)) return null;
    if (bb.height > 40) {
      const mid = bb.y + bb.height / 2;
      const h = 16;
      return { x: bb.x, y: mid - h / 2, width: Math.max(bb.width, 8), height: h };
    }
    return { x: bb.x, y: bb.y, width: bb.width, height: bb.height };
  } catch {
    return null;
  }
}

/**
 * After draw: if a rest’s glyph bbox intersects a colored band, translate it into a white zone.
 * Returns the dy applied (0 if unchanged) and whether external pads may be needed.
 */
export function nudgeRestGlyphIntoWhite(
  restRoot: SVGGraphicsElement,
  layout: StaffLayout,
  hand: SpecialStaffHand,
  occupiedYs: readonly number[] = []
): { dy: number; usedExternal: boolean } {
  const bbox = restInkRect(restRoot);
  if (!bbox) return { dy: 0, usedExternal: false };

  const zones = midgardWhiteZones({
    clearance: REST_CLEARANCE,
    layout,
    topExtent: 80,
    bottomExtent: 80,
  });

  const fits = (box: Rect, zone: WhiteZone): boolean =>
    box.y >= zone.y0 - 0.01 && box.y + box.height <= zone.y1 + 0.01;

  if (zones.some((z) => z.kind === 'internal' && fits(bbox, z))) {
    return { dy: 0, usedExternal: false };
  }

  const { y: targetMid, zone } = chooseRestLayoutY(
    { layout, hand, occupiedYs },
    Math.max(bbox.height, 10)
  );
  const currentMid = bbox.y + bbox.height / 2;
  const dy = targetMid - currentMid;
  if (Math.abs(dy) < 0.5) return { dy: 0, usedExternal: zone.kind !== 'internal' };

  const prev = restRoot.getAttribute('transform') ?? '';
  restRoot.setAttribute(
    'transform',
    prev ? `${prev} translate(0 ${dy})` : `translate(0 ${dy})`
  );
  return { dy, usedExternal: zone.kind !== 'internal' };
}

/** Nudge every rest StaveNote into a white field after VF draw. */
export function placeSpecialStaffRestsAfterDraw(
  notes: readonly StemmableNote[],
  layout: StaffLayout,
  occupiedYs: readonly number[] = []
): { moved: number; usedExternal: boolean } {
  let moved = 0;
  let usedExternal = false;
  for (const note of notes) {
    if (!isStaveNote(note) || !note.isRest()) continue;
    const el = note.getSVGElement();
    if (!(el instanceof SVGGraphicsElement)) continue;
    const handAttr = note.getAttribute('data-special-hand');
    const hand: SpecialStaffHand = handAttr === 'left' ? 'left' : 'right';
    const result = nudgeRestGlyphIntoWhite(el, layout, hand, occupiedYs);
    if (result.dy !== 0) moved++;
    if (result.usedExternal) usedExternal = true;
  }
  return { moved, usedExternal };
}
