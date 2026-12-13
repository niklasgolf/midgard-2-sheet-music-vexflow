/**
 * Duration / span tokens for MusicXML IR → EasyScore Song conversion.
 */

import {
  R,
  applyDots,
  durationFromNoteType,
  rCmp,
  rEq,
  rToString,
  type Rational,
} from '../rational';

/** Undotted whole-note lengths that EasyScore letter/number tokens can express. */
const BASE_DURATIONS: Array<{ dur: Rational; token: string }> = [
  { dur: R(1, 1), token: 'w' },
  { dur: R(1, 2), token: 'h' },
  { dur: R(1, 4), token: 'q' },
  { dur: R(1, 8), token: '8' },
  { dur: R(1, 16), token: '16' },
  { dur: R(1, 32), token: '32' },
  { dur: R(1, 64), token: '64' },
  { dur: R(1, 128), token: '128' },
];

function undottedToken(dur: Rational): string | null {
  for (const row of BASE_DURATIONS) {
    if (rEq(row.dur, dur)) return row.token;
  }
  return null;
}

/** Preserve a single printable rest when possible, and split longer gaps exactly. */
export function gapRestDurations(duration: Rational): Rational[] {
  try {
    easyScoreDurationToken(duration, null, 0);
    return [duration];
  } catch {
    const pieces: Rational[] = [];
    let remaining = duration;
    for (const { dur } of BASE_DURATIONS) {
      while (rCmp(remaining, dur) >= 0) {
        pieces.push(dur);
        remaining = R(remaining.n * dur.d - dur.n * remaining.d, remaining.d * dur.d);
      }
    }
    if (remaining.n !== 0) throw new Error(`Cannot represent rest gap ${rToString(duration)}`);
    return pieces;
  }
}

/**
 * Map a sounding duration to an EasyScore duration token (e.g. `8`, `q.`, `16`).
 * Prefers MusicXML `<type>` + dots when they match the timeline duration.
 */
export function easyScoreDurationToken(
  duration: Rational,
  type: string | null,
  dots: number
): string {
  if (type) {
    const base = durationFromNoteType(type);
    if (base) {
      const withDots = applyDots(base, dots);
      if (rEq(withDots, duration)) {
        const tok = undottedToken(base);
        if (tok) return tok + '.'.repeat(Math.max(0, dots));
      }
    }
  }

  for (let d = 0; d <= 3; d++) {
    for (const row of BASE_DURATIONS) {
      if (rEq(applyDots(row.dur, d), duration)) {
        return row.token + '.'.repeat(d);
      }
    }
  }

  throw new Error(`Cannot represent duration ${rToString(duration)} as an EasyScore token`);
}

/**
 * Graphical duration token from MusicXML `<type>` (+ dots), ignoring sounding
 * length. Used for tuplet members whose timeline duration is scaled by
 * time-modification (e.g. triplet 16ths sound as 1/24 but engrave as `16`).
 */
export function easyScoreGraphicalDurationToken(type: string | null, dots: number): string | null {
  if (!type) return null;
  const base = durationFromNoteType(type);
  if (!base) return null;
  const tok = undottedToken(base);
  if (!tok) return null;
  return tok + '.'.repeat(Math.max(0, dots));
}

/**
 * Measure span for `SerializableMeasureSpec.span` — VF Voice meter form (`numBeats/beatValue`),
 * not an EasyScore duration letter. An eighth pickup is `1/8`; a quarter pickup is `1/4`.
 */
export function spanTokenFromRational(duration: Rational): string {
  return rToString(duration);
}

/** Active meter string from MusicXML time attributes. */
export function timeSignatureToken(beats: number, beatType: number): string {
  return `${beats}/${beatType}`;
}
