/**
 * Engrave one ordinary piano measure (both staves) into one MeasureHost SVG.
 * Builds voices from SerializableMeasureSpec — EasyScore strings or typed content.
 * Applies intra-measure decorations from the Song composition (attachments / spans / ossia).
 */

import { Accidental, Factory, Fraction, GraceNoteGroup, MeasureHost, Modifier, Stem, isStaveNote } from '../engine';
import type { Note, Stave, StemmableNote, SVGContext, Tickable, Voice } from '../engine';
import type {
  EasyScoreStaffState,
  GraceGroupSpec,
  SerializableCompositionSpec,
  SerializableEasyScoreContent,
  SerializableMeasureSpec,
  SerializableStaveNoteStruct,
  SerializableVoiceSpec,
} from '../song/types';
import {
  applyIntraMeasureSpans,
  applyPreFormatAttachments,
  drawMeasureOssias,
  placeHairpinBaselines,
  placePedalBaselines,
  type MeasureDecorationContext,
} from './applyDecorations';
import type { MeasureContext, MeasureDisplayOptions } from './context';
import { ORDINARY_MEASURE_DISPLAY } from './context';
import { collectNoteById } from './noteIds';

export interface RenderOrdinaryMeasureOptions {
  parent: HTMLElement;
  measureNumber: number;
  context: MeasureContext;
  trebleMeasure: SerializableMeasureSpec;
  bassMeasure: SerializableMeasureSpec;
  spaceBetweenStaves: number;
  display?: MeasureDisplayOptions;
  paddingX?: number;
  paddingY?: number;
  /** Fixed edge width. Omit for System autoWidth (natural content width). */
  width?: number;
  /** Full Song composition — used for attachments / spans / ossias (composition-agnostic). */
  composition?: SerializableCompositionSpec;
}

export interface RenderOrdinaryMeasureResult {
  host: MeasureHost;
  width: number;
  height: number;
  voices: Voice[];
  durationTicks: number;
  noteById: Map<string, Note>;
}

function fractionGroups(autoBeam: SerializableVoiceSpec['autoBeam']): Fraction[] | undefined {
  if (!autoBeam || autoBeam === true) return undefined;
  if (typeof autoBeam === 'object' && Array.isArray(autoBeam.groups)) {
    return autoBeam.groups.map((g) => {
      if (typeof g === 'string') {
        const [n, d] = g.split('/').map(Number);
        return new Fraction(n, d);
      }
      return new Fraction(g.n, g.d);
    });
  }
  return undefined;
}

type Score = ReturnType<Factory['EasyScore']>;

function isChange(
  item: Exclude<SerializableEasyScoreContent, string>
): item is { change: EasyScoreStaffState } {
  return 'change' in item && !('note' in item) && !('skip' in item) && !('direction' in item) && !('tab' in item);
}

function isSkip(
  item: Exclude<SerializableEasyScoreContent, string>
): item is { skip: string | { duration: string; dots?: number }; id?: string } {
  return 'skip' in item;
}

function isWrappedNote(
  item: Exclude<SerializableEasyScoreContent, string>
): item is { note: SerializableStaveNoteStruct; id?: string; stave?: string; grace?: GraceGroupSpec } {
  return 'note' in item;
}

function buildNotesFromString(
  score: Score,
  factory: Factory,
  music: string,
  clef: string,
  stem: string
): { notes: StemmableNote[]; items: Tickable[] } {
  const [first, treble] = music.split(/\s*;treble;\s*/);
  const notes = score.notes(first, { clef, stem }) as StemmableNote[];
  const items: Tickable[] = [...notes];
  if (treble) {
    const high = score.notes(treble, { clef: 'treble', stem }) as StemmableNote[];
    items.push(factory.ClefNote({ type: 'treble', options: { size: 'small' } }), ...high);
    notes.push(...high);
  }
  return { notes, items };
}

