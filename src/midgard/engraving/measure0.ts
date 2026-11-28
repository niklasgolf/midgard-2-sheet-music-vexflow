/**
 * Measure 0 (Type A signatures-only) — general Song engraver.
 */

import { Factory, MeasureHost, Stave } from '../engine';
import type { SVGContext } from '../engine';
import type { MeasureContext, MeasureDisplayOptions } from './context';
import { MEASURE_0_DISPLAY } from './context';

export interface RenderMeasure0Options {
  parent: HTMLElement;
  context: MeasureContext;
  display?: MeasureDisplayOptions;
  spaceBetweenStaves: number;
  paddingX?: number;
  paddingY?: number;
}

export interface RenderMeasure0Result {
  host: MeasureHost;
  width: number;
  height: number;
  contentWidth: number;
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

export function renderSignaturesMeasure0(options: RenderMeasure0Options): RenderMeasure0Result {
  const display = options.display ?? MEASURE_0_DISPLAY;
  const paddingX = options.paddingX ?? 28;
  const paddingY = options.paddingY ?? 10;
  const { context, spaceBetweenStaves } = options;

  const host = new MeasureHost({
    parent: options.parent,
    measureNumber: 0,
    width: 400,
    height: 240,
    background: '#ffffff',
  });

  const ctx = host.getContext() as SVGContext;
  ctx.clear();

  const factory1 = new Factory({
    renderer: { elementId: null, width: 400, height: 240 },
  });
  factory1.setContext(ctx);

  const pass1 = buildSignatureSystem(factory1, ctx, {
    x: paddingX,
    y: paddingY,
    width: 360,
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

  // Grow SVG to enclose clef/key ink that extends above the system origin.
  const fitted = host.fitToContent(4);

  return {
    host,
    width: fitted.width,
    height: fitted.height,
    contentWidth,
    durationTicks: 0,
  };
}
