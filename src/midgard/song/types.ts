/**
 * midGard Song document — exactly two top-level properties: header + music.
 * Music is a JSON-safe projection of VexFlow 5.11.0 EasyScoreCompositionSpec.
 */

/** Playing-copy choices used only by the midGard renderer. */
export interface MidgardEngravingOverrides {
  gracePlacements?: readonly {
    graceNoteIds: readonly string[];
    beforeNoteId: string;
  }[];
  leftwardBeamStarts?: readonly string[];
  hiddenRestIds?: readonly string[];
}

/** A change in the player's version of the score, keyed to a source notehead. */
interface PlayingVersionTarget {
  noteId: string;
  headIndex: number;
}

export interface OctaveRangeEdit {
  kind: 'octave-change';
  firstMeasure: number;
  lastMeasure: number;
  octaves: -1 | 1;
  exceptNoteIds?: readonly string[];
}

export type PlayingVersionEdit =
  | (PlayingVersionTarget & { kind: 'omit-notehead' })
  | (PlayingVersionTarget & { kind: 'add-notehead'; originalPitch: string; pitch: string; finger: '1' | '2' | '3' | '4' | '5' })
  | { kind: 'add-tie'; from: string; to: string; fromHead: number; toHead: number }
  | OctaveRangeEdit;

export interface SongTitleBlock {
  title: string;
  subtitle?: string;
  composer?: string;
  arranger?: string;
  transcriber?: string;
  tempo?: string;
}

/** Catalogue / library metadata — entirely midGard-owned. */
export interface SongHeader {
  /** Document / storage schema evolution. */
  schemaVersion: number;
  id: string;
  title: string;
  composer: string;
  opus?: string;
  compositionNumber?: string;
  /** midGard is piano-first; typically "piano". */
  instrument: string;
  /** ISO-8601 */
  createdAt: string;
  modifiedAt: string;
  keyHint?: string;
  timeSignatureHint?: string;
  tempoMarking?: string;
  titleBlock?: SongTitleBlock;
  valinorMeasuresPerColumn?: 3 | 4;
  dedication?: string;
  /**
   * Presentation layout: which measure numbers share each HTML row.
   * Measure 0 (signatures) is included when present. Not musical data.
   * Example Ballade page 1: [[0..6],[7..12],[13..16],[17..20],[21..24]].
   */
  measureRows: number[][];
  midgardEngraving?: MidgardEngravingOverrides;
  playingVersionEdits?: readonly PlayingVersionEdit[];
  extras?: Record<string, unknown>;
}

export interface SongSummary {
  id: string;
  title: string;
  composer: string;
  opus?: string;
  modifiedAt: string;
}

/** Staff state — mirrors EasyScoreStaffState. */
export interface EasyScoreStaffState {
  clef?: string;
  key?: string;
  time?: string;
  showTimeSignature?: boolean;
}

/** Typed grace group — mirrors composition.ts GraceGroupSpec (serializable). */
export interface GraceGroupSpec {
  side: 'before' | 'after';
  notes: readonly GracePitchSpec[];
  slur?: boolean;
  beam?: boolean;
}

export interface GracePitchSpec {
  keys: string[];
  duration: string;
  slash?: boolean;
  clef?: string;
  stemDirection?: number;
  /** Optional Song-level id (ties / attachments); not passed to VexFlow GraceNote. */
  id?: string;
  accidentals?: readonly { index: number; type: string; cautionary?: boolean }[];
}

/** JSON-safe StaveNoteStruct subset used in compositions. */
export interface SerializableStaveNoteStruct {
  keys?: string[];
  duration: string;
  dots?: number;
  type?: string;
  clef?: string;
  stemDirection?: number;
  autoStem?: boolean;
  alignCenter?: boolean;
  octaveShift?: number;
  strokePx?: number;
  restLine?: number;
  heads?: readonly {
    key: string;
    fingering?: { finger: string; position: 'above' | 'below' | 'left' | 'right' };
    accidental?: 'force' | 'cautionary';
  }[];
  [key: string]: unknown;
}

/**
 * EasyScoreContent without Tickable instances.
 * One voice uses either a string OR a content array — never both.
 */
