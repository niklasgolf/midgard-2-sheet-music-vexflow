import { isStaveNote, type EasyScoreComposition, type EasyScoreCompositionSpec } from '../midgard/engine';
import { barFromNoteId } from '../midgard/engraving/noteIds';
import { TIE_INK } from '../midgard/specialStaff/crossMeasureTies';

export const VALINOR_TIE_APPEARANCE = { color: TIE_INK, rise: 1.4, thickness: 0.65 };

export function valinorTieArrivals(spans: NonNullable<EasyScoreCompositionSpec['continuous']>['spans'] = []) {
  const arrivals = new Map<string, Set<number>>();
  for (const span of spans) {
    if (span.kind !== 'tie') continue;
    const from = barFromNoteId(span.from);
    const to = barFromNoteId(span.to);
    if (from === undefined || to === undefined || from >= to) continue;
    const indexes = arrivals.get(span.to) ?? new Set<number>();
    indexes.add(span.toHead ?? 0);
    arrivals.set(span.to, indexes);
  }
  return arrivals;
}

export function prepareValinorTieArrivals(score: EasyScoreComposition, arrivals: ReturnType<typeof valinorTieArrivals>): void {
  const style = { fillStyle: TIE_INK, strokeStyle: TIE_INK };
  for (const note of score.notes.flat(3)) {
    if (!isStaveNote(note) || note.isRest()) continue;
    const indexes = arrivals.get(note.getAttribute('id'));
    if (!indexes) continue;
    note.setStemStyle({ ...note.getStemStyle(), ...style });
    for (const i of indexes) note.setKeyStyle(i, style);
    note.ledgerLineStyleAtY = (y) => {
      const stave = note.checkStave();
      return [...indexes].some((i) => note.ledgerLinesForHead?.(i).some((line) => stave.getYForNote(line) === y))
        ? style : undefined;
    };
  }
}
