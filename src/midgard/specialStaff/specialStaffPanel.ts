/**
 * midGard Special Staff — independent left-column UI.
 * Phase F4: first musical row (header.measureRows[0]) without temporary title.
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
 * Mount the Special Staff panel with the first Song measure row engraved.
 */
export function createSpecialStaffPanel(song: Song): SpecialStaffPanel {
  const el = document.createElement('aside');
  el.className = 'special-staff-panel';
  el.setAttribute('aria-label', 'midGard Special Staff');

  const measuresEl = document.createElement('div');
  measuresEl.className = 'special-staff-measures';
  measuresEl.setAttribute('role', 'group');
  const row = song.header.measureRows?.[0] ?? [0, 1];
  measuresEl.setAttribute(
    'aria-label',
    `midGard Special Staff measures ${row.join(', ')}`
  );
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
