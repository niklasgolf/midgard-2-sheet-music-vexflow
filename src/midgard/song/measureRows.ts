/**
 * Song.header.measureRows helpers — presentation layout, not musical data.
 */

import type { Song } from './types';

export interface MeasureRowsIssue {
  path: string;
  message: string;
}

/**
 * Validate that measureRows lists every measure number from 0..maxMeasure
 * exactly once, in chronological (ascending) order across the flattened plan.
 */
export function validateMeasureRows(
  measureRows: unknown,
  maxMeasure: number,
  path = 'header.measureRows'
): MeasureRowsIssue[] {
  const issues: MeasureRowsIssue[] = [];

  if (!Array.isArray(measureRows) || measureRows.length === 0) {
    issues.push({ path, message: 'measureRows must be a non-empty array of rows' });
    return issues;
  }

  const flat: number[] = [];
  measureRows.forEach((row, ri) => {
    if (!Array.isArray(row) || row.length === 0) {
      issues.push({ path: `${path}[${ri}]`, message: 'each row must be a non-empty array of measure numbers' });
      return;
    }
    row.forEach((n, ci) => {
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) {
        issues.push({
          path: `${path}[${ri}][${ci}]`,
          message: `measure number must be a non-negative integer (got ${String(n)})`,
        });
        return;
      }
      flat.push(n);
    });
  });

  if (issues.length) return issues;

  const seen = new Set<number>();
  for (let i = 0; i < flat.length; i++) {
    const n = flat[i]!;
    if (seen.has(n)) {
      issues.push({ path, message: `measure ${n} appears more than once in measureRows` });
    }
    seen.add(n);
    if (i > 0 && n < flat[i - 1]!) {
      issues.push({
        path,
        message: `measureRows must be chronological; found ${n} after ${flat[i - 1]}`,
      });
    }
  }

  for (let expected = 0; expected <= maxMeasure; expected++) {
    if (!seen.has(expected)) {
      issues.push({ path, message: `measureRows missing measure ${expected}` });
    }
  }
  for (const n of seen) {
    if (n > maxMeasure) {
      issues.push({ path, message: `measureRows includes measure ${n} beyond max ${maxMeasure}` });
    }
  }

  return issues;
}

/** Highest ordinary measure index in the composition (Measure 0 is separate). */
export function maxOrdinaryMeasureInSong(song: Song): number {
  const lengths = song.music.composition.staves.map((s) => s.measures.length);
  return lengths.length ? Math.max(...lengths) : 0;
}

/**
 * Filter a Song's measureRows down to measures that have actually been engraved.
 * Empty rows after filtering are dropped (partial progressive rendering).
 */
export function activeMeasureRows(
  measureRows: number[][],
  availableMeasureNumbers: Iterable<number>
): number[][] {
  const available = availableMeasureNumbers instanceof Set
    ? availableMeasureNumbers
    : new Set(availableMeasureNumbers);
  return measureRows
    .map((row) => row.filter((n) => available.has(n)))
    .filter((row) => row.length > 0);
}
