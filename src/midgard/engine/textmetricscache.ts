// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0.
//
// midGard SVG-only adaptation:
// Original TextMetricsCache measured via CanvasRenderingContext2D / OffscreenCanvas.
// This implementation measures with a hidden SVG <text> element (getBBox + getComputedTextLength).
// Metric *field names* match the Canvas TextMetrics shape expected by Element.

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Canvas-compatible text metrics produced by SVG measurement. */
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
 * No Canvas or OffscreenCanvas is created.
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
    node.textContent = text.length > 0 ? text : ' ';

    // Force layout; getBBox requires the SVG to be in the document (ensureProbe attaches it).
    const bbox = node.getBBox();
    const advance = typeof node.getComputedTextLength === 'function' ? node.getComputedTextLength() : bbox.width;

    // With text at (0,0) and alphabetic baseline:
    // bbox.y is typically negative (extent above the baseline).
    const ascent = Math.max(0, -bbox.y);
    const descent = Math.max(0, bbox.y + bbox.height);
    const left = Math.max(0, -bbox.x);
    const right = Math.max(0, bbox.x + bbox.width);

    // SVG does not expose font bounding box / baseline tables like Canvas TextMetrics.
    // We approximate fontBoundingBox* with the ink box; see PHASE-A-REPORT.md.
    const metrics: SvgTextMetrics = Object.freeze({
      width: advance,
      actualBoundingBoxLeft: left,
      actualBoundingBoxRight: right,
      actualBoundingBoxAscent: ascent,
      actualBoundingBoxDescent: descent,
      fontBoundingBoxAscent: ascent,
      fontBoundingBoxDescent: descent,
      emHeightAscent: ascent,
      emHeightDescent: descent,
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
