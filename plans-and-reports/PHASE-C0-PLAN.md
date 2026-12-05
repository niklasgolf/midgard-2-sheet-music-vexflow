# Phase C0 Plan — Song Database Architecture

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28 (final musical-data investigation)  
**Status:** Investigation only — awaiting approval before IndexedDB / SongRepository implementation  
**Audience:** Advanced classical pianists (Chopin-level piano scores as the benchmark)  
**Guiding principle:** The database stores the music. The engine creates the sheet music.

---

## Phase map

| Phase | Scope | Status |
|-------|--------|--------|
| **A** | SVG foundation, Bravura, MeasureHost | Completed |
| **B** | Measure 0 + Measure 1 engraving | Completed |
| **C0** | Song model, IndexedDB, SongRepository, song selection | **This plan** |
| **C1** | Progressive Measures 2–24 | Not started |
| **D** | Cross-measure connections, page layout | Not started |

---

## 0. Approved direction (from prior review)

| Decision | Status |
|----------|--------|
| midGard-owned `header` | Approved |
| Musical core = VF 5.11.0 `EasyScoreCompositionSpec` (JSON dialect) | Approved in principle |
| midGard Measure 0 architecture | Approved |
| Compile Ballade → composition (Fugue-style) | Approved |
| Stable ID-based references | Approved |
| IndexedDB via `SongRepository` | Approved |
| Exactly two Song top-level keys: `header` + `music` | **Confirmed this revision** (`schemaVersion` moves into `header`) |

This document completes the final pre-implementation investigation: advanced piano coverage, Ballade parity, independent-measure strategy, editing strategy, and revised C0 steps.

---

## 1. Design principle: exactly two parts

```ts
export interface Song {
  header: SongHeader; // midGard — includes schemaVersion
  music: SongMusic;   // VexFlow-aligned serializable music + justified midGard measure0
}
```

| Part | Ownership | Rule |
|------|-----------|------|
| **`header`** | midGard | Catalogue / library metadata. Free to evolve. No VF obligation. |
| **`music`** | VexFlow-aligned | Reconstructible piano notation. Prefer original VF 5.11.0 names, fields, and syntax. midGard additions only with explicit justification. |

**Never store:** executable JavaScript, CommitHooks, Factory/Voice/Stave instances, SVG/Canvas graphics, page pixel layouts as the source of musical truth.

---

## 2. Primary sources (VF 5.11.0)

| Topic | Path |
|-------|------|
| Composition types + `compose()` | `reference/vexflow-5.11.0/src/easyscore/composition.ts` |
| Continuous options / layout | `reference/vexflow-5.11.0/src/continuouslayout.ts` |
| Continuous span kinds | `reference/vexflow-5.11.0/src/continuousspan.ts` |
| Inline ossia / pedal signs | `reference/vexflow-5.11.0/src/anchoreddetail.ts` |
| Composition engraving hooks | `reference/vexflow-5.11.0/src/easyscore/engraving.ts` |
| EasyScore docs | `reference/vexflow-5.11.0/docs/easyscore.md` |
| Chord-head fingerings | `reference/vexflow-5.11.0/src/stavenote.ts` (`ChordHeadSpec`) |
| String fingering hook | `reference/vexflow-5.11.0/src/frethandfinger.ts` |
| Ballade (24 bars + decorate) | `reference/vexflow-5.11.0/tests/scores/ballade.js` |
| Fugue → composition compiler | `reference/vexflow-5.11.0/tests/scores/fugue.js` |
| Cross-staff typed notes | `reference/vexflow-5.11.0/tests/scores/prelude.js`, `tests/node/easyscore-tests.mjs` |
| Compose / continuous tests | `tests/node/easyscore-tests.mjs`, `tests/node/continuous-score-tests.mjs` |

**Official product fact** (`docs/easyscore.md`): EasyScore does **not** provide MusicXML import or a persistent editable score model. There is **no** official complete song file format — only construction APIs and demo-specific data.

