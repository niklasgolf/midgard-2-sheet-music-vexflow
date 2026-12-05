/**
 * “Colored noteheads” toolbar toggle — midGard presentation preference only.
 * Re-engraving is triggered by the caller; Song data is never modified here.
 */

import {
  getColoredNoteheadsMode,
  setColoredNoteheadsMode,
  type ColoredNoteheadsMode,
} from '../specialStaff/coloredNoteheadsMode';

export const COLORED_NOTEHEADS_STORAGE_KEY = 'midgard.coloredNoteheads';

/** CSS class on #app when colored noteheads are active. */
export const COLORED_NOTEHEADS_CLASS = 'colored-noteheads-on';

export type { ColoredNoteheadsMode };

export function readStoredColoredNoteheadsMode(): ColoredNoteheadsMode {
  try {
    const raw = localStorage.getItem(COLORED_NOTEHEADS_STORAGE_KEY);
    if (raw === 'off') return 'off';
    if (raw === 'on') return 'on';
  } catch {
    /* private mode / blocked storage */
  }
  return 'on'; // default: current fingering-color design
}

export function storeColoredNoteheadsMode(mode: ColoredNoteheadsMode): void {
  try {
    localStorage.setItem(COLORED_NOTEHEADS_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function applyColoredNoteheadsClass(root: HTMLElement, mode: ColoredNoteheadsMode): void {
  root.classList.toggle(COLORED_NOTEHEADS_CLASS, mode === 'on');
}

export interface ColoredNoteheadsToggle {
  button: HTMLButtonElement;
  getMode(): ColoredNoteheadsMode;
  setMode(mode: ColoredNoteheadsMode): void;
}

/**
 * Mount “Colored noteheads” after Maximized staff (before Data inspector).
 */
export function mountColoredNoteheadsToggle(options: {
  libraryRow: HTMLElement;
  appRoot: HTMLElement;
  initialMode?: ColoredNoteheadsMode;
  onChange?: (mode: ColoredNoteheadsMode) => void;
}): ColoredNoteheadsToggle {
  const { libraryRow, appRoot, onChange } = options;
  const mode0 = options.initialMode ?? readStoredColoredNoteheadsMode();

  let button = libraryRow.querySelector<HTMLButtonElement>('.colored-noteheads-toggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'colored-noteheads-toggle';
    button.textContent = 'Colored noteheads';
    const dataInspector = libraryRow.querySelector('.data-inspector-toggle');
    const maximized = libraryRow.querySelector('.maximized-staff-toggle');
    if (dataInspector) libraryRow.insertBefore(button, dataInspector);
    else if (maximized?.nextSibling) libraryRow.insertBefore(button, maximized.nextSibling);
    else libraryRow.appendChild(button);
  }

  function sync(mode: ColoredNoteheadsMode): void {
    setColoredNoteheadsMode(mode);
    applyColoredNoteheadsClass(appRoot, mode);
    storeColoredNoteheadsMode(mode);
    const pressed = mode === 'on';
    button!.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button!.classList.toggle('is-pressed', pressed);
    button!.title = pressed
      ? 'Colored noteheads: on (fingering fills)'
      : 'Colored noteheads: off (classic midGard)';
  }

  sync(mode0);

  button.addEventListener('click', () => {
    const next: ColoredNoteheadsMode = getColoredNoteheadsMode() === 'on' ? 'off' : 'on';
    sync(next);
    onChange?.(next);
  });

  return {
    button,
    getMode: () => getColoredNoteheadsMode(),
    setMode: (mode) => {
      sync(mode);
      onChange?.(mode);
    },
  };
}
