/**
 * Temporary MusicXML intermediate representation (Phase G2).
 * Translation stage only — not a permanent midGard Song schema.
 */

import type { Rational } from './rational';

export interface MusicXmlPitchIR {
  /** A–G */
  step: string;
  /** Semitone alteration from MusicXML `<alter>` (0 if absent). */
  alter: number;
  /** MusicXML octave (C4 = middle C). */
  octave: number;
}

export interface MusicXmlClefIR {
  staff: number;
  sign: string;
  line: number;
  octaveChange?: number;
}

export interface MusicXmlAttributesIR {
  /** Cursor position (whole notes from measure start) where these attributes apply. */
  at: Rational;
  divisions?: number;
  keyFifths?: number;
  keyMode?: string;
  timeBeats?: number;
  timeBeatType?: number;
  staves?: number;
  clefs: MusicXmlClefIR[];
}

export interface MusicXmlTimeModificationIR {
  actualNotes: number;
  normalNotes: number;
}

export interface MusicXmlNoteEventIR {
  kind: 'note' | 'rest';
  /** MusicXML `<staff>` (1-based). Defaults to 1 when omitted. */
  staff: number;
  /** MusicXML `<voice>` text as written (not remapped). */
  voice: string;
  /** Onset from measure start, whole notes (exact rational). */
  onset: Rational;
  /** Sounding / timeline duration in whole notes. Grace notes use type-derived length but do not advance the cursor. */
  duration: Rational;
  /** Raw `<duration>` integer when present. */
  durationDivisions: number | null;
  /** `divisions` value active when the note was read. */
  divisions: number;
  /** Graphical `<type>` when present. */
  type: string | null;
  dots: number;
  /** True when `<chord/>` — shares prior note onset; does not advance cursor. */
  chord: boolean;
  grace: boolean;
  graceSlash: boolean;
  pitch: MusicXmlPitchIR | null;
  tieStart: boolean;
  tieStop: boolean;
  timeModification: MusicXmlTimeModificationIR | null;
  stem: string | null;
  /**
   * MusicXML `<notations><technical><fingering>` digit 1–5 when unambiguously
   * expressible. Null when absent or unsupported (alternates / substitutions).
   */
  fingering: number | null;
  /** True when a fingering-like marking was present but could not be stored as 1–5. */
  fingeringUnsupported: boolean;
}

export interface MusicXmlMeasureIR {
  /** Document order (0-based). */
  index: number;
  /** MusicXML `number` attribute (may be "0"). */
  number: string;
  /** `implicit="yes"` — typically a pickup / Type B anacrusis candidate. */
  implicit: boolean;
  attributes: MusicXmlAttributesIR[];
  events: MusicXmlNoteEventIR[];
  /**
   * Highest cursor position reached (whole notes).
   * For a normal 2/4 bar with divisions=12 this is 1/2.
   */
  timelineEnd: Rational;
  /** Constructs seen but not fully modelled beyond flags / recording. */
  unsupported: string[];
}

export interface MusicXmlPartIR {
  id: string;
  name: string | null;
  abbreviation: string | null;
  measures: MusicXmlMeasureIR[];
}

export interface MusicXmlScoreIR {
  version: string | null;
  title: string | null;
  composer: string | null;
  parts: MusicXmlPartIR[];
  warnings: string[];
  /** Distinct unsupported construct tags collected across the score. */
  unsupportedSummary: string[];
}

export interface MxlExtractionResult {
  rootfilePath: string;
  xmlText: string;
  entryPaths: string[];
  warnings: string[];
}
