/**
 * midGard Special Staff — independent left-column UI.
 * Phase F5: dual full + minimized staff versions; CSS toggle switches instantly.
 */

import type { Song } from '../song/types';
import {
  engraveMidgardSpecialStaffDual,
  type DualMidgardEngraveResult,
  type MidgardEngraveResult,
} from './engraveSong';

export interface SpecialStaffPanel {
  el: HTMLElement;
  measuresEl: HTMLElement;
  fullVersionEl: HTMLElement;
  minimizedVersionEl: HTMLElement;
  engraved: MidgardEngraveResult | null;
  dual: DualMidgardEngraveResult | null;
  dispose(): void;
}

/**
 * Mount the Special Staff panel with both staff-range versions pre-engraved.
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

  const dual = engraveMidgardSpecialStaffDual(song, fullVersionEl, minimizedVersionEl);

  return {
    el,
    measuresEl,
    fullVersionEl,
    minimizedVersionEl,
    engraved: dual.full,
    dual,
    dispose() {
      el.remove();
    },
  };
}
