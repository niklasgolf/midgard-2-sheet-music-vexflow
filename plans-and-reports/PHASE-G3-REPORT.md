# Phase G3 Report — IR → Song, Type B Engraving, Étude Opening Preview

**Project:** midGard Sheet Music v2  
**Date:** 2026-12-05  
**Status:** **Complete** for the agreed opening-preview scope (Étude M0–M1)  
**Baseline:** Phase G2 MusicXML IR approved; G3 converts that IR to a validated `Song` and engraves both notation systems  
**Primary target:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl` (gitignored; never bundled)

> **Scope closed:** G3 delivers the local Étude MXL → Song → traditional + midGard M0–M1 path in the normal app. General import UI, permanent IndexedDB storage, and cross-bar tie graphics remain **deferred** (not G3 blockers). Phase G4 takes the complete Étude onto portrait A4 pages.

---

## 1. Final result (opening-preview scope)

In local development, the original Étude MXL **automatically loads**, converts through the G2 IR into **one validated `Song`**, and displays **Measure 0–1** in both the **traditional** and **midGard chromatic** views (midGard column left of traditional), using the same Song object for both.

Delivered and verified:

1. **Reusable IR → Song converter** — piece-agnostic; no Étude/Ballade identity branches.  
2. **CLI verification** — `npm run verify:g3` (Étude M0–M1 + synthetic Type B).  
3. **Traditional Type B engraving** — signatures + pickup in one DIV/SVG; voice fill uses `measure.span`.  
4. **midGard Type B Special Staff** — same Song; key-aware Measure 0; pickup + ordinary M1; adaptive minimize.  
5. **Dev-only Étude startup preview** — in-memory Song Library entry; Vite middleware serves the ignored MXL.  
6. **Chromatic octave correction** — VF `intValue` vs scientific MIDI (`+12`); absolute B3↔clef checks.  
7. **White-field rest placement** — rests have no pitch; glyphs sit in white gaps, not pink/blue bands.  
8. **Green left-hand stems down** — every stemmed green note/chord on the chromatic staff stems downward (all songs; pickup and ordinary; min and max); purple stem policy unchanged; stemless notes stay stemless.  
9. **Same-key longer-hold rule (chromatic only)** — same hand + exact onset + same sounding key → draw the longer hold, silence the shorter (no replacement rest). Song and traditional keep both events.

**Automated verification (G3 close-out):**

| Command | Result |
|---------|--------|
| `npm run verify:g2` | **75 passed, 0 failed** |
| `npm run verify:g3` | **79 passed, 0 failed** |
| `npx tsc --noEmit` | Clean |
| `npm run build` | Success (Étude MXL stays out of the production asset graph) |

---

## 2. Files created / modified (G3 inventory)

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

### midGard Special Staff (Type B + pitch / rest / stems / same-key)

| File | Role |
|------|------|
| `specialStaff/keySignatureAnchors.ts` | Song-key → chromatic accidental MIDI anchors |
| `specialStaff/engraveMeasure0.ts` | Type A signatures-only **or** Type B signatures + pickup |
| `specialStaff/engraveMeasure1.ts` | Ordinary measures; `voiceTime` from `span` |
| `specialStaff/engraveSong.ts` | Row orchestration; anacrusis loads `composition[pickupIndex]` |
| `specialStaff/pitch.ts` | **Scientific MIDI** from VF keys (`intValue + 12`) |
| `specialStaff/remapToMidgard.ts` | Shared RH/LH remap, hand colors, LH stem-down policy |
| `specialStaff/consolidateSameKeyHolds.ts` | Same-hand same-onset same-MIDI → keep longer hold |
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

## 3. Architecture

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
 (songEngraver)             (engraveMidgard* + remap +
                            stem-down + same-key hold)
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
- **Multi-voice** — staff voices preserved (Étude M1: 2 treble + 2 bass); unequal chords rejected; overlapping same-pitch different durations kept as separate voices in the **Song**.  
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
- Traditional engraving was **not** changed for chromatic layout rules (octave remap, stem-down force, same-key omit).  

**Verified visually** in the normal app: Étude traditional M0–M1 match the expected pickup + four-voice M1 relative to the printed score. Both overlapping E2 and B1 duration pairs remain drawn. Cross-bar ties are **not** drawn (deferred).

---

## 6. midGard Type B Special Staff

### Behaviour

- Same imported `Song` as traditional.  
- Measure 0: G-clef @ G4, F-clef @ F3, key signature from `context.key` (E → four sharps; Ballade Ab → four flats), meter once; Type B adds pickup voices with `span`.  
- Measure 1: ordinary chromatic remap; all four voices (after same-key consolidation on the chromatic view only).  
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

### White-field rest rule (**verified**)

- A rest has timing and voice color but **no pitch**.  
- Place the visible rest glyph entirely in a **white** field (gaps between colored groups, or external white if needed)—never inside pink/blue bands.  
- Keep rhythmic X, duration, and hand color.  
- Prefer a nearby internal gap that avoids pitched note Ys; nudge after draw if needed.  
- **Ink-bound estimate:** SMuFL rest `getBBox()` often reports a huge em-box; fitting uses a tight ink rectangle: **mid ± 8** when raw height > 40 (`restInkRect`).  

**Étude pickup:** LH rest mid Y ≈ **165.5** in the white gap between groups 3 and 4 (minimized), clear of purple B3 at 120.5.

### Green left-hand stems down (**verified**)

- Shared midGard path: LH voice specs force `stem: 'down'`; `forceLeftHandStemsDown` after remap and after every `system.format()`.  
- Uses the same left/right hand classification as green/purple coloring.  
- Applies at every pitch (including green above purple or shared onset/pitch across voices).  
- Purple stem behavior preserved; stemless notes stay stemless.  
- Flags and beams follow downward stems; overlapping voices remain independent.  
- Confirmed on Étude and Ballade, minimized and maximized; traditional unchanged.

### Same-key longer-hold rule (**verified** on Étude M1 examples)

Chromatic engraving only (`consolidateSameKeyHolds`):

- Compare exact musical onset, sounding MIDI, and duration within one hand.  
- When a shorter hold shares onset + key with a longer hold, silence the shorter (keep duration for alignment; **no** replacement rest).  
- Scrub silenced notes from beams so no stray noteheads, stems, flags, or beam fragments remain.  
- Do **not** apply to staggered onsets, equal durations, or different hands.  
- Chords: omit only the redundant pitch.  
- Preserve candidates with distinct physical instructions or tie continuations past the longer hold (unless transferable onto the retained note).

**Étude M1 examples (verification only):** green E2 at onset `0` and green B1 at onset `1/4` each appear as sixteenth + quarter in separate Song voices. midGard draws the quarters and omits the sixteenths; subsequent B2 accompaniment notes keep their onsets. Song + traditional still show both events (`verify:g3` still asserts both E2 / both B1). App check: midGard M1 green drawn notes = **6** (not 8); beam stems = **4** all down; quarter stems down.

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

This is **not** IndexedDB integration. A general MusicXML import UI remains deferred.

---

## 8. Verification results (G3 close-out)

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
| Green LH stems down (Étude + Ballade; min + max) | Verified (geometry / stem paths) |
| Same-key omit E2/B1 sixteenths; keep quarters + B2s | Verified (6 green heads; 4 beam stems; traditional unchanged) |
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

| Area | Status |
|------|--------|
| Type A signatures-only Measure 0 | Still engraved; Ab flats via key-aware anchors (4 flats measured) |
| Traditional M0–M24 Ballade layout | Still loads from seed / library |
| midGard Special Staff all rows | Still renders when Ballade selected |
| Minimize group set | Follows **scientific** sounding MIDI from the Song |
| Octave fix shared | Ballade notes on the chromatic staff in the correct absolute register |
| Green stems down | Applied on Ballade midGard as well (0 green up-stems in DOM sample) |

---

## 10. Visual review notes

- Étude midGard M0: clefs, E major sharps, 2/4, purple B3 eighth, green eighth rest in white gap.  
- Étude midGard M1: four voices (after same-key consolidation on chromatic), hand colors, green stems down; no phrase slurs.  
- Traditional M0–M1: pickup + polyphony readable; brace/clefs/key/meter as expected; both E2/B1 duration pairs visible.  
- Chromatic B3 sits on the lower blue group’s top line—that is the correct absolute position vs G4/F3.  
- Long chromatic stems remain a visual characteristic of the unified staff, not an octave error.

---

## 11. Remaining limitations (deferred beyond G3)

| Item | Status |
|------|--------|
| **Preview permanence** | Still **in memory** only — not written to IndexedDB |
| **General MusicXML import UI** (picker / catalogue write) | Deferred |
| **Cross-bar tie graphics** | Deferred (open-tie diagnostics exist in Song conversion) |
| **Phrase slurs on midGard** | Out of chromatic-view design for now |
| Longer opening slices / full Étude | Converter supports `openingMeasureCount`; **full piece → G4** |
| Rest placer polish on denser multi-rest measures | Rule + ink estimate in place; more visual QA as repertoire grows |

---

## 12. Verified vs not claimed

| Claim | Status |
|-------|--------|
| IR → Song for Étude M0–M1 + synthetic Type B | **Verified** (`verify:g3`) |
| Traditional + midGard Type B engraving from one Song | **Verified** in app |
| Dev Étude auto-preview (memory, not IDB) | **Verified** |
| Chromatic octave root cause + B3 30/40 distances | **Verified** |
| White-field rest on Étude pickup | **Verified** |
| Green LH stems down | **Verified** |
| Same-key longer-hold on chromatic; Song/traditional keep both | **Verified** |
| Production build excludes MXL | **Verified** |
| IndexedDB import round-trip | **Not done** (deferred) |
| Cross-bar ties drawn | **Not done** (deferred) |
| Complete Étude / A4 page composition | **Not G3** — **G4** |
| All Ballade pedal/text console checks green | **Not claimed** |

---

## 13. Close

Phase G3 is **complete** for the agreed opening-preview scope:

**MusicXML IR → validated Song → traditional Type B + midGard Type B (octave-correct, white-field rests, green stems down, same-key longer holds) → in-app Étude M0–M1 preview.**

Next phase: **G4 — complete Étude on portrait A4 pages** in both notation systems (see `DEVELOPMENT-PLAN.md`).

No stash apply; this close-out was documented without staging, committing, or pushing.
