import { isStaveNote, Stem } from '../midgard/engine';
import { Tables } from '../midgard/engine/tables';
import type { EasyScoreComposition } from '../midgard/engine/easyscore/composition';

export type StemChoice = 'up' | 'down' | 'auto';

export interface StemOverride {
  direction?: Exclude<StemChoice, 'auto'>;
  separate?: boolean;
}

const STEM_TIP_OFFSET_MM = 1;
const SEPARATED_BEAM_INK = '#318348';

export function updateStemOverride(
  overrides: Map<string, StemOverride>, key: string, patch: StemOverride
): void {
  const next = { ...overrides.get(key), ...patch };
  if (next.direction || next.separate) overrides.set(key, next);
  else overrides.delete(key);
}

function decodeOverrides(value: unknown): Map<string, StemOverride> {
  const result = new Map<string, StemOverride>();
  if (!value || typeof value !== 'object') return result;
  for (const [key, entry] of Object.entries(value)) {
    if (entry === 'up' || entry === 'down') result.set(key, { direction: entry });
    else if (entry && typeof entry === 'object') result.set(key, entry);
  }
  return result;
}

export interface StemTarget {
  key: string;
  beamed: boolean;
}

export function prepareStemTargets(
  score: EasyScoreComposition,
  overrides: ReadonlyMap<string, StemOverride>,
  staffSizeMm: number
): Map<string, StemTarget> {
  const targets = new Map<string, StemTarget>();

  for (const note of score.notes.flat(3)) {
    if (!isStaveNote(note) || note.isRest() || !note.hasStem()) continue;
    const id = note.getAttribute('id');
    if (!id || targets.has(id)) continue;
    const beam = note.getBeam();
    const members = beam?.getNotes() ?? [note];
    const target = { key: beam ? `beam:${members[0].getAttribute('id')}` : `note:${id}`, beamed: !!beam };
    for (const member of members) targets.set(member.getAttribute('id'), target);

    const override = overrides.get(target.key);
    if (beam && override?.separate) {
      beam.renderOptions.stemTipXOffset = STEM_TIP_OFFSET_MM * 4 * Tables.STAVE_LINE_DISTANCE / staffSizeMm;
      const style = { fillStyle: SEPARATED_BEAM_INK, strokeStyle: SEPARATED_BEAM_INK };
      beam.setStyle(style);
      for (const member of members) {
        if (isStaveNote(member)) member.setStemStyle(style);
      }
    }
    const choice = override?.direction;
    if (!choice) continue;
    const direction = choice === 'up' ? Stem.UP : Stem.DOWN;
    if (beam) {
      beam.renderOptions.clearHeadsOutward = true;
      beam.setStemDirection(direction);
    } else {
      note.setStemDirection(direction);
    }
    for (const member of members) {
      // The collision formatter can flip native notes. User-selected stems retain their direction and beam.
      member.setStemDirection = () => member;
    }
  }
  return targets;
}

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('valinor-engraving', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('stem-overrides');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readStemOverrides(scoreId: string): Promise<Map<string, StemOverride>> {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('stem-overrides').objectStore('stem-overrides').get(scoreId);
      request.onsuccess = () => resolve(decodeOverrides(request.result));
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveStemOverride(scoreId: string, key: string, patch: StemOverride): Promise<void> {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('stem-overrides', 'readwrite');
      const store = transaction.objectStore('stem-overrides');
      const request = store.get(scoreId);
      request.onsuccess = () => {
        const overrides = decodeOverrides(request.result);
        updateStemOverride(overrides, key, patch);
        if (overrides.size) store.put(Object.fromEntries(overrides), scoreId);
        else store.delete(scoreId);
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
