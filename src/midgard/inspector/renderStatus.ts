/**
 * Presentation-only classification: is this Song datum currently engraved?
 * Mirrors applyDecorations / ordinaryMeasure behaviour — does not mutate Song.
 */

import { barFromNoteId } from '../engraving/noteIds';
import type {
  NoteAttachment,
  SerializableComposeSpan,
  SerializableContinuousSpan,
  SerializableInlineOssia,
} from '../song/types';

/** Visual tone for inspector text (never stored on Song). */
export type InspectorTone = 'ink' | 'omitted' | 'structural';

/**
 * Continuous span kinds drawn when both endpoints live in the same measure SVG.
 * Matches `applyContinuousSpan` in applyDecorations.ts.
 */
const RENDERED_CONTINUOUS_KINDS = new Set<SerializableContinuousSpan['kind']>(['pedal']);

/**
 * Compose span kinds drawn when both endpoints live in the same measure SVG.
 * Matches `applyComposeSpan` — hairpin returns a marking; curve/tie are queued to Factory.
 */
const RENDERED_COMPOSE_KINDS = new Set<SerializableComposeSpan['kind']>(['hairpin', 'curve', 'tie']);

/** NoteAttachment kinds handled by `applyPreFormatAttachments`. */
const RENDERED_ATTACHMENT_KINDS = new Set<NoteAttachment['kind']>([
  'stroke',
  'tremolo',
  'fingering',
  'articulation',
  'ornament',
  'dynamic',
  'expression',
]);

/** True when a span’s endpoints belong to the same ordinary measure number. */
export function spanIsIntraMeasure(from: string, to: string): boolean {
  const a = barFromNoteId(from);
  const b = barFromNoteId(to);
  return a !== undefined && b !== undefined && a === b;
}

/** Tone for a continuous.spans entry (slur/tie always omitted by philosophy). */
export function toneForContinuousSpan(span: SerializableContinuousSpan): InspectorTone {
  if (span.kind === 'slur' || span.kind === 'tie') return 'omitted';
  if (!RENDERED_CONTINUOUS_KINDS.has(span.kind)) return 'omitted';
  if (!spanIsIntraMeasure(span.from, span.to)) return 'omitted';
  return 'ink';
}

/** Tone for a composition.spans entry. */
export function toneForComposeSpan(span: SerializableComposeSpan): InspectorTone {
  if (!('from' in span) || !span.from || !('to' in span) || !span.to) return 'omitted';
  if (!RENDERED_COMPOSE_KINDS.has(span.kind)) return 'omitted';
  if (!spanIsIntraMeasure(span.from, span.to)) return 'omitted';
  return 'ink';
}

/** Tone for a noteAttachments entry. */
export function toneForAttachment(att: NoteAttachment): InspectorTone {
  return RENDERED_ATTACHMENT_KINDS.has(att.kind) ? 'ink' : 'omitted';
}

/** Inline ossias are drawn when the host note is in the measure (drawMeasureOssias). */
export function toneForOssia(_ossia: SerializableInlineOssia): InspectorTone {
  return 'ink';
}

/**
 * GraceNoteGroup `slur` is drawn by the engraver (unlike continuous slur/tie curves).
 * Other grace fields are engraved as grace notes.
 */
export function toneForGraceProperty(key: string): InspectorTone {
  if (key === 'slur') return 'ink'; // VF GraceNoteGroup slur — currently drawn
  return 'ink';
}
