/**
 * midGard Special Staff — one dual-version row host per Song.header.measureRows entry.
 * Phase F6: all musical rows; minimized default via Maximized staff toggle.
 */

import type { Song } from '../song/types';
import {
  engraveMidgardSpecialStaffAllRows,
  specialStaffAllRows,
  type AllRowsDualEngraveResult,
  type DualMidgardEngraveResult,
  type MidgardEngraveResult,
} from './engraveSong';

export interface SpecialStaffRowView {
  rowIndex: number;
  measureNumbers: number[];
  el: HTMLElement;
  fullVersionEl: HTMLElement;
  minimizedVersionEl: HTMLElement;
  dual: DualMidgardEngraveResult;
}

export interface SpecialStaffPanel {
  /** Outer wrapper (legacy single-panel callers); contains all row els when used standalone. */
  el: HTMLElement;
  rows: SpecialStaffRowView[];
  dualAll: AllRowsDualEngraveResult;
  /** First-row dual result (compat). */
  engraved: MidgardEngraveResult | null;
  dual: DualMidgardEngraveResult | null;
  dispose(): void;
}

function buildRowShell(
  rowIndex: number,
  measureNumbers: number[]
): Omit<SpecialStaffRowView, 'dual'> {
  const el = document.createElement('div');
  el.className = 'special-staff-row';
  el.dataset.rowIndex = String(rowIndex);
  el.setAttribute(
    'aria-label',
    `midGard Special Staff row ${rowIndex + 1}: measures ${measureNumbers.join(', ')}`
  );

  const measuresEl = document.createElement('div');
  measuresEl.className = 'special-staff-measures';
  measuresEl.setAttribute('role', 'group');

  const fullVersionEl = document.createElement('div');
  fullVersionEl.className = 'special-staff-version';
  fullVersionEl.dataset.staffVersion = 'full';
  fullVersionEl.setAttribute('aria-label', 'Complete midGard staff');

  const minimizedVersionEl = document.createElement('div');
  minimizedVersionEl.className = 'special-staff-version';
  minimizedVersionEl.dataset.staffVersion = 'minimized';
  minimizedVersionEl.setAttribute('aria-label', 'Minimized midGard staff');

  measuresEl.append(fullVersionEl, minimizedVersionEl);
  el.appendChild(measuresEl);

  return { rowIndex, measureNumbers, el, fullVersionEl, minimizedVersionEl };
}

/**
 * Create dual-version Special Staff hosts for every active musical row and engrave them.
 */
export function createSpecialStaffPanel(
  song: Song,
  availableMeasureNumbers?: Iterable<number>
): SpecialStaffPanel {
  const plan = specialStaffAllRows(song, availableMeasureNumbers);
  const shells = plan.map((nums, i) => buildRowShell(i, nums));

  const dualAll = engraveMidgardSpecialStaffAllRows(
    song,
    shells.map((s) => ({
      fullParent: s.fullVersionEl,
      minimizedParent: s.minimizedVersionEl,
    }))
  );

  const rows: SpecialStaffRowView[] = shells.map((s, i) => ({
    ...s,
    dual: dualAll.rows[i]!,
  }));

  // Standalone wrapper (used if a caller still mounts one panel).
  const el = document.createElement('aside');
  el.className = 'special-staff-panel';
  el.setAttribute('aria-label', 'midGard Special Staff');
  for (const row of rows) el.appendChild(row.el);

  return {
    el,
    rows,
    dualAll,
    engraved: dualAll.rows[0]?.full ?? null,
    dual: dualAll.rows[0] ?? null,
    dispose() {
      el.remove();
      for (const row of rows) row.el.remove();
    },
  };
}
