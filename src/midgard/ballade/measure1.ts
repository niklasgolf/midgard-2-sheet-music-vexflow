/**
 * Measure 1 (ordinary) for Chopin Ballade No. 3 — bars[0] music only.
 * Adapted from VexFlow 5.11.0 tests/scores/ballade.js makeVoice / measure for bar 1.
 *
 * Clefs, key, and time are known via MeasureContext but not redrawn.
 */

import { Accidental, Factory, Fraction, MeasureHost } from '../engine';
import type { SVGContext, Voice } from '../engine';
import { bars, balladeLayout, system1SpaceBetweenStaves } from './bars';
import {
  BALLADE_OPENING_CONTEXT,
  MEASURE_1_DISPLAY,
  type MeasureContext,
  type MeasureDisplayOptions,
} from './context';

export interface RenderMeasure1Options {
  parent: HTMLElement;
  context?: MeasureContext;
  display?: MeasureDisplayOptions;
  paddingX?: number;
  paddingY?: number;
  /**
   * System width for this ordinary measure.
   * Defaults to the Ballade first-edge span minus Measure 0's signature column,
   * so M0+M1 together approximate the upstream first-measure width.
   */
  width?: number;
  /** Signature-column width from Measure 0 (contentWidth), used when `width` is omitted. */
  measure0ContentWidth?: number;
}

export interface RenderMeasure1Result {
  host: MeasureHost;
  width: number;
  height: number;
  voices: Voice[];
  /** Total ticks used by the primary voice (should equal 6/8). */
  durationTicks: number;
}

function makeVoice(
  factory: Factory,
  score: ReturnType<Factory['EasyScore']>,
  music: string,
  clef: string,
  stem: string
) {
  // Ballade bar 1 has no inline clef / flourish; keep the full makeVoice shape for later bars.
  const [first] = music.split(' ;treble; ');
  const notes = score.notes(first, { clef, stem });
  score.autoBeam(notes, { groups: [new Fraction(3, 8)] });
  return { notes, voice: score.voice(notes, { time: '6/8' }) };
}

/** Upstream first measure edge span in scaled pixels (includes signatures). */
export function balladeFirstMeasureSpan(): number {
  const { scale, row1Edges } = balladeLayout;
  return (row1Edges[1] - row1Edges[0]) * scale;
}

/**
 * Render ordinary measure 1 into its own DIV/SVG.
 */
export function renderMeasure1(options: RenderMeasure1Options): RenderMeasure1Result {
  const context = options.context ?? BALLADE_OPENING_CONTEXT;
  const display = options.display ?? MEASURE_1_DISPLAY;
  const paddingX = options.paddingX ?? 0;
  const paddingY = options.paddingY ?? 10;
  const spaceBetweenStaves = system1SpaceBetweenStaves();

  const firstSpan = balladeFirstMeasureSpan();
  const edgeWidth =
    options.width ??
    Math.max(
      120,
      firstSpan - (options.measure0ContentWidth ?? 0)
    );

  const svgWidth = Math.ceil(edgeWidth + paddingX);
  const provisionalHeight = 240;

  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: 1,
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

  const bar = bars[0];
  const allVoices: Voice[] = [];

  [bar[0], bar[1]].forEach((music, hand) => {
    const clef = hand ? context.bassClef : context.trebleClef;
    const parts = Array.isArray(music) ? music : [music];
    // Bar 1: single voice per hand → stem 'auto' (matches ballade.js stem selection).
    const voices = parts.map((part) => makeVoice(factory, score, part, clef, 'auto'));
    const stave = system.addStave({
      voices: voices.map((v) => v.voice),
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
      voices.map((v) => v.voice),
      context.key
    );
    allVoices.push(...voices.map((v) => v.voice));
  });

  if (display.showBrace) {
    system.addConnector('brace');
  }
  // Continuous right barline across both staves (ballade.js measure()).
  if (display.showRightBarline) {
    system.addConnector('singleRight');
  }

  factory.draw();

  const bb = system.getBoundingBox();
  const height = Math.ceil((bb?.getH() ?? 180) + paddingY + 12);
  if (height !== provisionalHeight) {
    host.resize(svgWidth, height);
  }

  const durationTicks = allVoices[0]?.getTicksUsed().value() ?? 0;

  return { host, width: svgWidth, height, voices: allVoices, durationTicks };
}
