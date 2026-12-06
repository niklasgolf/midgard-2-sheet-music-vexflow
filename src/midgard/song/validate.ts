/**
 * Structural validation for Song documents (header + music).
 */

import { maxOrdinaryMeasureInSong, validateMeasureRows } from './measureRows';
import type {
  NoteAttachment,
  SerializableCompositionSpec,
  SerializableContinuousSpan,
  SerializableEasyScoreContent,
  SerializableMeasureSpec,
  SerializableVoiceSpec,
  Song,
} from './types';

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
}

function collectIdsFromContent(item: SerializableEasyScoreContent, into: Set<string>, path: string, issues: ValidationIssue[]): void {
  if (typeof item === 'string') {
    const re = /\[([^\]]*)\]/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(item))) {
      const idMatch = /(?:^|,)\s*id\s*=\s*"([^"]+)"/.exec(m[1]);
      if (idMatch) {
        if (into.has(idMatch[1])) {
          issues.push({ path, message: `Duplicate note id "${idMatch[1]}"` });
        }
        into.add(idMatch[1]);
      }
    }
    return;
  }
  if ('id' in item && typeof (item as { id?: string }).id === 'string') {
    const id = (item as { id: string }).id;
    if (into.has(id)) issues.push({ path, message: `Duplicate note id "${id}"` });
    into.add(id);
  }
  if ('grace' in item && item.grace && typeof item === 'object') {
    const grace = (item as { grace?: { notes?: readonly { id?: string }[] } }).grace;
    grace?.notes?.forEach((g, gi) => {
      if (typeof g.id === 'string') {
        if (into.has(g.id)) issues.push({ path: `${path}.grace.notes[${gi}]`, message: `Duplicate note id "${g.id}"` });
        into.add(g.id);
      }
    });
  }
}

function collectIdsFromVoice(voice: SerializableVoiceSpec, into: Set<string>, path: string, issues: ValidationIssue[]): void {
  if (typeof voice.notes === 'string') {
    collectIdsFromContent(voice.notes, into, path, issues);
    return;
  }
  voice.notes.forEach((n, i) => collectIdsFromContent(n, into, `${path}.notes[${i}]`, issues));
}

function collectIdsFromMeasure(measure: SerializableMeasureSpec, into: Set<string>, path: string, issues: ValidationIssue[]): void {
  measure.voices.forEach((v, i) => collectIdsFromVoice(v, into, `${path}.voices[${i}]`, issues));
}

export function collectNoteIds(composition: SerializableCompositionSpec, issues: ValidationIssue[] = []): Set<string> {
  const ids = new Set<string>();
  composition.staves.forEach((stave, si) => {
    stave.measures.forEach((measure, mi) => {
      collectIdsFromMeasure(measure, ids, `music.composition.staves[${si}].measures[${mi}]`, issues);
    });
  });
  return ids;
}

function referencedIds(composition: SerializableCompositionSpec): { id: string; path: string }[] {
  const refs: { id: string; path: string }[] = [];
  composition.spans?.forEach((span, i) => {
    if ('from' in span && span.from) refs.push({ id: span.from, path: `spans[${i}].from` });
    if ('to' in span && span.to) refs.push({ id: span.to, path: `spans[${i}].to` });
  });
  composition.continuous?.spans?.forEach((span: SerializableContinuousSpan, i) => {
    refs.push({ id: span.from, path: `continuous.spans[${i}].from` });
    refs.push({ id: span.to, path: `continuous.spans[${i}].to` });
  });
  composition.continuous?.ossias?.forEach((o, i) => {
    refs.push({ id: o.at, path: `continuous.ossias[${i}].at` });
  });
  composition.continuous?.tuplets?.forEach((t, i) => {
    t.members.forEach((id, j) => refs.push({ id, path: `continuous.tuplets[${i}].members[${j}]` }));
  });
  composition.noteAttachments?.forEach((a: NoteAttachment, i) => {
    refs.push({ id: a.noteId, path: `noteAttachments[${i}].noteId` });
  });
  composition.fingerings?.forEach((f, i) => {
    refs.push({ id: f.noteId, path: `fingerings[${i}].noteId` });
  });
  return refs;
}

/** Validate Song shape, uniqueness of IDs, and span/attachment references. */
export function validateSong(song: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!song || typeof song !== 'object') {
    return { ok: false, issues: [{ path: '', message: 'Song must be an object' }] };
  }

  const keys = Object.keys(song as object);
  for (const k of keys) {
    if (k !== 'header' && k !== 'music') {
      issues.push({ path: k, message: `Unexpected top-level property "${k}" (only header and music allowed)` });
    }
  }
  if (!('header' in (song as object))) issues.push({ path: 'header', message: 'Missing header' });
  if (!('music' in (song as object))) issues.push({ path: 'music', message: 'Missing music' });

  const s = song as Song;
  if (s.header) {
    if (typeof s.header.schemaVersion !== 'number') {
      issues.push({ path: 'header.schemaVersion', message: 'schemaVersion must be a number inside header' });
    }
    if ('schemaVersion' in s && false) {
      /* schemaVersion must not be on Song root — checked via keys above */
    }
    if (!s.header.id) issues.push({ path: 'header.id', message: 'Missing header.id' });
    if (!s.header.title) issues.push({ path: 'header.title', message: 'Missing header.title' });
    if (!s.header.composer) issues.push({ path: 'header.composer', message: 'Missing header.composer' });
  }

  if (s.music) {
    if (!s.music.composition) {
      issues.push({ path: 'music.composition', message: 'Missing composition' });
    } else {
      const comp = s.music.composition;
      if (!Array.isArray(comp.staves) || comp.staves.length === 0) {
        issues.push({ path: 'music.composition.staves', message: 'composition.staves must be a non-empty array' });
      } else {
        const lengths = comp.staves.map((st) => st.measures.length);
        if (new Set(lengths).size > 1) {
          issues.push({ path: 'music.composition.staves', message: 'All staves must have the same number of measures' });
        }
        const noteIds = collectNoteIds(comp, issues);
        for (const ref of referencedIds(comp)) {
          if (!noteIds.has(ref.id)) {
            issues.push({
              path: `music.composition.${ref.path}`,
              message: `Reference to unknown note id "${ref.id}"`,
            });
          }
        }
      }
    }
    if (!s.music.measure0 || (s.music.measure0.kind !== 'signatures-only' && s.music.measure0.kind !== 'anacrusis')) {
      issues.push({ path: 'music.measure0', message: 'measure0.kind must be signatures-only or anacrusis' });
    }
  }

  // measureRows is presentation layout in the header; validate against composition length.
  if (s.header && s.music?.composition?.staves?.length) {
    const maxOrdinary = maxOrdinaryMeasureInSong(s);
    issues.push(...validateMeasureRows(s.header.measureRows, maxOrdinary));
  } else if (s.header && !Array.isArray(s.header.measureRows)) {
    issues.push({ path: 'header.measureRows', message: 'Missing header.measureRows' });
  }

  return { ok: issues.length === 0, issues };
}
