/**
 * @deprecated Prefer engraving.renderSignaturesMeasure0 via songEngraver.
 * Thin Ballade-compatible wrapper for Phase B verify imports.
 */

import { renderSignaturesMeasure0 } from '../engraving/measure0';
import { system1SpaceBetweenStaves } from './bars';
import { BALLADE_OPENING_CONTEXT, MEASURE_0_DISPLAY, type MeasureContext, type MeasureDisplayOptions } from './context';

export type { RenderMeasure0Options, RenderMeasure0Result } from '../engraving/measure0';

export function renderMeasure0(options: {
  parent: HTMLElement;
  context?: MeasureContext;
  display?: MeasureDisplayOptions;
  paddingX?: number;
  paddingY?: number;
}) {
  return renderSignaturesMeasure0({
    parent: options.parent,
    context: options.context ?? BALLADE_OPENING_CONTEXT,
    display: options.display ?? MEASURE_0_DISPLAY,
    spaceBetweenStaves: system1SpaceBetweenStaves(),
    paddingX: options.paddingX,
    paddingY: options.paddingY,
  });
}
