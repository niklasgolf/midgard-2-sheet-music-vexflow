/**
 * Regression: text pedals must not overlap bass noteheads / ledger ink.
 * DOM-based — works on engraved measure SVGs after fitToContent.
 */

import { Glyphs } from '../engine';

export interface PedalCollisionCheck {
  ok: boolean;
  message: string;
  measureNumber: number;
  pedalCount: number;
  collisions: number;
}

const PEDAL_GLYPHS = new Set([Glyphs.keyboardPedalPed, Glyphs.keyboardPedalUp, 'Ped.', 'Ped']);

function isPedalText(text: string | null): boolean {
  if (!text) return false;
  const t = text.trim();
  if (PEDAL_GLYPHS.has(t)) return true;
  // SMuFL pedal glyphs may appear among other characters in rare cases.
  return t.includes(Glyphs.keyboardPedalPed) || t.includes(Glyphs.keyboardPedalUp);
}

function rectsOverlap(a: DOMRect, b: DOMRect, pad: number): boolean {
  return !(
    a.right + pad <= b.left ||
    b.right + pad <= a.left ||
    a.bottom + pad <= b.top ||
    b.bottom + pad <= a.top
  );
}

/**
 * Verify Ped. / * glyphs do not intersect noteheads (or sit above overlapping
 * ledger-note ink). Measures without pedals pass.
 */
export function checkPedalClearsBassGraphics(
  svg: SVGSVGElement,
  measureNumber: number,
  minClearancePx = 1.5
): PedalCollisionCheck {
  const pedalNodes = [...svg.querySelectorAll('text')].filter((el) => isPedalText(el.textContent));
  if (pedalNodes.length === 0) {
    return {
      ok: true,
      message: `ok: measure ${measureNumber} has no pedal glyphs (collision check skipped)`,
      measureNumber,
      pedalCount: 0,
      collisions: 0,
    };
  }

  const noteheads = [...svg.querySelectorAll('.vf-notehead')];
  let collisions = 0;
  for (const pedal of pedalNodes) {
    const pr = pedal.getBoundingClientRect();
    if (pr.width <= 0 || pr.height <= 0) continue;
    for (const head of noteheads) {
      const hr = head.getBoundingClientRect();
      if (hr.width <= 0 || hr.height <= 0) continue;
      // Only care about noteheads that reach into/below the pedal's vertical band.
      if (hr.bottom < pr.top - minClearancePx) continue;
      if (rectsOverlap(pr, hr, -minClearancePx)) {
        collisions++;
      }
    }
  }

  const ok = collisions === 0;
  return {
    ok,
    message: ok
      ? `ok: measure ${measureNumber} pedals clear bass noteheads (glyphs=${pedalNodes.length})`
      : `fail: measure ${measureNumber} pedal overlaps noteheads (collisions=${collisions}, glyphs=${pedalNodes.length})`,
    measureNumber,
    pedalCount: pedalNodes.length,
    collisions,
  };
}
