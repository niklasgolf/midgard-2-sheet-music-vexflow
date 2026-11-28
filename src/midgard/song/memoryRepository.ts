import { migrateSongDocument, songNeedsMigration } from './migrateSong';
import { cloneSong } from './serialize';
import { buildBalladeSong, BALLADE_SONG_ID } from './seed/balladeOp47';
import type { SongRepository } from './repository';
import type { Song, SongSummary } from './types';
import { validateSong } from './validate';

function summaryOf(song: Song): SongSummary {
  return {
    id: song.header.id,
    title: song.header.title,
    composer: song.header.composer,
    opus: song.header.opus,
    modifiedAt: song.header.modifiedAt,
  };
}

/** In-memory repository for tests and SSR-free verification. */
export class MemorySongRepository implements SongRepository {
  private readonly songs = new Map<string, Song>();

  async list(): Promise<SongSummary[]> {
    return [...this.songs.values()]
      .map(summaryOf)
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async get(id: string): Promise<Song | null> {
    const song = this.songs.get(id);
    return song ? cloneSong(song) : null;
  }

  async create(song: Song): Promise<Song> {
    const result = validateSong(song);
    if (!result.ok) throw new Error(`Invalid Song: ${result.issues.map((i) => i.message).join('; ')}`);
    if (this.songs.has(song.header.id)) throw new Error(`Song already exists: ${song.header.id}`);
    const stored = cloneSong(song);
    this.songs.set(stored.header.id, stored);
    return cloneSong(stored);
  }

  async update(song: Song): Promise<Song> {
    const result = validateSong(song);
    if (!result.ok) throw new Error(`Invalid Song: ${result.issues.map((i) => i.message).join('; ')}`);
    if (!this.songs.has(song.header.id)) throw new Error(`Song not found: ${song.header.id}`);
    const stored = cloneSong(song);
    this.songs.set(stored.header.id, stored);
    return cloneSong(stored);
  }

  async delete(id: string): Promise<void> {
    this.songs.delete(id);
  }

  async ensureSeeded(): Promise<void> {
    const existing = this.songs.get(BALLADE_SONG_ID);
    if (!existing) {
      await this.create(buildBalladeSong());
      return;
    }
    if (songNeedsMigration(existing)) {
      await this.update(migrateSongDocument(existing));
    }
  }
}
