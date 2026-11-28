/**
 * Collect actual Song database fragments belonging to one measure (or shared).
 * Read-only — never invents a second format.
 */

import { barFromNoteId } from '../engraving/noteIds';
import { compositionIndexForOrdinaryMeasure } from '../engraving/fromComposition';
import type {
  NoteAttachment,
  SerializableComposeSpan,
  SerializableContinuousSpan,
  SerializableInlineOssia,
  SerializableMeasureSpec,
  Song,
} from '../song/types';
import {
  toneForAttachment,
  toneForComposeSpan,
  toneForContinuousSpan,
  toneForGraceProperty,
  toneForOssia,
  type InspectorTone,
} from './renderStatus';
import { linesForJson, type InspectorLine } from './formatJson';

export interface MeasureInspectorModel {
  measureNumber: number;
  lines: InspectorLine[];
}

export interface SharedInspectorModel {
  lines: InspectorLine[];
}

function section(title: string, tone: InspectorTone = 'structural'): InspectorLine {
  return { text: `// ${title}`, tone, indent: 0 };
}

function blank(): InspectorLine {
  return { text: '', tone: 'ink', indent: 0 };
}

function spansTouchingMeasure(
  spans: readonly SerializableContinuousSpan[],
  measure: number
): SerializableContinuousSpan[] {
  return spans.filter((s) => barFromNoteId(s.from) === measure || barFromNoteId(s.to) === measure);
}

function composeSpansTouchingMeasure(
  spans: readonly SerializableComposeSpan[],
  measure: number
): SerializableComposeSpan[] {
  return spans.filter((s) => {
    if (!('from' in s) || !s.from || !('to' in s) || !s.to) return false;
    return barFromNoteId(s.from) === measure || barFromNoteId(s.to) === measure;
  });
}

function attachmentsForMeasure(
  attachments: readonly NoteAttachment[],
  measure: number
): NoteAttachment[] {
  return attachments.filter((a) => barFromNoteId(a.noteId) === measure);
}

function ossiasForMeasure(
  ossias: readonly SerializableInlineOssia[],
  measure: number
): SerializableInlineOssia[] {
  return ossias.filter((o) => barFromNoteId(o.at) === measure);
}

/**
 * When voice.notes is a content array, expand items so grace.slur can be toned.
 * String notes stay a single ink string (actual EasyScore source).
 */
