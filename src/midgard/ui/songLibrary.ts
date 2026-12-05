/**
 * Simple Song Library selector — repository Songs plus optional in-memory entries.
 */

import type { SongRepository } from '../song/repository';
import type { Song, SongSummary } from '../song/types';

export interface SongLibraryOptions {
  container: HTMLElement;
  repository: SongRepository;
  onSelect: (song: Song) => void | Promise<void>;
  /** Initially selected song id. */
  selectedId?: string;
  /** In-memory Songs shown in the menu (not persisted). */
  memorySongs?: readonly Song[];
  /** Override option labels by song id. */
  labels?: Readonly<Record<string, string>>;
}

export interface SongLibraryController {
  refresh(): Promise<void>;
  getSelectedId(): string | null;
  setMemorySongs(songs: readonly Song[]): void;
  /** Outer row that holds the picker and optional trailing controls (e.g. frames toggle). */
  getRow(): HTMLElement;
}

function defaultLabel(s: SongSummary, labels?: Readonly<Record<string, string>>): string {
  if (labels?.[s.id]) return labels[s.id]!;
  return s.opus ? `${s.title} — ${s.composer} (${s.opus})` : `${s.title} — ${s.composer}`;
}

function toSummary(song: Song): SongSummary {
  return {
    id: song.header.id,
    title: song.header.title,
    composer: song.header.composer,
    opus: song.header.opus,
    modifiedAt: song.header.modifiedAt,
  };
}

export function mountSongLibrary(options: SongLibraryOptions): SongLibraryController {
  const { container, repository, onSelect } = options;
  let selectedId: string | null = options.selectedId ?? null;
  let memorySongs: Song[] = [...(options.memorySongs ?? [])];
  const labels = options.labels ?? {};

  container.innerHTML = `
    <div class="song-library" role="group" aria-label="Song library and view options">
      <label class="song-library-picker">
        <span class="song-library-label">Song Library</span>
        <select class="song-library-select" aria-label="Select song"></select>
      </label>
    </div>
  `;
  const row = container.querySelector<HTMLElement>('.song-library')!;
  const select = container.querySelector<HTMLSelectElement>('.song-library-select')!;

  function memoryById(id: string): Song | undefined {
    return memorySongs.find((s) => s.header.id === id);
  }

  async function resolveSong(id: string): Promise<Song | null> {
    return memoryById(id) ?? (await repository.get(id));
  }

  async function refresh(): Promise<void> {
    const persisted: SongSummary[] = await repository.list();
    const memorySummaries = memorySongs.map(toSummary);
    // Memory entries first so the Étude preview stays at the top when present.
    const seen = new Set<string>();
    const list: SongSummary[] = [];
    for (const s of [...memorySummaries, ...persisted]) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      list.push(s);
    }

    select.innerHTML = '';
    for (const s of list) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = defaultLabel(s, labels);
      select.appendChild(opt);
    }

    if (selectedId && list.some((s) => s.id === selectedId)) {
      select.value = selectedId;
    } else if (list[0]) {
      selectedId = list[0].id;
      select.value = selectedId;
    } else {
      selectedId = null;
    }
  }

  select.addEventListener('change', async () => {
    if (!select.value) return;
    selectedId = select.value;
    const song = await resolveSong(selectedId);
    if (song) await onSelect(song);
  });

  return {
    refresh,
    getSelectedId: () => selectedId,
    setMemorySongs(songs: readonly Song[]) {
      memorySongs = [...songs];
    },
    getRow: () => row,
  };
}
