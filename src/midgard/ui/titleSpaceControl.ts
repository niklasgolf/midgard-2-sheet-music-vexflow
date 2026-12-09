/**
 * Title-space control for vertical midGard A4 page 1 (layout only — not musical).
 */

import type { TitleSpaceBlocks } from '../layout/a4Pages';

export type { TitleSpaceBlocks };

export const TITLE_SPACE_DEFAULT: TitleSpaceBlocks = 2;

export const TITLE_SPACE_OPTIONS: readonly TitleSpaceBlocks[] = [0, 1, 2, 3, 4];

export interface TitleSpaceControl {
  getBlocks(): TitleSpaceBlocks;
  setBlocks(n: TitleSpaceBlocks): void;
  button: HTMLLabelElement;
  dispose(): void;
}

function parseBlocks(raw: string): TitleSpaceBlocks {
  const n = Number(raw);
  if (n === 0 || n === 1 || n === 2 || n === 3 || n === 4) return n;
  return TITLE_SPACE_DEFAULT;
}

/**
 * Mount “Title space” 0–4 into the song-library toolbar row.
 */
export function mountTitleSpaceControl(options: {
  libraryRow: HTMLElement;
  initial?: TitleSpaceBlocks;
  pageLabel?: string;
  onChange: (blocks: TitleSpaceBlocks) => void;
}): TitleSpaceControl {
  const { libraryRow, onChange } = options;
  let blocks: TitleSpaceBlocks = options.initial ?? TITLE_SPACE_DEFAULT;

  libraryRow.querySelector('.title-space-control')?.remove();

  const label = document.createElement('label');
  label.className = 'title-space-control app-chrome';
  label.innerHTML = `
    <span class="title-space-label">Title space</span>
    <select class="title-space-select" aria-label="Title space blocks on first ${options.pageLabel ?? 'midGard'} page">
      ${TITLE_SPACE_OPTIONS.map(
        (n) => `<option value="${n}"${n === blocks ? ' selected' : ''}>${n}</option>`
      ).join('')}
    </select>
  `;

  const select = label.querySelector<HTMLSelectElement>('.title-space-select')!;
  select.addEventListener('change', () => {
    blocks = parseBlocks(select.value);
    onChange(blocks);
  });

  // Place after song picker, before staff toggles.
  const picker = libraryRow.querySelector('.song-library-picker');
  if (picker?.nextSibling) libraryRow.insertBefore(label, picker.nextSibling);
  else {
    const maxBtn = libraryRow.querySelector('.maximized-staff-toggle');
    if (maxBtn) libraryRow.insertBefore(label, maxBtn);
    else libraryRow.appendChild(label);
  }

  return {
    getBlocks: () => blocks,
    setBlocks(n) {
      blocks = n;
      select.value = String(n);
    },
    button: label,
    dispose() {
      label.remove();
    },
  };
}