export type SerializableEasyScoreContent =
  | string
  | SerializableStaveNoteStruct
  | {
      note: SerializableStaveNoteStruct;
      id?: string;
      stave?: string;
      grace?: GraceGroupSpec;
    }
  | { skip: string | { duration: string; dots?: number }; id?: string }
  | {
      direction: {
        text: string;
        duration?: string;
        dots?: number;
        line?: number;
        align?: 'left' | 'center' | 'right';
        anchor?: 'beat' | 'start' | 'end';
        font?: Record<string, unknown>;
      };
      id?: string;
    }
  | { change: EasyScoreStaffState };

export interface SerializableVoiceSpec {
  notes: string | readonly SerializableEasyScoreContent[];
  stem?: 'auto' | 'up' | 'down';
  /**
   * Per-note stem overrides applied after EasyScore builds the voice
   * (e.g. Ballade M14 flourish: voice stem up, first octave stems down).
   */
  stemOverrides?: readonly {
    index: number;
    direction: 'up' | 'down';
    length?: number;
  }[];
  autoBeam?: boolean | { groups?: Array<string | { n: number; d: number }>; autoStem?: boolean; beamRests?: boolean };
  beams?: readonly {
    start: number;
    count: number;
    flatBeams?: boolean;
    showStemlets?: boolean;
    frenchBeams?: boolean;
    feathered?: string;
  }[];
  /**
   * Local tuplets: `start`/`count` select timed notes; `options.numNotes`:`options.notesOccupied`
   * is the rational ratio applied to each member’s ticks (VF Tuplet).
   */
  tuplets?: readonly {
    start: number;
    count: number;
    options?: { numNotes?: number; notesOccupied?: number; bracketed?: boolean; ratioed?: boolean; location?: number };
  }[];
}

export interface SerializableMeasureSpec extends EasyScoreStaffState {
  voices: readonly SerializableVoiceSpec[];
  /**
   * Pickup actual fill as a VF Voice meter string (`numBeats/beatValue`), e.g. `1/8`.
   * Displayed stave meter remains `time`. Not an EasyScore duration letter.
   */
  span?: string;
  endBarline?: number | string;
  instrument?: { name: string; shortName?: string };
}

export interface SerializableStaveSpec extends EasyScoreStaffState {
  id: string;
  name?: string;
  shortName?: string;
  kind?: 'stave' | 'tab';
  spaceAbove?: number;
  spaceBelow?: number;
  measures: readonly SerializableMeasureSpec[];
}

/** Compose-level span (EasyScoreSpanSpec). */
export type SerializableComposeSpan =
  | {
      kind: 'tie';
      from?: string;
      to?: string;
      firstIndexes?: number[];
      lastIndexes?: number[];
      text?: string;
    }
  | {
      kind: 'curve';
      from?: string;
      to?: string;
      options?: Record<string, unknown>;
    }
  | {
      kind: 'hairpin';
      from: string;
      to: string;
      type: number;
      options?: Record<string, unknown>;
    };

/** Continuous span kinds from continuousspan.ts. */
export type ContinuousSpanKind =
  | 'beam'
  | 'tie'
  | 'slur'
  | 'glissando'
  | 'crescendo'
  | 'diminuendo'
  | 'pedal'
  | 'lyric'
  | 'hyphen'
  | 'volta'
  | 'ottava'
  | 'trill'
  | 'tuplet'
  | 'palmMute';

export interface SerializableContinuousSpan {
  kind: ContinuousSpanKind;
  id: string;
  from: string;
  to: string;
  side?: 'above' | 'below';
  text?: string;
  fromHead?: number;
  toHead?: number;
  pedalStyle?: 'text' | 'bracket';
  flared?: boolean;
  wavy?: boolean;
  halfDashed?: boolean;
  dashed?: boolean;
  niente?: boolean;
  labelFontSize?: number;
}

export interface SerializableInlineOssia {
  id: string;
  at: string;
  notes: string;
  clef?: string;
  label?: string;
  scale?: number;
  side?: 'above' | 'below';
  beam?: boolean;
  /** midGard: ornament/articulation data for ossia notes (not in VF InlineOssia). */
  noteMarks?: readonly { noteIndex: number; kind: 'ornament' | 'articulation'; type: string; position?: string }[];
}

