/**
 * Apply Song noteAttachments and intra-measure spans/ossias to one measure SVG.
 * Cross-measure spans stay in Song data but are not drawn (Phase D).
 *
 * Follows VexFlow 5.11.0 Factory APIs used by the Ballade demonstration
 * (Stroke, Fingering, Articulation, Ornament, StaveHairpin, Curve, StaveTie)
 * and the original Ballade ossia() algorithm for inline alternatives.
 */

import {
  Accidental,
  Element,
  Factory,
  PedalMarking,
  StaveHairpin,
  Stroke,
  TextDynamics,
  isStaveNote,
  type Note,
  type RenderContext,
  type Stave,
  type StaveNote,
  type StemmableNote,
} from '../engine';
import { buildFingeringDisplayLookup } from '../song/fingering';
import type {
  NoteAttachment,
  SerializableComposeSpan,
  SerializableCompositionSpec,
  SerializableContinuousSpan,
  SerializableInlineOssia,
} from '../song/types';
import { getFingeringSourceMode } from '../specialStaff/fingeringSourceMode';
import { barFromNoteId, bothEndsPresent } from './noteIds';

export interface MeasureDecorationContext {
  factory: Factory;
  noteById: Map<string, Note>;
  composition: SerializableCompositionSpec;
  ordinaryMeasure: number;
  key: string;
  staves: { treble?: Stave; bass?: Stave };
}

function strokeTypeCode(strokeType: Extract<NoteAttachment, { kind: 'stroke' }>['strokeType']): number {
  if (typeof strokeType === 'number') return strokeType;
  const code = Stroke.Type[strokeType];
  if (typeof code !== 'number') throw new Error(`Unknown Stroke.Type: ${strokeType}`);
  return code;
}

function attachmentForMeasure(att: NoteAttachment, ordinaryMeasure: number): boolean {
  return barFromNoteId(att.noteId) === ordinaryMeasure;
}

function fingeringHeadIndex(note: Note, att: Extract<NoteAttachment, { kind: 'fingering' }>): number {
  if (att.headIndex !== undefined) return att.headIndex;
  if (att.position === 'above' && isStaveNote(note)) {
    return Math.max(0, note.keys.length - 1);
  }
  return 0;
}

/**
 * Attach note-local modifiers before System.format / Factory.draw.
 * Fingering digits prefer composition.fingerings via the shared resolver
 * (Original score / My choices); legacy multi-digit noteAttachments remain.
 */
