// Copyright (c) 2023-present VexFlow contributors: https://github.com/vexflow/vexflow/graphs/contributors
// Font parsing, loading, and CSS helpers.
// MIT License
// Adapted for midGard Sheet Music v2 from VexFlow 5.11.0.

import { Metrics } from './metrics';
import { TextMetricsCache } from './textmetricscache';
import { RuntimeError } from './util';

export interface FontInfo {
  /** CSS font-family, e.g., 'Arial', 'Helvetica Neue, Arial, sans-serif', 'Times, serif' */
  family?: string;

  /**
   * CSS font-size (e.g., '10pt', '12px').
   * For backwards compatibility with 3.0.9, plain numbers are assumed to be specified in 'pt'.
   */
  size?: number | string;

  /** `bold` or a number (e.g., 900) as inspired by CSS font-weight. */
  weight?: string | number;

  /** `italic` as inspired by CSS font-style. */
  style?: string;
}

/** String-const stand-in for VF's FontWeight enum (erasableSyntaxOnly). */
export const FontWeight = {
  NORMAL: 'normal',
  BOLD: 'bold',
} as const;

/** String-const stand-in for VF's FontStyle enum (erasableSyntaxOnly). */
export const FontStyle = {
  NORMAL: 'normal',
  ITALIC: 'italic',
} as const;

// Internal <span></span> element for parsing CSS font shorthand strings.
let fontParser: HTMLSpanElement | undefined;

export class Font {
  /** Known text faces. Custom faces can be selected with VexFlow.setTextFonts(). */
  static TEXT_FONT_NAMES = [
    'Academico',
    'Edwin',
    'Bravura Text',
    'Finale Ash Text',
    'Finale Broadway Text',
    'Finale Jazz Text',
    'Finale Maestro Text',
    'Gootville Text',
    'Leland Text',
    'MuseJazz Text',
    'Nepomuk',
    'Petaluma Script',
    'Petaluma Text',
    'Roboto Slab',
    'Sebastian Text',
  ];

  /**
   * CDN-relative font paths (VexFlow 5.11.0). midGard loads Bravura locally via
   * `ensureBravuraReady`; these entries keep the VF loadFonts surface intact.
   */
  static HOST_URL = 'https://cdn.jsdelivr.net/npm/@vexflow-fonts/';
  static FILES: Record<string, string> = {
    Academico: 'academico/academico.woff2',
    Bravura: 'bravura/bravura.woff2',
    'Bravura Text': 'bravuratext/bravuratext.woff2',
    Edwin: 'edwin/edwin-roman.woff2',
    Petaluma: 'petaluma/petaluma.woff2',
    'Petaluma Script': 'petalumascript/petalumascript.woff2',
    'Petaluma Text': 'petalumatext/petalumatext.woff2',
  };

  // CSS Font Sizes: 36pt == 48px == 3em == 300% == 0.5in
  /** Given a length (for units: pt, px, em, %, in, mm, cm) what is the scale factor to convert it to px? */
  static scaleToPxFrom: Record<string, number> = {
    pt: 4 / 3,
    px: 1,
    em: 16,
    '%': 4 / 25,
    in: 96,
    mm: 96 / 25.4,
    cm: 96 / 2.54,
  };

  /**
   * @param fontSize a font size to convert. Can be specified as a CSS length string (e.g., '16pt', '1em')
   * or as a number (the unit is assumed to be 'pt'). See `Font.scaleToPxFrom` for the supported
   * units (e.g., pt, em, %).
   * @returns the number of pixels that is equivalent to `fontSize`
   */
  static convertSizeToPixelValue(fontSize: string | number): number {
    if (typeof fontSize === 'number') {
      return fontSize * Font.scaleToPxFrom.pt;
    } else {
      const value = parseFloat(fontSize);
      if (isNaN(value)) {
        return 0;
      }
      const unit = fontSize.replace(/[\d.\s]/g, '').toLowerCase();
      const conversionFactor = Font.scaleToPxFrom[unit] ?? 1;
      return value * conversionFactor;
    }
  }

  static convertSizeToPointValue(fontSize: string | number): number {
    if (typeof fontSize === 'number') {
      return fontSize;
    } else {
      const value = parseFloat(fontSize);
      if (isNaN(value)) {
        return 0;
      }
      const unit = fontSize.replace(/[\d.\s]/g, '').toLowerCase();
      const conversionFactor = (Font.scaleToPxFrom[unit] ?? 1) / Font.scaleToPxFrom.pt;
      return value * conversionFactor;
    }
  }

