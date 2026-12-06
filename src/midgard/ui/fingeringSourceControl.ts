/**
 * Toolbar: “Fingering source” — Original score | My choices.
 * Presentation only — never writes Song fingering values.
 */

import {
  getFingeringSourceMode,
  setFingeringSourceMode,
  type FingeringSourceMode,
} from '../specialStaff/fingeringSourceMode';

export const FINGERING_SOURCE_STORAGE_KEY = 'midgard.fingeringSource';

export function readStoredFingeringSourceMode(): FingeringSourceMode {
  try {
    const raw = localStorage.getItem(FINGERING_SOURCE_STORAGE_KEY);
    if (raw === 'original' || raw === 'user') return raw;
  } catch {
    /* private mode */
  }
  return 'user'; // default: My choices (Étude sample)
}

export function storeFingeringSourceMode(mode: FingeringSourceMode): void {
  try {
    localStorage.setItem(FINGERING_SOURCE_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export interface FingeringSourceControl {
  root: HTMLElement;
  getMode(): FingeringSourceMode;
  setMode(mode: FingeringSourceMode): void;
}

export function mountFingeringSourceControl(options: {
  libraryRow: HTMLElement;
  /** Insert after this node when present (typically Fingering display). */
  after?: Element | null;
  initialMode?: FingeringSourceMode;
  onChange?: (mode: FingeringSourceMode) => void;
}): FingeringSourceControl {
  const { libraryRow, onChange } = options;
  const mode0 = options.initialMode ?? readStoredFingeringSourceMode();

  let root = libraryRow.querySelector<HTMLElement>('.fingering-source-control');
  if (!root) {
    root = document.createElement('label');
    root.className = 'fingering-source-control';
    root.innerHTML = `
      <span class="fingering-source-label">Fingering source</span>
      <select class="fingering-source-select" aria-label="Fingering source"></select>
    `;
    const after = options.after ?? libraryRow.querySelector('.fingering-display-control');
    if (after?.nextSibling) libraryRow.insertBefore(root, after.nextSibling);
    else if (after) after.after(root);
    else libraryRow.appendChild(root);
  }

  const select = root.querySelector<HTMLSelectElement>('.fingering-source-select')!;
  select.innerHTML = '';
  for (const [value, label] of [
    ['original', 'Original score'],
    ['user', 'My choices'],
  ] as const) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    select.appendChild(opt);
  }

  function sync(mode: FingeringSourceMode): void {
    setFingeringSourceMode(mode);
    storeFingeringSourceMode(mode);
    select.value = mode;
    root!.title =
      mode === 'original'
        ? 'Fingering source: Original score (originalFinger only)'
        : 'Fingering source: My choices (userFinger, else original)';
  }

  sync(mode0);

  select.addEventListener('change', () => {
    const next: FingeringSourceMode = select.value === 'original' ? 'original' : 'user';
    sync(next);
    onChange?.(next);
  });

  return {
    root,
    getMode: () => getFingeringSourceMode(),
    setMode: (mode) => {
      sync(mode);
      onChange?.(mode);
    },
  };
}