export function applyPreFormatAttachments(ctx: MeasureDecorationContext): void {
  const { factory, noteById, composition, ordinaryMeasure } = ctx;
  const display = buildFingeringDisplayLookup(composition, getFingeringSourceMode());
  const appliedCanonical = new Set<string>();

  for (const [noteId, heads] of display) {
    if (barFromNoteId(noteId) !== ordinaryMeasure) continue;
    const note = noteById.get(noteId);
    if (!note || !isStaveNote(note)) continue;
    for (const [headIndex, finger] of heads) {
      const position =
        noteId.startsWith('l') || (note.getStemDirection?.() ?? 0) < 0 ? 'below' : 'above';
      const fingering = factory
        .Fingering({ number: finger, position })
        .setFont('Times New Roman', 10, 'bold');
      note.addModifier(fingering, headIndex);
      appliedCanonical.add(`${noteId}#${headIndex}`);
    }
  }

  for (const att of composition.noteAttachments ?? []) {
    if (!attachmentForMeasure(att, ordinaryMeasure)) continue;
    const note = noteById.get(att.noteId);
    if (!note) continue;

    switch (att.kind) {
      case 'stroke':
        note.addModifier(
          factory.Stroke(strokeTypeCode(att.strokeType), { allVoices: att.allVoices ?? false }),
          att.headIndex ?? 0
        );
        break;
      case 'tremolo':
        note.addModifier(factory.Tremolo(att.strokes), att.headIndex ?? 0);
        break;
      case 'fingering': {
        const head = fingeringHeadIndex(note, att);
        if (appliedCanonical.has(`${att.noteId}#${head}`)) break;
        // Legacy multi-digit / unmigrated glyphs only.
        const fingering = factory
          .Fingering({ number: att.finger, position: att.position })
          .setFont('Times New Roman', 10, 'bold');
        note.addModifier(fingering, head);
        break;
      }
      case 'articulation':
        note.addModifier(
          factory.Articulation({ type: att.type, position: att.position }),
          att.headIndex ?? 0
        );
        break;
      case 'ornament':
        note.addModifier(
          factory.Ornament(att.type, {
            position: att.position,
            auxiliaryPitch: att.auxiliaryPitch,
          }),
          att.headIndex ?? 0
        );
        break;
      case 'expression':
        note.addModifier(
          factory.Annotation({
            text: att.text,
            vJustify: att.position === 'below' ? 'bottom' : 'top',
            hJustify: 'left',
            font: {
              family: 'Times New Roman',
              size: 18,
              weight: 'normal',
              style: att.italic === false ? 'normal' : 'italic',
            },
          }),
          0
        );
        break;
      case 'dynamic': {
        const glyphs = TextDynamics.GLYPHS;
        let text = att.text;
        let family = 'Times New Roman';
        let size = 18;
        let style: string = 'italic';
        if (att.text === 'meno f') {
          text = 'meno ' + (glyphs.f ?? 'f');
          family = 'Times New Roman, Bravura';
          size = 17;
          style = 'italic';
        } else if (/^(f|p|rf)$/.test(att.text)) {
          text = [...att.text].map((ch) => glyphs[ch] ?? ch).join('');
          family = 'Bravura';
          size = 30;
          style = 'normal';
        }
        note.addModifier(
          factory.Annotation({
            text,
            vJustify: att.position === 'below' ? 'bottom' : 'top',
            hJustify: 'left',
            font: { family, size, weight: 'normal', style },
          }),
          0
        );
        break;
      }
      default:
        break;
    }
  }
}

export interface IntraMeasureSpanResult {
  hairpins: StaveHairpin[];
  pedals: PedalMarking[];
}

/**
 * Queue intra-measure hairpins / pedals (and other non-slur continuous marks) before draw.
 *
 * midGard notation philosophy: maximum musical precision, minimum visual distraction.
 * Traditional slur/tie curves are not drawn — endpoints stay in the Song DB for a
 * future cross-boundary continuation marking system.
 */
export function applyIntraMeasureSpans(ctx: MeasureDecorationContext): IntraMeasureSpanResult {
  const { factory, noteById, composition, ordinaryMeasure } = ctx;
  const hairpins: StaveHairpin[] = [];
  const pedals: PedalMarking[] = [];

  for (const span of composition.continuous?.spans ?? []) {
    if (!bothEndsPresent(noteById, span.from, span.to)) continue;
    if (barFromNoteId(span.from) !== ordinaryMeasure) continue;
    // Skip traditional slur/tie drawing; preserve data only (continuation system later).
    if (span.kind === 'slur' || span.kind === 'tie') continue;
    const pedal = applyContinuousSpan(factory, noteById, span);
    if (pedal) pedals.push(pedal);
  }

  for (const span of composition.spans ?? []) {
    if (!('from' in span) || !span.from || !('to' in span) || !span.to) continue;
    if (!bothEndsPresent(noteById, span.from, span.to)) continue;
    if (barFromNoteId(span.from) !== ordinaryMeasure) continue;
    const hairpin = applyComposeSpan(factory, noteById, span);
    if (hairpin) hairpins.push(hairpin);
  }

  return { hairpins, pedals };
}

