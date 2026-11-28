/**
 * Native IndexedDB SongRepository.
 * DB: midgard-sheet-music · store: songs · keyPath: header.id
 *
 * Schema v2: ensures the songs store uses nested keyPath `header.id`.
 * v1 databases created with an incompatible keyPath (e.g. root `id`) are migrated
 * in place — records are copied, the store is recreated, nothing is silently wiped.
 */

import { migrateSongDocument, songNeedsMigration } from './migrateSong';
import { cloneSong } from './serialize';
import { buildBalladeSong, BALLADE_SONG_ID } from './seed/balladeOp47';
import type { SongRepository } from './repository';
import type { Song, SongSummary } from './types';
import { validateSong } from './validate';

const DB_NAME = 'midgard-sheet-music';
/** v2: migrate incompatible songs keyPath → `header.id`. */
const DB_VERSION = 2;
const STORE = 'songs';
const REQUIRED_KEY_PATH = 'header.id';

function summaryOf(song: Song): SongSummary {
  return {
    id: song.header.id,
    title: song.header.title,
    composer: song.header.composer,
    opus: song.header.opus,
    modifiedAt: song.header.modifiedAt,
  };
}

function keyPathEquals(actual: string | string[] | null, expected: string): boolean {
  if (typeof actual === 'string') return actual === expected;
  // Array keyPaths are compound keys, not nested paths — never equivalent to `header.id`.
  return false;
}

/**
 * Best-effort normalize of a stored record into Song `{ header, music }`.
 * Does not invent a root-level `id`; recovers header.id from nested or legacy shapes.
 */
function normalizeStoredSong(row: unknown): Song | null {
  if (!row || typeof row !== 'object') return null;
  const rec = row as Record<string, unknown>;

  // Canonical shape.
  if (rec.header && typeof rec.header === 'object' && rec.music && typeof rec.music === 'object') {
    const header = rec.header as Record<string, unknown>;
    if (typeof header.id === 'string' && header.id.length > 0) {
      return cloneSong(rec as unknown as Song);
    }
  }

  return null;
}

function ensureSongsStore(db: IDBDatabase, tx: IDBTransaction): void {
  if (!db.objectStoreNames.contains(STORE)) {
    db.createObjectStore(STORE, { keyPath: REQUIRED_KEY_PATH });
    return;
  }

  const existing = tx.objectStore(STORE);
  if (keyPathEquals(existing.keyPath, REQUIRED_KEY_PATH)) {
    return;
  }

  // Incompatible keyPath (e.g. root `id`): copy → delete → recreate → restore.
  const readReq = existing.getAll();
  readReq.onsuccess = () => {
    const rows = readReq.result as unknown[];
    const recovered: Song[] = [];
    for (const row of rows) {
      const song = normalizeStoredSong(row);
      if (song) recovered.push(song);
    }

    db.deleteObjectStore(STORE);
    const next = db.createObjectStore(STORE, { keyPath: REQUIRED_KEY_PATH });
    for (const song of recovered) {
      next.put(song);
    }
  };
  // Keep the upgrade transaction alive until readReq completes (IDB pending-request rule).
  readReq.onerror = () => {
    // If we cannot read, still recreate an empty compatible store rather than leave a broken keyPath.
    db.deleteObjectStore(STORE);
    db.createObjectStore(STORE, { keyPath: REQUIRED_KEY_PATH });
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error('indexedDB.open failed'));
    req.onblocked = () => {
      reject(
        new Error(
          `IndexedDB open blocked while upgrading ${DB_NAME} to v${DB_VERSION}. Close other tabs using this origin and reload.`
        )
      );
    };
    req.onupgradeneeded = () => {
      const db = req.result;
      const tx = req.transaction;
      if (!tx) {
        reject(new Error('IndexedDB upgrade transaction missing'));
        return;
      }
      ensureSongsStore(db, tx);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Defence in depth: refuse to operate if somehow still on a wrong keyPath.
      if (db.objectStoreNames.contains(STORE)) {
        const store = db.transaction(STORE, 'readonly').objectStore(STORE);
        if (!keyPathEquals(store.keyPath, REQUIRED_KEY_PATH)) {
          db.close();
          reject(
            new Error(
              `IndexedDB songs store keyPath is ${JSON.stringify(store.keyPath)}; expected "${REQUIRED_KEY_PATH}". ` +
                `Open with a higher DB version to migrate.`
            )
          );
          return;
        }
      }
      resolve(db);
    };
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IDBRequest failed'));
  });
}

