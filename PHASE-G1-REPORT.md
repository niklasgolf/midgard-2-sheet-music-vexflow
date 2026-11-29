# Phase G1 Report — MusicXML Import Investigation

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Investigation complete — awaiting review before Phase G2  
**Target composition:** Frédéric Chopin — Étude in E major, Op. 10 No. 3 (“Tristesse”)  
**Source file:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl`  
**OSMD reference:** `reference-osmd/opensheetmusicdisplay-develop/` (v3.0.0, not installed)

---

## 0. How to read this report

| Label | Meaning |
|-------|---------|
| **Verified** | Observed in this MXL / OSMD / midGard source |
| **Proposal** | Recommended design, not implemented |
| **Assumption** | Inferred; needs confirmation in a later phase |

No packages were installed. No importer code, schema changes, UI changes, or Git commands were executed.

---

## 1. Executive recommendation

**Recommended strategy: Approach C (combination).**

1. **Own** a small midGard MusicXML → Song pipeline (`src/midgard/musicxml/` later).  
2. **Study / rewrite** OSMD’s musical-interpretation ideas (measure cursor, `divisions`→fraction, voice/staff mapping, chord/backup/forward) — do **not** runtime-import OSMD or VexFlow from `reference-osmd/`.  
3. **Avoid** JSZip as an npm dependency: parse the ZIP container with a minimal local reader + browser `DecompressionStream` (or Node zlib only in offline tooling). Use native `DOMParser` for XML.  
4. **Emit** our existing `Song` (`header` + `music` / EasyScore-compatible composition). Both engraving systems keep consuming the same Song.  
5. **Hard blocker before Library UX:** the engraver currently supports only `measure0: { kind: 'signatures-only' }`. This Étude is **Type B anacrusis**. Schema already allows `anacrusis`; engraving for it must be implemented (proposed G3).

Target pipeline:

```text
MXL / MusicXML  →  midGard MusicXML Importer  →  Song  →  IndexedDB
                                                      ↘ traditional VF engraver
                                                      ↘ midGard Special Staff
```

---

## 2. Verified: the MXL container

| Fact | Value |
|------|--------|
| File type | ZIP (`Zip archive data`, deflate) |
| Size | 33 631 bytes |
| Entries | `META-INF/container.xml` (152 B), `score.xml` (893 106 B) |
| Container rootfile | `score.xml` |

`META-INF/container.xml` (verified):

```xml
<container>
  <rootfiles>
    <rootfile full-path="score.xml"/>
  </rootfiles>
</container>
```

**Implication:** MXL extraction is “read ZIP → follow container rootfile → UTF-8 XML text”. Uncompressed MusicXML is a separate path (same parser, skip ZIP).

---

## 3. Verified: MusicXML document (this Étude)

| Field | Finding |
|-------|---------|
| Document type | `score-partwise` **version 3.1** |
| Exporter | MuseScore 3.6.1 (2021-02-27) |
| Work title | `Étude Op. 10 No. 3 in E major` |
| Composer | `Frédéric Chopin` |
| Credits | Title “ÉTUDE”, subtitle “in E major, Op. 10 No. 3, \"Tristesse\"” |
| Parts | **1** (`P1`, piano / 鋼琴) |
| Staves | **2** (`<staves>2</staves>`) |
| Measures | **78** XML measures, numbers **0…77** |
| Anacrusis | **Yes** — measure `number="0" implicit="yes"` |
| Key | `<fifths>4</fifths>` → **E major** (only at measure 0) |
| Time | **2/4** (only at measure 0) |
| Clefs (opening) | Staff 1: G/2 (treble); Staff 2: F/4 (bass) |
| Divisions | **12** (quarter note = 12 duration units) |
| Mid-score clef changes | Staff 2 switches G↔F at measures 32, 33, 36, 37, 42, 44, 46, 52 (verified list) |
| Notes | 1991 `<note>` elements: ~1374 pitched non-chord, 586 chord members, 31 rests, 13 grace, 15 tuplet notes, 25 tie starts / 25 stops |
| Voices used | 1, 2, 3 (staff 1); 5, 6 (staff 2) — MuseScore-style numbering |
| Simultaneous layers | 159 `<backup>`, 9 `<forward>` |
| Systems (print) | `new-system` at 6,12,18,24,29,39,43,47,52,57,67,72; `new-page` at 34,62 |

### 3.1 Opening attributes (Measure 0)

```xml
<measure number="0" implicit="yes" …>
  <attributes>
    <divisions>12</divisions>
    <key><fifths>4</fifths></key>
    <time><beats>2</beats><beat-type>4</beat-type></time>
    <staves>2</staves>
    <clef number="1"><sign>G</sign><line>2</line></clef>
    <clef number="2"><sign>F</sign><line>4</line></clef>
  </attributes>
  …
