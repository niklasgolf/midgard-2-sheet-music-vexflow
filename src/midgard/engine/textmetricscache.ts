// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0.
//
// midGard SVG-only adaptation:
// Original TextMetricsCache measured via CanvasRenderingContext2D / OffscreenCanvas.
// This implementation measures with a hidden SVG <text> element for advance width,
// and uses precomputed Bravura ink metrics for actualBoundingBox* (Canvas-compatible).
//
// Why: SVG <text>.getBBox() for Bravura returns the font em-box (matches Canvas
// fontBoundingBoxAscent/Descent ≈ 2em), NOT glyph ink (Canvas actualBoundingBox*).
// StemmableNote.getStemExtension() extends stems when flag.getHeight() exceeds
// Stem.HEIGHT — using em-box height (~160px at 30pt) produced enormous stems.

import { Font } from './font';
import { bravuraInkForCodePoint } from './fonts/bravuraInkMetrics';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Canvas-compatible text metrics produced by SVG + Bravura ink tables. */
export type SvgTextMetrics = Readonly<{
  width: number;
  actualBoundingBoxLeft: number;
  actualBoundingBoxRight: number;
  actualBoundingBoxAscent: number;
  actualBoundingBoxDescent: number;
  fontBoundingBoxAscent: number;
  fontBoundingBoxDescent: number;
  emHeightAscent: number;
  emHeightDescent: number;
  hangingBaseline: number;
  alphabeticBaseline: number;
  ideographicBaseline: number;
}>;

/**
 * Bounded, shared SVG text measurements.
 * No Canvas or OffscreenCanvas is created at runtime.
 */
export class TextMetricsCache {
  private static readonly maxEntries = 2048;
  private static readonly maxKeyLength = 4096;
  private static entries = new Map<string, SvgTextMetrics>();
  private static fonts?: FontFaceSet;
  private static fontCount?: number;
  private static fontStatus?: FontFaceSetLoadStatus;
  private static readonly onFontsChanged = () => TextMetricsCache.clear();

  /** Hidden SVG host used only for measurement (never painted as sheet music). */
  private static host?: SVGSVGElement;
  private static textNode?: SVGTextElement;

  static clear(): void {
    this.entries.clear();
  }

