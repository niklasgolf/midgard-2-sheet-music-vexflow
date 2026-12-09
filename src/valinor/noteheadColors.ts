import { TIE_INK } from '../midgard/specialStaff/crossMeasureTies';
import { buildFingeringDisplayLookup } from '../midgard/song/fingering';
import type { Song } from '../midgard/song/types';
import { fingerFillForPalette, MIDGARD_NOTEHEAD_OUTLINE_WIDTH } from '../midgard/specialStaff/handColors';
import { applyInwardNoteheadRim } from '../midgard/specialStaff/notePresentation';

// Exact notehead colors sampled from the original printed score PDF.
const CLASSIC_PRINT_OVERRIDES: Readonly<Record<string, string>> = {
  '3': '#55FFFF',
  '5': '#FF0000',
};

export type NoteheadPalette = 'classic-colors' | 'new-colors' | 'off';

function isPitchedHead(element: Element): boolean {
  const codepoint = element.textContent?.trim().codePointAt(0);
  return codepoint !== undefined && codepoint >= 0xe0a0 && codepoint <= 0xe0af;
}

function noteheadRimScale(element: Element, grace: boolean): number {
  const widthScale = Number(element.parentElement?.getAttribute('data-notehead-width-scale') ?? 1);
  return widthScale * (grace ? 0.6 : 1);
}

/** Measure the rim added after publication and leave a little room around an outermost head. */
export function valinorNoteheadInkPadding(element: SVGGraphicsElement, palette: NoteheadPalette): number {
  if (element.localName !== 'text' || !element.closest('.vf-notehead') || !isPitchedHead(element)) return 0;
  const grace = /-g\d+$/.test(element.closest('.vf-stavenote')?.id ?? '');
  const rim = palette === 'off' ? 0 : MIDGARD_NOTEHEAD_OUTLINE_WIDTH * noteheadRimScale(element, grace) / 2;
  return rim + 3;
}

export function colorValinorNoteheads(target: HTMLElement, song: Song, palette: NoteheadPalette, arrivals: ReadonlyMap<string, ReadonlySet<number>>): void {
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
      if (!isPitchedHead(head)) continue;
      const rimScale = noteheadRimScale(head, grace);
      if (arrivals.get(id)?.has(index)) {
        applyInwardNoteheadRim(head, TIE_INK, rimScale);
        for (const glyph of head.parentElement?.querySelectorAll('text[data-midgard-rim-base], text[data-midgard-rim-overlay]') ?? []) {
          glyph.setAttribute('fill', TIE_INK);
          glyph.setAttribute('stroke', TIE_INK);
        }
        continue;
      }
      const finger = fingers.get(id)?.get(index);
      const printFill = palette === 'classic-colors' && finger ? CLASSIC_PRINT_OVERRIDES[finger] : undefined;
      applyInwardNoteheadRim(head, printFill ?? fingerFillForPalette(finger, palette), rimScale);
    }
  }
}