---

## 3. What `EasyScoreCompositionSpec` actually is

Core types from `composition.ts` (abbreviated):

```ts
EasyScoreCompositionSpec {
  staves: EasyScoreStaveSpec[];
  continuous?: ContinuousOptions;   // pedals, slurs, ottava, trill spans, ossias, …
  spans?: EasyScoreSpanSpec[];      // tie | curve | hairpin by note id
  stemPolicy?: 'active-voices';
  accidentals?: 'literal' | 'key-aware';
  graceAccidentals?: 'explicit' | 'ordered';
  signatures?: 'changes' | 'every-measure';
  crossMeasureSpans?: 'reject' | 'manual';
  sheet?, system?, engraving?;      // layout / callbacks — mostly NOT for DB
}

EasyScoreVoiceSpec {
  notes: string | EasyScoreContent[];
  stem?, autoBeam?, beams?, tuplets?;
}

EasyScoreContent =
  | string
  | StaveNoteStruct
  | Tickable                         // runtime — FORBIDDEN in DB
  | { note: StaveNoteStruct; id?; stave?; grace? }
  | { tab: … }                       // out of midGard piano scope
  | { skip: string | NoteStruct; id? }
  | { direction: TextNoteStruct-ish; id? }
  | { change: EasyScoreStaffState }; // mid-measure clef/key/time
```

`ContinuousOptions` (`continuouslayout.ts`) adds serializable score-wide relationships:

- `spans: ContinuousSpan[]` — `beam | tie | slur | glissando | crescendo | diminuendo | pedal | lyric | hyphen | volta | ottava | trill | tuplet | palmMute`
- `tuplets` — continuous / cross-system tuplet member ID lists
- `ossias: InlineOssia[]` — `{ id, at, notes, clef?, label?, scale?, side?, beam? }`
- `splitChords`, `groups` (brace/bracket), `boundaries`, `independentMeters`, …

**Important distinction:** the general VexFlow engraving engine can draw almost anything via Factory constructors. **`EasyScoreCompositionSpec` only covers what the interfaces above accept.** Classification below respects that distinction.

---

## 4. Advanced piano notation compatibility matrix

**Legend**

| Class | Meaning |
|-------|---------|
| **A** | Directly expressible in `EasyScoreCompositionSpec` / `ContinuousOptions` / `EasyScoreSpanSpec` fields |
| **B** | Supported via typed `EasyScoreContent`, EasyScore string options, or documented extension mechanisms that remain data (not code) |
| **C** | Supported by lower-level VF APIs; needs an additional **serializable** midGard / JSON projection to store without JS |
| **D** | Not established / inadequate for Chopin-level needs with current Spec alone |

