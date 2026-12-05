/**
 * Feature capability checks for a Song — keep piece-agnostic.
 */

import type { Song } from './types';

/**
 * midGard Special Staff supports Type A (signatures-only) and Type B (anacrusis)
 * Measure 0. Both draw from the same Song as the traditional engraver.
 */
export function songSupportsMidgardSpecialStaff(song: Song): boolean {
  const kind = song.music.measure0?.kind;
  return kind === 'signatures-only' || kind === 'anacrusis';
}

/** True when header marks an import / opening preview (in-memory or stored). */
export function songIsPreview(song: Song): boolean {
  return song.header.extras?.preview === true || /\(preview\)\s*$/i.test(song.header.title);
}
