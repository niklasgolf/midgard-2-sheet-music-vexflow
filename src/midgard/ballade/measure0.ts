/**
 * Measure 0 (Type A) for Chopin Ballade No. 3 — signatures only.
 * Engraving uses VexFlow 5.11.0 Stave / Clef / KeySignature / TimeSignature / StaveConnector.
 *
 * Consumes zero musical time. No notes, rests, or closing barline.
 * Width is derived from begin-modifier packing (getNoteStartX).
 */

import { Factory, MeasureHost, Stave } from '../engine';
import type { SVGContext } from '../engine';
import { system1SpaceBetweenStaves } from './bars';
import {
  BALLADE_OPENING_CONTEXT,
  MEASURE_0_DISPLAY,
  type MeasureContext,
  type MeasureDisplayOptions,
} from './context';

export interface RenderMeasure0Options {
  parent: HTMLElement;
  context?: MeasureContext;
  display?: MeasureDisplayOptions;
  /** Left inset so the piano brace is not clipped (brace draws left of stave X). */
  paddingX?: number;
  paddingY?: number;
}

export interface RenderMeasure0Result {
  host: MeasureHost;
  /** Full SVG CSS width. */
  width: number;
  height: number;
  /** Stave/system content width (from origin through signature packing + end pad). */
  contentWidth: number;
  context: MeasureContext;
  /** Musical duration in ticks — always 0 for Type A Measure 0. */
  durationTicks: number;
}

function buildSignatureSystem(
  factory: Factory,
  ctx: SVGContext,
  params: {
    x: number;
    y: number;
    width: number;
    spaceBetweenStaves: number;
    context: MeasureContext;
    display: MeasureDisplayOptions;
  }
) {
  const system = factory.System({
    x: params.x,
    y: params.y,
    width: params.width,
    spaceBetweenStaves: params.spaceBetweenStaves,
    noPadding: true,
  });

  const treble = system
    .addStave({
      voices: [],
      options: {
        leftBar: params.display.showLeftBarline,
        rightBar: params.display.showRightBarline,
      },
    })
    .setContext(ctx);
  const bass = system
    .addStave({
      voices: [],
      options: {
        leftBar: params.display.showLeftBarline,
        rightBar: params.display.showRightBarline,
      },
    })
    .setContext(ctx);

  if (params.display.showClefs) {
    treble.addClef(params.context.trebleClef);
    bass.addClef(params.context.bassClef);
  }
  if (params.display.showKeySignature) {
    treble.addKeySignature(params.context.key);
    bass.addKeySignature(params.context.key);
  }
  if (params.display.showTimeSignature) {
    treble.addTimeSignature(params.context.timeSignature);
    bass.addTimeSignature(params.context.timeSignature);
  }
  if (params.display.showBrace) {
    system.addConnector('brace');
  }

  return { system, treble, bass };
}

/**
 * Render Type A Measure 0 into its own DIV/SVG.
 */
export function renderMeasure0(options: RenderMeasure0Options): RenderMeasure0Result {
  const context = options.context ?? BALLADE_OPENING_CONTEXT;
  const display = options.display ?? MEASURE_0_DISPLAY;
  // Brace extends ~24px left of stave X (width 12 * 2 in StaveConnector BRACE).
  const paddingX = options.paddingX ?? 28;
  const paddingY = options.paddingY ?? 10;
  const spaceBetweenStaves = system1SpaceBetweenStaves();

  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: 0,
    width: 400,
    height: 240,
    background: '#ffffff',
  });

  const ctx = host.getContext() as SVGContext;
  ctx.clear();

  // Pass 1: pack begin modifiers on a generous temporary width.
  const factory1 = new Factory({
    renderer: { elementId: null, width: 400, height: 240 },
  });
  factory1.setContext(ctx);

  const tempWidth = 360;
  const pass1 = buildSignatureSystem(factory1, ctx, {
    x: paddingX,
    y: paddingY,
    width: tempWidth,
    spaceBetweenStaves,
    context,
    display,
  });
  pass1.system.setContext(ctx).format();

  const startX = Math.max(pass1.treble.getNoteStartX(), pass1.bass.getNoteStartX());
  const contentWidth = startX - paddingX + Stave.rightPadding;
  const svgWidth = Math.ceil(contentWidth + paddingX);
  const bb = pass1.system.getBoundingBox();
  const svgHeight = Math.ceil((bb?.getH() ?? 180) + paddingY + 12);

  host.resize(svgWidth, svgHeight);
  ctx.clear();

  // Pass 2: redraw into correctly sized SVG with content-derived width.
  const factory2 = new Factory({
    renderer: { elementId: null, width: svgWidth, height: svgHeight },
  });
  factory2.setContext(ctx);

  buildSignatureSystem(factory2, ctx, {
    x: paddingX,
    y: paddingY,
    width: contentWidth,
    spaceBetweenStaves,
    context,
    display,
  });
  factory2.draw();

  return {
    host,
    width: svgWidth,
    height: svgHeight,
    contentWidth,
    context,
    durationTicks: 0,
  };
}
