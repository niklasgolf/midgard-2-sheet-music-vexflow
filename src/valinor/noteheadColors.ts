import { Tables } from '../midgard/engine/tables';
import { midiFromKey } from '../midgard/specialStaff/pitch';
import { OCTAVE_HEAD_HALO_INK, OMITTED_HEAD_HALO_INK, OMITTED_HEAD_INK, addedHeads, octaveRangeEdits, octaveShiftForNote, omittedHeads } from './playingVersion';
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

function noteheadRimScale(grace: boolean): number {
  // The glyph's transform already stretches the rim along the reading direction.
  return grace ? 0.6 : 1;
}

/** Measure the rim added after publication and leave a little room around an outermost head. */
export function valinorNoteheadInkPadding(element: SVGGraphicsElement, palette: NoteheadPalette): number {
  if (element.localName !== 'text' || !element.closest('.vf-notehead') || !isPitchedHead(element)) return 0;
  const grace = /-g\d+$/.test(element.closest('.vf-stavenote')?.id ?? '');
  const rim = palette === 'off' ? 0 : MIDGARD_NOTEHEAD_OUTLINE_WIDTH * noteheadRimScale(grace) / 2;
  return rim + 3;
}

const WORKSHEET_FINGER_TWO_FILL = '#A779D0';

const ADDED_HEAD_HALO_INK = '#F5FF00';
const ADDED_HEAD_HALO_SCALE = 1.5;

function markerHalo(head: SVGTextElement, outlineWidth: number, ink = OMITTED_HEAD_HALO_INK): SVGTextElement {
  const halo = head.cloneNode(true) as SVGTextElement;
  halo.removeAttribute('id');
  halo.setAttribute('aria-hidden', 'true');
  halo.setAttribute('pointer-events', 'none');
  halo.setAttribute('fill', ink);
  halo.setAttribute('stroke', ink);
  halo.setAttribute('stroke-width', String(outlineWidth + 11));
  halo.setAttribute('stroke-linejoin', 'round');
  return halo;
}

function paintOmittedHead(head: SVGTextElement, outlineWidth: number): void {
  const halo = markerHalo(head, outlineWidth);
  const marker = document.createElementNS(head.namespaceURI, 'g');
  marker.setAttribute('opacity', '0.4');
  head.before(marker);
  marker.append(halo, head);

  head.setAttribute('data-playing-version-edit', 'omit-notehead');
  head.setAttribute('fill', OMITTED_HEAD_INK);
  head.setAttribute('stroke', OMITTED_HEAD_INK);
  head.setAttribute('stroke-width', String(outlineWidth));
}

export function colorValinorNoteheads(
  target: HTMLElement,
  song: Song,
  palette: NoteheadPalette,
  arrivals: ReadonlyMap<string, ReadonlySet<number>>,
  worksheetColors: boolean
): void {
  const omitted = omittedHeads(song);
  const added = addedHeads(song);
  const octaveEdits = octaveRangeEdits(song);
  if (palette === 'off' && !omitted.size && !octaveEdits.length) return;
  const fingers = buildFingeringDisplayLookup(song, 'user');
  for (const note of target.querySelectorAll<SVGGElement>('.vf-stavenote[data-vf-id]')) {
    const id = note.dataset.vfId?.replace(/^vf-/, '') ?? '';
    const grace = /-g\d+$/.test(id);
    const octaveShift = octaveShiftForNote(id, octaveEdits);
    const heads = note.querySelectorAll<SVGTextElement>(
      ':scope > .vf-notehead > text, :scope > .vf-notehead > g > text'
    );
    // A duration dot shares the head's SVG group but has no fingering index.
    for (const [index, head] of Array.from(heads).filter(isPitchedHead).entries()) {
      const rimScale = noteheadRimScale(grace);
      const addition = added.get(id)?.get(index);
      const outlineWidth = MIDGARD_NOTEHEAD_OUTLINE_WIDTH * rimScale / 2;
      if (addition) {
        const ghost = head.cloneNode(true) as SVGTextElement;
        ghost.removeAttribute('id');
        const rise = (midiFromKey(addition.originalPitch) - midiFromKey(addition.pitch)) / 2 * Tables.STAVE_LINE_DISTANCE;
        ghost.setAttribute('y', String(Number(head.getAttribute('y')) - rise));
        head.before(ghost);
        paintOmittedHead(ghost, outlineWidth);

        const halo = markerHalo(head, outlineWidth, ADDED_HEAD_HALO_INK);
        const box = head.getBBox();
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        halo.setAttribute('transform', `translate(${cx} ${cy}) scale(${ADDED_HEAD_HALO_SCALE}) translate(${-cx} ${-cy})`);
        halo.setAttribute('opacity', '0.4');
        halo.setAttribute('data-playing-version-edit', 'add-notehead');
        head.before(halo);
      } else if (omitted.get(id)?.has(index)) {
        paintOmittedHead(head, outlineWidth);

        // Keep the glyph inside its original group so it inherits the same font and transform.
        const headGroup = head.closest('.vf-notehead');
        const firstHeadGroup = note.querySelector(':scope > .vf-notehead');
        if (headGroup?.parentNode === note && firstHeadGroup && headGroup !== firstHeadGroup) {
          firstHeadGroup.before(headGroup);
        }
        continue;
      }
      if (octaveShift) {
        const halo = markerHalo(head, outlineWidth, OCTAVE_HEAD_HALO_INK);
        halo.setAttribute('opacity', '0.4');
        halo.setAttribute('data-playing-version-edit', 'octave-change');
        head.before(halo);
      }
      if (palette === 'off') continue;
      if (arrivals.get(id)?.has(index)) {
        applyInwardNoteheadRim(head, TIE_INK, rimScale);
        for (const glyph of head.parentElement?.querySelectorAll('text[data-midgard-rim-base], text[data-midgard-rim-overlay]') ?? []) {
          glyph.setAttribute('fill', TIE_INK);
          glyph.setAttribute('stroke', TIE_INK);
        }
        continue;
      }
      const finger = addition?.finger ?? fingers.get(id)?.get(index);
      const printFill = palette === 'classic-colors' && finger ? CLASSIC_PRINT_OVERRIDES[finger] : undefined;
      let fill = printFill ?? fingerFillForPalette(finger, palette);
      if (worksheetColors) {
        if (finger === '2') fill = WORKSHEET_FINGER_TWO_FILL;
        else if (fill === fingerFillForPalette(undefined, 'classic-colors')) fill = '#FFFFFF';
      }
      applyInwardNoteheadRim(head, fill, rimScale);
    }
  }
}
