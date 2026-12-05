# Phase G3 Report — IR → Song, Type B Engraving, Étude Preview (Checkpoint)

**Project:** midGard Sheet Music v2  
**Date:** 2026-12-05  
**Status:** Checkpoint — core G3 path working; more G3 work remains  
**Baseline:** Phase G2 MusicXML IR approved (`80a68da` era); this report documents progress on top of that IR  
**Primary target:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl` (gitignored; never bundled)

> **Checkpoint note:** Update this same file as Phase G3 continues (IndexedDB permanence, cross-bar ties, general import UI, further Type B polish). Do not treat “checkpoint” as “G3 closed.”

---

## 1. Summary

Phase G3 takes the G2 temporary MusicXML IR and produces a real `Song`, then engraves **Type B** (anacrusis) Measure 0–1 in both the traditional and midGard chromatic views, and opens that preview in the normal app during local development.

Delivered so far:

1. **Reusable IR → Song converter** — piece-agnostic; no Étude/Ballade identity branches.  
2. **CLI verification** — `npm run verify:g3` (Étude M0–M1 + synthetic Type B).  
3. **Traditional Type B engraving** — signatures + pickup music in one DIV/SVG; voice fill uses `measure.span`.  
4. **midGard Type B Special Staff** — same Song; key-aware Measure 0; pickup + ordinary M1; adaptive minimize.  
5. **Dev-only Étude startup preview** — in-memory Song Library entry; Vite middleware serves the ignored MXL.  
6. **Chromatic octave correction** — VF `intValue` vs scientific MIDI boundary fix; absolute B3↔clef checks.  
7. **White-field rest placement** — rests have no pitch; glyphs sit in white gaps, not pink/blue bands.

**Not done yet (see §11):** IndexedDB permanence for imports, general MusicXML import UI, cross-bar tie graphics, midGard phrase slurs (out of design for chromatic view).

**Automated verification (this checkpoint):**

| Command | Result |
|---------|--------|
| `npm run verify:g2` | **75 passed, 0 failed** |
| `npm run verify:g3` | **79 passed, 0 failed** |
| `npx tsc --noEmit` | Clean |
| `npm run build` | Success (Étude MXL stays out of the production asset graph) |

---

## 2. Files created / modified (checkpoint inventory)

### Converter & G3 verification (`src/midgard/musicxml/`)

| File | Role |
|------|------|
| `convert/toSong.ts` | IR → `Song` (opening slice via `openingMeasureCount`) |
| `convert/pitchTokens.ts` | Pitch / EasyScore key tokens |
| `convert/durationTokens.ts` | Duration tokens; pickup `span` as VF voice time (`1/8`, not EasyScore `8`) |
| `convert/index.ts` | Public convert exports |
| `g3Verification.ts` | Étude + synthetic Type B Song checks |
| `runG3Cli.ts` | `npm run verify:g3` entry |
| `runG3TypeBDataCli.ts` | Optional JSON dump helper (`verify:g3:typeb-data`) |

### Type B engraving & capabilities

| File | Role |
|------|------|
| `song/measureRows.ts` | `maxOrdinaryMeasureInSong` for anacrusis |
| `song/capabilities.ts` | `songSupportsMidgardSpecialStaff` — Type A **and** Type B |
| `engraving/songEngraver.ts` | Traditional Type B M0 (signatures + pickup) |
| `engraving/ordinaryMeasure.ts` | `makeVoiceFromSpec(..., voiceTime)` for `span` |
| `engraving/fromComposition.ts` | Pickup index → ordinary measure mapping |

### midGard Special Staff (Type B + pitch/rest)

| File | Role |
|------|------|
| `specialStaff/keySignatureAnchors.ts` | Song-key → chromatic accidental MIDI anchors |
| `specialStaff/engraveMeasure0.ts` | Type A signatures-only **or** Type B signatures + pickup |
| `specialStaff/engraveMeasure1.ts` | Ordinary measures; `voiceTime` from `span` |
| `specialStaff/engraveSong.ts` | Row orchestration; anacrusis loads `composition[pickupIndex]` |
| `specialStaff/pitch.ts` | **Scientific MIDI** from VF keys (`intValue + 12`) |
| `specialStaff/remapToMidgard.ts` | Shared RH/LH remap + hand colors |
| `specialStaff/restPlacement.ts` | White-field rest placement + post-draw nudge |
| `specialStaff/verifyAbsolutePitch.ts` | Absolute pitch / rest verification helpers |
| `specialStaff/staffLayout.ts` | Minimize uses Song key + Type B pickup midis |

### Dev preview (not production)

| File | Role |
|------|------|
| `dev/localEtudePreview.ts` | Fetch `/__midgard_dev__/etude-op10-no3.mxl` → convert → in-memory `Song` |
| `vite.config.ts` (middleware) | Dev-only MXL serve; production DCE keeps load path null |

### App / library wiring

| File | Role |
|------|------|
| `main.ts` | Startup prefers Étude preview when present; absolute-pitch checks; Type B Special Staff expected |
| `ui/songLibrary.ts` | Memory songs listed above IndexedDB catalogue |
| `inspector/musicalDataInspector.ts` | Special Staff panel when capabilities allow |

MXL remains under ignored `mxl-files/`; never copied into `public/` or the production bundle.

---

## 3. Architecture (checkpoint)

```text
MXL / MusicXML bytes
        │
        ▼
 G2: loadMusicXmlText → interpretMusicXml → MusicXmlScoreIR
        │
        ▼
 G3: convertMusicXmlScoreToSong(score, { openingMeasureCount, preview, songId })
        │
        ▼
 Song { header, music }   ← same object for traditional + midGard
        │
        ├──────────────────────┐
        ▼                      ▼
 Traditional Type B         midGard Special Staff
 (songEngraver)             (engraveMidgard* + capabilities)
        │                      │
        └──────────┬───────────┘
                   ▼
        Normal app workspace (Ballade layout:
        midGard column left of traditional rows)
