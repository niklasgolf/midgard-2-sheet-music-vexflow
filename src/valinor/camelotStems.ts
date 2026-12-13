import { isStaveNote, Stem, type EasyScoreComposition, type Stave } from '../midgard/engine';
import type { StemOverride, StemTarget } from './stemOverrides';

type Box = { x: number; y: number; w: number; h: number };

interface InkGroup {
  key: string;
  direction: number;
  heads: Box[];
  stems: Box[];
}

export interface CamelotMeasureCollisions {
  count: number;
  flips: Map<string, StemOverride>;
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function inkGroups(notes: EasyScoreComposition['notes'][number], stave: Stave, targets: ReadonlyMap<string, StemTarget>): InkGroup[] {
  const groups = new Map<string, InkGroup>();
  for (const note of notes.flat(2)) {
    if (!isStaveNote(note) || note.isRest() || note.getStave() !== stave) continue;
    const id = note.getAttribute('id');
    const key = targets.get(id)?.key ?? `note:${id}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, direction: note.getStemDirection(), heads: [], stems: note.getBeam()?.getStripBounds() ?? [] };
      groups.set(key, group);
    }
    group.heads.push(...note.getHeadInk());
    const stem = note.getStemSegment();
    if (stem) {
      group.stems.push({
        x: Math.min(stem.x, stem.tipX) - Stem.WIDTH / 2,
        y: Math.min(stem.baseY, stem.tipY),
        w: Math.abs(stem.tipX - stem.x) + Stem.WIDTH,
        h: Math.abs(stem.tipY - stem.baseY),
      });
    }
  }
  return [...groups.values()];
}

/** Propose outward flips for colliding groups using the finished staff geometry. */
export function measureCamelotCollisions(
  score: EasyScoreComposition, targets: ReadonlyMap<string, StemTarget>
): Map<number, CamelotMeasureCollisions> {
  const result = new Map<number, CamelotMeasureCollisions>();
  score.staves.forEach(([right, left], index) => {
    if (!right || !left) return;
    const rightGroups = inkGroups(score.notes[index], right, targets);
    const leftGroups = inkGroups(score.notes[index], left, targets);
    const flips = new Map<string, StemOverride>();
    let count = 0;
    for (const lh of leftGroups) {
      for (const rh of rightGroups) {
        const rightInk = [...rh.heads, ...rh.stems];
        const collision = lh.stems.some((a) => rightInk.some((b) => intersects(a, b))) ||
          rh.stems.some((a) => lh.heads.some((b) => intersects(a, b)));
        if (!collision) continue;
        count++;
        if (lh.stems.length && lh.direction === Stem.UP) flips.set(lh.key, { direction: 'down' });
        else if (rh.stems.length && rh.direction === Stem.DOWN) flips.set(rh.key, { direction: 'up' });
      }
    }
    if (count) result.set(index, { count, flips });
  });
  return result;
}