export interface SerializableContinuousOptions {
  measureNumbers?: boolean;
  courtesy?: boolean;
  hideEmptyStaves?: boolean;
  compressRests?: boolean;
  independentMeters?: boolean;
  mode?: 'balanced' | 'greedy';
  textLanes?: 'system';
  verticalSpacing?: 'profile' | 'envelope';
  groups?: readonly { first: string; last: string; type: 'brace' | 'bracket'; barlines?: boolean }[];
  spans?: readonly SerializableContinuousSpan[];
  ossias?: readonly SerializableInlineOssia[];
  tuplets?: readonly {
    id: string;
    members: readonly string[];
    numNotes: number;
    notesOccupied: number;
    side?: 'above' | 'below';
  }[];
  splitChords?: readonly { id: string; upper: string; lower: string }[];
  boundaries?: readonly {
    measure: number;
    breakBefore?: 'force' | 'keep';
    rehearsal?: string;
    repeatStart?: boolean;
    repeatEnd?: boolean;
    keepRest?: boolean;
  }[];
}

/** Strongly typed note attachments for Spec gaps (Stroke / Tremolo / …). */
export type NoteAttachment =
  | {
      noteId: string;
      kind: 'stroke';
      /** VF Stroke.Type name or numeric code. */
      strokeType: 'ARPEGGIO_DIRECTIONLESS' | 'ARPEGGIO_UP' | 'ARPEGGIO_DOWN' | 'ROLL_UP' | 'ROLL_DOWN' | number;
      allVoices?: boolean;
      headIndex?: number;
    }
  | {
      noteId: string;
      kind: 'tremolo';
      strokes: number;
      headIndex?: number;
    }
  | {
      noteId: string;
      kind: 'fingering';
      finger: string;
      position: 'above' | 'below' | 'left' | 'right';
      headIndex?: number;
    }
  | {
      noteId: string;
      kind: 'articulation';
      type: string;
      position?: 'above' | 'below';
      headIndex?: number;
    }
  | {
      noteId: string;
      kind: 'ornament';
      type: string;
      position?: string;
      auxiliaryPitch?: string;
      headIndex?: number;
    }
  | {
      noteId: string;
      kind: 'dynamic';
      text: string;
      position?: 'above' | 'below';
    }
  | {
      noteId: string;
      kind: 'expression';
      text: string;
      position?: 'above' | 'below';
      italic?: boolean;
    };

/**
 * Sparse per-head fingering in the saved Song (IndexedDB).
 * originalFinger omit/missing → 0; userFinger omit → unset (not the same as 0).
 * @see ./fingering.ts for resolve / write helpers.
 */
export interface HeadFingering {
  noteId: string;
  headIndex: number;
  originalFinger?: 0 | 1 | 2 | 3 | 4 | 5;
  userFinger?: 0 | 1 | 2 | 3 | 4 | 5;
  /** musicxml | legacy-seed | none — never invent MusicXML when unknown. */
  originalProvenance?: 'musicxml' | 'legacy-seed' | 'none';
}

export interface SerializableCompositionSpec {
  staves: readonly SerializableStaveSpec[];
  continuous?: SerializableContinuousOptions;
  spans?: readonly SerializableComposeSpan[];
  stemPolicy?: 'active-voices';
  accidentals?: 'literal' | 'key-aware';
  graceAccidentals?: 'explicit' | 'ordered';
  signatures?: 'changes' | 'every-measure';
  crossMeasureSpans?: 'reject' | 'manual';
  noteAttachments?: readonly NoteAttachment[];
  /**
   * Canonical fingering store (original + user). Sparse.
   * Legacy noteAttachments kind:'fingering' may still exist for multi-digit glyphs.
   */
  fingerings?: readonly HeadFingering[];
  sheet?: Record<string, unknown>;
  system?: Record<string, unknown>;
}

export type Measure0Policy =
  | { kind: 'signatures-only' }
  | {
      kind: 'anacrusis';
      /** Index into each stave’s measures array (default 0). Duration = that measure’s span. */
      compositionMeasureIndex?: number;
    };

export interface SongMusic {
  composition: SerializableCompositionSpec;
  measure0: Measure0Policy;
}

/** Exactly two top-level properties. */
export interface Song {
  header: SongHeader;
  music: SongMusic;
}

/**
 * v2: required `header.measureRows`.
 * v3: optional composition.fingerings[] (original + user); legacy attachments migrated.
 */
export const SONG_SCHEMA_VERSION = 3;