```

Dev startup path: `loadLocalEtudeOpeningPreview()` → memory catalogue entry → default selection on refresh. Production builds: loader returns `null`; Ballade remains the default seeded song.

---

## 4. Reusable MusicXML → Song converter

### Design rules (verified by synthetic + Étude checks)

- **No piece-identity branches** — Étude and synthetic Type B share one path.  
- **Caller selects range** — `openingMeasureCount` (Étude preview uses `2` → M0+M1).  
- **Type B detection** — first measure with music shorter than active meter → `measure0.kind === 'anacrusis'`, pickup at `compositionMeasureIndex`.  
- **Voice fill vs displayed meter** — pickup `span` is VF voice time (`1/8`); stave/context keep active meter (`2/4`).  
- **Multi-voice** — staff voices preserved (Étude M1: 2 treble + 2 bass); unequal chords rejected; overlapping same-pitch different durations kept as separate voices.  
- **Open ties** — diagnostics recorded for ties that leave the preview window; no dangling span objects inside the slice.

### Étude Song expectations encoded in `verify:g3` (**79 passed**)

| Check | Expectation |
|-------|-------------|
| `measure0.kind` | `anacrusis` |
| Key / time / clefs | E major, 2/4, treble+bass |
| M0 spans | `1/8` both staves; meter still `2/4` |
| M0 content | RH `B3/8`; LH eighth rest; no full-bar padding |
| M1 | Four voices; event lists match IR (incl. both E2 / both B1 durations) |
| `maxOrdinaryMeasureInSong` | `1` |
| `measureRows` | `[[0,1]]` |
| Preview labelling | `header.extras.preview` / title suffix |

Synthetic Type B (inline MusicXML, no MXL file) also passes: 3/4 meter, quarter pickup `span === '1/4'`, non-Étude voice numbers.

---

## 5. Traditional Type B engraving

- Measure 0 policy `anacrusis` → one host: clefs, key, meter **and** pickup music from `composition[pickupIndex]`.  
- Ordinary measures use `compositionIndexForOrdinaryMeasure` (ordinary 1 → index after pickup).  
- Voice construction uses `measure.span` when set (`makeVoiceFromSpec` `voiceTime`).  
- Traditional engraving was **not** changed to accommodate chromatic layout; Type B traditional path stands on its own.

**Verified visually** in the normal app: Étude traditional M0–M1 match the expected pickup + four-voice M1 relative to the printed score (user-confirmed traditional correctness). Cross-bar ties are **not** drawn (deferred).

---

## 6. midGard Type B Special Staff

### Behaviour

- Same imported `Song` as traditional.  
- Measure 0: G-clef @ G4, F-clef @ F3, key signature from `context.key` (E → four sharps; Ballade Ab → four flats), meter once; Type B adds pickup voices with `span`.  
- Measure 1: ordinary chromatic remap; all four voices.  
- One DIV + one SVG per measure; continuous row (`flex` / `nowrap`).  
- Blue/pink groups, hand colors, adaptive minimize/maximize preserved.  
- No phrase slurs on midGard; no cross-bar tie graphics.

### Chromatic octave root cause and fix (**verified**)

| Layer | Convention |
|-------|------------|
| VF `Tables.keyProperties().intValue` | `octave × 12 + pc` → **C4 = 48** |
| midGard geometry / clef anchors | Scientific MIDI → **C4 = 60**, G4 = 67, F3 = 53 |

`midiFromKey` previously returned raw VF `intValue`, so every pitched note sat **12 semitones (60 SVG units) too low** relative to staff lines and clefs. Relative intervals among notes stayed correct, so interval-only checks could not catch the bug.

**Fix:** at the Special Staff boundary only:

```text
scientificMidi = vfIntValue + 12   // VF_INTVALUE_TO_SCIENTIFIC_MIDI
```

Geometry formula unchanged:

```text
y(p) = y(C4) − MIDGARD_SEMITONE × (p − 60)   // SEMITONE = SPACE/2 = 5
```

Song pitches and traditional engraving were **not** transposed.

### Measured B3 distances (Étude pickup, minimized SVG)

With scientific MIDI and the absolute axis (semitone = 5):

| Relation | Expected | Measured (minimized; yOffset = −60) |
|----------|----------|--------------------------------------|
| B3 above F3 anchor | **30** SVG units | **30** |
| B3 below G4 anchor | **40** SVG units | **40** |
| B3 notehead Y | layoutNoteY(59) | **120.5** (matches expect) |

Also checked: C4↔C♯4 = 5; C4↔C5 = 60; E2 identical for treble/bass clef argument; Ballade M1 Eb4 notehead landed on `layoutNoteY(63)`; minimize preserves B3↔clef distances via shared `yOffset`.

### White-field rest rule

- A rest has timing and voice color but **no pitch**.  
- Place the visible rest glyph entirely in a **white** field (gaps between colored groups, or external white if needed)—never inside pink/blue bands.  
- Keep rhythmic X, duration, and hand color.  
- Prefer a nearby internal gap that avoids pitched note Ys; nudge after draw if needed.  
- **Ink-bound estimate:** SMuFL rest `getBBox()` often reports a huge em-box (e.g. height ≈ 160). Fitting uses a tight ink rectangle: **mid ± 8** (height 16) when raw height > 40 (`restInkRect`).  

**Étude pickup (verified by measurement):** LH rest mid Y ≈ **165.5** in the white gap between groups 3 and 4 (minimized), clear of purple B3 at 120.5.

---

## 7. Development-only Étude startup preview

| Aspect | Behaviour |
|--------|-----------|
| Loader | `loadLocalEtudeOpeningPreview()` — `import.meta.env.DEV` only |
| URL | `/__midgard_dev__/etude-op10-no3.mxl` via Vite middleware |
| Catalogue | In-memory entry above IndexedDB songs |
| Refresh | Auto-selects Étude when MXL is present locally |
| Production | Loader returns `null`; no MXL in bundle (`npm run build` verified) |
| Persistence | **In memory only** — closing the tab / new session without the MXL path falls back to Ballade |

This is **not** IndexedDB integration. A prior temporary file-picker import path was superseded by the auto-startup preview for this checkpoint; a general import UI remains deferred.

---

## 8. Verification results (this checkpoint)

### CLI / build (**passing**)

| Check | Result |
|-------|--------|
| `npm run verify:g2` | 75 / 0 |
| `npm run verify:g3` | 79 / 0 |
| `npx tsc --noEmit` | Clean |
| `npm run build` | Success |

### In-app / DOM (**verified where stated**)

| Check | Status |
|-------|--------|
| Étude opens with midGard **left** of traditional on refresh | Verified |
| M0–M1: one DIV + one SVG each view; continuous midGard row | Verified |
| Minimized / maximized staff toggle | Verified |
| Switch Ballade → Étude → Ballade | Verified (Ballade: 5 special rows / 25 traditional measures; Étude: 1 / 2) |
| Absolute B3 ↔ F3/G4 distances (30 / 40) | Verified by SVG measurement |
| Rest in white gap on Étude pickup | Verified by Y measurement + white-zone test helpers |
| Ballade Eb4 absolute Y after octave fix | Verified (`dist` to expect = 0) |
| Traditional Étude vs printed score (user) | Traditional confirmed correct; Song not altered for chromatic |

### Known non-passing / out-of-scope console noise (**not claimed as G3 pass**)

| Item | Notes |
|------|-------|
| IndexedDB seed `DataError` on some loads | Pre-existing / environment; preview path does not require IDB write |
| Ballade pedal-collision regression messages | Pre-existing traditional decoration probes; unrelated to G3 converter |
| Some Special Staff text-placement conflicts on Ballade | Pre-existing F-phase text placer limits |

Do **not** treat those console failures as G3 converter/engraving regressions without a dedicated re-baseline.

---

## 9. Ballade regression

| Area | Checkpoint status |
|------|-------------------|
| Type A signatures-only Measure 0 | Still engraved; Ab flats via key-aware anchors (4 flats measured) |
| Traditional M0–M24 Ballade layout | Still loads from seed / library |
| midGard Special Staff all rows | Still renders when Ballade selected |
| Minimize group set | Now follows **scientific** sounding MIDI from the Song; hardcoded “groups 2–5 only” expectation replaced with `minimizeStaffLayoutForRow` plan comparison |
| Octave fix shared | Ballade notes shifted up one octave on the chromatic staff relative to the pre-fix bug (correct absolute register) |

---

## 10. Visual review notes

- Étude midGard M0: clefs, E major sharps, 2/4, purple B3 eighth, green eighth rest in white gap.  
- Étude midGard M1: four voices, hand colors, dense stems (chromatic axis); no phrase slurs.  
- Traditional M0–M1: pickup + polyphony readable; brace/clefs/key/meter as expected.  
- Chromatic B3 sits on the lower blue group’s top line—that is the correct absolute position vs G4/F3, even though it looks “lower” than a traditional treble middle-line B3.  
- Long chromatic stems and busy M1 columns remain a visual characteristic of the unified staff, not an octave error.

---

## 11. Deferred / next within G3 (or later)

| Item | Status |
|------|--------|
| **IndexedDB permanence** for imported / preview Songs | Pending — current preview is in-memory only |
| **General MusicXML import UI** (picker / catalogue write) | Pending |
| **Cross-bar tie graphics** | Deferred (open-tie diagnostics exist in Song conversion) |
| **Phrase slurs on midGard** | Out of chromatic-view design for now |
| Further Type B songs / longer opening slices | Converter supports `openingMeasureCount`; UI range UX later |
| Rest placer polish on denser multi-rest measures | Rule + ink estimate in place; more visual QA as repertoire grows |

---

## 12. Verified vs not claimed

| Claim | Status |
|-------|--------|
| IR → Song for Étude M0–M1 + synthetic Type B | **Verified** (`verify:g3`) |
| Traditional + midGard Type B engraving from one Song | **Verified** in app |
| Dev Étude auto-preview (memory, not IDB) | **Verified** |
| Chromatic octave root cause + B3 30/40 distances | **Verified** |
| White-field rest on Étude pickup | **Verified** (measurement + helpers) |
| Production build excludes MXL | **Verified** |
| IndexedDB import round-trip | **Not done** |
| Cross-bar ties drawn | **Not done** |
| All Ballade pedal/text console checks green | **Not claimed** |

---

## 13. Stop (checkpoint)

Phase G3 has a working end-to-end path: **MusicXML IR → Song → traditional Type B + midGard Type B → in-app Étude preview**, with the chromatic octave mapping corrected and rests constrained to white fields.

**Continue in this report** as IndexedDB integration, import UI, and deferred graphics land.  
No stash apply; this checkpoint was documented without staging, committing, or pushing.
