/**
 * Focused Phase B musical / architectural checks (no DOM required for most).
 */

import { bars } from './bars';
import {
  BALLADE_OPENING_CONTEXT,
  MEASURE_0_DISPLAY,
  MEASURE_1_DISPLAY,
  type MeasureContext,
  type MeasureDisplayOptions,
} from './context';

export interface CheckResult {
  ok: boolean;
  message: string;
}

export function checkBars0Preserved(): CheckResult {
  const expected: [string, string] = [
    'Eb4/q, F4/8, (Eb4 G4)/8, (Eb4 Ab4)/8, (Eb4 Bb4)/8',
    'D3/q/r, D4/8, Db4/8, C4/8, G3/8',
  ];
  const ok = bars[0][0] === expected[0] && bars[0][1] === expected[1];
  return {
    ok,
    message: ok ? 'ok: bars[0] musical data preserved' : 'fail: bars[0] musical data mismatch',
  };
}

export function checkOpeningContext(ctx: MeasureContext = BALLADE_OPENING_CONTEXT): CheckResult {
  const ok =
    ctx.key === 'Ab' &&
    ctx.timeSignature === '6/8' &&
    ctx.trebleClef === 'treble' &&
    ctx.bassClef === 'bass';
  return {
    ok,
    message: ok ? 'ok: MeasureContext provides Ab / 6/8 / treble+bass' : 'fail: MeasureContext incorrect',
  };
}

export function checkDisplaySeparation(
  m0: MeasureDisplayOptions = MEASURE_0_DISPLAY,
  m1: MeasureDisplayOptions = MEASURE_1_DISPLAY
): CheckResult[] {
  const m0Ok =
    m0.showClefs &&
    m0.showKeySignature &&
    m0.showTimeSignature &&
    m0.showBrace &&
    !m0.showRightBarline &&
    !m0.showLeftBarline;
  const m1Ok =
    !m1.showClefs &&
    !m1.showKeySignature &&
    !m1.showTimeSignature &&
    !m1.showBrace &&
    m1.showRightBarline &&
    !m1.showLeftBarline;
  return [
    {
      ok: m0Ok,
      message: m0Ok
        ? 'ok: Measure 0 displays signatures and brace; no artificial barlines at join'
        : 'fail: Measure 0 display flags incorrect',
    },
    {
      ok: m1Ok,
      message: m1Ok
        ? 'ok: Measure 1 omits signatures/brace; draws right barline only'
        : 'fail: Measure 1 display flags incorrect',
    },
  ];
}

/** 6/8 at VF tick resolution (numBeats * resolution / beatValue). */
export function expectedTicksFor6_8(resolution = 16384): number {
  return (6 * resolution) / 8;
}

export function runPurePhaseBChecks(): CheckResult[] {
  return [checkBars0Preserved(), checkOpeningContext(), ...checkDisplaySeparation()];
}
