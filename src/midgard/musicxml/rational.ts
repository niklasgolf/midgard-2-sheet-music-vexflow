/**
 * Exact rational musical durations.
 *
 * Timing model studied from OpenSheetMusicDisplay 3.0.0
 * `Common/DataObjects/Fraction.ts` and
 * `ScoreIO/InstrumentReader.ts` (BSD-3-Clause — see NOTICE-OSMD.md):
 *
 *   timeline length = Fraction(musicXmlDuration, 4 * divisions)
 *
 * Units are whole notes (1 = semibreve). A quarter note is always 1/4.
 */

export interface Rational {
  readonly n: number;
  readonly d: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0 ? 1 : x;
}

/** Create a reduced rational. Denominator is always positive. */
export function R(n: number, d: number = 1): Rational {
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) {
    throw new Error(`Invalid rational ${n}/${d}`);
  }
  if (d < 0) {
    n = -n;
    d = -d;
  }
  if (n === 0) return { n: 0, d: 1 };
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export function rAdd(a: Rational, b: Rational): Rational {
  return R(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function rSub(a: Rational, b: Rational): Rational {
  return R(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function rMul(a: Rational, b: Rational): Rational {
  return R(a.n * b.n, a.d * b.d);
}

export function rEq(a: Rational, b: Rational): boolean {
  return a.n * b.d === b.n * a.d;
}

export function rCmp(a: Rational, b: Rational): number {
  const left = a.n * b.d;
  const right = b.n * a.d;
  return left === right ? 0 : left < right ? -1 : 1;
}

export function rIsNegative(a: Rational): boolean {
  return a.n < 0;
}

export function rMax(a: Rational, b: Rational): Rational {
  return rCmp(a, b) >= 0 ? a : b;
}

export function rToString(a: Rational): string {
  return `${a.n}/${a.d}`;
}

/**
 * MusicXML duration integer → whole-note length.
 * Same formula as OSMD InstrumentReader: `new Fraction(duration, 4 * divisions)`.
 */
export function durationFromMusicXml(durationDivisions: number, divisions: number): Rational {
  if (!Number.isFinite(durationDivisions) || !Number.isFinite(divisions) || divisions <= 0) {
    throw new Error(`Invalid duration/divisions: ${durationDivisions}/${divisions}`);
  }
  return R(durationDivisions, 4 * divisions);
}

/** Graphical note-type → undotted whole-note length (for grace notes without duration). */
export function durationFromNoteType(type: string | undefined): Rational | null {
  if (!type) return null;
  switch (type) {
    case '1024th':
      return R(1, 1024);
    case '512th':
      return R(1, 512);
    case '256th':
      return R(1, 256);
    case '128th':
      return R(1, 128);
    case '64th':
      return R(1, 64);
    case '32nd':
    case '32th':
      return R(1, 32);
    case '16th':
      return R(1, 16);
    case 'eighth':
      return R(1, 8);
    case 'quarter':
      return R(1, 4);
    case 'half':
      return R(1, 2);
    case 'whole':
      return R(1, 1);
    case 'breve':
      return R(2, 1);
    case 'long':
      return R(4, 1);
    case 'maxima':
      return R(8, 1);
    default:
      return null;
  }
}

/** Apply MusicXML augmentation dots to a type duration (each dot adds half of previous addition). */
export function applyDots(base: Rational, dots: number): Rational {
  let total = base;
  let addition = base;
  for (let i = 0; i < dots; i++) {
    addition = rMul(addition, R(1, 2));
    total = rAdd(total, addition);
  }
  return total;
}
