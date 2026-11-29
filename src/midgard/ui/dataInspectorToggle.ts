/**
 * Data Inspector column visibility toggle (UI preference — not Song data).
 */

/**
 * F6 key — older `midgard.dataInspector` defaults must not force the inspector open.
 */
export const DATA_INSPECTOR_STORAGE_KEY = 'midgard.dataInspector.f6';

/** CSS class on #app when the inspector column is visible. */
export const DATA_INSPECTOR_CLASS = 'data-inspector-on';

export type DataInspectorMode = 'on' | 'off';

export function readStoredDataInspectorMode(): DataInspectorMode {
  try {
    const raw = localStorage.getItem(DATA_INSPECTOR_STORAGE_KEY);
    if (raw === 'on') return 'on';
    if (raw === 'off') return 'off';
  } catch {
    /* private mode / blocked storage */
  }
  return 'off'; // F6 default: notation-first workspace
}

export function storeDataInspectorMode(mode: DataInspectorMode): void {
  try {
    localStorage.setItem(DATA_INSPECTOR_STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function applyDataInspectorMode(root: HTMLElement, mode: DataInspectorMode): void {
  root.classList.toggle(DATA_INSPECTOR_CLASS, mode === 'on');
}

export function currentDataInspectorMode(root: HTMLElement): DataInspectorMode {
  return root.classList.contains(DATA_INSPECTOR_CLASS) ? 'on' : 'off';
}

export interface DataInspectorToggle {
  button: HTMLButtonElement;
  getMode(): DataInspectorMode;
  setMode(mode: DataInspectorMode): void;
}

/**
 * Mount "Data inspector" next to Measure frames on the Song Library row.
 */
export function mountDataInspectorToggle(options: {
  libraryRow: HTMLElement;
  appRoot: HTMLElement;
  initialMode?: DataInspectorMode;
  onChange?: (mode: DataInspectorMode) => void;
}): DataInspectorToggle {
  const { libraryRow, appRoot, onChange } = options;
  const mode0 = options.initialMode ?? readStoredDataInspectorMode();

  let button = libraryRow.querySelector<HTMLButtonElement>('.data-inspector-toggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'data-inspector-toggle';
    button.textContent = 'Data inspector';
    // Place immediately before Measure frames when present; otherwise append.
    const frames = libraryRow.querySelector('.measure-frames-toggle');
    if (frames) libraryRow.insertBefore(button, frames);
    else libraryRow.appendChild(button);
  }

  function sync(mode: DataInspectorMode): void {
    applyDataInspectorMode(appRoot, mode);
    storeDataInspectorMode(mode);
    const pressed = mode === 'on';
    button!.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button!.classList.toggle('is-pressed', pressed);
    button!.title = pressed ? 'Data inspector: on' : 'Data inspector: off';
  }

  sync(mode0);

  button.addEventListener('click', () => {
    const next: DataInspectorMode =
      currentDataInspectorMode(appRoot) === 'on' ? 'off' : 'on';
    sync(next);
    onChange?.(next);
  });

  return {
    button,
    getMode: () => currentDataInspectorMode(appRoot),
    setMode: (mode) => {
      sync(mode);
      onChange?.(mode);
    },
  };
}