  /**
   * @returns the `size` field will include the units (e.g., '12pt', '16px').
   */
  static validate(
    f?: string | FontInfo,
    size?: string | number,
    weight?: string | number,
    style?: string
  ): Required<FontInfo> {
    if (typeof f === 'string' && size === undefined && weight === undefined && style === undefined) {
      return Font.fromCSSString(f);
    }

    let family: string | undefined;
    if (typeof f === 'object') {
      family = f.family;
      size = f.size;
      weight = f.weight;
      style = f.style;
    } else {
      family = f;
    }

    family = family ?? (Metrics.get('fontFamily') as string);
    size = size ?? Metrics.get('fontSize') + 'pt';
    weight = weight ?? FontWeight.NORMAL;
    style = style ?? FontStyle.NORMAL;

    if (weight === '') {
      weight = FontWeight.NORMAL;
    }
    if (style === '') {
      style = FontStyle.NORMAL;
    }

    if (typeof size === 'number') {
      size = `${size}pt`;
    }

    if (typeof weight === 'number') {
      weight = weight.toString();
    }

    return { family, size, weight, style };
  }

  /**
   * @param cssFontShorthand a string formatted as CSS font shorthand (e.g., 'italic bold 15pt Arial').
   */
  static fromCSSString(cssFontShorthand: string): Required<FontInfo> {
    if (!fontParser) {
      fontParser = document.createElement('span');
    }
    fontParser.style.font = cssFontShorthand;
    const { fontFamily, fontSize, fontWeight, fontStyle } = fontParser.style;
    return { family: fontFamily, size: fontSize, weight: fontWeight, style: fontStyle };
  }

  /**
   * @returns a CSS font shorthand string of the form `italic bold 16pt Arial`.
   */
  static toCSSString(fontInfo?: FontInfo): string {
    if (!fontInfo) {
      return '';
    }

    let style: string;
    const st = fontInfo.style;
    if (st === FontStyle.NORMAL || st === '' || st === undefined) {
      style = '';
    } else {
      style = st.trim() + ' ';
    }

    let weight: string;
    const wt = fontInfo.weight;
    if (wt === FontWeight.NORMAL || wt === '' || wt === undefined) {
      weight = '';
    } else if (typeof wt === 'number') {
      weight = wt + ' ';
    } else {
      weight = wt.trim() + ' ';
    }

    let size: string;
    const sz = fontInfo.size;
    if (sz === undefined) {
      size = Metrics.get('fontSize') + 'pt';
    } else if (typeof sz === 'number') {
      size = sz + 'pt ';
    } else {
      size = sz.trim() + ' ';
    }

    const family: string = fontInfo.family ?? Metrics.get('fontFamily');

    return `${style}${weight}${size}${family}`;
  }

  static scaleSize<T extends number | string>(fontSize: T, scaleFactor: number): T {
    if (typeof fontSize === 'number') {
      return (fontSize * scaleFactor) as T;
    } else {
      const value = parseFloat(fontSize);
      const unit = fontSize.replace(/[\d.\s]/g, '');
      return `${value * scaleFactor}${unit}` as T;
    }
  }

  static isBold(weight?: string | number): boolean {
    if (!weight) {
      return false;
    } else if (typeof weight === 'number') {
      return weight >= 600;
    } else {
      const parsedWeight = parseInt(weight, 10);
      if (isNaN(parsedWeight)) {
        return weight.toLowerCase() === 'bold';
      } else {
        return parsedWeight >= 600;
      }
    }
  }

  static isItalic(style?: string): boolean {
    if (!style) {
      return false;
    } else {
      return style.toLowerCase() === FontStyle.ITALIC;
    }
  }

  /**
   * This method is asynchronous; wait for the font before measuring or drawing.
   *
   * @param fontName CSS family name (e.g. 'Bravura')
   * @param url Absolute/relative URL or data URI for the woff2/otf file
   * @param descriptors FontFace descriptors
   */
  static async load(fontName: string, url?: string, descriptors?: Record<string, string>): Promise<FontFace> {
    if (typeof FontFace === 'undefined') {
      return Promise.reject(new Error('FontFace API is not available in this environment. Cannot load fonts.'));
    }

    if (url === undefined) {
      const path = Font.FILES[fontName];
      if (!path) {
        return Promise.reject(new Error(`Font ${fontName} not found in Font.FILES`));
      }
      url = Font.HOST_URL + path;
    }

    const fontFace = new FontFace(fontName, `url(${url})`, descriptors);
    const fontFaceLoadPromise = fontFace.load();

    let fontFaceSet: FontFaceSet | undefined;
    if (typeof document !== 'undefined') {
      fontFaceSet = document.fonts;
    }
    fontFaceSet?.add(fontFace);
    TextMetricsCache.clear();
    return fontFaceLoadPromise
      .catch((cause: unknown) => {
        throw new RuntimeError(
          'FontLoadFailed',
          'Could not load font "' + fontName + '". Check the font file, network response and CORS policy. ' + String(cause)
        );
      })
      .finally(() => TextMetricsCache.clear());
  }
}