function applyContinuousSpan(
  factory: Factory,
  noteById: Map<string, Note>,
  span: SerializableContinuousSpan
): PedalMarking | undefined {
  const from = noteById.get(span.from)!;
  const to = noteById.get(span.to)!;
  if (span.kind === 'pedal') {
    if (!isStaveNote(from) || !isStaveNote(to)) return undefined;
    const style = span.pedalStyle === 'bracket' ? 'bracket' : 'text';
    const pedal = factory.PedalMarking({
      notes: [from as StaveNote, to as StaveNote],
      options: { style },
    });
    pedal.setFontSize(27);
    return pedal;
  }
  // Other continuous kinds (beam, ottava, …) are not yet drawn from Song spans.
  return undefined;
}

function applyComposeSpan(
  factory: Factory,
  noteById: Map<string, Note>,
  span: SerializableComposeSpan
): StaveHairpin | undefined {
  if (span.kind === 'hairpin') {
    const options = {
      height: 8,
      ...(span.options as Record<string, unknown> | undefined),
    } as Parameters<Factory['StaveHairpin']>[0]['options'];
    return factory.StaveHairpin({
      from: noteById.get(span.from)!,
      to: noteById.get(span.to)!,
      type: span.type,
      options,
    });
  }
  if (span.kind === 'curve' && span.from && span.to) {
    factory.Curve({
      from: noteById.get(span.from),
      to: noteById.get(span.to),
      options: (span.options ?? {}) as Parameters<Factory['Curve']>[0]['options'],
    });
  } else if (span.kind === 'tie' && span.from && span.to) {
    factory.StaveTie({
      from: noteById.get(span.from),
      to: noteById.get(span.to),
      firstIndexes: span.firstIndexes,
      lastIndexes: span.lastIndexes,
      text: span.text,
    });
  }
  return undefined;
}

/** Place hairpins on the between-hand baseline (Ballade row.top+45 pattern). */
export function placeHairpinBaselines(
  hairpins: readonly StaveHairpin[],
  staves: { treble?: Stave; bass?: Stave }
): void {
  if (!hairpins.length || !staves.treble || !staves.bass) return;
  const midY = (staves.treble.getBottomLineBottomY() + staves.bass.getYForLine(0)) / 2;
  for (const hairpin of hairpins) {
    hairpin.setLayoutBaseline(midY);
  }
}

/**
 * VF Ballade `pedals()` uses `stemTipY + 23` once the entrance stem points down.
 * Text pedals sit on that baseline and grow upward by their glyph ascent, so the
 * general rule is: baseline ≥ lowest bass ink + pedal ascent + padding.
 */
const PEDAL_STEM_TIP_CLEARANCE = 23;
const PEDAL_INK_PADDING = 4;

/** Ascent of the Ped. depress glyph in the marking's current font. */
function pedalDepressAscent(pedal: PedalMarking): number {
  const probe = new Element('PedalMarking').setFont(pedal.fontInfo);
  probe.setText(PedalMarking.GLYPHS.pedalDepress);
  const ascent = probe.getTextMetrics().actualBoundingBoxAscent;
  return Number.isFinite(ascent) && ascent > 0 ? ascent : PEDAL_STEM_TIP_CLEARANCE;
}

/**
 * Lowest Y (page-down) of noteheads, stems and modifiers on the bass stave
 * for voices that participate in this pedal.
 */
function lowestBassObstacleY(pedal: PedalMarking, bass: Stave): number {
  let bottom = bass.getYForBottomText(1);
  const voices = new Set(pedal.getNotes().map((note) => note.getVoice()));
  for (const voice of voices) {
    for (const tickable of voice.getTickables()) {
      if (!isStaveNote(tickable) || tickable.getStave() !== bass) continue;
      for (const y of tickable.getYs()) {
        bottom = Math.max(bottom, y);
      }
      if (tickable.hasStem()) {
        try {
          const extents = tickable.getStemExtents();
          bottom = Math.max(bottom, extents.topY, extents.baseY);
        } catch {
          /* stem extents unavailable before format — ignore */
        }
      }
      try {
        const box = tickable.getBoundingBox();
        bottom = Math.max(bottom, box.getY() + box.getH());
      } catch {
        /* bounding box unavailable — noteheads/stems already considered */
      }
    }
  }
  return bottom;
}

