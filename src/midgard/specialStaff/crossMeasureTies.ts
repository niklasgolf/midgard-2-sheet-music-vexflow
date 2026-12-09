import { isStaveNote, type Note } from '../engine';
import { prefix } from '../engine/util';
import { barFromNoteId } from '../engraving/noteIds';
import type { Song } from '../song/types';
import { resolveMidgardVisibleHead } from './consolidateSameKeyHolds';
import { computeMidgardLedgerSegments } from './ledgerLines';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const TIE_INK = '#B4835E'; // Light caramel
const TIE_BOW = 14;
const TIE_THICKNESS = 4;

type TieEnd = { noteId: string; index: number };

type MidgardTiePiece =
  | { kind: 'local'; from: TieEnd; to: TieEnd; side: number }
  | { kind: 'incoming' | 'outgoing'; end: TieEnd; side: number };

export function indexMidgardTies(composition: Song['music']['composition']): Map<number, MidgardTiePiece[]> {
  const byMeasure = new Map<number, MidgardTiePiece[]>();
  const seen = new Set<string>();

  function add(measure: number, piece: MidgardTiePiece): void {
    const pieces = byMeasure.get(measure) ?? [];
    pieces.push(piece);
    byMeasure.set(measure, pieces);
  }

  function indexTie(from: TieEnd, to: TieEnd, side = -1): void {
    const fromMeasure = barFromNoteId(from.noteId);
    const toMeasure = barFromNoteId(to.noteId);
    if (fromMeasure === undefined || toMeasure === undefined || fromMeasure > toMeasure) return;

    const key = JSON.stringify([from, to]);
    if (seen.has(key)) return;
    seen.add(key);
    if (fromMeasure === toMeasure) {
      add(fromMeasure, { kind: 'local', from, to, side });
    } else {
      add(fromMeasure, { kind: 'outgoing', end: from, side });
      add(toMeasure, { kind: 'incoming', end: to, side });
    }
  }

  for (const span of composition.continuous?.spans ?? []) {
    if (span.kind === 'tie') {
      indexTie({ noteId: span.from, index: span.fromHead ?? 0 },
        { noteId: span.to, index: span.toHead ?? 0 }, span.side === 'below' ? 1 : -1);
    }
  }
  for (const span of composition.spans ?? []) {
    if (span.kind !== 'tie' || !span.from || !span.to) continue;
    const from = span.firstIndexes ?? [0];
    const to = span.lastIndexes ?? [0];
    for (let i = 0; i < Math.min(from.length, to.length); i++) {
      indexTie({ noteId: span.from, index: from[i]! }, { noteId: span.to, index: to[i]! });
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

function resolveTieEnd(svg: SVGSVGElement, notes: ReadonlyMap<string, Note>, end: TieEnd) {
  const original = notes.get(end.noteId);
  if (!isStaveNote(original)) return;
  const { note, index } = resolveMidgardVisibleHead(original, end.index);
  if (!isStaveNote(note) || note.isRest()) return;
  const head = note.noteHeads[index];
  const bounds = note.getHeadInk()[index];
  if (!head || !bounds) return;
  const group = svg.getElementById(prefix(head.getAttribute('id')));
  if (group) return { group, note, index, bounds };
}

function colorContinuation(svg: SVGSVGElement, end: NonNullable<ReturnType<typeof resolveTieEnd>>): void {
  const { group, note, index } = end;
  colorIncomingHead(group);
  const ledgers = group.parentElement?.querySelectorAll(':scope > g.vf-midgard-ledgers > path');
  computeMidgardLedgerSegments(note).forEach(({ headIndexes }, lineIndex) => {
    if (headIndexes.includes(index)) ledgers?.[lineIndex]?.setAttribute('stroke', TIE_INK);
  });
  const stem = note.getStem();
  if (stem) colorIncomingStem(svg, stem.getAttribute('id'));
}

function drawLocalTie(svg: SVGSVGElement, notes: ReadonlyMap<string, Note>,
  piece: Extract<MidgardTiePiece, { kind: 'local' }>): void {
  const from = resolveTieEnd(svg, notes, piece.from);
  const to = resolveTieEnd(svg, notes, piece.to);
  if (!from || !to || from.group === to.group) return;

  colorContinuation(svg, to);
  const x1 = from.bounds.getX() + from.bounds.getW() + 1;
  const x2 = to.bounds.getX() - 1;
  const length = x2 - x1;
  if (length < 2) return;

  const y1 = from.bounds.getY() + from.bounds.getH() / 2 + piece.side * 2;
  const y2 = to.bounds.getY() + to.bounds.getH() / 2 + piece.side * 2;
  const bow = piece.side * Math.min(TIE_BOW, length * 0.3);
  const thickness = piece.side * Math.min(TIE_THICKNESS, Math.abs(bow) * 0.65);
  const a = x1 + length / 3;
  const b = x2 - length / 3;
  const path = svg.ownerDocument.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'midgard-intra-measure-tie');
  path.setAttribute('fill', TIE_INK);
  path.setAttribute('d',
    `M ${x1} ${y1} C ${a} ${y1 + bow} ${b} ${y2 + bow} ${x2} ${y2}` +
    ` C ${b} ${y2 + bow - thickness} ${a} ${y1 + bow - thickness} ${x1} ${y1} Z`);
  from.group.parentElement?.insertBefore(path, from.group);
}

export function drawMidgardTies(
  svg: SVGSVGElement,
  notes: ReadonlyMap<string, Note>,
  pieces: readonly MidgardTiePiece[],
  width: number
): void {
  for (const piece of pieces) {
    if (piece.kind === 'local') {
      drawLocalTie(svg, notes, piece);
      continue;
    }
    const end = resolveTieEnd(svg, notes, piece.end);
    if (!end) continue;
    const { bounds, group } = end;
    const incoming = piece.kind === 'incoming';
    if (incoming) colorContinuation(svg, end);

    // Time increases to the right in local SVG coordinates, then down on the page.
    const headX = incoming ? bounds.getX() - 1 : bounds.getX() + bounds.getW() + 1;
    const edgeX = incoming ? 1 : width - 1;
    if ((incoming ? headX - edgeX : edgeX - headX) < 2) continue;
    const headY = bounds.getY() + bounds.getH() / 2 + piece.side * 2;
    const edgeY = headY + piece.side * TIE_BOW;
    const innerEdgeY = edgeY - piece.side * TIE_THICKNESS;
    const length = edgeX - headX;
    const nearHeadX = headX + 0.18 * length;
    const nearEdgeX = edgeX - 0.48 * length;
    const nearHeadY = headY + piece.side * TIE_BOW * 0.68;
    const path = svg.ownerDocument.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'midgard-cross-measure-tie');
    path.setAttribute('data-tie-half', incoming ? 'incoming' : 'outgoing');
    path.setAttribute('fill', TIE_INK);
    path.setAttribute('d',
      `M ${headX} ${headY} C ${nearHeadX} ${nearHeadY} ${nearEdgeX} ${edgeY} ${edgeX} ${edgeY}` +
      ` L ${edgeX} ${innerEdgeY}` +
      ` C ${nearEdgeX} ${innerEdgeY} ${nearHeadX} ${nearHeadY - piece.side * TIE_THICKNESS} ${headX} ${headY} Z`);
    // Tie ancestry stays with its hand so the existing overlapping-hand order holds.
    group.parentElement?.insertBefore(path, group);
  }
}
