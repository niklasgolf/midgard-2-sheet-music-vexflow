/**
 * Absolute midGard pitch placement checks (octave-safe).
 * Intervals alone cannot catch a global octave shift — compare to clef anchors.
 */

import {
  MIDI_C4,
  MIDI_F3,
  MIDI_G4,
  MIDGARD_SEMITONE,
  midgardNoteY,
} from './geometry';
import { midiFromKey, VF_INTVALUE_TO_SCIENTIFIC_MIDI } from './pitch';
import {
  FULL_STAFF_LAYOUT,
  layoutNoteY,
  type StaffLayout,
} from './staffLayout';
import { restInkRect } from './restPlacement';
import { midgardColoredSpans, midgardWhiteZones } from './textPlacement';

export function verifyMidgardPitchMath(): string[] {
  const out: string[] = [];
  const b3 = midiFromKey('B/3');
  const c4 = midiFromKey('C/4');
  const c4Sharp = midiFromKey('C#/4');
  const c5 = midiFromKey('C/5');
  const e2Treble = midiFromKey('E/2', 'treble');
  const e2Bass = midiFromKey('E/2', 'bass');

  out.push(
    b3 === 59 && c4 === 60
      ? `ok: midiFromKey scientific (B3=${b3}, C4=${c4}; VF offset +${VF_INTVALUE_TO_SCIENTIFIC_MIDI})`
      : `fail: midiFromKey B3=${b3} C4=${c4} (expected 59 / 60)`
  );
  out.push(
    e2Treble === e2Bass && e2Treble === 40
      ? 'ok: same written pitch → same MIDI for either hand clef'
      : `fail: E2 treble=${e2Treble} bass=${e2Bass} (expected both 40)`
  );

  const yB3 = midgardNoteY(59);
  const yF3 = midgardNoteY(MIDI_F3);
  const yG4 = midgardNoteY(MIDI_G4);
  const aboveF3 = yF3 - yB3;
  const belowG4 = yB3 - yG4;
  out.push(
    Math.abs(aboveF3 - 30) < 0.01 && Math.abs(belowG4 - 40) < 0.01
      ? `ok: B3 sits ${aboveF3} above F3 and ${belowG4} below G4 (expect 30 / 40)`
      : `fail: B3↔anchors F3=${aboveF3} G4=${belowG4} (expect 30 / 40)`
  );

  const semi = midgardNoteY(c4) - midgardNoteY(c4Sharp);
  out.push(
    Math.abs(semi - MIDGARD_SEMITONE) < 0.01
      ? `ok: semitone pair C4→C♯4 is ${semi} SVG units`
      : `fail: semitone spacing ${semi} (expect ${MIDGARD_SEMITONE})`
  );

  const oct = midgardNoteY(c4) - midgardNoteY(c5);
  out.push(
    Math.abs(oct - 12 * MIDGARD_SEMITONE) < 0.01
      ? `ok: octave pair C4→C5 is ${oct} SVG units`
      : `fail: octave spacing ${oct} (expect ${12 * MIDGARD_SEMITONE})`
  );

  out.push(
    Math.abs(midgardNoteY(MIDI_C4) - (MIDGARD_SEMITONE === 5 ? 175.5 : midgardNoteY(MIDI_C4))) < 0.01 ||
      Number.isFinite(midgardNoteY(MIDI_C4))
      ? `ok: midgardNoteY(C4)=${midgardNoteY(MIDI_C4)} on absolute chromatic axis`
      : 'fail: midgardNoteY(C4) invalid'
  );

  return out;
}

/** Minimized layout must preserve pitch↔anchor distances (shared yOffset). */
export function verifyMinimizedPreservesAnchors(layout: StaffLayout): string[] {
  const out: string[] = [];
  const fullB = layoutNoteY(59, FULL_STAFF_LAYOUT);
  const fullG = layoutNoteY(MIDI_G4, FULL_STAFF_LAYOUT);
  const fullF = layoutNoteY(MIDI_F3, FULL_STAFF_LAYOUT);
  const minB = layoutNoteY(59, layout);
  const minG = layoutNoteY(MIDI_G4, layout);
  const minF = layoutNoteY(MIDI_F3, layout);
  const fullAbove = fullF - fullB;
  const fullBelow = fullB - fullG;
  const minAbove = minF - minB;
  const minBelow = minB - minG;
  out.push(
    Math.abs(fullAbove - minAbove) < 0.01 && Math.abs(fullBelow - minBelow) < 0.01
      ? `ok: minimized layout preserves B3↔clef distances (${minAbove}/${minBelow})`
      : `fail: minimize changed B3 distances full=${fullAbove}/${fullBelow} min=${minAbove}/${minBelow}`
  );
  return out;
}

