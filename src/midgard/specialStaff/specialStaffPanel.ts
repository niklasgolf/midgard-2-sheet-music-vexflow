/**
 * midGard Special Staff — independent left-column UI.
 * Phase F3: Measure 0 + Measure 1 engraved on the chromatic staff.
 */

import type { Song } from '../song/types';
import { engraveMidgardSpecialStaff, type MidgardEngraveResult } from './engraveSong';

export interface SpecialStaffPanel {
  el: HTMLElement;
  measuresEl: HTMLElement;
  engraved: MidgardEngraveResult | null;
  dispose(): void;
}

/**
 * Mount the Special Staff panel with title + engraved M0|M1 from the selected Song.
 */
export function createSpecialStaffPanel(song: Song): SpecialStaffPanel {
  const el = document.createElement('aside');
  el.className = 'special-staff-panel';
  el.setAttribute('aria-label', 'midGard Special Staff');

  const title = document.createElement('h2');
  title.className = 'special-staff-title';
  title.textContent = 'midGard Special Staff';
  el.appendChild(title);

  const measuresEl = document.createElement('div');
  measuresEl.className = 'special-staff-measures';
  measuresEl.setAttribute('role', 'group');
  measuresEl.setAttribute('aria-label', 'midGard Special Staff measures 0 and 1');
  el.appendChild(measuresEl);

  const engraved = engraveMidgardSpecialStaff(song, measuresEl);

  return {
    el,
    measuresEl,
    engraved,
    dispose() {
      el.remove();
    },
  };
}