function buildNotesFromContent(
  score: Score,
  factory: Factory,
  content: readonly SerializableEasyScoreContent[],
  clef: string,
  stem: string
): { notes: StemmableNote[]; items: Tickable[] } {
  const notes: StemmableNote[] = [];
  const items: Tickable[] = [];
  let activeClef = clef;

  for (const item of content) {
    if (typeof item === 'string') {
      const built = score.notes(item, { clef: activeClef, stem }) as StemmableNote[];
      notes.push(...built);
      items.push(...built);
      continue;
    }
    if (isChange(item)) {
      if (item.change.clef) {
        activeClef = item.change.clef;
        items.push(factory.ClefNote({ type: activeClef, options: { size: 'small' } }));
      }
      continue;
    }
    if (isSkip(item)) {
      // EasyScore DSL uses "." for dots (e.g. "q."); GhostNote/NoteStruct uses duration + dots count
      // (or "qd"). Convert stored skip strings accordingly.
      let skipArg: Parameters<Score['make']['ghostNote']>[0];
      if (typeof item.skip === 'string') {
        const m = /^([0-9a-z]+)(\.*)$/i.exec(item.skip.trim());
        skipArg = m ? { duration: m[1], dots: m[2].length } : item.skip;
      } else {
        skipArg = item.skip;
      }
      const skip = score.make.ghostNote(skipArg);
      if (item.id) skip.setAttribute('id', item.id);
      notes.push(skip);
      items.push(skip);
      continue;
    }
    if (isWrappedNote(item)) {
      const struct = { ...item.note, clef: item.note.clef ?? activeClef };
      const n = score.make.note(struct as Parameters<Score['make']['note']>[0]);
      if (item.id) n.setAttribute('id', item.id);
      if (item.grace) attachGraceGroup(score, n, item.grace, activeClef);
      notes.push(n);
      items.push(n);
      continue;
    }
  }
  return { notes, items };
}

function attachGraceGroup(score: Score, note: Note, spec: GraceGroupSpec, clef: string): void {
  const graceNotes = spec.notes.map((g) => {
    const graceNote = score.make.graceNote({
      keys: [...g.keys],
      duration: g.duration,
      slash: g.slash ?? true,
      clef: g.clef ?? clef,
    });
    if (g.id) graceNote.setAttribute('data-song-grace-id', g.id);
    return graceNote;
  });
  const group = score.make.graceNoteGroup({ notes: graceNotes, slur: spec.slur ?? true });
  if (spec.side === 'after') group.setPosition(Modifier.Position.RIGHT);
  if (spec.beam) group.beamNotes();
  note.addModifier(group);
}

/** Auto-beam groups from the displayed meter (e.g. 2/4 → 1/4, 6/8 → 3/8). */
function beamGroupsForMeter(timeSignature: string): Fraction[] {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(timeSignature.trim());
  if (!m) return [new Fraction(1, 4)];
  const beatValue = Number(m[2]);
  if (beatValue === 8) return [new Fraction(3, 8)];
  return [new Fraction(1, beatValue)];
}

/**
 * Build one EasyScore voice from a stored Song voice spec (shared with Special Staff).
 * @param timeSignature displayed meter (beam grouping / EasyScore defaults)
 * @param voiceTime actual voice fill — pickup `span` (e.g. `1/8`); defaults to displayed meter
 */
