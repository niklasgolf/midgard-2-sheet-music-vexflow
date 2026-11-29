/**
 * Measure frames presentation toggle (application UI preference — not Song data).
 *
 * Analysis mode: grey 5px frames, coloured borders, dashed boundaries.
 * Sheet music mode: no technical chrome; measures abut as one clean sheet.
 */

/** F6 key — ignore legacy midgard.measureFrames so startup stays frame-free. */
export const MEASURE_FRAMES_STORAGE_KEY = 'midgard.measureFrames.f6';

export type MeasureFramesMode = 'analysis' | 'sheet';

/** CSS class on #app when analysis (framed) mode is active. */
export const MEASURE_FRAMES_CLASS = 'measure-frames-on';

export function readStoredMeasureFramesMode(): MeasureFramesMode {
  try {
    const raw = localStorage.getItem(MEASURE_FRAMES_STORAGE_KEY);
    if (raw === 'on' || raw === 'analysis') return 'analysis';
    if (raw === 'off' || raw === 'sheet') return 'sheet';
  } catch {
    /* private mode / blocked storage */
  }
  return 'sheet'; // default: Sheet music mode (frames off)
}

export function storeMeasureFramesMode(mode: MeasureFramesMode): void {
  try {
    localStorage.setItem(MEASURE_FRAMES_STORAGE_KEY, mode === 'analysis' ? 'on' : 'off');
  } catch {
    /* ignore quota / private mode */
  }
}

export function applyMeasureFramesMode(root: HTMLElement, mode: MeasureFramesMode): void {
  root.classList.toggle(MEASURE_FRAMES_CLASS, mode === 'analysis');
}

export function currentMeasureFramesMode(root: HTMLElement): MeasureFramesMode {
  return root.classList.contains(MEASURE_FRAMES_CLASS) ? 'analysis' : 'sheet';
}

export interface MeasureFramesToggle {
  button: HTMLButtonElement;
  getMode(): MeasureFramesMode;
  setMode(mode: MeasureFramesMode): void;
}

/**
 * Mount the "Measure frames" toggle into an existing `.song-library` row.
 * Button is pushed to the far right via CSS (margin-left: auto).
 */
export function mountMeasureFramesToggle(options: {
  libraryRow: HTMLElement;
  appRoot: HTMLElement;
  initialMode?: MeasureFramesMode;
  onChange?: (mode: MeasureFramesMode) => void;
}): MeasureFramesToggle {
  const { libraryRow, appRoot, onChange } = options;
  const mode0 = options.initialMode ?? readStoredMeasureFramesMode();

  let button = libraryRow.querySelector<HTMLButtonElement>('.measure-frames-toggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'measure-frames-toggle';
    button.textContent = 'Measure frames';
    libraryRow.appendChild(button);
  }

  function sync(mode: MeasureFramesMode): void {
    applyMeasureFramesMode(appRoot, mode);
    storeMeasureFramesMode(mode);
    const pressed = mode === 'analysis';
    button!.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button!.classList.toggle('is-pressed', pressed);
    button!.title = pressed
      ? 'Measure frames: on (analysis mode)'
      : 'Measure frames: off (sheet music mode)';
  }

  sync(mode0);

  button.addEventListener('click', () => {
    const next: MeasureFramesMode =
      currentMeasureFramesMode(appRoot) === 'analysis' ? 'sheet' : 'analysis';
    sync(next);
    onChange?.(next);
  });

  return {
    button,
    getMode: () => currentMeasureFramesMode(appRoot),
    setMode: (mode) => {
      sync(mode);
      onChange?.(mode);
    },
  };
}
