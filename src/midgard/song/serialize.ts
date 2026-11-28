/**
 * Song ↔ JSON structured-clone helpers.
 * Rejects functions and non-JSON values that must never enter IndexedDB.
 */

import type { Song } from './types';

function assertJsonSafe(value: unknown, path: string): void {
  if (value === null || value === undefined) return;
  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') return;
  if (t === 'function') {
    throw new Error(`Non-serializable function at ${path}`);
  }
  if (t === 'bigint' || t === 'symbol') {
    throw new Error(`Non-serializable ${t} at ${path}`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertJsonSafe(item, `${path}[${i}]`));
    return;
  }
  if (t === 'object') {
    // Reject DOM / class instances by prototype check.
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new Error(`Non-plain object at ${path} (${(value as object).constructor?.name ?? 'unknown'})`);
    }
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      assertJsonSafe(v, `${path}.${k}`);
    }
    return;
  }
  throw new Error(`Non-serializable value at ${path}`);
}

/** Deep clone via JSON — canonical persistence form. */
export function cloneSong(song: Song): Song {
  assertJsonSafe(song, 'Song');
  return JSON.parse(JSON.stringify(song)) as Song;
}

export function songToJson(song: Song): string {
  return JSON.stringify(cloneSong(song));
}

export function songFromJson(json: string): Song {
  const parsed = JSON.parse(json) as unknown;
  assertJsonSafe(parsed, 'Song');
  return parsed as Song;
}
