import { isStaveNote, type Note } from '../engine';
import { prefix } from '../engine/util';
import { barFromNoteId } from '../engraving/noteIds';
import type { Song } from '../song/types';
import { resolveMidgardVisibleHead } from './consolidateSameKeyHolds';
import { computeMidgardLedgerSegments } from './ledgerLines';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TIE_INK = '#B4835E'; // Light caramel
const TIE_BOW = 14;
const TIE_THICKNESS = 4;

type TieEnd = { noteId: string; index: number };

export interface MidgardTieHalf extends TieEnd {
  incoming: boolean;
  side: number;
}

export function indexMidgardTieHalves(composition: Song['music']['composition']): Map<number, MidgardTieHalf[]> {
  const byMeasure = new Map<number, MidgardTieHalf[]>();
  const seen = new Set<string>();

  function split(from: TieEnd, to: TieEnd, side = -1): void {
    const fromMeasure = barFromNoteId(from.noteId);
    const toMeasure = barFromNoteId(to.noteId);
    if (fromMeasure === undefined || toMeasure === undefined || fromMeasure >= toMeasure) return;

    const key = JSON.stringify([from, to]);
    if (seen.has(key)) return;
    seen.add(key);
    for (const [measure, end, incoming] of [[fromMeasure, from, false], [toMeasure, to, true]] as const) {
      const halves = byMeasure.get(measure) ?? [];
      halves.push({ ...end, incoming, side });
      byMeasure.set(measure, halves);
    }
  }

  for (const span of composition.continuous?.spans ?? []) {
    if (span.kind === 'tie') {
      split({ noteId: span.from, index: span.fromHead ?? 0 },
        { noteId: span.to, index: span.toHead ?? 0 }, span.side === 'below' ? 1 : -1);
    }
  }
  for (const span of composition.spans ?? []) {
    if (span.kind !== 'tie' || !span.from || !span.to) continue;
    const from = span.firstIndexes ?? [0];
    const to = span.lastIndexes ?? [0];
    for (let i = 0; i < Math.min(from.length, to.length); i++) {
      split({ noteId: span.from, index: from[i]! }, { noteId: span.to, index: to[i]! });
    }
  }
  return byMeasure;
}

function colorIncomingHead(group: Element): void {
  for (const glyph of group.querySelectorAll(':scope > text')) {
    if (!/[\uE0A0-\uE0FF]/u.test(glyph.textContent ?? '')) continue;
    glyph.setAttribute('fill', TIE_INK);
    // Keep the existing rim geometry and recolor both rim layers.
    if (glyph.hasAttribute('stroke') && glyph.getAttribute('stroke') !== 'none') {
      glyph.setAttribute('stroke', TIE_INK);
    }
  }
}

function colorIncomingStem(svg: SVGSVGElement, stemId: string): void {
  const stem = svg.getElementById(prefix(stemId));
  if (!stem) return;

  // A beamed stem is a separate group inside the beam, so the strips keep their ink.
  stem.removeAttribute('opacity');
  stem.setAttribute('stroke', TIE_INK);
  for (const path of stem.querySelectorAll('path')) {
    path.setAttribute('stroke', TIE_INK);
    if (path.hasAttribute('fill') && path.getAttribute('fill') !== 'none') {
      path.setAttribute('fill', TIE_INK);
    }
  }
}

export function drawMidgardTieHalves(
  svg: SVGSVGElement,
  notes: ReadonlyMap<string, Note>,
  halves: readonly MidgardTieHalf[],
  width: number
): void {
  for (const half of halves) {
    const original = notes.get(half.noteId);
    if (!isStaveNote(original)) continue;
    const { note, index } = resolveMidgardVisibleHead(original, half.index);
    if (!isStaveNote(note) || note.isRest()) continue;
    const head = note.noteHeads[index];
    const bounds = note.getHeadInk()[index];
    if (!head || !bounds) continue;
    const group = svg.getElementById(prefix(head.getAttribute('id')));
    if (!group) continue;

    if (half.incoming) {
      colorIncomingHead(group);
      const ledgerPaths = group.parentElement?.querySelectorAll(':scope > g.vf-midgard-ledgers > path');
      computeMidgardLedgerSegments(note).forEach(({ headIndexes }, lineIndex) => {
        if (headIndexes.includes(index)) ledgerPaths?.[lineIndex]?.setAttribute('stroke', TIE_INK);
      });
      const stem = note.getStem();
      if (stem) colorIncomingStem(svg, stem.getAttribute('id'));
    }

    // Time increases to the right in local SVG coordinates, then down on the page.
    const headX = half.incoming ? bounds.getX() - 1 : bounds.getX() + bounds.getW() + 1;
    const edgeX = half.incoming ? 1 : width - 1;
    if ((half.incoming ? headX - edgeX : edgeX - headX) < 2) continue;
    const headY = bounds.getY() + bounds.getH() / 2 + half.side * 2;
    const edgeY = headY + half.side * TIE_BOW;
    const innerEdgeY = edgeY - half.side * TIE_THICKNESS;
    const length = edgeX - headX;
    const nearHeadX = headX + 0.18 * length;
    const nearEdgeX = edgeX - 0.48 * length;
    const nearHeadY = headY + half.side * TIE_BOW * 0.68;
    const path = svg.ownerDocument.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'midgard-cross-measure-tie');
    path.setAttribute('data-tie-half', half.incoming ? 'incoming' : 'outgoing');
    path.setAttribute('fill', TIE_INK);
    path.setAttribute('d',
      `M ${headX} ${headY} C ${nearHeadX} ${nearHeadY} ${nearEdgeX} ${edgeY} ${edgeX} ${edgeY}` +
      ` L ${edgeX} ${innerEdgeY}` +
      ` C ${nearEdgeX} ${innerEdgeY} ${nearHeadX} ${nearHeadY - half.side * TIE_THICKNESS} ${headX} ${headY} Z`);
    // Tie ancestry stays with its hand so the existing overlapping-hand order holds.
    group.parentElement?.insertBefore(path, group);
  }
}
