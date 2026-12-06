/**
 * Toolbar: “Fingering display” — Numbers | New colors | Classic colors.
 * Presentation only — never writes Song fingering.
 */

import {
  getFingeringDisplayMode,
  setFingeringDisplayMode,
  type FingeringDisplayMode,
} from '../specialStaff/fingeringDisplayMode';
import {
  applyColoredNoteheadsClass,
  COLORED_NOTEHEADS_CLASS,
  storeColoredNoteheadsMode,
} from './coloredNoteheadsToggle';

export const FINGERING_DISPLAY_STORAGE_KEY = 'midgard.fingeringDisplay';

const VISIBLE_MODES: ReadonlyArray<{ value: FingeringDisplayMode; label: string }> = [
  { value: 'numbers', label: 'Numbers' },
  { value: 'new-colors', label: 'New colors' },
  { value: 'classic-colors', label: 'Classic colors' },
];

const MODE_TITLES: Readonly<Record<FingeringDisplayMode, string>> = {
  numbers: 'Fingering display: Numbers (digits; uncolored heads)',
  'new-colors': 'Fingering display: New colors (fills; digits hidden)',
  'classic-colors':
    'Fingering display: Classic colors (old printed palette; digits hidden)',
};

function isFingeringDisplayMode(raw: string | null): raw is FingeringDisplayMode {
  return raw === 'numbers' || raw === 'new-colors' || raw === 'classic-colors';
}

export function readStoredFingeringDisplayMode(): FingeringDisplayMode {
  try {
    const raw = localStorage.getItem(FINGERING_DISPLAY_STORAGE_KEY);
    if (isFingeringDisplayMode(raw)) return raw;
    // Migrate legacy colored-noteheads preference.
    const legacy = localStorage.getItem('midgard.coloredNoteheads');
    if (legacy === 'off') return 'numbers';
    if (legacy === 'on') return 'new-colors';
  } catch {
    /* private mode */
  }
  return 'new-colors';
}

export function storeFingeringDisplayMode(mode: FingeringDisplayMode): void {
  try {
    if (isFingeringDisplayMode(mode)) {
      localStorage.setItem(FINGERING_DISPLAY_STORAGE_KEY, mode);
    }
    storeColoredNoteheadsMode(mode === 'numbers' ? 'off' : 'on');
  } catch {
    /* ignore */
  }
}

export interface FingeringDisplayControl {
  root: HTMLElement;
  getMode(): FingeringDisplayMode;
  setMode(mode: FingeringDisplayMode): void;
}

export function mountFingeringDisplayControl(options: {
  libraryRow: HTMLElement;
  appRoot: HTMLElement;
  initialMode?: FingeringDisplayMode;
  onChange?: (mode: FingeringDisplayMode) => void;
}): FingeringDisplayControl {
  const { libraryRow, appRoot, onChange } = options;
  const mode0 = options.initialMode ?? readStoredFingeringDisplayMode();

  let root = libraryRow.querySelector<HTMLElement>('.fingering-display-control');
  if (!root) {
    root = document.createElement('label');
    root.className = 'fingering-display-control';
    root.innerHTML = `
      <span class="fingering-display-label">Fingering display</span>
      <select class="fingering-display-select" aria-label="Fingering display"></select>
    `;
    const dataInspector = libraryRow.querySelector('.data-inspector-toggle');
    const maximized = libraryRow.querySelector('.maximized-staff-toggle');
    // Prefer replacing the legacy Colored noteheads button slot.
    const legacy = libraryRow.querySelector('.colored-noteheads-toggle');
    if (legacy) {
      legacy.replaceWith(root);
    } else if (dataInspector) {
      libraryRow.insertBefore(root, dataInspector);
    } else if (maximized?.nextSibling) {
      libraryRow.insertBefore(root, maximized.nextSibling);
    } else {
      libraryRow.appendChild(root);
    }
  }

  const select = root.querySelector<HTMLSelectElement>('.fingering-display-select')!;
  select.innerHTML = '';
  for (const m of VISIBLE_MODES) {
    const opt = document.createElement('option');
    opt.value = m.value;
    opt.textContent = m.label;
    select.appendChild(opt);
  }

  function sync(mode: FingeringDisplayMode): void {
    const next: FingeringDisplayMode = isFingeringDisplayMode(mode) ? mode : 'new-colors';
    setFingeringDisplayMode(next);
    applyColoredNoteheadsClass(appRoot, next === 'numbers' ? 'off' : 'on');
    storeFingeringDisplayMode(next);
    select.value = next;
    root!.title = MODE_TITLES[next];
  }

  sync(mode0);

  select.addEventListener('change', () => {
    const next = isFingeringDisplayMode(select.value) ? select.value : 'new-colors';
    sync(next);
    onChange?.(next);
  });

  return {
    root,
    getMode: () => getFingeringDisplayMode(),
    setMode: (mode) => {
      sync(mode);
      onChange?.(getFingeringDisplayMode());
    },
  };
}

export { COLORED_NOTEHEADS_CLASS };
