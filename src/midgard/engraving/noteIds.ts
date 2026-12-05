/**
 * Stable musical note ID helpers (r|l{bar}-{voice}-{index}).
 */

import type { Note, StemmableNote } from '../engine';

/** Extract bar number from a midGard note id (0 = pickup / Measure 0), or undefined. */
export function barFromNoteId(noteId: string): number | undefined {
  const m = /^[rl](\d+)-/.exec(noteId);
  if (!m) return undefined;
  const bar = Number(m[1]);
  return Number.isFinite(bar) && bar >= 0 ? bar : undefined;
}

/** Collect notes that carry non-auto stable IDs. */
export function collectNoteById(notes: readonly StemmableNote[]): Map<string, Note> {
  const map = new Map<string, Note>();
  for (const note of notes) {
    const id = note.getAttribute('id');
    if (!id || id.startsWith('auto')) continue;
    map.set(id, note);
  }
  return map;
}

/** True when both endpoints resolve inside the provided note map (intra-measure / same SVG). */
export function bothEndsPresent(
  noteById: Map<string, Note>,
  from?: string,
  to?: string
): from is string {
  return Boolean(from && to && noteById.has(from) && noteById.has(to));
}