function linesForVoiceDetailed(
  voice: SerializableMeasureSpec['voices'][number],
  indent: number
): InspectorLine[] {
  const lines: InspectorLine[] = [];
  lines.push({ text: '{', tone: 'ink', indent });

  const entries: Array<[string, unknown]> = [
    ['notes', voice.notes],
    ...(voice.stem !== undefined ? ([['stem', voice.stem]] as Array<[string, unknown]>) : []),
    ...(voice.stemOverrides ? ([['stemOverrides', voice.stemOverrides]] as Array<[string, unknown]>) : []),
    ...(voice.autoBeam !== undefined ? ([['autoBeam', voice.autoBeam]] as Array<[string, unknown]>) : []),
    ...(voice.beams ? ([['beams', voice.beams]] as Array<[string, unknown]>) : []),
    ...(voice.tuplets ? ([['tuplets', voice.tuplets]] as Array<[string, unknown]>) : []),
  ];

  entries.forEach(([key, value], ei) => {
    const comma = ei < entries.length - 1;
    if (key === 'notes' && Array.isArray(value)) {
      lines.push({ text: `"notes": [`, tone: 'ink', indent: indent + 1 });
      value.forEach((item, ii) => {
        const itemComma = ii < value.length - 1;
        if (item && typeof item === 'object' && 'grace' in item) {
          const wrapped = item as {
            note: unknown;
            id?: string;
            grace: Record<string, unknown>;
            stave?: string;
          };
          lines.push({ text: '{', tone: 'ink', indent: indent + 2 });
          const inner: Array<[string, unknown]> = [
            ['note', wrapped.note],
            ...(wrapped.id !== undefined ? ([['id', wrapped.id]] as Array<[string, unknown]>) : []),
            ...(wrapped.stave !== undefined ? ([['stave', wrapped.stave]] as Array<[string, unknown]>) : []),
            ['grace', wrapped.grace],
          ];
          inner.forEach(([ik, iv], ixi) => {
            const ic = ixi < inner.length - 1;
            if (ik === 'grace' && iv && typeof iv === 'object') {
              lines.push({ text: `"grace": {`, tone: 'ink', indent: indent + 3 });
              const gEntries = Object.entries(iv as Record<string, unknown>);
              gEntries.forEach(([gk, gv], gi) => {
                const gc = gi < gEntries.length - 1;
                const tone = toneForGraceProperty(gk);
                const chunk = linesForJson(gv, indent + 4, tone, gk);
                chunk.forEach((line, li) => {
                  const last = li === chunk.length - 1;
                  lines.push({
                    text: last && gc ? `${line.text},` : line.text,
                    tone: line.tone,
                    indent: line.indent,
                  });
                });
              });
              lines.push({ text: ic ? '},' : '}', tone: 'ink', indent: indent + 3 });
            } else {
              const chunk = linesForJson(iv, indent + 3, 'ink', ik);
              chunk.forEach((line, li) => {
                const last = li === chunk.length - 1;
                lines.push({
                  text: last && ic ? `${line.text},` : line.text,
                  tone: line.tone,
                  indent: line.indent,
                });
              });
            }
          });
          lines.push({ text: itemComma ? '},' : '}', tone: 'ink', indent: indent + 2 });
        } else {
          const chunk = linesForJson(item, indent + 2, 'ink');
          chunk.forEach((line, li) => {
            const last = li === chunk.length - 1;
            lines.push({
              text: last && itemComma ? `${line.text},` : line.text,
              tone: line.tone,
              indent: line.indent,
            });
          });
        }
      });
      lines.push({ text: comma ? '],' : ']', tone: 'ink', indent: indent + 1 });
    } else {
      const chunk = linesForJson(value, indent + 1, 'ink', key);
      chunk.forEach((line, li) => {
        const last = li === chunk.length - 1;
        lines.push({
          text: last && comma ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    }
  });

  lines.push({ text: '}', tone: 'ink', indent });
  return lines;
}

function linesForStaveMeasure(
  staveId: string,
  measure: SerializableMeasureSpec | undefined,
  indent: number
): InspectorLine[] {
  const lines: InspectorLine[] = [];
  lines.push({ text: `"${staveId}": {`, tone: 'ink', indent });
  if (!measure) {
    lines.push({ text: `"/* missing */": null`, tone: 'omitted', indent: indent + 1 });
    lines.push({ text: '}', tone: 'ink', indent });
    return lines;
  }

  const staffKeys = ['clef', 'key', 'time', 'showTimeSignature', 'span', 'endBarline', 'instrument'] as const;
  const staffObj: Record<string, unknown> = {};
  for (const k of staffKeys) {
    if (measure[k] !== undefined) staffObj[k] = measure[k];
  }

  lines.push({ text: `"staffState":`, tone: 'structural', indent: indent + 1 });
  lines.push(...linesForJson(staffObj, indent + 1, 'ink'));

  lines.push({ text: `"voices": [`, tone: 'ink', indent: indent + 1 });
  measure.voices.forEach((voice, vi) => {
    const chunk = linesForVoiceDetailed(voice, indent + 2);
    chunk.forEach((line, li) => {
      const last = li === chunk.length - 1;
      const comma = vi < measure.voices.length - 1 && last;
      lines.push({
        text: comma ? `${line.text},` : line.text,
        tone: line.tone,
        indent: line.indent,
      });
    });
  });
  lines.push({ text: ']', tone: 'ink', indent: indent + 1 });
  lines.push({ text: '}', tone: 'ink', indent });
  return lines;
}

/** Build inspector lines for Measure 0 (signatures policy + opening staff state). */
export function collectMeasure0Data(song: Song): MeasureInspectorModel {
  const lines: InspectorLine[] = [];
  lines.push(section('music.measure0'));
  lines.push(...linesForJson(song.music.measure0, 0, 'ink'));
  lines.push(blank());
  lines.push(section('opening staff state (composition.staves[*] — engraved on Measure 0)'));
  for (const stave of song.music.composition.staves) {
    lines.push(
      ...linesForJson(
        {
          id: stave.id,
          clef: stave.clef,
          key: stave.key,
          time: stave.time,
          showTimeSignature: stave.showTimeSignature,
          name: stave.name,
          shortName: stave.shortName,
          kind: stave.kind,
        },
        0,
        'ink'
      )
    );
  }
  return { measureNumber: 0, lines };
}

/** Build inspector lines for ordinary measure 1..N from the Song document. */
export function collectOrdinaryMeasureData(song: Song, ordinary: number): MeasureInspectorModel {
  const lines: InspectorLine[] = [];
  const index = compositionIndexForOrdinaryMeasure(song, ordinary);
  const composition = song.music.composition;

  lines.push(section(`composition.staves[*].measures[${index}]  (ordinary ${ordinary})`));
  lines.push({ text: '{', tone: 'ink', indent: 0 });
  composition.staves.forEach((stave, si) => {
    const chunk = linesForStaveMeasure(stave.id, stave.measures[index], 1);
    chunk.forEach((line, li) => {
      const last = li === chunk.length - 1;
      const comma = si < composition.staves.length - 1 && last;
      lines.push({
        text: comma ? `${line.text},` : line.text,
        tone: line.tone,
        indent: line.indent,
      });
    });
  });
  lines.push({ text: '}', tone: 'ink', indent: 0 });

  const attachments = attachmentsForMeasure(composition.noteAttachments ?? [], ordinary);
  lines.push(blank());
  lines.push(section('composition.noteAttachments (this measure)'));
  if (attachments.length === 0) {
    lines.push({ text: '[]', tone: 'ink', indent: 0 });
  } else {
    lines.push({ text: '[', tone: 'ink', indent: 0 });
    attachments.forEach((att, i) => {
      const tone = toneForAttachment(att);
      const chunk = linesForJson(att, 1, tone);
      chunk.forEach((line, li) => {
        const last = li === chunk.length - 1;
        lines.push({
          text: last && i < attachments.length - 1 ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    });
    lines.push({ text: ']', tone: 'ink', indent: 0 });
  }

  const cSpans = spansTouchingMeasure(composition.continuous?.spans ?? [], ordinary);
  lines.push(blank());
  lines.push(section('composition.continuous.spans (touching this measure)'));
  if (cSpans.length === 0) {
    lines.push({ text: '[]', tone: 'ink', indent: 0 });
  } else {
    lines.push({ text: '[', tone: 'ink', indent: 0 });
    cSpans.forEach((span, i) => {
      const tone = toneForContinuousSpan(span);
      const chunk = linesForJson(span, 1, tone);
      chunk.forEach((line, li) => {
        const last = li === chunk.length - 1;
        lines.push({
          text: last && i < cSpans.length - 1 ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    });
    lines.push({ text: ']', tone: 'ink', indent: 0 });
  }

  const composeSpans = composeSpansTouchingMeasure(composition.spans ?? [], ordinary);
  lines.push(blank());
  lines.push(section('composition.spans (touching this measure)'));
  if (composeSpans.length === 0) {
    lines.push({ text: '[]', tone: 'ink', indent: 0 });
  } else {
    lines.push({ text: '[', tone: 'ink', indent: 0 });
    composeSpans.forEach((span, i) => {
      const tone = toneForComposeSpan(span);
      const chunk = linesForJson(span, 1, tone);
      chunk.forEach((line, li) => {
        const last = li === chunk.length - 1;
        lines.push({
          text: last && i < composeSpans.length - 1 ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    });
    lines.push({ text: ']', tone: 'ink', indent: 0 });
  }

  const ossias = ossiasForMeasure(composition.continuous?.ossias ?? [], ordinary);
  lines.push(blank());
  lines.push(section('composition.continuous.ossias (this measure)'));
  if (ossias.length === 0) {
    lines.push({ text: '[]', tone: 'ink', indent: 0 });
  } else {
    lines.push({ text: '[', tone: 'ink', indent: 0 });
    ossias.forEach((ossia, i) => {
      const tone = toneForOssia(ossia);
      const chunk = linesForJson(ossia, 1, tone);
      chunk.forEach((line, li) => {
        const last = li === chunk.length - 1;
        lines.push({
          text: last && i < ossias.length - 1 ? `${line.text},` : line.text,
          tone: line.tone,
          indent: line.indent,
        });
      });
    });
    lines.push({ text: ']', tone: 'ink', indent: 0 });
  }

  return { measureNumber: ordinary, lines };
}

export function collectMeasureData(song: Song, measureNumber: number): MeasureInspectorModel {
  if (measureNumber === 0) return collectMeasure0Data(song);
  return collectOrdinaryMeasureData(song, measureNumber);
}

/**
 * Shared Song data that is not owned by a single measure card.
 * Structural / catalogue / composition-wide policies.
 */
export function collectSharedData(song: Song): SharedInspectorModel {
  const lines: InspectorLine[] = [];
  const { header, music } = song;
  const composition = music.composition;

  lines.push(section('Song.header (catalogue + measureRows)'));
  const headerView = {
    schemaVersion: header.schemaVersion,
    id: header.id,
    title: header.title,
    composer: header.composer,
    opus: header.opus,
    compositionNumber: header.compositionNumber,
    instrument: header.instrument,
    createdAt: header.createdAt,
    modifiedAt: header.modifiedAt,
    keyHint: header.keyHint,
    timeSignatureHint: header.timeSignatureHint,
    tempoMarking: header.tempoMarking,
    dedication: header.dedication,
    measureRows: header.measureRows,
    extras: header.extras,
  };
  lines.push(...linesForJson(headerView, 0, 'structural'));

  lines.push(blank());
  lines.push(section('composition policies / layout hints (not per-measure)'));
  lines.push(
    ...linesForJson(
      {
        accidentals: composition.accidentals,
        stemPolicy: composition.stemPolicy,
        graceAccidentals: composition.graceAccidentals,
        signatures: composition.signatures,
        crossMeasureSpans: composition.crossMeasureSpans,
        system: composition.system,
        sheet: composition.sheet,
      },
      0,
      'structural'
    )
  );

  lines.push(blank());
  lines.push(section('composition.continuous options (spans/ossias listed per measure)'));
  const cont = composition.continuous ?? {};
  const { spans: _s, ossias: _o, tuplets: contTuplets, ...contRest } = cont;
  lines.push(
    ...linesForJson(
      {
        ...contRest,
        tuplets: contTuplets,
        spansCount: composition.continuous?.spans?.length ?? 0,
        ossiasCount: composition.continuous?.ossias?.length ?? 0,
      },
      0,
      'structural'
    )
  );

  lines.push(blank());
  lines.push(section('composition.staves summary'));
  for (const stave of composition.staves) {
    lines.push({
      text: `${stave.id}: measures=${stave.measures.length}, clef=${stave.clef}, key=${stave.key}, time=${stave.time}`,
      tone: 'structural',
      indent: 0,
    });
  }

  lines.push(blank());
  lines.push({
    text: '// Colour legend: #292929 text = engraved · Soft Rose #FBE3E6 band = stored but not engraved · structural comments = engine context',
    tone: 'structural',
    indent: 0,
  });

  return { lines };
}