| Feature | Class | VF mechanism (source) | Notes for midGard piano |
|---------|-------|------------------------|-------------------------|
| Multiple independent voices per staff | **A** | `EasyScoreMeasureSpec.voices[]` | Ballade / Fugue multi-voice arrays → multiple voice specs |
| Complex chords | **A** / **B** | EasyScore `(Eb4 G4)/8`; typed `keys` / `heads` | Strings sufficient for most Chopin chords; `heads` when per-pitch marks needed |
| Cross-staff notes | **A** | `{ note, stave: 'other-staff-id' }` (`composition.ts`, prelude, easyscore-tests) | Piano grand-staff essential |
| Cross-staff beaming | **B** | Continuous `kind: 'beam'` and/or post-build beams; `stemPolicy: 'active-voices'` | Documented; needs IDs + continuous beam spans for cross-staff beams |
| Cross-staff slurs | **A** | Continuous `slur` / compose `curve` by note id; `fromHead`/`toHead` | Prefer continuous `slur` over Ballade index `Curve` |
| Nested tuplets | **A** | `voice.tuplets: [{ start, count, options }]` in array order (`docs/easyscore.md`) | Nested ratios via native `TupletOptions` |
| Polyrhythms / independent meters | **A** | Per-measure `time` / `span`; `continuous.independentMeters` | Different meters across staves; continuous tests cover this |
| Grace notes / grace groups | **A** | Typed `{ note, grace: { side, notes, slur?, beam? } }` | Ballade’s post-hoc `GraceNoteGroup` maps here |
| Trills / mordents / turns | **B** | Continuous `trill` span; EasyScore `[ornament="tr.above"]` via CommitHook (Fugue); `make.ornament` | Store ornament **data** in strings/options or typed modifiers; engine interprets known keys — do **not** store hooks |
| Mid-measure clef changes | **A** | `{ change: { clef } }` or EasyScore `;treble;` in strings | Ballade LH uses `;treble;` |
| Key / time signature changes | **A** | Measure/stave state + `{ change: { key, time } }` | |
| Overlapping slurs & ties | **A** | Multiple continuous / compose spans by id | Editor must allow many spans sharing endpoints |
| Ties to individual chord notes | **A** | `tie` with `firstIndexes` / `lastIndexes` or continuous `fromHead`/`toHead` | Ballade chord ties map cleanly |
| Complex pedal markings | **A** | Continuous `kind: 'pedal'` (`pedalStyle: 'text' \| 'bracket'`) | Prefer this over Ballade’s post-draw `PedalMarking` |
| Fingerings on chord notes | **B** | `ChordHeadSpec.fingering`; string `[fingerings="…"]` + `FretHandFinger.easyScoreHook` | Prefer typed `heads` for chord-specific digits (Ballade marks heads by index) |
| Ossia passages | **A** | `continuous.ossias: InlineOssia[]` (`anchoreddetail.ts`) | Ballade’s custom Canvas ossia → InlineOssia data |
| Dynamics & hairpins | **A** / **B** | Continuous `crescendo`/`diminuendo`; compose `hairpin`; timed `{ direction }` / TextDynamics; Fugue `[dynamic="mp"]` extension | Store dynamic **tokens** as data; avoid absolute Y baselines in DB |
| Expressive text (dolce, m.v., …) | **B** | Timed `{ direction: { text, … } }`; annotations via prepareNote/extension | Musical text = data; page title block ≠ music (see header / layout) |
| Stem direction overrides | **A** | `voice.stem`; typed `stemDirection` | |
| Manual & automatic beaming | **A** | `autoBeam`, `beams: [{ start, count, … }]` | |
| Invisible rhythmic spacers | **A** / **B** | `{ skip: 'q' }` (preferred); Ballade/Fugue `quiet`/`spacer` transparent rests via extension | Prefer **`skip`** in stored Spec; treat quiet/spacer as import aliases |
| Arpeggios | **C** | Factory `Stroke` / `make.stroke` (Ballade decorate); not a CompositionSpec field | Need serializable note attachment, e.g. midGard `modifiers` on typed notes or a small attachments table |
| Octave indications (8va/8vb) | **A** | Continuous `ottava` span; also clef `15ma`/`15mb` | |
| Tremolos | **C** | `make.tremolo` exists; not a first-class CompositionSpec field | Same pattern as arpeggios: serializable modifier attachment |
| Pickup measures | **A** | `EasyScoreMeasureSpec.span` vs displayed `time` | midGard Measure 0 **points at** this measure; does not duplicate duration |

### Chopin benchmark (capability, not import)

These works define the **target ceiling**. We do not import them in C0.

| Work | Stresses | Spec outlook |
|------|----------|--------------|
| Ballade No. 3, Op. 47 | Multi-voice, mid-measure clefs, fingerings, pedals, hairpins, grace, ossia, arpeggios, quiet spacers | **Representable** with composition + continuous + small C attachments for strokes |
| Ballade No. 4, Op. 52 | Extreme polyphony, nested rhythms, dense slurs/ties | Voices + nested tuplets + ID spans; editor ID stability critical |
| Étude Op. 10 No. 3 | Long phrasing, layered RH/LH, expressive hairpins | Continuous slurs/hairpins + directions |
| Étude Op. 25 No. 7 | Cello-like LH melody, cross-staff texture | Cross-staff notes + stemPolicy + continuous beams/slurs |
| Étude Op. 25 No. 11 (“Winter Wind”) | Fast figurations, polyrhythmic feel, octaves | Beaming + ottava + dense IDs |
| Scherzo No. 2, Op. 31 | Sudden contrasts, mid-piece meter/key changes, pedal | Measure state changes + pedal spans + dynamics |

