/**
 * midGard Special Staff — ordinary measures (both hands on one chromatic staff).
 * Phase F4: any ordinary measure in the first musical row; text placed into white zones.
 */

import {
  Category,
  Factory,
  GhostNote,
  MeasureHost,
  isStaveNote,
  type Note,
  type StemmableNote,
  type SVGContext,
  type Voice,
} from '../engine';
import type { MeasureContext } from '../engraving/context';
import { makeVoiceFromSpec } from '../engraving/ordinaryMeasure';
import { collectNoteById } from '../engraving/noteIds';
import {
  applyIntraMeasureSpans,
  applyPreFormatAttachments,
  drawMeasureOssias,
  placeHairpinBaselines,
  placePedalBaselines,
  type MeasureDecorationContext,
} from '../engraving/applyDecorations';
import type {
  SerializableCompositionSpec,
  SerializableMeasureSpec,
} from '../song/types';
import {
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_PAPER,
  MIDGARD_SEMITONE,
  midgardStaveLine,
} from './geometry';
import { specialStaffHandColor, type SpecialStaffHand } from './handColors';
import { installMidgardLedgerDrawing, tagSpecialStaffHand } from './ledgerLines';
import { midiFromKey } from './pitch';
import {
  inkRespectsMargins,
  measureMusicalInk,
  paintMidgardStaffChrome,
  stripUnwantedVerticalLines,
  widthFromInk,
} from './staffChrome';
import { relocateMidgardOssiasBelow } from './ossiaBelow';
import {
  FULL_STAFF_LAYOUT,
  layoutStaffBottom,
  layoutStaveOriginY,
  type StaffLayout,
} from './staffLayout';
import {
  placeSpecialStaffText,
  type TextPlacementConflict,
  type TextPlacementResult,
} from './textPlacement';

export interface EngraveMidgardOrdinaryOptions {
  parent: HTMLElement;
  context: MeasureContext;
  ordinaryMeasure: number;
  trebleMeasure: SerializableMeasureSpec;
  bassMeasure: SerializableMeasureSpec;
  composition?: SerializableCompositionSpec;
  /** When false, skip text placement (row orchestrator may run it later). Default true. */
  placeText?: boolean;
  /** Staff group range / Y offset for this engraving pass. */
  layout?: StaffLayout;
  /**
   * When set, force the finished measure width (and stave width) so a minimized
   * pass matches the full-staff horizontal geometry exactly.
   */
  forcedWidth?: number;
}

export interface EngraveMidgardOrdinaryResult {
  host: MeasureHost;
  width: number;
  height: number;
  voices: Voice[];
  noteById: Map<string, Note>;
  textPlacement: TextPlacementResult | null;
}

/** @deprecated Use EngraveMidgardOrdinaryOptions — kept for F3 call sites. */
export type EngraveMidgardMeasure1Options = Omit<EngraveMidgardOrdinaryOptions, 'ordinaryMeasure'> & {
  ordinaryMeasure?: number;
};

function stripAccidentals(note: StemmableNote): void {
  if (!isStaveNote(note)) return;
  const mods = note.getModifiers();
  for (let i = mods.length - 1; i >= 0; i--) {
    if (mods[i]?.getCategory() === Category.Accidental) {
      mods.splice(i, 1);
    }
  }
}

function remapToMidgardLines(
  note: StemmableNote,
  hand: SpecialStaffHand,
  layout: StaffLayout
): void {
  if (note instanceof GhostNote) return;
  if (!isStaveNote(note)) return;

  if (note.isRest()) {
    const restMidi = hand === 'right' ? 71 : 55;
    note.setKeyLine(0, midgardStaveLine(restMidi));
    stripAccidentals(note);
    // Rests: no midGard chromatic ledgers.
    note.getLedgerLines = () => [];
    tagSpecialStaffHand(note, hand);
    return;
  }

  const clef = hand === 'right' ? 'treble' : 'bass';
  for (let i = 0; i < note.keys.length; i++) {
    const key = note.keys[i]!;
    const midi = midiFromKey(key, clef);
    note.setKeyLine(i, midgardStaveLine(midi));
    note.setAttribute(`data-midi-${i}`, String(midi));
  }
  stripAccidentals(note);
  tagSpecialStaffHand(note, hand);
  // midGard Y rules + original VF StaveNote.drawLedgerLines stroke/width/order.
  installMidgardLedgerDrawing(note, layout.yOffset);
}

