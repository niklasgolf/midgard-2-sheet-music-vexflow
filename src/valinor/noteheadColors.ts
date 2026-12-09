import { buildFingeringDisplayLookup } from '../midgard/song/fingering';
import type { Song } from '../midgard/song/types';
import { fingerFillForPalette } from '../midgard/specialStaff/handColors';
import { applyInwardNoteheadRim } from '../midgard/specialStaff/notePresentation';

// Exact notehead colors sampled from the original printed score PDF.
const CLASSIC_PRINT_OVERRIDES: Readonly<Record<string, string>> = {
  '3': '#55FFFF',
  '5': '#FF0000',
};

export type NoteheadPalette = 'classic-colors' | 'new-colors' | 'off';

export function colorValinorNoteheads(target: HTMLElement, song: Song, palette: NoteheadPalette): void {
  if (palette === 'off') return;
  const fingers = buildFingeringDisplayLookup(song, 'user');
  for (const note of target.querySelectorAll<SVGGElement>('.vf-stavenote[data-vf-id]')) {
    const id = note.dataset.vfId?.replace(/^vf-/, '') ?? '';
    const grace = /-g\d+$/.test(id);
    const heads = note.querySelectorAll<SVGTextElement>(
      ':scope > .vf-notehead > text, :scope > .vf-notehead > g > text'
    );
    for (const [index, head] of Array.from(heads).entries()) {
      // Only pitched SMuFL heads. Leave dots, rests, ledger lines and stem ink alone.
      const codepoint = head.textContent?.trim().codePointAt(0);
      if (codepoint === undefined || codepoint < 0xe0a0 || codepoint > 0xe0af) continue;
      const finger = fingers.get(id)?.get(index);
      const printFill = palette === 'classic-colors' && finger ? CLASSIC_PRINT_OVERRIDES[finger] : undefined;
      applyInwardNoteheadRim(head, printFill ?? fingerFillForPalette(finger, palette), grace ? 0.6 : 1);
    }
  }
}
