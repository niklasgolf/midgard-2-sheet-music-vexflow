/**
 * Maximized Staff toggle — switches between pre-engraved minimized (default)
 * and complete six-group Special Staff. Preference only; never re-engraves.
 *
 * Storage key is F6-specific so older midgard.minimizeStaff values cannot
 * override the new minimized-by-default presentation.
 */

export const MAXIMIZED_STAFF_STORAGE_KEY = 'midgard.maximizedStaff.f6';

/** CSS class on #app when the complete six-group staff is shown. */
export const MAXIMIZED_STAFF_CLASS = 'maximized-staff-on';

export type MaximizedStaffMode = 'on' | 'off';

export function readStoredMaximizedStaffMode(): MaximizedStaffMode {
  try {
    const raw = localStorage.getItem(MAXIMIZED_STAFF_STORAGE_KEY);
    if (raw === 'on') return 'on';
    if (raw === 'off') return 'off';
  } catch {
    /* private mode / blocked storage */
  }
  return 'off'; // default: minimized staff
}

export function storeMaximizedStaffMode(mode: MaximizedStaffMode): void {
  try {
    localStorage.setItem(MAXIMIZED_STAFF_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function applyMaximizedStaffMode(root: HTMLElement, mode: MaximizedStaffMode): void {
  root.classList.toggle(MAXIMIZED_STAFF_CLASS, mode === 'on');
}

export function currentMaximizedStaffMode(root: HTMLElement): MaximizedStaffMode {
  return root.classList.contains(MAXIMIZED_STAFF_CLASS) ? 'on' : 'off';
}

export interface MaximizedStaffToggle {
  button: HTMLButtonElement;
  getMode(): MaximizedStaffMode;
  setMode(mode: MaximizedStaffMode): void;
}

/**
 * Mount "Maximized staff" immediately to the left of Data inspector.
 */
export function mountMaximizedStaffToggle(options: {
  libraryRow: HTMLElement;
  appRoot: HTMLElement;
  initialMode?: MaximizedStaffMode;
  onChange?: (mode: MaximizedStaffMode) => void;
}): MaximizedStaffToggle {
  const { libraryRow, appRoot, onChange } = options;
  const mode0 = options.initialMode ?? readStoredMaximizedStaffMode();

  // Remove legacy Minimize staff button if present (F5 → F6 rename).
  libraryRow.querySelector('.minimize-staff-toggle')?.remove();

  let button = libraryRow.querySelector<HTMLButtonElement>('.maximized-staff-toggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'maximized-staff-toggle';
    button.textContent = 'Maximized staff';
    const dataInspector = libraryRow.querySelector('.data-inspector-toggle');
    if (dataInspector) libraryRow.insertBefore(button, dataInspector);
    else {
      const frames = libraryRow.querySelector('.measure-frames-toggle');
      if (frames) libraryRow.insertBefore(button, frames);
      else libraryRow.appendChild(button);
    }
  }

  function sync(mode: MaximizedStaffMode): void {
    applyMaximizedStaffMode(appRoot, mode);
    storeMaximizedStaffMode(mode);
    const pressed = mode === 'on';
    button!.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button!.classList.toggle('is-pressed', pressed);
    button!.title = pressed ? 'Maximized staff: on' : 'Maximized staff: off (minimized)';
  }

  sync(mode0);

  button.addEventListener('click', () => {
    const next: MaximizedStaffMode =
      currentMaximizedStaffMode(appRoot) === 'on' ? 'off' : 'on';
    sync(next);
    onChange?.(next);
  });

  return {
    button,
    getMode: () => currentMaximizedStaffMode(appRoot),
    setMode: (mode) => {
      sync(mode);
      onChange?.(mode);
    },
  };
}
