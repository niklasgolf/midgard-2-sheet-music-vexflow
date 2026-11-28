/**
 * Phase B engraving regression checks — stem / flag / Bravura ink metrics.
 *
 * Catches the class of bugs where SVG getBBox em-box metrics inflate
 * StemmableNote.getStemExtension() (flag height ≫ Stem.HEIGHT).
 */

import { Flag, Glyphs, Stem, TextMetricsCache } from '../engine';
import type { CheckResult } from './verifyMusical';

const MUSIC_FONT = '30pt Bravura';

/** Collect vertical stem segment lengths from an engraved measure SVG. */
export function measureStemLengths(svg: SVGSVGElement): number[] {
  const lengths: number[] = [];
  for (const path of svg.querySelectorAll('path')) {
    const d = path.getAttribute('d') ?? '';
    const m = /^M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)$/.exec(d);
    if (!m) continue;
    const x1 = Number(m[1]);
    const y1 = Number(m[2]);
    const x2 = Number(m[3]);
    const y2 = Number(m[4]);
    if (Math.abs(x1 - x2) > 0.5) continue; // not a vertical stem segment
    lengths.push(Math.abs(y2 - y1));
  }
  return lengths;
}

/** Bravura flag ink height must stay ≤ Stem.HEIGHT so getStemExtension() stays 0 for 8th flags. */
export function checkFlagInkVsStemHeight(): CheckResult {
  TextMetricsCache.clear();
  const flag = new Flag();
  flag.setText(Glyphs.flag8thUp);
  flag.setFont('Bravura', 30);
  const flagHeight = flag.getHeight();
  const stemHeight = Stem.HEIGHT;
  // VF: extension = flagHeight > Stem.HEIGHT ? flagHeight - Stem.HEIGHT : 0
  const extension = flagHeight > stemHeight ? flagHeight - stemHeight : 0;
  const ok = extension === 0 && flagHeight > 0 && flagHeight < stemHeight * 1.5;
  return {
    ok,
    message: ok
      ? `ok: flag8thUp ink height=${flagHeight.toFixed(2)} ≤ Stem.HEIGHT=${stemHeight} (extension=0)`
      : `fail: flag8thUp height=${flagHeight.toFixed(2)} Stem.HEIGHT=${stemHeight} extension=${extension.toFixed(2)}`,
  };
}

/** actualBoundingBox* must be ink-sized, not the ~2em font box SVG getBBox returns for Bravura. */
export function checkBravuraInkNotEmBox(): CheckResult {
  TextMetricsCache.clear();
  const m = TextMetricsCache.measure(MUSIC_FONT, Glyphs.flag8thUp);
  const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const fontH = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
  // At 30pt (40px), font box ≈ 160; ink ≈ 33.
  const ok = inkH > 0 && fontH > 0 && inkH < fontH * 0.5;
  return {
    ok,
    message: ok
      ? `ok: Bravura flag ink h=${inkH.toFixed(2)} ≪ fontBox h=${fontH.toFixed(2)}`
      : `fail: Bravura metrics look like em-box (ink=${inkH.toFixed(2)}, fontBox=${fontH.toFixed(2)})`,
  };
}

/**
 * Drawn stems must stay near Stem.HEIGHT (beamed stems may be somewhat longer for slope).
 * The broken em-box path produced lengths ≈ fontBox (~160 at 30pt).
 */
export function checkStemLengthsSane(svg: SVGSVGElement, maxFactor = 3): CheckResult {
  const lengths = measureStemLengths(svg);
  if (lengths.length === 0) {
    return { ok: false, message: 'fail: no vertical stem segments found in Measure 1 SVG' };
  }
  const max = Math.max(...lengths);
  const limit = Stem.HEIGHT * maxFactor;
  const ok = max <= limit;
  return {
    ok,
    message: ok
      ? `ok: Measure 1 stem lengths sane (max=${max.toFixed(1)}, limit=${limit}, n=${lengths.length})`
      : `fail: Measure 1 stem too long (max=${max.toFixed(1)} > ${limit})`,
  };
}

export function runEngravingRegressionChecks(measure1Svg: SVGSVGElement): CheckResult[] {
  return [checkBravuraInkNotEmBox(), checkFlagInkVsStemHeight(), checkStemLengthsSane(measure1Svg)];
}