/**
 * Place text pedals below the bass staff and below the lowest relevant bass ink.
 *
 * Follows VF 5.11.0 Ballade `pedals()` (stem-tip clearance) while also clearing
 * low noteheads / ledger material when stems point up — without measure tables.
 */
export function placePedalBaselines(
  pedals: readonly PedalMarking[],
  staves: { bass?: Stave }
): void {
  if (!pedals.length || !staves.bass) return;
  const bass = staves.bass;
  const staveFloor = bass.getYForBottomText(1);

  for (const pedal of pedals) {
    const ascent = pedalDepressAscent(pedal);
    const obstacleBottom = lowestBassObstacleY(pedal, bass);
    let y = Math.max(staveFloor, obstacleBottom + ascent + PEDAL_INK_PADDING);

    // Preserve VF's explicit stem-tip + 23 rule when a down-stem tip is present.
    const first = pedal.getNotes()[0];
    if (first?.hasStem()) {
      try {
        const extents = first.getStemExtents();
        const stemTip = Math.max(extents.topY, extents.baseY);
        y = Math.max(y, stemTip + PEDAL_STEM_TIP_CLEARANCE);
      } catch {
        /* ignore */
      }
    }

    pedal.setLayoutBaseline(y);
  }
}

/**
 * Draw inline ossias after the main measure is formatted (needs absolute note X).
 * Follows reference Ballade ossia().
 */
export function drawMeasureOssias(
  ctx: MeasureDecorationContext,
  renderContext: RenderContext
): void {
  for (const ossia of ctx.composition.continuous?.ossias ?? []) {
    if (barFromNoteId(ossia.at) !== ctx.ordinaryMeasure) continue;
    if (!ctx.noteById.has(ossia.at)) continue;
    drawInlineOssia(renderContext, ctx.noteById, ossia, ctx.key);
  }
}

function drawInlineOssia(
  context: RenderContext,
  noteById: Map<string, Note>,
  ossia: SerializableInlineOssia,
  key: string
): void {
  const host = noteById.get(ossia.at);
  if (!host) return;
  const stave = host.getStave();
  if (!stave) return;

  const scale = ossia.scale ?? 0.63;
  const x = host.getAbsoluteX() - 8;
  const y = stave.getYForLine(6.2);

  context.save();
  const group = context.openGroup('inline-ossia');
  try {
    if (group) group.setAttribute('transform', `scale(${scale})`);
    else context.scale(scale, scale);

    const f = new Factory({ renderer: { elementId: null, width: 1, height: 1 } }).setContext(context);
    const score = f.EasyScore({ throwOnError: true });
    const notes = score.notes(ossia.notes, {
      clef: ossia.clef ?? 'bass',
      stem: 'down',
    }) as StemmableNote[];

    for (const mark of ossia.noteMarks ?? []) {
      const target = notes[mark.noteIndex];
      if (!target) continue;
      if (mark.kind === 'ornament') {
        target.addModifier(f.Ornament(mark.type, { position: mark.position ?? 'above' }));
      } else if (mark.kind === 'articulation') {
        target.addModifier(f.Articulation({ type: mark.type, position: mark.position }));
      }
    }

    if (ossia.beam !== false) score.beam(notes, { autoStem: false });

    const voice = score.voice(notes, { time: '3/8' });
    Accidental.applyAccidentals([voice], key);

    f.System({ x: x / scale, y: y / scale - 40, width: 125 }).addStave({ voices: [voice] });
    f.draw();

    if (ossia.label) {
      context.setFont('Times New Roman', 21, 'bold');
      context.fillText(ossia.label, x / scale - 75, y / scale + 30);
    }
  } finally {
    context.closeGroup();
    context.restore();
  }
}