**Verdict:** A piano-focused architecture based on `EasyScoreCompositionSpec` + `ContinuousOptions` is **adequate as the long-term musical core** for Chopin-level scores, provided we:

1. Persist continuous spans / ossias / pedals as **data**.  
2. Add a small **serializable modifier attachment** channel for Stroke/Tremolo-class marks (**C** → promoted into midGard music schema).  
3. Keep page layout and absolute baselines **out** of `music`.  
4. Do **not** rely on composition-specific executable engraving profiles as the permanent music store.

---

## 5. Complete Ballade conversion compatibility inventory

Source: `tests/scores/ballade.js` (24 measures). Separate **musical information**, **engraving instructions**, and **page layout**.

### 5.1 Inventory by original construct

| Original construct | Layer | Convert to composition? | Representation |
|--------------------|-------|-------------------------|----------------|
| `bars` (24 × [RH, LH], string / string[]) | **Music** | **Yes — complete** | Two staves (`treble`/`bass`), each measure’s voices from hand arrays |
| Multi-voice RH arrays (bars 3,5,19,20,23,24) | **Music** | **Yes** | Multiple `EasyScoreVoiceSpec` |
| `;treble;` mid-measure clefs (bars 9,13) | **Music** | **Yes** | Keep in EasyScore string **or** `{ change: { clef: 'treble' } }` |
| `[quiet="yes"]` rests | **Music** | **Yes** | Prefer `{ skip: … }` with same duration; quiet is Ballade extension |
| `makeVoice` / `measure` | **Engraving** | **No (not stored)** | midGard measure engraver orchestration |
| `rows` / `edges` / `width` / `height` / `scale` | **Page layout** | **No** | Future Phase D layout settings — not Song.music |
| `decorate` Curve slurs | **Music** | **Yes** | `continuous.spans` `kind: 'slur'` (or compose `curve`) with stable note IDs |
| `decorate` StaveTie (+ partial null ties at system breaks) | **Music** + **layout** | **Music yes; break splitting is layout** | Store full logical ties; fragment at system edges at draw time (Phase D) |
| Articulations (staccato / marcato) | **Music** | **Yes** | EasyScore `[articulations="…"]` or typed modifiers |
| `Stroke` arpeggios | **Music** | **Yes via C** | Serializable arpeggio/stroke attachment on note id (+ head scope) |
| Grace groups (bars 3 LH, 22 RH) | **Music** | **Yes** | Typed `grace` on host note |
| `fingerings()` | **Music** | **Yes** | Typed `heads[].fingering` (preferred) or `[fingerings=]` |
| `hairpins()` | **Music** + **engraving** | **Music yes** | Continuous crescendo/diminuendo or compose hairpin by IDs; **drop** `setLayoutBaseline` pixel Y from DB |
| `pedals()` | **Music** + **engraving** | **Music yes** | Continuous `pedal` spans; drop absolute baselines |
| `lettering()` title / dedication / composer / Allegretto | **Header / layout** | **Partial** | Title, composer, opus, tempo marking → **header** (and/or opening text); absolute Canvas coordinates → **not music** |
| `lettering()` expression words (`dolce`, `m.v.`, `f`, `p`, …) | **Music** | **Yes** | Timed directions / dynamics attached to note IDs |
| `ossia()` measure 3 | **Music** | **Yes** | `continuous.ossias` InlineOssia (`notes: 'Bb3/8, A3/8, Bb3/8'`, mordent via ornament data, label `Ossia.`) |
| CommitHook `quiet` | **Engraving policy** | Replace with `skip` | Do not store hooks |

