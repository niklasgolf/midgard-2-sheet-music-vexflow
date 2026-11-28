/**
 * Engrave one ordinary piano measure (both staves) into one MeasureHost SVG.
 * Builds voices from SerializableMeasureSpec — EasyScore strings or typed content.
 */

import { Accidental, Factory, Fraction, MeasureHost } from '../engine';
import type { SVGContext, StemmableNote, Tickable, Voice } from '../engine';
import type {
  EasyScoreStaffState,
  GraceGroupSpec,
  SerializableEasyScoreContent,
  SerializableMeasureSpec,
  SerializableStaveNoteStruct,
  SerializableVoiceSpec,
} from '../song/types';
import type { MeasureContext, MeasureDisplayOptions } from './context';
import { ORDINARY_MEASURE_DISPLAY } from './context';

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
  width: number;
}

export interface RenderOrdinaryMeasureResult {
  host: MeasureHost;
  width: number;
  height: number;
  voices: Voice[];
  durationTicks: number;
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
      const skipSpec = typeof item.skip === 'string' ? item.skip : item.skip;
      const skip = score.make.ghostNote(skipSpec as Parameters<Score['make']['ghostNote']>[0]);
      if (item.id) skip.setAttribute('id', item.id);
      notes.push(skip);
      items.push(skip);
      continue;
    }
    if (isWrappedNote(item)) {
      const struct = { ...item.note, clef: item.note.clef ?? activeClef };
      const n = score.make.note(struct as Parameters<Score['make']['note']>[0]);
      if (item.id) n.setAttribute('id', item.id);
      if (item.grace) {
        const graceNotes = item.grace.notes.map((g) =>
          score.make.graceNote({
            keys: [...g.keys],
            duration: g.duration,
            slash: g.slash ?? true,
            clef: g.clef ?? activeClef,
          })
        );
        const group = score.make.graceNoteGroup({ notes: graceNotes, slur: item.grace.slur ?? true });
        if (item.grace.beam) group.beamNotes();
        n.addModifier(group);
      }
      notes.push(n);
      items.push(n);
      continue;
    }
  }
  return { notes, items };
}

function makeVoiceFromSpec(
  factory: Factory,
  score: Score,
  spec: SerializableVoiceSpec,
  clef: string,
  timeSignature: string
) {
  const stem = spec.stem ?? 'auto';
  const built =
    typeof spec.notes === 'string'
      ? buildNotesFromString(score, factory, spec.notes, clef, stem)
      : buildNotesFromContent(score, factory, spec.notes, clef, stem);

  if (spec.tuplets) {
    for (const t of spec.tuplets) {
      const members = built.notes.slice(t.start, t.start + t.count);
      if (members.length === t.count) {
        score.tuplet(members, t.options);
      }
    }
  }

  if (spec.beams?.length) {
    for (const b of spec.beams) {
      const members = built.notes.slice(b.start, b.start + b.count);
      if (members.length) score.beam(members, { autoStem: false });
    }
  } else if (spec.autoBeam !== false && spec.autoBeam !== undefined) {
    const groups =
      timeSignature === '4/4'
        ? [new Fraction(1, 4)]
        : (fractionGroups(spec.autoBeam) ?? [new Fraction(3, 8)]);
    if (built.notes.length) {
      score.autoBeam(built.notes, { groups });
    }
  } else if (spec.autoBeam === undefined || spec.autoBeam === true) {
    const groups = timeSignature === '4/4' ? [new Fraction(1, 4)] : [new Fraction(3, 8)];
    if (built.notes.length) score.autoBeam(built.notes, { groups });
  }

  const voice = score.voice(built.items, { time: timeSignature });
  return { notes: built.notes, voice };
}

export function renderOrdinaryMeasure(options: RenderOrdinaryMeasureOptions): RenderOrdinaryMeasureResult {
  const display = options.display ?? ORDINARY_MEASURE_DISPLAY;
  const paddingX = options.paddingX ?? 0;
  const paddingY = options.paddingY ?? 10;
  const { context, spaceBetweenStaves, width: edgeWidth } = options;
  const svgWidth = Math.ceil(edgeWidth + paddingX);
  const provisionalHeight = 240;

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

  const system = factory.System({
    x: paddingX,
    y: paddingY,
    width: edgeWidth,
    spaceBetweenStaves,
  });

  const allVoices: Voice[] = [];
  const hands: Array<{ measure: SerializableMeasureSpec; clef: string }> = [
    { measure: options.trebleMeasure, clef: context.trebleClef },
    { measure: options.bassMeasure, clef: context.bassClef },
  ];

  for (const { measure, clef } of hands) {
    const built = measure.voices.map((v) => makeVoiceFromSpec(factory, score, v, clef, context.timeSignature));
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
    Accidental.applyAccidentals(
      built.map((b) => b.voice),
      context.key
    );
    allVoices.push(...built.map((b) => b.voice));
  }

  if (display.showBrace) system.addConnector('brace');
  if (display.showRightBarline) system.addConnector('singleRight');

  factory.draw();

  const bb = system.getBoundingBox();
  const height = Math.ceil((bb?.getH() ?? 180) + paddingY + 12);
  if (height !== provisionalHeight) host.resize(svgWidth, height);

  const durationTicks = allVoices[0]?.getTicksUsed().value() ?? 0;
  return { host, width: svgWidth, height, voices: allVoices, durationTicks };
}