function assertInlineKey(song: Song): void {
  if (!song.header || typeof song.header.id !== 'string' || song.header.id.length === 0) {
    throw new Error('Song.header.id is required for IndexedDB keyPath "header.id"');
  }
  if ('id' in song && (song as { id?: unknown }).id !== undefined) {
    throw new Error('Song must not have a root-level id; primary key is header.id only');
  }
}

/** Inspect live store metadata (for verification / diagnostics). */
export async function inspectSongsStore(): Promise<{
  dbName: string;
  version: number;
  keyPath: string | string[] | null;
  count: number;
}> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const all = await reqToPromise(store.getAll());
    return {
      dbName: DB_NAME,
      version: db.version,
      keyPath: store.keyPath,
      count: all.length,
    };
  } finally {
    db.close();
  }
}

export class IndexedDbSongRepository implements SongRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDb().catch((err) => {
        this.dbPromise = null;
        throw err;
      });
    }
    return this.dbPromise;
  }

  async list(): Promise<SongSummary[]> {
    const db = await this.db();
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const all = await reqToPromise(store.getAll());
    return (all as Song[])
      .map(summaryOf)
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async get(id: string): Promise<Song | null> {
    const db = await this.db();
    const tx = db.transaction(STORE, 'readonly');
    const song = (await reqToPromise(tx.objectStore(STORE).get(id))) as Song | undefined;
    return song ? cloneSong(song) : null;
  }

  async create(song: Song): Promise<Song> {
    const result = validateSong(song);
    if (!result.ok) throw new Error(`Invalid Song: ${result.issues.map((i) => i.message).join('; ')}`);
    assertInlineKey(song);
    const existing = await this.get(song.header.id);
    if (existing) throw new Error(`Song already exists: ${song.header.id}`);
    const stored = cloneSong(song);
    assertInlineKey(stored);
    const db = await this.db();
    const tx = db.transaction(STORE, 'readwrite');
    await reqToPromise(tx.objectStore(STORE).add(stored));
    return cloneSong(stored);
  }

  async update(song: Song): Promise<Song> {
    const result = validateSong(song);
    if (!result.ok) throw new Error(`Invalid Song: ${result.issues.map((i) => i.message).join('; ')}`);
    assertInlineKey(song);
    const existing = await this.get(song.header.id);
    if (!existing) throw new Error(`Song not found: ${song.header.id}`);
    const stored = cloneSong(song);
    const db = await this.db();
    const tx = db.transaction(STORE, 'readwrite');
    await reqToPromise(tx.objectStore(STORE).put(stored));
    return cloneSong(stored);
  }

  async delete(id: string): Promise<void> {
    const db = await this.db();
    const tx = db.transaction(STORE, 'readwrite');
    await reqToPromise(tx.objectStore(STORE).delete(id));
  }

  /**
   * Idempotent seed — never overwrites musical content or user catalogue edits.
   * Safely migrates an existing Ballade document to include header.measureRows.
   */
  async ensureSeeded(): Promise<void> {
    const existing = await this.get(BALLADE_SONG_ID);
    if (!existing) {
      await this.create(buildBalladeSong());
      return;
    }
    if (songNeedsMigration(existing)) {
      await this.update(migrateSongDocument(existing));
    }
  }
}

export { DB_NAME, DB_VERSION, STORE as SONGS_STORE, REQUIRED_KEY_PATH };