### 5.2 What would be lost if we only stored “notes without decorations”

Anything currently only in `decorate` / `pedals` / `lettering` / `ossia` would be lost: slurs, ties, articulations, arpeggios, grace, fingerings, hairpins, pedals, dynamics/expression, ossia.

**C0 requirement:** seed must eventually carry **data completeness** for these musical elements — even when midGard **engraving completeness** still lags (Phase C1/D).

### 5.3 Data completeness vs engraving completeness

| Layer | C0 goal | Later |
|-------|---------|-------|
| **Data completeness** | Composition + continuous spans + attachments encode Ballade musical content | Full 24-bar seed with IDs |
| **Engraving completeness** | Still Measure 0 + Measure 1 (Phase B parity) | C1 bars 2–24; D cross-SVG spans / page layout |

Do **not** silently drop musical fields because the current engraver cannot draw them yet.

### 5.4 Ballade elements that are intentionally not musical DB fields

- System row Y positions, stave edge X arrays, page aspect ratio  
- Absolute hairpin/pedal baselines and font pixel sizes tuned to one scan  
- Partial null-ties that exist only because of a specific system break in the demo page  

These are **layout / presentation**. Logical slurs, ties, pedals, and dynamics remain in `music`.

---

## 6. Recommended final Song interfaces

```ts
/** Exactly two top-level properties. */
export interface Song {
  header: SongHeader;
  music: SongMusic;
}

/** midGard-owned catalogue metadata. */
export interface SongHeader {
  /** midGard document / storage evolution (moved out of Song root). */
  schemaVersion: number;
  id: string;
  title: string;
  composer: string;
  opus?: string;
  compositionNumber?: string;
  /** e.g. "piano" — midGard is piano-first. */
  instrument: string;
  /** ISO-8601 */
  createdAt: string;
  modifiedAt: string;
  /** Optional catalogue filters; engraving reads composition stave state. */
  keyHint?: string;
  timeSignatureHint?: string;
  tempoMarking?: string;       // e.g. "Allegretto."
  dedication?: string;         // e.g. Ballade dedication line
  extras?: Record<string, unknown>;
}

/**
 * VexFlow-aligned music + minimal midGard Measure 0 policy.
 * composition ≈ JSON-safe EasyScoreCompositionSpec (no Tickables, no functions).
 */
export interface SongMusic {
  /**
   * ORIGINAL VF: serializable projection of EasyScoreCompositionSpec.
   * Includes staves/measures/voices, spans, continuous (pedals, slurs, ossias, …).
   */
  composition: SerializableCompositionSpec;

  /**
   * midGard ADDITION: independent Measure 0 host policy.
   * VF compose has no signatures-only empty first SVG host.
   */
  measure0: Measure0Policy;
}

/**
 * JSON-safe EasyScoreCompositionSpec:
 * - Fraction → string "n/d" or { n, d }
 * - BarlineType → number or enum name
 * - NO Tickable instances
 * - NO engraving.prepareNote / engraving.place functions
 * - continuous.inkBounds callbacks omitted
 * - Optional midGard noteAttachments for Stroke/Tremolo-class marks (see §8)
 */
export type SerializableCompositionSpec = /* structural clone of EasyScoreCompositionSpec */ {
  staves: SerializableStaveSpec[];
  continuous?: SerializableContinuousOptions;
  spans?: EasyScoreSpanSpec[]; // already plain data
  stemPolicy?: 'active-voices';
  accidentals?: 'literal' | 'key-aware';
  graceAccidentals?: 'explicit' | 'ordered';
  signatures?: 'changes' | 'every-measure';
  crossMeasureSpans?: 'reject' | 'manual';
  /** midGard: Stroke/Tremolo/etc. until VF Spec gains fields */
  noteAttachments?: NoteAttachment[];
  sheet?: Record<string, unknown>;   // JSON-safe subset only
  system?: Record<string, unknown>;
};

export type Measure0Policy =
  | { kind: 'signatures-only' }
  | {
      /**
       * Anacrusis / pickup: Measure 0 engraves composition measure[0].
       * Authoritative duration remains composition.measures[0].span (VF semantics).
       * Do NOT duplicate span here.
       */
      kind: 'anacrusis';
      /** Index into each stave’s measures array (normally 0). */
      compositionMeasureIndex?: number; // default 0
    };

/** midGard serializable stand-in for Factory Stroke / Tremolo attachments. */
export interface NoteAttachment {
  noteId: string;
  kind: 'stroke' | 'tremolo' | 'articulation' | 'ornament'; // extend carefully
  /** VF-aligned payload, e.g. { type: 'ARPEGGIO_DIRECTIONLESS', allVoices: false } */
  params: Record<string, unknown>;
  headIndex?: number;
}
```