export function makeVoiceFromSpec(
  factory: Factory,
  score: Score,
  spec: SerializableVoiceSpec,
  clef: string,
  timeSignature: string,
  voiceTime: string = timeSignature,
  graceOverrides?: ReadonlyMap<string, GraceGroupSpec | null>
) {
  const stem = spec.stem ?? 'auto';
  const built =
    typeof spec.notes === 'string'
      ? buildNotesFromString(score, factory, spec.notes, clef, stem)
      : buildNotesFromContent(score, factory, spec.notes, clef, stem);

  if (graceOverrides?.size) {
    for (const note of built.notes) {
      const replacement = graceOverrides.get(note.getAttribute('id'));
      if (replacement === undefined) continue;
      const modifiers = note.getModifiers();
      for (let i = modifiers.length - 1; i >= 0; i--) {
        if (modifiers[i] instanceof GraceNoteGroup) modifiers.splice(i, 1);
      }
      if (replacement) attachGraceGroup(score, note, replacement, clef);
    }
  }

  // Tuplets must be attached before the voice is created so tick multipliers apply
  // (VF EasyScore: create tuplets before inserting notes into a voice).
  if (spec.tuplets) {
    for (const t of spec.tuplets) {
      const members = built.notes.slice(t.start, t.start + t.count);
      if (members.length !== t.count) {
        throw new Error(
          `Tuplet expects ${t.count} notes from index ${t.start}, found ${members.length}`
        );
      }
      score.tuplet(members, t.options);
    }
  }

  if (spec.beams?.length) {
    for (const b of spec.beams) {
      const members = built.notes.slice(b.start, b.start + b.count);
      if (members.length) score.beam(members, { autoStem: false });
    }
  } else if (spec.autoBeam !== false && spec.autoBeam !== undefined) {
    const groups = fractionGroups(spec.autoBeam) ?? beamGroupsForMeter(timeSignature);
    if (built.notes.length) {
      score.autoBeam(built.notes, { groups });
    }
  } else if (spec.autoBeam === undefined || spec.autoBeam === true) {
    const groups = beamGroupsForMeter(timeSignature);
    if (built.notes.length) {
      score.autoBeam(built.notes, { groups });
    }
  }

  // VF Ballade makeVoice: low bass entrances that keep room for pedal glyphs use a
  // short downward stem on the first note while the rest of the voice may stem up
  // (including after an inline treble clef). Driven by stored stem='up' + low pitch,
  // not by Ballade bar numbers.
  applyLowBassEntranceStem(clef, stem, built.notes);
  applyStemOverrides(spec, built.notes);

  // Pickup / anacrusis: voice fill uses measure.span; stave still shows timeSignature.
  const voice = score.voice(built.items, { time: voiceTime });
  return { notes: built.notes, voice };
}

/** Apply per-note stem direction/length overrides from the Song voice spec. */
function applyStemOverrides(spec: SerializableVoiceSpec, notes: StemmableNote[]): void {
  for (const override of spec.stemOverrides ?? []) {
    const note = notes[override.index];
    if (!note || !isStaveNote(note)) continue;
    note.setStemDirection(override.direction === 'up' ? Stem.UP : Stem.DOWN);
    if (override.length !== undefined) note.setStemLength(override.length);
  }
}

/** True when a voice string/content inserts a mid-measure treble clef. */
function voiceHasInlineTrebleClef(spec: SerializableVoiceSpec): boolean {
  if (typeof spec.notes === 'string') return /;treble;/.test(spec.notes);
  return spec.notes.some(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      'change' in item &&
      (item as { change?: { clef?: string } }).change?.clef === 'treble'
  );
}

/**
 * Short down-stem on a low bass entrance.
 * VF 5.11.0 makeVoice: when bass music opens with a low chord / Eb2, always
 * `setStemLength(16).setStemDirection(-1)` so Ped. can clear below the tip —
 * independent of the voice's overall stem policy (up / down / auto).
 */
function applyLowBassEntranceStem(
  clef: string,
  _stem: string,
  notes: StemmableNote[]
): void {
  if (clef !== 'bass' || !notes[0] || !isStaveNote(notes[0])) return;
  const first = notes[0];
  const low = first.keys.some((key) => {
    const m = /\/(\d+)/.exec(key);
    return m !== null && Number(m[1]) <= 2;
  });
  if (!low) return;
  first.setStemLength(16);
  first.setStemDirection(Stem.DOWN);
}