</measure>
```

### 3.2 Pickup music (Measure 0)

RH voice 1: one eighth B3; LH voice 5: eighth rest; `backup` realigns the cursor.

```xml
<note>
  <pitch><step>B</step><octave>3</octave></pitch>
  <duration>6</duration>
  <voice>1</voice>
  <type>eighth</type>
  <stem>up</stem>
  <staff>1</staff>
</note>
<backup><duration>6</duration></backup>
<note>
  <rest/>
  <duration>6</duration>
  <voice>5</voice>
  <type>eighth</type>
  <staff>2</staff>
</note>
```

Cursor simulation (**verified**): max cursor after M0 = **6** (= ½ quarter = one eighth in 2/4). M1–M4 max cursor = **24** (= 2 quarters).

### 3.3 Measure 1 timeline (compressed)

| Order | Kind | Content |
|-------|------|---------|
| notes | voice 1 / staff 1 | E4/8, D♯4/16, E4/16, then chord (D♯4 + F♯4)/q with `tie start` |
| backup | 24 | return to measure start |
| notes | voice 2 / staff 1 | eight 16ths: G♯3 B3 G♯3 B3 A3 B3 A3 B3 |
| backup | 24 | |
| notes | voice 5 / staff 2 | E2/16, B2/8, B2/16, B1/16, B2/8, B2/16 |
| backup | 24 | |
| notes | voice 6 / staff 2 | E2/q, B1/q |

Chord example (same onset; empty `<chord/>` on the second note):

```xml
<note>…<pitch><step>D</step><alter>1</alter><octave>4</octave></pitch>
  <duration>12</duration><tie type="start"/><voice>1</voice><type>quarter</type><staff>1</staff>…</note>
<note><chord/>
  <pitch><step>F</step><alter>1</alter><octave>4</octave></pitch>
  <duration>12</duration><tie type="start"/><voice>1</voice><type>quarter</type><staff>1</staff>…</note>