### midGard-specific musical additions (justified)

| Addition | Why necessary | Why VF alone is insufficient | Serializable form | Engine interpretation |
|----------|---------------|------------------------------|-------------------|------------------------|
| `measure0` policy | Always ONE MEASURE = ONE DIV = ONE SVG; Type A signatures-only host | VF puts clef/key/time on stave and starts music at measure[0]; no empty Type A host | `{ kind: 'signatures-only' \| 'anacrusis', … }` | Engraver builds Measure 0 SVG from policy + stave state / first span measure |
| JSON sanitization of Spec | IndexedDB / Convex require structured clone | Spec is in-memory TS (Fraction, callbacks, Tickables) | `SerializableCompositionSpec` | Deserialize → build notes measure-by-measure |
| `noteAttachments` | Arpeggios/tremolos appear in Chopin & Ballade but are not CompositionSpec fields | Only Factory/`make.stroke`/`make.tremolo` | `{ noteId, kind, params }` | Engraver applies native modifiers after note construction |
| Header tempo/dedication | Ballade lettering mixes catalogue text with music | Continuous `opening` is layout-oriented and not our Measure 0 model | Header strings | UI / optional score opening; not tickables |

**Avoid as permanent music store:** named executable `engravingProfile` callbacks. Prefer data attachments + a **general-purpose** midGard piano engraver that understands the Spec.

---

## 7. Measure 0 (final rule)

| Case | Composition | `music.measure0` | Hosts |
|------|-------------|------------------|-------|
| Ballade-style signatures only | Measure[0] is a **full** first bar | `{ kind: 'signatures-only' }` | M0 = clef/key/time only (zero duration); ordinary M1 = composition measure 0 |
| Anacrusis | Measure[0] has VF **`span`** (actual duration); displayed `time` on stave | `{ kind: 'anacrusis' }` | M0 engraves composition measure 0 (signatures + pickup notes); ordinary M1 = composition measure 1 |

**Do not store pickup duration twice.** `span` on the composition measure remains authoritative. The policy only identifies *which* composition measure is the Measure 0 host content.

---

## 8. Independent measure architecture

### Principle (unchanged)

```text
ONE MEASURE = ONE DIV = ONE SVG
Both piano staves (treble + bass) in the same measure SVG
Local coordinate system per MeasureHost
Full Song remains available as musical context
SVG only — never Canvas
```

### Strategy recommendation

| Option | Assessment |
|--------|------------|
| Run stock `compose()` for the whole piece into one Sheet, then slice SVGs | **Reject** as primary path — fights MeasureHost architecture; ContinuousLayout assumes multi-measure systems |
| Use original **composition data structures**, midGard **measure-by-measure orchestration** | **Adopt** |
| Adapt pieces of `compose()` / `buildVoice` for single-measure construction | **Adopt where useful** — reuse VF voice-building logic already ported under `src/midgard/engine/easyscore/` |

**Recommended hybrid:**