export function renderOrdinaryMeasure(options: RenderOrdinaryMeasureOptions): RenderOrdinaryMeasureResult {
  const display = options.display ?? ORDINARY_MEASURE_DISPLAY;
  const paddingX = options.paddingX ?? 0;
  const paddingY = options.paddingY ?? 10;
  const { context, spaceBetweenStaves } = options;
  const useAutoWidth = options.width === undefined;
  const edgeWidth = options.width ?? 280;
  const svgWidth = Math.ceil(edgeWidth + paddingX);
  // Extra vertical room for ossia below bass / fingerings above.
  const provisionalHeight = 320;

  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: options.measureNumber,
    width: svgWidth,
    height: provisionalHeight,
    background: '#ffffff',
  });

  const ctx = host.getContext() as SVGContext;
  ctx.clear();

  const factory = new Factory({
    renderer: { elementId: null, width: svgWidth, height: provisionalHeight },
  });
  factory.setContext(ctx);

  const score = factory.EasyScore({ throwOnError: true });
  score.set({ time: context.timeSignature });

  const systemOptions: Parameters<Factory['System']>[0] = {
    x: paddingX,
    y: paddingY,
    spaceBetweenStaves,
  };
  if (!useAutoWidth) {
    systemOptions.width = edgeWidth;
  }
  const system = factory.System(systemOptions);

  const allVoices: Voice[] = [];
  const allNotes: StemmableNote[] = [];
  const staveByHand: { treble?: Stave; bass?: Stave } = {};

  const hands: Array<{ measure: SerializableMeasureSpec; clef: string; hand: 'treble' | 'bass' }> = [
    { measure: options.trebleMeasure, clef: context.trebleClef, hand: 'treble' },
    { measure: options.bassMeasure, clef: context.bassClef, hand: 'bass' },
  ];

  for (const { measure, clef, hand } of hands) {
    const voiceTime = measure.span ?? context.timeSignature;
    const built = measure.voices.map((v) =>
      makeVoiceFromSpec(factory, score, v, clef, context.timeSignature, voiceTime)
    );
    for (const b of built) allNotes.push(...b.notes);

    const stave = system.addStave({
      voices: built.map((b) => b.voice),
      options: {
        leftBar: display.showLeftBarline,
        rightBar: display.showRightBarline,
        clef,
      },
    });
    if (display.showClefs) stave.addClef(clef);
    if (display.showKeySignature) stave.addKeySignature(context.key);
    if (display.showTimeSignature) stave.addTimeSignature(context.timeSignature);
    // After an inline treble excursion on the bass staff, restore bass at the bar end
    // (VF Ballade: stave.addEndClef('bass', 'small') when the LH used ;treble;).
    if (clef === 'bass' && measure.voices.some(voiceHasInlineTrebleClef)) {
      stave.addEndClef('bass', 'small');
    }
    Accidental.applyAccidentals(
      built.map((b) => b.voice),
      context.key
    );
    allVoices.push(...built.map((b) => b.voice));
    staveByHand[hand] = stave;
  }

  if (display.showBrace) system.addConnector('brace');
  if (display.showRightBarline) system.addConnector('singleRight');

  const noteById = collectNoteById(allNotes);

  const decorationCtx: MeasureDecorationContext | undefined = options.composition
    ? {
        factory,
        noteById,
        composition: options.composition,
        ordinaryMeasure: options.measureNumber,
        key: context.key,
        staves: staveByHand,
      }
    : undefined;

  let spanResult: ReturnType<typeof applyIntraMeasureSpans> = { hairpins: [], pedals: [] };
  if (decorationCtx) {
    applyPreFormatAttachments(decorationCtx);
    spanResult = applyIntraMeasureSpans(decorationCtx);
  }

  // Format once so stave Y, note X, and autoWidth are known before drawing.
  system.setContext(ctx).format();
  if (decorationCtx) {
    placeHairpinBaselines(spanResult.hairpins, staveByHand);
    placePedalBaselines(spanResult.pedals, staveByHand);
  }

  // Ensure the host is at least as wide as the formatted system before draw.
  // Final size is determined after draw via fitToContent (true ink bounds).
  const contentWidth = Math.ceil(system.getWidth());
  const minWidth = Math.ceil((useAutoWidth ? contentWidth : Math.max(edgeWidth, contentWidth)) + paddingX);
  if (minWidth > host.getWidth()) {
    host.resize(minWidth, Math.max(host.getHeight(), provisionalHeight));
  }

  factory.draw();

  if (decorationCtx) {
    drawMeasureOssias(decorationCtx, ctx);
  }

  // Permanent rule: SVG grows to enclose all musical graphics (never clip).
  // Margin covers stroke width (getBBox excludes stroke) and text ink slack.
  const fitted = host.fitToContent(4);

  const durationTicks = allVoices[0]?.getTicksUsed().value() ?? 0;
  return {
    host,
    width: fitted.width,
    height: fitted.height,
    voices: allVoices,
    durationTicks,
    noteById,
  };
}