```

`D` + `<alter>1</alter>` with **no** `<accidental>` element: sounding D♯ from pitch data; visible accidental omitted because it is in the key signature (**verified**).

### 3.4 Grace (measure 7) and tuplet (measure 55)

Grace: `<grace slash="yes"/>`, **no** `<duration>`, pitch A♯4, type eighth — graphical type only; does not advance the Musical timeline cursor.

Tuplet: three 16ths with `<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>` and `<duration>2</duration>` each (2+2+2 = 6 = one eighth of absolute time under `divisions=12`).

### 3.5 Print-derived row hint (proposal seed only)

From `print/@new-system` (includes MusicXML measure 0 in the first system):

```text
[0–5], [6–11], [12–17], [18–23], [24–28], [29–38], [39–42],
[43–46], [47–51], [52–56], [57–66], [67–71], [72–77]
```

**Proposal:** use as an initial `header.measureRows` candidate; midGard may still regroup for workspace density later. Not musical authority.

---

## 4. MusicXML concepts (tied to this file)

### 4.1 Pitch

| Element | Role | Étude example |
|---------|------|----------------|
| `step` | Letter name | `E`, `D`, `B` |
| `alter` | Semitone offset (−2…+2 typical) | `1` → sharp |
| `octave` | MusicXML octave (C4 = middle C) | `4` |
| `accidental` | **Glyph** request (optional) | Often absent when key covers the pitch |

Sounding pitch for midGard / EasyScore must use **step+alter+octave**, not the accidental glyph alone.

### 4.2 Duration vs appearance

| Element | Role |
|---------|------|
| `divisions` | Units per quarter note in this part (here 12) |
| `duration` | Integer length in those units — **timeline authority** |
| `type` | Graphical notehead / rest shape (`eighth`, `16th`, …) |
| `dot` | Graphical / proportional lengthening of `type` |
| `time-modification` | Tuplet ratio (`actual-notes` : `normal-notes`) |
| `grace` | Ornament; typically **no** `duration`; does not consume measure time |

**Verified OSMD formula** (`InstrumentReader`):

```text
noteDuration = Fraction(duration, 4 * divisions)
```

With `divisions=12`: duration 12 → 12/48 = 1/4; duration 6 → 1/8; duration 3 → 1/16.

**Proposal for midGard:** keep durations as **integers** (MusicXML `duration`) plus `divisions` until the last step, then map to EasyScore tokens (`q`, `8`, `16`, …) and VF tuplet `{ numNotes, notesOccupied }`. Prefer rationals / integers over float seconds.

### 4.3 Simultaneous music

| Mechanism | Meaning |
|-----------|---------|
| `voice` | Logical voice id (MuseScore: 1–4 upper staff, 5–8 lower) |
| `staff` | 1 = treble, 2 = bass for this piano part |
| `chord` | Same onset as previous note; cursor does **not** advance |
| `backup` | Move cursor backward by `duration` (start another voice/layer) |
| `forward` | Advance cursor without notes (spacer) |

Measure time is a **single cursor** per part measure, not independent clocks per voice. Voices fill the same 0…measureLength window via backup/forward.

### 4.4 Ties

`<tie type="start|stop"/>` (and often `<notations><tied/>`) mark sounding continuity. Essential for pitch sustain across beats/measures. Graphical slur curves can wait; **tie identity / note ids** should be preserved early so later `spans` can attach.

---

## 5. OpenSheetMusicDisplay — musical path (verified)

### 5.1 Package / license

| Item | Value |
|------|--------|
| Version | **3.0.0** (`package.json`; CHANGELOG 2026-11-21) |
| License | **BSD-3-Clause** (`LICENSE`) — retain copyright, conditions, disclaimer if adapting code |
| Runtime deps | `jszip@3.10.2`, `typescript-collections`, `@types/vexflow` |
| Engraving | OSMD patches / drives **VexFlow** via `src/VexFlowPatch/` + graphical converters |

**Licensing note (proposal):** adapting small algorithms under BSD-3-Clause is allowed with attribution. Prefer **rewriting** against MusicXML rules into midGard types rather than copying large OSMD modules, to avoid pulling graphical/VexFlow-patch coupling.

### 5.2 End-to-end journey of a note

```text
OpenSheetMusicDisplay.load(content)
  ├─ MXLFile / MXLHelper          Common/FileIO/Mxl.ts     ← ZIP → XML string (JSZip)
  ├─ DOMParser + IXmlElement      Common/FileIO/Xml.ts     ← XML DOM wrapper
  ├─ MusicSheetReader.createMusicSheet
  │     ScoreIO/MusicSheetReader.ts
  │     ├─ titles / composer / part-list
  │     └─ per part: InstrumentReader.readNextXmlMeasure
  │           ScoreIO/InstrumentReader.ts
  │           ├─ attributes → divisions, key, time, clefs
  │           ├─ note → duration Fraction, pitch, chord/grace/rest
  │           ├─ backup / forward → currentFraction
  │           └─ VoiceGenerator.read(...)
  │                 ScoreIO/VoiceGenerator.ts
  │                 → VoiceData/Note, VoiceEntry, SourceStaffEntry, SourceMeasure
  │                 → Tie, Tuplet, Beam, … (VoiceData/*)
  │     MusicSheet (musical model)     MusicalScore/MusicSheet.ts
  │
  └─ [boundary] updateGraphic / render
        MusicSheetCalculator / VexFlowMusicSheetCalculator
        Graphical/*  →  Graphical/VexFlow/VexFlowConverter.ts
                     →  VexFlow StaveNote / draw
```

**Where interpretation ends:** after `MusicSheet` / `SourceMeasure` / `Note` are filled.  
**Where engraving begins:** `MusicSheetCalculator.prepareGraphicalMusicSheet` and `VexFlowConverter` (Graphical layer).

midGard cares about the **ScoreIO + VoiceData** half only.

### 5.3 Key classes / functions to study

| Concern | Path | Symbols |
|---------|------|---------|
| MXL unzip | `src/Common/FileIO/Mxl.ts` | `MXLFile`, `MXLHelper.jszipToXMLstring`, `MXLtoIXmlElement` |
| XML wrap | `src/Common/FileIO/Xml.ts` | `IXmlElement` |
| Load entry | `src/OpenSheetMusicDisplay/OpenSheetMusicDisplay.ts` | `load`, `loadContent`, `updateGraphic`, `render` |
| Sheet build | `src/MusicalScore/ScoreIO/MusicSheetReader.ts` | `createMusicSheet`, `_createMusicSheet`, measure loop |
| Measure parse | `src/MusicalScore/ScoreIO/InstrumentReader.ts` | `readNextXmlMeasure`, duration/`divisions`, backup/forward, grace |
| Note build | `src/MusicalScore/ScoreIO/VoiceGenerator.ts` | `createVoiceEntry`, `read`, `addSingleNote`, `addRestNote`, tuplet/tie helpers |
| Rational time | `src/Common/DataObjects/Fraction.ts` | `Fraction`, `RealValue` (float only for comparisons) |
| Pitch | `src/Common/DataObjects/Pitch.ts` | `Pitch`, `NoteEnum`, `AccidentalEnum` |
| Musical note | `src/MusicalScore/VoiceData/Note.ts` | `Note` |
| Measure | `src/MusicalScore/VoiceData/SourceMeasure.ts` | `SourceMeasure`, `ImplicitMeasure` / `ImplicitMeasureFromXml` |
| VF bridge (ignore for import) | `src/MusicalScore/Graphical/VexFlow/VexFlowConverter.ts` | `StaveNote`, `pitch`, `durations` |

### 5.4 Duration insight from OSMD (verified)

```348:348:reference-osmd/opensheetmusicdisplay-develop/src/MusicalScore/ScoreIO/InstrumentReader.ts
                noteDuration = new Fraction(noteDivisions, 4 * this.divisions);
```

Cursor advances with `currentFraction.Add(noteDuration)` unless `chord` / grace; `backup`/`forward` adjust by `Fraction(delta, 4 * divisions)`.

---

## 6. Existing midGard Song architecture (verified)

### 6.1 Shape

```ts
Song { header: SongHeader; music: SongMusic }
SongMusic { composition: SerializableCompositionSpec; measure0: Measure0Policy }
```

- `header` — catalogue + `measureRows` (presentation).  
- `music.composition` — JSON-safe EasyScore / VF 5.11.0 composition dialect (`types.ts`).  
- Piano: two staves `id: 'treble' | 'bass'`, each with `measures[]` of `voices[]`.  
- Voices: EasyScore **strings** and/or typed content arrays; stable note ids (`r|l{bar}-{voice}-{index}` pattern in Ballade).  
- Decorations: `noteAttachments`, `continuous.spans`, `spans` — postpone most for first importer.  
- Schema version: `SONG_SCHEMA_VERSION = 2`.

### 6.2 Measure 0 policies

| Kind | Ballade | Étude (MusicXML) |
|------|---------|------------------|
| `signatures-only` | Used | N/A |
| `anacrusis` | Typed, unused | **Required** |

`fromComposition.ts` (**verified**):

- Type A: ordinary measure *n* → `composition[n - 1]`  
- Type B: ordinary measure *n* → `composition[pickupIndex + n]` with pickup in Measure 0 host

**Critical limitation (verified):**

```59:60:src/midgard/engraving/songEngraver.ts
  if (m0Policy.kind !== 'signatures-only') {
    throw new Error('Phase C0 engraver currently implements signatures-only Measure 0 (Type A)');
```

So importing the Étude into IndexedDB alone is not enough for dual-notation display until Type B engraving exists. **No schema change required** for anacrusis itself — only engraver work.

### 6.3 Mapping MusicXML → Song (proposal)

| MusicXML | Song |
|----------|------|
| work-title / credits / composer | `header.title`, `header.composer`, opus/subtitle in header fields / extras |
| part P1, 2 staves | `composition.staves[treble,bass]` |
| measure 0 implicit + notes | `music.measure0 = { kind: 'anacrusis' }`; `composition.measures[0]` = pickup with `span: '8'` (or equivalent) |
| measures 1…77 | `composition.measures[1]…[77]` |
| attributes clef/key/time | stave-level `clef`/`key`/`time`; mid-measure clef → `{ change: { clef } }` or `;treble;` in EasyScore (Ballade already does this) |
| voice + staff | Map MuseScore voices on staff 1 → treble `voices[]`; staff 2 → bass `voices[]` (order by voice id) |
| chord | EasyScore `(D#4 F#4)/q` |
| rest | `B4/8/r` style or typed rest |
| duration+type | EasyScore duration token; keep integer `duration` in importer IR |
| time-modification | `voice.tuplets: [{ start, count, options: { numNotes, notesOccupied } }]` |
| grace | `GraceGroupSpec` on host note (Ballade pattern) |
| tie | First pass: preserve endpoints → later `spans` / continuous ties; do **not** drop |
| print new-system | Optional `header.measureRows` seed |
| dynamics / fingering / slur / pedal | Postpone to attachments/spans (non-essential for pitch/rhythm) |

**Smallest possible future extensions (not now):**

1. Type B Measure 0 **engraving** (already in types).  
2. Optional importer IR metadata under `header.extras` (source file hash, MusicXML version) — no composition schema change.  
3. Only if EasyScore cannot express a construct: a narrow typed content variant — **not indicated** for this Étude’s core pitch/rhythm after review.

---

## 7. Essential vs postpone

| Must preserve for correct music | Can postpone (first pass) |
|--------------------------------|---------------------------|
| Pitch (step/alter/octave) | Fingering |
| Timeline duration + divisions | Dynamics / hairpins |
| type + dots (glyph + proportional length) | Pedal |
| rests, chords, voices, staff | Expressive text / tempo words |
| measure boundaries + implicit pickup | Slur curves (keep data if cheap) |
| clef / key / time (+ mid-score clef) | Page layout / widths / coordinates |
| tuplets (`time-modification`) | Ornaments (except when they affect pitch) |
| grace (zero-time) | Beaming aesthetics (autoBeam may suffice initially) |
| ties (sounding continuity / ids) | Lyrics |

---

## 8. Implementation strategies

### Approach A — Own minimal parser

**Pros:** No dependency; fits Song types; small surface.  
**Cons:** Must re-solve backup/forward, tuplets, grace, multi-voice edge cases MuseScore emits.  
**Complexity:** Medium for core piano; high if aiming at full MusicXML.

### Approach B — Adapt large OSMD slices

**Pros:** Battle-tested reading.  
**Cons:** Coupled to `MusicSheet` / Graphical / VexFlowPatch / JSZip / collections; wrong output model; license + maintenance burden; fights “no third engraver”.  
**Complexity:** High integration cost.

### Approach C — Own architecture + studied algorithms (**recommended**)

**Pros:** Clean MusicXML → Song boundary; reuse OSMD *ideas* (cursor, Fraction, measure loop); native `DOMParser`; ZIP without npm JSZip via minimal local unzip + `DecompressionStream`.  
**Cons:** Still write/test our own translator; must verify against this Étude measure-by-measure.  
**Complexity:** Lowest *reliable* path for midGard.

**Browser APIs (verified direction, not yet coded):**

| Step | API |
|------|-----|
| Read file | `fetch` / `Blob` / `File` |
| Inflate ZIP entries | ZIP local-file parse + `DecompressionStream('deflate-raw')` (or stored/no compression) |
| Parse XML | `DOMParser.parseFromString(..., 'text/xml')` |

OSMD uses JSZip because ZIP parsing is non-trivial; a **tiny** dedicated MXL unzipper is still smaller than depending on OSMD.

---

## 9. Concrete translation examples (report only)

### 9.1 Measure 0 (pickup)

**MusicXML (meaning):** divisions 12; E major; 2/4; treble+bass; RH B3 eighth; LH eighth rest; span = ⅛ note.

**Interpreted:** Anacrusis, length 1/8 in 2/4.

**Proposed EasyScore-ish voice strings:**

```text
treble voices[0]: B3/8[id="r0-0-0"]
bass   voices[0]: B3/8/r[id="l0-0-0"]   // rest pitch token per EasyScore convention
```

**Song fit (proposal):**

```ts
header: {
  id: 'chopin-etude-op10-no3',
  title: 'Étude in E major',
  composer: 'Frédéric Chopin',
  opus: 'Op. 10',
  compositionNumber: 'No. 3',
  keyHint: 'E',
  timeSignatureHint: '2/4',
  tempoMarking: 'Lento, ma non troppo', // from direction words; optional
  measureRows: [ /* from §3.5 or later */ ],
  …
}
music: {
  measure0: { kind: 'anacrusis', compositionMeasureIndex: 0 },
  composition: {
    accidentals: 'key-aware',
    staves: [
      { id: 'treble', clef: 'treble', key: 'E', time: '2/4',
        measures: [ { span: '8', voices: [{ notes: 'B3/8[id="r0-0-0"]', stem: 'up' }] }, /* M1… */ ] },
      { id: 'bass', clef: 'bass', key: 'E', time: '2/4',
        measures: [ { span: '8', voices: [{ notes: 'B3/8/r[id="l0-0-0"]' }] }, /* M1… */ ] },
    ],
  },
}
```

### 9.2 Measure 1 (both hands, multi-voice)

**Interpreted musical meaning:**

- Treble voice 1: E4 eighth; D♯4 sixteenth; E4 sixteenth; tied chord (D♯4 F♯4) quarter.  
- Treble voice 2: G♯3 B3 G♯3 B3 A3 B3 A3 B3 as 16ths.  
- Bass voice 5 (→ bass voices[0]): E2/16 B2/8 B2/16 B1/16 B2/8 B2/16.  
- Bass voice 6 (→ bass voices[1]): E2/q B1/q.

**Proposed VF-compatible representation:**

```text
treble.measures[1] = {
  voices: [
    {
      notes: 'E4/8[id="r1-0-0"], D#4/16[id="r1-0-1"], E4/16[id="r1-0-2"], (D#4 F#4)/q[id="r1-0-3"]',
      stem: 'up',
      // ties to M2 recorded for later spans
    },
    {
      notes: 'G#3/16[id="r1-1-0"], B3/16[id="r1-1-1"], G#3/16[id="r1-1-2"], B3/16[id="r1-1-3"], A3/16[id="r1-1-4"], B3/16[id="r1-1-5"], A3/16[id="r1-1-6"], B3/16[id="r1-1-7"]',
      stem: 'down',
    },
  ],
}
bass.measures[1] = {
  voices: [
    { notes: 'E2/16[id="l1-0-0"], B2/8[id="l1-0-1"], B2/16[id="l1-0-2"], B1/16[id="l1-0-3"], B2/8[id="l1-0-4"], B2/16[id="l1-0-5"]', stem: 'up' },
    { notes: 'E2/q[id="l1-1-0"], B1/q[id="l1-1-1"]', stem: 'down' },
  ],
}
```

**Assumption:** EasyScore auto-beaming / stem defaults may need the same kind of overrides Ballade uses; verify visually in G3–G4.

### 9.3 Tuplet sketch (measure 55, bass)

MusicXML: three 16th glyphs, `actual-notes=3`, `normal-notes=2`, `duration=2` each.

```text
notes: 'E3/16, F#3/16, E3/16',  // + ids
tuplets: [{ start: 0, count: 3, options: { numNotes: 3, notesOccupied: 2 } }]
```

---

## 10. Proposed development plan

Adjusted from the suggested G2–G6 sequence to include Type B engraving early (otherwise the Étude cannot render).

| Phase | Goal | Exit criteria |
|-------|------|----------------|
| **G1** | Investigation & architecture | This report approved |
| **G2** | MXL extract + MusicXML DOM parse → intermediate **Importer IR** (measures, voices, integer durations, pitches) — no Song write yet | Dump/verify M0–M1 IR against §3 / §9; no float timeline |
| **G3** | IR → Song for Measure 0 + Measure 1; implement **Type B anacrusis engraving**; golden checks vs expected pitches/durations | Dual notation shows pickup + M1 |
| **G4** | First complete `measureRows` row (e.g. M0–M5); multi-voice + ties stubs; mid-score clef if present | Row matches MusicXML cursor lengths |
| **G5** | Full Étude (M0–M77): grace, tuplets, remaining clef changes; deferred decorations omitted but listed | Complete Song object; known-gap list |
| **G6** | IndexedDB seed + Song Library entry beside Ballade; select either piece → both engravers | Library UX; no OSMD runtime |

**Optional G3.5:** console verification harness for imported Songs (pitch/duration checksums), analogous to `__midgardVerification`.

---

## 11. Risks and open questions

| Item | Notes |
|------|-------|
| Type B engraver missing | **Verified** blocker for display |
| MuseScore voice ids | Map 1,2(,3)→treble voices; 5,6→bass voices — confirm on denser measures |
| Tie / slur distinction | Preserve ties early; slurs optional |
| Key-aware accidentals | MusicXML `alter` is source of truth for sounding pitch |
| `measureRows` from print | Layout hint only; may not match midGard row density preferences |
| ZIP in browsers | Need careful local ZIP implementation tests (stored vs deflate) |
| OSMD graphical code | Out of scope; do not port VexFlowConverter |
| Complete work vs excerpt | This MXL appears to be the full Étude (78 measures) — **assumption** pending musical spot-check |

---

## 12. What was not done (per G1 limits)

- No npm installs; OSMD not built  
- No importer implementation  
- No Song schema / UI / engraver changes  
- No edits under `reference/`, `reference-osmd/`, or `mxl-files/`  
- No Git commands  

---

## 13. Stop

Phase G1 investigation is complete.  
Awaiting review and approval before Phase G2 (MXL extraction + MusicXML → Importer IR).