1. **Authoritative store:** `SerializableCompositionSpec` (+ `measure0` + `noteAttachments`).  
2. **Per-measure engraver:** For ordinary measure *N*, read both staves’ `measures[N]` (or N−1 indexing as defined), build voices with EasyScore/`buildVoice`-equivalent, format **one** System into **one** MeasureHost SVG (brace + both staves).  
3. **Context, not ink:** Before engraving, compute **active signatures** by walking composition measure state from the start (clef/key/time, including `{ change }` events) so each independent SVG shows correct left-edge signatures when required by display policy.  
4. **Relationships:** Keep `spans` / `continuous.spans` / attachments in the Song. Intra-measure relationships engrave immediately; **cross-measure** relationships resolve in Phase D using note IDs + neighboring MeasureHosts (or overlay), without merging SVGs.  
5. **Do not** put ContinuousLayout page reflow into the C0 database path.

### Preserving cross-measure information under independent SVGs

| Concern | Approach |
|---------|----------|
| Stable note IDs | Require `id="…"` (strings) or typed `id` on every referenced event at seed/edit time |
| Continuous spans | Stored on `composition.continuous` / `spans`; engraver looks up endpoints by id across the Song |
| Active signatures | Derived from composition walk; Measure 0 / measure-start display flags remain midGard `DisplayOptions` |
| Ties/slurs across hosts | Data complete in C0; drawn in Phase D |
| Pickup / Measure 0 | Policy maps host ↔ composition index; `span` stays on the measure |

---

## 9. Future interactive editor — authoritative representation

### Question

Should EasyScore **strings**, **typed note structures**, or both be authoritative?

### Finding

VF itself allows `notes: string | EasyScoreContent[]` per voice. Strings are excellent for authoring density (Ballade/Fugue). Typed content is required for cross-staff assignment, grace groups, skips, mid-measure `{ change }`, per-head fingerings, and stable IDs without brittle index triples.

### Recommendation

| Stage | Authority |
|-------|-----------|
| **Stored Song (long-term)** | One composition tree. A given voice is **either** a string **or** a typed content array — never both for the same voice at once. |
| **Seed / import** | May compile Ballade strings → composition voices (strings OK initially) while simultaneously assigning IDs (inline `[id="…"]` or post-parse id table). |
| **After first edit of a voice** | Materialize that voice to **typed** `EasyScoreContent[]` with stable per-note IDs; discard the string for that voice. |
| **Spans / attachments** | Always ID-based; never bar/noteIndex triples in the DB. |

**Do not** keep a parallel `bars[]` authoring table as a second source of truth.

This supports selecting notes, inserting/deleting, pitch/duration edits, chord-head edits, voice moves, and slur/tie edits without index invalidation — provided IDs remain stable under edits that do not delete the event.

---

## 10. Remaining limitations and risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Spec ≠ full engraving engine | Medium | `noteAttachments` for Stroke/Tremolo; revisit if VF adds fields |
| Ballade absolute baselines / page geometry | Low (if excluded) | Keep in Phase D layout or discard as demo-only |
| Dual authority (string + typed) | High if mishandled | One voice representation; materialize on edit |
| Cross-SVG continuous ink | High for visual parity | Data in C0; drawing in Phase D |
| CommitHook-based ornaments/dynamics | Medium | Standardize serializable option keys the engraver understands; no stored JS |
| Independent meters / nested tuplets in Chopin | Medium | Supported in Spec; engraver must implement carefully |
| `compose()` Sheet vs MeasureHost | Medium | Slice Spec; don’t drive UI from full ContinuousLayout |
| Partial Ballade decoration in early seed | Medium | Track data completeness checklist; don’t claim engraving parity |

---

## 11. IndexedDB + SongRepository (unchanged intent)

| Item | Proposal |
|------|----------|
| DB name | `midgard-sheet-music` |
| Store | `songs` keyed by `header.id` |
| Value | Full `Song` `{ header, music }` JSON |
| Never store | SVG, images, Factory, Voices, MeasureHost, hooks |

