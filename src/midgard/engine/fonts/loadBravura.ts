// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0 entry/vexflow-bravura.ts loading pattern.
//
// Bravura font software: Copyright © Steinberg Media Technologies GmbH — SIL OFL 1.1.
// See licenses/Bravura.txt

import { Font } from '../font';
import { Bravura } from './bravura';

let bravuraPromise: Promise<FontFace> | undefined;

/**
 * Load the embedded Bravura WOFF2 via FontFace (same approach as VF 5.11.0).
 * Safe to call multiple times; returns the same in-flight / completed promise.
 */
export function loadBravura(): Promise<FontFace> {
  if (!bravuraPromise) {
    bravuraPromise = Font.load('Bravura', Bravura, { display: 'block' });
  }
  return bravuraPromise;
}

/** Wait until Bravura is ready for measurement and drawing. */
export async function ensureBravuraReady(): Promise<void> {
  await loadBravura();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
}
