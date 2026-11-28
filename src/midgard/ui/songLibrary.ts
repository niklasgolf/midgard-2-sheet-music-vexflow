/**
 * Simple Song Library selector — loads Songs via SongRepository.
 */

import type { SongRepository } from '../song/repository';
import type { Song, SongSummary } from '../song/types';

export interface SongLibraryOptions {
  container: HTMLElement;
  repository: SongRepository;
  onSelect: (song: Song) => void | Promise<void>;
  /** Initially selected song id. */
  selectedId?: string;
}

export interface SongLibraryController {
  refresh(): Promise<void>;
  getSelectedId(): string | null;
  /** Outer row that holds the picker and optional trailing controls (e.g. frames toggle). */
  getRow(): HTMLElement;
}

export function mountSongLibrary(options: SongLibraryOptions): SongLibraryController {
  const { container, repository, onSelect } = options;
  let selectedId: string | null = options.selectedId ?? null;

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

  async function refresh(): Promise<void> {
    const list: SongSummary[] = await repository.list();
    select.innerHTML = '';
    for (const s of list) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.opus ? `${s.title} — ${s.composer} (${s.opus})` : `${s.title} — ${s.composer}`;
      select.appendChild(opt);
    }
    if (selectedId && list.some((s) => s.id === selectedId)) {
      select.value = selectedId;
    } else if (list[0]) {
      selectedId = list[0].id;
      select.value = selectedId;
    }
  }

  select.addEventListener('change', async () => {
    selectedId = select.value;
    const song = await repository.get(selectedId);
    if (song) await onSelect(song);
  });

  return {
    refresh,
    getSelectedId: () => selectedId,
    getRow: () => row,
  };
}