```ts
interface SongRepository {
  list(): Promise<SongSummary[]>;
  get(id: string): Promise<Song | null>;
  create(song: Song): Promise<Song>;
  update(song: Song): Promise<Song>;
  delete(id: string): Promise<void>;
  ensureSeeded(): Promise<void>;
}
```

`IndexedDbSongRepository` (C0) → later `ConvexSongRepository`.  
**`src/midgard/engine/**` never imports IndexedDB.**

```text
IndexedDB → SongRepository → Song → midGard piano engraver → MeasureHost SVGs
```

---

## 12. Folder structure (proposed)

```text
src/midgard/
  engine/                 # VF algorithms (unchanged contract; SVG-only)
  song/
    types.ts              # Song, SongHeader, SongMusic, Measure0Policy, NoteAttachment
    repository.ts
    indexedDbRepository.ts
    memoryRepository.ts
    validate.ts
    serialize.ts
    seed/balladeOp47.ts   # Compile Ballade → Song (data-complete as far as seeded)
  engraving/
    songEngraver.ts       # Song → M0 + ordinary measures (independent SVGs)
    fromComposition.ts    # Slice Spec per measure; active signature walk
  ui/songLibrary.ts
  ballade/                # Shrink during migration (verify* helpers)
```

---

## 13. Revised Phase C0 implementation plan

**After approval of this musical model only:**

1. Freeze `Song` / `SongHeader` / `SongMusic` / `SerializableCompositionSpec` / `Measure0Policy` / `NoteAttachment`.  
2. JSON serialize/validate helpers (Fraction, ban functions/Tickables).  
3. `SongRepository` + IndexedDB + memory implementations.  
4. Ballade seed compiler:
   - 24 bars → two staves × measures × voices  
   - `measure0: { kind: 'signatures-only' }`  
   - Assign stable IDs; convert decorate → `continuous.spans` / `spans` / grace / fingerings / dynamics  
   - Arpeggios → `noteAttachments`  
   - Ossia → `continuous.ossias`  
   - Title/dedication/tempo → header  
5. Measure engraver: M0 from policy + stave state; M1 from composition measure 0 (both staves, one SVG).  
6. Song library UI; rewire `main` off hardcoded Ballade modules.  
7. Verification: IDB round-trip; M0+M1 engraving regressions; no Canvas; no graphics in DB.  
8. `PHASE-C0-REPORT.md` + update `DEVELOPMENT-PLAN.md`.

**Out of C0:** engraving bars 2–24 (C1), cross-SVG continuous drawing (D), Convex, full visual Ballade decoration parity.

---

## 14. Verification strategy (C0)

- Seeded Song has **only** `header` + `music`.  
- `header.schemaVersion` present; no root `schemaVersion`.  
- Composition: 24 measures × 2 piano staves; `measure0.kind === 'signatures-only'`.  
- Musical decorations present as **data** (spans/attachments/ossia) even if not all drawn yet — document any intentional seed deferrals.  
- Repository CRUD + round-trip equality.  
- Active song engraves 2 hosts (M0+M1); architecture + stem regressions green.  
- No graphics blobs; no Canvas; `tsc` + production build.

---

## 15. Decision requested

Please confirm or amend:

1. **`Song = { header, music }` only**, with `schemaVersion` inside `header`.  
2. **`music.composition`** = JSON dialect of **`EasyScoreCompositionSpec` + ContinuousOptions** (piano-focused).  
3. **`music.measure0`** as specified; pickup duration only via VF **`span`**, not duplicated.  
4. **`noteAttachments`** allowed as the justified midGard channel for Stroke/Tremolo-class marks.  
5. **Independent measure orchestration** of Spec data (not full-page `compose()` ContinuousLayout) as the engraving strategy.  
6. **Editor authority:** one representation per voice; materialize strings → typed content on edit; ID-based spans only.

No application, engine, dependency, reference, or Git changes were made in this investigation — only this plan file.

---

*End of Phase C0 plan (final advanced-piano musical-data investigation).*
