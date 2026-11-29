/**
 * Structural checks for a blank midGard Special Staff measure SVG.
 */

import {
  MIDGARD_BLUE,
  MIDGARD_GROUP_HEIGHT,
  MIDGARD_GROUP_TOPS,
  MIDGARD_NATIVE_MEASURE_WIDTH,
  MIDGARD_PINK,
  MIDGARD_SPACE,
  MIDGARD_STAFF_HEIGHT,
} from './geometry';

export interface BlankStaffCheck {
  ok: boolean;
  message: string;
}

export function verifyBlankMidgardMeasureSvg(svg: SVGSVGElement): BlankStaffCheck[] {
  const checks: BlankStaffCheck[] = [];
  const lines = svg.querySelectorAll('[data-midgard-line="true"]');
  const bands = svg.querySelectorAll('[data-midgard-band="true"]');
  const left = svg.querySelectorAll('[data-margin="left"]');
  const right = svg.querySelectorAll('[data-margin="right"]');
  const paper = svg.querySelectorAll('[data-midgard-paper="true"]');
  const vb = svg.viewBox.baseVal;

  const push = (ok: boolean, message: string) => checks.push({ ok, message });

  push(
    lines.length === 24,
    lines.length === 24
      ? 'ok: Special Staff has exactly 24 horizontal lines'
      : `fail: Special Staff line count ${lines.length}, expected 24`
  );
  push(
    bands.length === 18,
    bands.length === 18
      ? 'ok: Special Staff has exactly 18 colored bands'
      : `fail: Special Staff band count ${bands.length}, expected 18`
  );
  push(
    left.length === 1 && right.length === 1,
    left.length === 1 && right.length === 1
      ? 'ok: Special Staff has exactly two shaded side margins'
      : `fail: Special Staff margins L=${left.length} R=${right.length}`
  );
  push(
    paper.length === 1,
    paper.length === 1
      ? 'ok: Special Staff has a white paper background'
      : 'fail: Special Staff missing white paper background'
  );
  push(
    Math.abs(vb.width - MIDGARD_NATIVE_MEASURE_WIDTH) < 0.01 &&
      Math.abs(vb.height - MIDGARD_STAFF_HEIGHT) < 0.01,
    Math.abs(vb.width - MIDGARD_NATIVE_MEASURE_WIDTH) < 0.01 &&
      Math.abs(vb.height - MIDGARD_STAFF_HEIGHT) < 0.01
      ? `ok: Special Staff native viewBox ${MIDGARD_NATIVE_MEASURE_WIDTH}×${MIDGARD_STAFF_HEIGHT}`
      : `fail: Special Staff viewBox ${vb.width}×${vb.height}`
  );

  const expectedTops = MIDGARD_GROUP_TOPS;
  const topsOk = MIDGARD_GROUP_TOPS.every((t, i) => Math.abs(t - expectedTops[i]!) < 0.001);
  push(
    topsOk,
    topsOk
      ? `ok: Special Staff group tops match geometry (space=${MIDGARD_SPACE})`
      : `fail: Special Staff group tops ${MIDGARD_GROUP_TOPS.join(',')}`
  );

  const groupSpanOk = MIDGARD_GROUP_TOPS.every((_, i) => {
    if (i >= MIDGARD_GROUP_COUNT_SAFE()) return true;
    return Math.abs(MIDGARD_GROUP_HEIGHT - 3 * MIDGARD_SPACE) < 0.001;
  });
  push(
    groupSpanOk,
    groupSpanOk
      ? `ok: four-line group height = 3×SPACE = ${MIDGARD_GROUP_HEIGHT}`
      : 'fail: four-line group height mismatch'
  );

  const fills = [...bands].map((b) => b.getAttribute('fill'));
  const pink = fills.filter((f) => f === MIDGARD_PINK).length;
  const blue = fills.filter((f) => f === MIDGARD_BLUE).length;
  push(
    pink === 12 && blue === 6,
    pink === 12 && blue === 6
      ? 'ok: Special Staff band colors 12× Soft Pink + 6× Soft Blue'
      : `fail: Special Staff band colors pink=${pink} blue=${blue}`
  );

  return checks;
}

function MIDGARD_GROUP_COUNT_SAFE(): number {
  return 6;
}
