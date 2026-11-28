/**
 * Measure selection state — presentation / interaction only.
 * Reusable by the Data Inspector and a future Musical Data Editor.
 * Does not engrave, mutate Song, or touch IndexedDB.
 */

export type MeasureSelectionListener = (measureNumber: number | null, source: MeasureSelectionSource) => void;

export type MeasureSelectionSource = 'inspector-tab' | 'measure-click' | 'programmatic';

export interface MeasureSelectionController {
  getSelected(): number | null;
  select(measureNumber: number | null, source?: MeasureSelectionSource): void;
  subscribe(listener: MeasureSelectionListener): () => void;
  dispose(): void;
}

export function createMeasureSelection(
  initial: number | null = null
): MeasureSelectionController {
  let selected: number | null = initial;
  const listeners = new Set<MeasureSelectionListener>();

  return {
    getSelected: () => selected,
    select(measureNumber, source = 'programmatic') {
      if (selected === measureNumber) {
        // Still notify so UIs can refresh highlight/tabs after remount.
        for (const listener of listeners) listener(selected, source);
        return;
      }
      selected = measureNumber;
      for (const listener of listeners) listener(selected, source);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      listeners.clear();
    },
  };
}