  private static fontsReady(): boolean {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts !== this.fonts) {
      for (const type of ['loading', 'loadingdone', 'loadingerror'] as const) {
        this.fonts?.removeEventListener(type, this.onFontsChanged);
        fonts?.addEventListener(type, this.onFontsChanged);
      }
      this.fonts = fonts;
      this.clear();
    }
    if (fonts?.size !== this.fontCount || fonts?.status !== this.fontStatus) {
      this.fontCount = fonts?.size;
      this.fontStatus = fonts?.status;
      this.clear();
    }
    return fonts?.status !== 'loading';
  }

  private static ensureProbe(): { svg: SVGSVGElement; text: SVGTextElement } {
    if (!this.host || !this.textNode) {
      if (typeof document === 'undefined') {
        throw new Error('TextMetricsCache requires a document for SVG measurement.');
      }
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.style.position = 'absolute';
      svg.style.left = '-100000px';
      svg.style.top = '-100000px';
      svg.style.overflow = 'hidden';
      svg.setAttribute('aria-hidden', 'true');

      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('x', '0');
      text.setAttribute('y', '0');
      // Alphabetic baseline matches Canvas measureText's default textBaseline 'alphabetic'.
      text.setAttribute('dominant-baseline', 'alphabetic');
      text.setAttribute('text-anchor', 'start');
      svg.appendChild(text);
      document.body.appendChild(svg);

      this.host = svg;
      this.textNode = text;
    }
    return { svg: this.host, text: this.textNode };
  }

  /** True when the CSS font stack is Bravura (music glyphs). */
  private static isBravuraFont(fontCSS: string): boolean {
    return /\bBravura\b/i.test(fontCSS);
  }

  /**
   * Ink metrics matching Canvas actualBoundingBox* for Bravura, scaled to `sizePx`.
   * Returns undefined if any character lacks a table entry (caller falls back).
   */
  private static bravuraInkMetrics(
    text: string,
    sizePx: number
  ): {
    ascent: number;
    descent: number;
    left: number;
    right: number;
    width: number;
  } | undefined {
    if (!text.length || !(sizePx > 0)) return undefined;

    let ascent = 0;
    let descent = 0;
    let width = 0;
    let left = 0;
    let right = 0;
    let i = 0;
    let index = 0;
    while (i < text.length) {
      const cp = text.codePointAt(i)!;
      const ink = bravuraInkForCodePoint(cp);
      if (!ink) return undefined;
      const [a, d, l, r, w] = ink;
      ascent = Math.max(ascent, a * sizePx);
      descent = Math.max(descent, d * sizePx);
      if (index === 0) left = l * sizePx;
      // right edge of the advance box for the last glyph (Canvas-like for single glyphs).
      right = width + r * sizePx;
      width += w * sizePx;
      i += cp > 0xffff ? 2 : 1;
      index += 1;
    }
    return { ascent, descent, left, right, width };
  }

  /**
   * Measure `text` with the given CSS font shorthand.
   * Returns fields named like Canvas TextMetrics for Element compatibility.
   */
  static measure(fontCSS: string, text: string): SvgTextMetrics {
    const cacheable = this.fontsReady();
    const key = JSON.stringify([fontCSS, text]);
    const cached = cacheable ? this.entries.get(key) : undefined;
    if (cached) {
      this.entries.delete(key);
      this.entries.set(key, cached);
      return cached;
    }

    const { text: node } = this.ensureProbe();
    node.setAttribute('font', ''); // clear shorthand if previously set via CSS
    node.style.font = fontCSS;
    const probeText = text.length > 0 ? text : ' ';
    node.textContent = probeText;

    // Force layout; getBBox requires the SVG to be in the document (ensureProbe attaches it).
    const bbox = node.getBBox();
    const advance = typeof node.getComputedTextLength === 'function' ? node.getComputedTextLength() : bbox.width;

    // SVG getBBox for Bravura matches Canvas fontBoundingBox* (em-box), not ink.
    const fontAscent = Math.max(0, -bbox.y);
    const fontDescent = Math.max(0, bbox.y + bbox.height);
    const fontLeft = Math.max(0, -bbox.x);
    const fontRight = Math.max(0, bbox.x + bbox.width);

    let ascent = fontAscent;
    let descent = fontDescent;
    let left = fontLeft;
    let right = fontRight;

    if (this.isBravuraFont(fontCSS) && text.length > 0) {
      const sizePx = Font.convertSizeToPixelValue(Font.validate(fontCSS).size);
      const ink = this.bravuraInkMetrics(text, sizePx);
      if (ink) {
        ascent = ink.ascent;
        descent = ink.descent;
        left = ink.left;
        // Prefer live advance for width (kerning); keep ink left/right for origin math.
        right = Math.max(ink.right, advance - left);
      }
    }

    const metrics: SvgTextMetrics = Object.freeze({
      width: advance,
      actualBoundingBoxLeft: left,
      actualBoundingBoxRight: right,
      actualBoundingBoxAscent: ascent,
      actualBoundingBoxDescent: descent,
      fontBoundingBoxAscent: fontAscent,
      fontBoundingBoxDescent: fontDescent,
      emHeightAscent: fontAscent,
      emHeightDescent: fontDescent,
      hangingBaseline: 0,
      alphabeticBaseline: 0,
      ideographicBaseline: 0,
    });

    if (cacheable && key.length <= this.maxKeyLength) {
      if (this.entries.size >= this.maxEntries) {
        this.entries.delete(this.entries.keys().next().value!);
      }
      this.entries.set(key, metrics);
    }
    return metrics;
  }
}