function colorHandNotes(notes: StemmableNote[], hand: SpecialStaffHand): void {
  const color = specialStaffHandColor(hand);
  const style = { fillStyle: color, strokeStyle: color };
  for (const note of notes) {
    if (note instanceof GhostNote) continue;
    note.setStyle(style);
    note.getBeam()?.setStyle(style);
    if (isStaveNote(note)) {
      // Ledgers stay traditional black (VF defaultLedgerLineStyle), not hand-colored.
      for (const mod of note.getModifiers()) {
        const cat = mod.getCategory();
        if (cat === Category.Dot || cat === Category.Flag) {
          mod.setStyle(style);
        }
      }
    }
  }
}

/**
 * Engrave one ordinary measure into one midGard SVG (RH + LH share the chromatic staff).
 */
export function engraveMidgardOrdinaryMeasure(
  options: EngraveMidgardOrdinaryOptions
): EngraveMidgardOrdinaryResult {
  const ordinaryMeasure = options.ordinaryMeasure;
  const layout = options.layout ?? FULL_STAFF_LAYOUT;
  const staffHeight = layout.staffHeight;
  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: ordinaryMeasure,
    width: 520,
    height: staffHeight,
    className: 'special-staff-measure',
    background: MIDGARD_PAPER,
  });
  host.element.dataset.specialMeasure = String(ordinaryMeasure);
  host.element.dataset.staffKind = layout.kind;
  host.element.setAttribute('aria-label', `midGard Special Staff measure ${ordinaryMeasure}`);

  const ctx = host.getContext() as SVGContext;
  const svg = host.getSvg();
  svg.classList.add('special-staff-svg');
  svg.setAttribute('data-notation', 'midgard');
  svg.setAttribute('data-staff-kind', layout.kind);
  svg.style.stroke = 'none';
  svg.style.overflow = 'visible';
  svg.setAttribute('overflow', 'visible');

  const factory = new Factory({
    renderer: { elementId: null, width: 520, height: staffHeight },
  });
  factory.setContext(ctx);

  const score = factory.EasyScore({ throwOnError: true });
  score.set({ time: options.context.timeSignature });

  const originY = layoutStaveOriginY(layout);
  const system = factory.System({
    x: MIDGARD_MARGIN_WIDTH,
    y: originY,
    spaceBetweenStaves: 0,
    noPadding: true,
    autoWidth: true,
  });

  const rhBuilt = options.trebleMeasure.voices.map((v) =>
    makeVoiceFromSpec(factory, score, v, options.context.trebleClef, options.context.timeSignature)
  );
  const lhBuilt = options.bassMeasure.voices.map((v) =>
    makeVoiceFromSpec(factory, score, v, options.context.bassClef, options.context.timeSignature)
  );

  for (const b of rhBuilt) {
    for (const n of b.notes) remapToMidgardLines(n, 'right', layout);
    colorHandNotes(b.notes, 'right');
  }
  for (const b of lhBuilt) {
    for (const n of b.notes) remapToMidgardLines(n, 'left', layout);
    colorHandNotes(b.notes, 'left');
  }

  const allVoices = [...rhBuilt.map((b) => b.voice), ...lhBuilt.map((b) => b.voice)];
  const allNotes = [...rhBuilt.flatMap((b) => b.notes), ...lhBuilt.flatMap((b) => b.notes)];

  // Mid-song / mid-measure traditional clef changes stay in the voice for MIDI
  // parsing, but must not draw on the unified chromatic staff (pitch is already
  // encoded by vertical position). Width cleared so they do not steal horizontal space.
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) {
      if (tickable.getCategory() !== Category.ClefNote) continue;
      tickable.setWidth(0);
      tickable.draw = () => {
        tickable.setRendered();
      };
    }
  }

  const stave = system.addStave({
    voices: allVoices,
    options: {
      leftBar: false,
      rightBar: false,
      numLines: 5,
      spacingBetweenLinesPx: MIDGARD_SEMITONE,
      spaceAboveStaffLn: 0,
      spaceBelowStaffLn: 0,
      clef: 'treble',
    },
  });
  stave.setConfigForLines(Array.from({ length: 5 }, () => ({ visible: false })));
  stave.draw = () => {
    stave.setRendered();
  };

  const noteById = collectNoteById(allNotes);
  const staffBottom = layoutStaffBottom(layout);

  const decorationCtx: MeasureDecorationContext | undefined = options.composition
    ? {
        factory,
        noteById,
        composition: options.composition,
        ordinaryMeasure,
        key: options.context.key,
        staves: { treble: stave, bass: stave },
      }
    : undefined;

  let spanResult: ReturnType<typeof applyIntraMeasureSpans> = { hairpins: [], pedals: [] };
  if (decorationCtx) {
    applyPreFormatAttachments(decorationCtx);
    spanResult = applyIntraMeasureSpans(decorationCtx);
  }

  ctx.clear();
  system.setContext(ctx).format();
  stave.setY(originY);
  for (const voice of allVoices) {
    for (const tickable of voice.getTickables()) tickable.setStave(stave);
  }
  if (decorationCtx) {
    placeHairpinBaselines(spanResult.hairpins, { treble: stave, bass: stave });
    placePedalBaselines(spanResult.pedals, { bass: stave });
  }

  let finalWidth =
    options.forcedWidth ??
    Math.ceil(MIDGARD_MARGIN_WIDTH + system.getWidth() + MIDGARD_MARGIN_WIDTH + 4);
  host.resize(finalWidth, staffHeight);
  ctx.clear();
  paintMidgardStaffChrome(svg, finalWidth, layout);
  stave.setWidth(finalWidth - MIDGARD_MARGIN_WIDTH);
  stave.setY(originY);

  factory.draw({ retain: true });
  if (decorationCtx) {
    drawMeasureOssias(decorationCtx, ctx);
    relocateMidgardOssiasBelow(svg, { staffBottom, staffHeight });
  }
  for (const b of rhBuilt) colorHandNotes(b.notes, 'right');
  for (const b of lhBuilt) colorHandNotes(b.notes, 'left');
  stripUnwantedVerticalLines(svg);

  if (options.forcedWidth == null) {
    const ink = measureMusicalInk(svg);
    if (ink) {
      const needed = widthFromInk(ink, 4);
      const leftPad = Math.max(0, MIDGARD_MARGIN_WIDTH - ink.x);
      if (leftPad > 0.5 || needed > finalWidth + 0.5 || !inkRespectsMargins(ink, finalWidth)) {
        if (leftPad > 0.5) {
          system.setX(MIDGARD_MARGIN_WIDTH + Math.ceil(leftPad));
          system.format();
          stave.setY(originY);
          for (const voice of allVoices) {
            for (const tickable of voice.getTickables()) tickable.setStave(stave);
          }
        }
        finalWidth = Math.max(
          needed,
          Math.ceil(system.getX() + system.getWidth() + MIDGARD_MARGIN_WIDTH + 4)
        );
        host.resize(finalWidth, staffHeight);
        ctx.clear();
        paintMidgardStaffChrome(svg, finalWidth, layout);
        stave.setWidth(Math.max(40, finalWidth - system.getX()));
        for (const voice of allVoices) {
          for (const tickable of voice.getTickables()) tickable.setRendered(false);
        }
        for (const b of [...rhBuilt, ...lhBuilt]) {
          for (const n of b.notes) n.getBeam()?.setRendered(false);
        }
        factory.draw({ retain: true });
        if (decorationCtx) {
          drawMeasureOssias(decorationCtx, ctx);
          relocateMidgardOssiasBelow(svg, { staffBottom, staffHeight });
        }
        for (const b of rhBuilt) colorHandNotes(b.notes, 'right');
        for (const b of lhBuilt) colorHandNotes(b.notes, 'left');
        stripUnwantedVerticalLines(svg);
      }
    }
  }

  let textPlacement: TextPlacementResult | null = null;
  if (options.placeText !== false) {
    textPlacement = placeSpecialStaffText(svg, {
      measureNumber: ordinaryMeasure,
      layout,
    });
  }

  return {
    host,
    width: host.getWidth(),
    height: staffHeight,
    voices: allVoices,
    noteById,
    textPlacement,
  };
}

/** Engrave Measure 1 (compat wrapper). */
export function engraveMidgardMeasure1(
  options: EngraveMidgardMeasure1Options
): EngraveMidgardOrdinaryResult {
  return engraveMidgardOrdinaryMeasure({
    ...options,
    ordinaryMeasure: options.ordinaryMeasure ?? 1,
  });
}

export type { TextPlacementConflict, TextPlacementResult };
