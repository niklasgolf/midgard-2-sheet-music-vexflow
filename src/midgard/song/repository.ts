/**
 * SongRepository — storage abstraction (IndexedDB now, Convex later).
 * Engraving engine must never import repository implementations.
 */

import type { Song, SongSummary } from './types';

export interface SongRepository {
  list(): Promise<SongSummary[]>;
  get(id: string): Promise<Song | null>;
  create(song: Song): Promise<Song>;
  update(song: Song): Promise<Song>;
  delete(id: string): Promise<void>;
  /**
   * Insert seed songs if missing. Must never overwrite an existing document
   * (preserves user edits across reloads).
   */
  ensureSeeded(): Promise<void>;
}