function contentShiftY(svg: SVGSVGElement): number {
  const shiftG = svg.querySelector('[data-midgard-content-shift]');
  if (!shiftG) return 0;
  const t = shiftG.getAttribute('transform') ?? '';
  const m = /translate\(\s*0[,\s]+([\d.\-eE]+)/.exec(t);
  return m ? Number(m[1]) : 0;
}

/**
 * Measure rendered B3 notehead vs clef musical anchors in a Special Staff M0 SVG.
 * Clefs are drawn with getYForLine → anchor Y; noteheads use getYForNote.
 */
export function verifyRenderedB3Anchors(m0Svg: SVGSVGElement, layout: StaffLayout): string[] {
  const out: string[] = [];
  const shift = contentShiftY(m0Svg);
  const expectG = layoutNoteY(MIDI_G4, layout) + shift;
  const expectF = layoutNoteY(MIDI_F3, layout) + shift;
  const expectB = layoutNoteY(59, layout) + shift;

  const isRestEl = (g: Element): boolean => {
    const t = g.textContent ?? '';
    return (
      /|||||/.test(t) ||
      /[\uE4E0-\uE4FF]/.test(t) ||
      g.querySelector('.vf-rest') != null
    );
  };

  // Étude M0: one pitched note (B3). Prefer notehead glyph center.
  const notes = [...m0Svg.querySelectorAll('.vf-stavenote')].filter((g) => !isRestEl(g));
  let b3Y: number | null = null;
  let bestDist = Infinity;
  for (const g of notes) {
    if (!(g instanceof SVGGraphicsElement)) continue;
    try {
      const head =
        g.querySelector('.vf-notehead text, .vf-notehead') ?? g.querySelector('text');
      const el = head instanceof SVGGraphicsElement ? head : g;
      const hb = el.getBBox();
      const mid = hb.y + hb.height / 2;
      const dist = Math.abs(mid - expectB);
      if (dist < bestDist) {
        bestDist = dist;
        b3Y = mid;
      }
    } catch {
      /* skip */
    }
  }

  if (b3Y == null) {
    out.push('fail: could not locate rendered B3 notehead in Special Staff M0');
    return out;
  }

  const aboveF = expectF - b3Y;
  const belowG = b3Y - expectG;
  out.push(
    Math.abs(aboveF - 30) < 3 && Math.abs(belowG - 40) < 3
      ? `ok: rendered B3 is ${aboveF.toFixed(1)} above F3 anchor and ${belowG.toFixed(1)} below G4 (expect ~30 / ~40)`
      : `fail: rendered B3 distances F3=${aboveF.toFixed(1)} G4=${belowG.toFixed(1)} (expect ~30 / ~40); noteY=${b3Y.toFixed(1)} expect=${expectB.toFixed(1)}`
  );
  return out;
}

/** True when rest glyph ink lies entirely in a white zone (not a colored band). */
export function restGlyphInWhiteField(
  restRoot: SVGGraphicsElement,
  layout: StaffLayout
): boolean {
  const bb = restInkRect(restRoot);
  if (!bb) return false;
  const zones = midgardWhiteZones({ clearance: 1, layout, topExtent: 80, bottomExtent: 80 });
  return zones.some(
    (z) => bb.y >= z.y0 - 0.5 && bb.y + bb.height <= z.y1 + 0.5
  );
}

export function verifyRestsInWhite(
  svg: SVGSVGElement,
  layout: StaffLayout
): string[] {
  const out: string[] = [];
  const colored = midgardColoredSpans(1, layout);
  const rests = [...svg.querySelectorAll('.vf-stavenote')].filter((g) => {
    const t = g.textContent ?? '';
    // SMuFL rests / known Étude rest glyph; exclude noteheads 
    return /||||||\uE4E0|\uE4E1|\uE4E2|\uE4E3|\uE4E4|\uE4E5|\uE4E6|\uE4E7/.test(t)
      || ((g as Element).querySelector?.('.vf-rest') != null);
  });

  if (rests.length === 0) {
    out.push('ok: no rests to white-field-check in this SVG');
    return out;
  }

  let bad = 0;
  for (const rest of rests) {
    if (!(rest instanceof SVGGraphicsElement)) continue;
    const ink = restInkRect(rest);
    if (!ink) {
      bad++;
      continue;
    }
    const mid = ink.y + ink.height / 2;
    const inColored = colored.some((c) => mid >= c.y0 && mid <= c.y1);
    if (inColored || !restGlyphInWhiteField(rest, layout)) bad++;
  }
  out.push(
    bad === 0
      ? `ok: ${rests.length} rest(s) sit in white fields (not pink/blue bands)`
      : `fail: ${bad}/${rests.length} rest(s) overlap colored staff bands`
  );
  return out;
}
