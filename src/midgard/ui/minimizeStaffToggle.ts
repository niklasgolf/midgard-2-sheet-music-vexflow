/**
 * Minimize Staff toggle — switches between pre-engraved full / minimized Special Staff.
 * Preference only (localStorage); never re-engraves on click.
 */

export const MINIMIZE_STAFF_STORAGE_KEY = 'midgard.minimizeStaff';

/** CSS class on #app when the minimized staff version is shown. */
export const MINIMIZE_STAFF_CLASS = 'minimize-staff-on';

export type MinimizeStaffMode = 'on' | 'off';

export function readStoredMinimizeStaffMode(): MinimizeStaffMode {
  try {
    const raw = localStorage.getItem(MINIMIZE_STAFF_STORAGE_KEY);
    if (raw === 'on') return 'on';
    if (raw === 'off') return 'off';
  } catch {
    /* private mode / blocked storage */
  }
  return 'off';
}

export function storeMinimizeStaffMode(mode: MinimizeStaffMode): void {
  try {
    localStorage.setItem(MINIMIZE_STAFF_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function applyMinimizeStaffMode(root: HTMLElement, mode: MinimizeStaffMode): void {
  root.classList.toggle(MINIMIZE_STAFF_CLASS, mode === 'on');
}

export function currentMinimizeStaffMode(root: HTMLElement): MinimizeStaffMode {
  return root.classList.contains(MINIMIZE_STAFF_CLASS) ? 'on' : 'off';
}

export interface MinimizeStaffToggle {
  button: HTMLButtonElement;
  getMode(): MinimizeStaffMode;
  setMode(mode: MinimizeStaffMode): void;
}

/**
 * Mount "Minimize staff" immediately to the left of Data inspector.
 */
export function mountMinimizeStaffToggle(options: {
  libraryRow: HTMLElement;
  appRoot: HTMLElement;
  initialMode?: MinimizeStaffMode;
  onChange?: (mode: MinimizeStaffMode) => void;
}): MinimizeStaffToggle {
  const { libraryRow, appRoot, onChange } = options;
  const mode0 = options.initialMode ?? readStoredMinimizeStaffMode();

  let button = libraryRow.querySelector<HTMLButtonElement>('.minimize-staff-toggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'minimize-staff-toggle';
    button.textContent = 'Minimize staff';
    const dataInspector = libraryRow.querySelector('.data-inspector-toggle');
    if (dataInspector) libraryRow.insertBefore(button, dataInspector);
    else {
      const frames = libraryRow.querySelector('.measure-frames-toggle');
      if (frames) libraryRow.insertBefore(button, frames);
      else libraryRow.appendChild(button);
    }
  }

  function sync(mode: MinimizeStaffMode): void {
    applyMinimizeStaffMode(appRoot, mode);
    storeMinimizeStaffMode(mode);
    const pressed = mode === 'on';
    button!.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button!.classList.toggle('is-pressed', pressed);
    button!.title = pressed ? 'Minimize staff: on' : 'Minimize staff: off';
  }

  sync(mode0);

  button.addEventListener('click', () => {
    const next: MinimizeStaffMode =
      currentMinimizeStaffMode(appRoot) === 'on' ? 'off' : 'on';
    sync(next);
    onChange?.(next);
  });

  return {
    button,
    getMode: () => currentMinimizeStaffMode(appRoot),
    setMode: (mode) => {
      sync(mode);
      onChange?.(mode);
    },
  };
}
