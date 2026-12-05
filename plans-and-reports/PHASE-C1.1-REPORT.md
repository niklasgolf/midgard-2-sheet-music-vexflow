# Phase C1.1 Report — Engrave Measures 0–5

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review (includes SVG boundary correction)  
**Scope:** Ordinary measures 1–5 (plus Measure 0) from IndexedDB Song, with intra-measure decorations; measure SVG must fully contain its own ink

---

## 1. Summary

Phase C1.1 extends the general piano engraver from Measure 0 + Measure 1 to **Measures 0–5**, laid out as two development rows of three measure containers each. Musical content and decorations are read from the stored Ballade Song via `SongRepository` — no Ballade-specific instructions were added to the engraving engine.

A follow-up **SVG boundary correction** ensures every measure SVG grows to enclose all of its own ink (expressions, strokes, ossia, staff) and that the 5px grey DIV frame is never collapsed under `border-box` sizing.

Verification in the browser: **6 measure DIVs**, **6 independent SVG roots**, **0 failures** (including per-measure ink + grey-frame checks), TypeScript clean, production build clean, no Canvas.

---

## 2. Musical challenges by measure

| Measure | Voices / content | New engraving challenges |
|---------|------------------|---------------------------|
| **0** | Signatures only (Type A) | Unchanged from Phase B/C0 — clefs, Ab, 6/8, brace |
| **1** | RH 1 + LH 1 | Fingerings, expression `m. v.`, intra-measure crescendo hairpin; chords/accidentals (already B/C0) |
| **2** | RH 1 + LH 1 | Chord stacks, fingering `45`, **Stroke arpeggio** on LH chord `l2-0-2`, intra-measure decrescendo hairpin |
| **3** | RH **2** + LH 1 | Independent stem directions (up/down), dotted half vs. two dotted quarters, **grace note** on `l3-0-3`, expression `dolce`, **inline ossia** below bass |
| **4** | RH 1 + LH 1 | Wide RH chord (4 heads), dotted / double-dotted LH rhythms |
| **5** | RH **3** + LH 1 | Three RH voices including **quiet → GhostNote skip** (`r5-2-1`), multi-voice beaming, fingerings |

### Cross-measure (data preserved, drawing deferred to Phase D)

All continuous slurs/ties that touch M1–M5 cross a barline (e.g. slur r1→r2, tie r2→r3, slur l3→l4, slur/tie involving M5→M6). Hairpin `l5→l6` is also cross-measure. These remain in `composition.continuous.spans` / `composition.spans` and are **not** drawn in C1.1.

---

## 3. Original VexFlow 5.11.0 source references

| Concern | Reference |
|---------|-----------|
| Ballade bars 1–5 music | `reference/vexflow-5.11.0/tests/scores/ballade.js` — `bars[0..4]` |
| `decorate()` strokes, fingerings, grace, hairpins | same file — `decorate`, `fingerings`, `hairpins` |
| Ossia fragment | same file — `ossia()` (scaled EasyScore + mordent + `Ossia.` label) |
| `Stroke.Type.ARPEGGIO_DIRECTIONLESS` | `src/midgard/engine/strokes.ts` (= VF `strokes.ts`) |
| `Factory.Fingering` / `StaveHairpin` / `Stroke` | `src/midgard/engine/factory.ts` |
| Inline ossia continuous helper (related) | `src/midgard/engine/anchoreddetail.ts` — `inlineOssia` |
| GhostNote / duration | `ghostnote.ts`, `note.ts` `parseDuration` (`qd` / `{duration,dots}` — not EasyScore `"q."`) |
| System `autoWidth` | `system.ts` |

---

## 4. Implementation details

### 4.1 Engraver path

1. `engraveSong(song, { maxOrdinaryMeasure: 5 })` builds M0 then ordinary 1…5 from `compositionIndexForOrdinaryMeasure` + `measurePairAt`.
2. Each ordinary measure uses one `MeasureHost` (one DIV + one SVG) with a local `Factory` / `System`.
3. Voices are built from stored EasyScore strings or typed content (grace, skip).
4. **Pre-format:** `noteAttachments` (stroke, fingering, articulation, ornament, expression, dynamic) attached via Factory modifiers; intra-measure compose/continuous spans queued (`StaveHairpin`, `Curve`, `StaveTie`).
5. **Format** → place hairpin baselines between treble/bass → **draw**.
6. **Post-draw:** Ballade-style `ossia()` into the same measure SVG when `continuous.ossias[].at` resolves in that measure.

### 4.2 Width / height

- Optional Song `sheet.midgardLayoutHints.row1Edges` × `scale` supply Ballade-like edge widths when present.
- Measure 1 still subtracts Measure 0 content width from `firstMeasureSpan` / first edge span.
- Missing hints → System `autoWidth` (natural content width).
- Host heights aligned **per row** of three (not globally across both rows).

### 4.3 GhostNote skip fix

Stored quiet rests use EasyScore-style durations such as `"q."`. Native `GhostNote`/`Note.parseDuration` expects `dots` as letter `d` or a separate `dots` field. The ordinary-measure builder now converts `"q."` → `{ duration: 'q', dots: 1 }` before construction.

### 4.4 Composition-agnostic rule

The engine only reads `SerializableCompositionSpec` fields (`noteAttachments`, `spans`, `continuous.spans` / `ossias`, measure voice specs). Ballade-specific constants stay in `song/seed/*`.

---

## 5. Files created and modified

### Created

| File | Role |
|------|------|
| `src/midgard/engraving/applyDecorations.ts` | Attachments, intra-measure spans, ossia draw |
| `src/midgard/engraving/noteIds.ts` | Stable ID helpers / note map |
| `src/midgard/engraving/measureBounds.ts` | Ink vs viewBox + grey-frame regression checks |
| `src/midgard/engraving/rowStaffAlignment.ts` | Shared row viewBox Y/height + staff alignment checks |
| `PHASE-C1.1-REPORT.md` | This report |

### Modified

| File | Change |
|------|--------|
| `src/midgard/engraving/ordinaryMeasure.ts` | Decorations, autoWidth, skip duration fix, noteById, fitToContent |
| `src/midgard/engraving/songEngraver.ts` | M0–N loop, attached staging, fit + expandHeightTo, layout hints |
| `src/midgard/engraving/fromComposition.ts` | `layoutHintsFromSong`, `ordinaryMeasureEdgeWidthHint` |
| `src/midgard/engraving/index.ts` | Re-exports |
| `src/midgard/engine/measureHost.ts` | `fitToContent` / `expandHeightTo`; never force DIV width |
| `src/midgard/engine/svgcontext.ts` | Absolute resize; no DIV width / no scale compounding |
| `src/midgard/song/seed/balladeOp47.ts` | Seed `midgardLayoutHints.row1Edges` (new seeds only) |
| `src/main.ts` | `maxOrdinaryMeasure: 5`, C1.1 + bounds verification |
| `DEVELOPMENT-PLAN.md` | C1.1 status |

**Not modified:** `reference/**`, no npm `vexflow`, no Git commands. Existing IndexedDB Songs were not overwritten (`ensureSeeded` remains insert-if-absent).

---

## 6. Comparison with the original Ballade

| Aspect | Original VF Ballade | midGard C1.1 |
|--------|---------------------|--------------|
| Measures 1–5 pitches / rhythms | Shared EasyScore source via seed | Match |
| Multi-voice M3 / M5 | Yes | Yes |
| Grace on L3 | `GraceNoteGroup` | Typed grace on host (seed) + drawn |
| Ossia M3 | Custom Canvas/SVG `ossia()` | Same algorithm inside measure SVG |
| Fingerings / stroke / hairpins (intra) | `decorate` / `hairpins` | From `noteAttachments` / `spans` |
| Cross-bar slurs/ties | Drawn on shared page SVG | **Deferred** (data kept) |
| Pedals / title lettering | Page absolute coords | Deferred (Phase D) |
| Measure containers | One continuous page | **ONE MEASURE = ONE DIV = ONE SVG** |
| Widths | Fixed `row1Edges` | Hints when present; else autoWidth |

---

## 7. Measure SVG boundary correction

### 7.1 Symptoms (visual review)

- Staff / notation appeared to run past the right edge of Measures 2 and 5 into the grey frame / neighbour.  
- `dolce` overlapped the upper grey frame of Measure 3.  
- Ink visibly entered the 5px grey padding.

### 7.2 Root causes

| Cause | Detail |
|-------|--------|
| **A. SVG sized from System geometry only** | `System.getWidth()` / `getBoundingBox()` omit annotations, fingerings, strokes and ossia that sit above/left/below the staff origin. ViewBox stayed `0 0 W H`, so negative-Y ink (`dolce`, fingerings) painted above the white SVG into the grey pad. |
| **B. `getBBox` while detached** | Hosts were staged in a detached DIV; `SVGSVGElement.getBBox()` returned empty bounds, so an early `fitToContent` collapsed hosts to ~4×4 before a later fix. |
| **C. `border-box` + forced DIV width** | Global `box-sizing: border-box` plus `measure DIV { padding: 5px }` and `element.style.width = svgWidth` made the content box `svgWidth − 10`. The SVG overflowed the DIV: left grey remained ~5px, **right grey became −5px** (SVG into the next measure). This matched the “staff past the right edge” look. |
| **D. Layout hints (secondary)** | Existing IndexedDB Songs may lack `midgardLayoutHints.row1Edges`; M2–M5 then use System `autoWidth`. That only affects note justification width — it did not by itself cause grey-frame collapse. No silent IDB overwrite was performed. |
| **E. `SVGContext.resize` scale multiply** | `resize` previously called `scale(scaleX, scaleY)`, compounding scale and corrupting viewBox on repeated resizes. Reset to absolute `viewBox = 0 0 W H` with `scaleX/Y = 1`. |

### 7.3 Permanent rule and corrections

**Rule:** Every measure SVG must be large enough to contain all of its own musical graphics. The SVG grows to the music — music is never clipped, hidden, shrunk or compressed to fit a fixed box.

| Fix | Implementation |
|-----|----------------|
| Post-draw `MeasureHost.fitToContent(margin)` | After engraving (+ ossia), measure `svg.getBBox()`, set pixel size and **viewBox origin** so negative coordinates are visible (1:1 mapping). |
| Document-attached staging | `engraveSong` stages off-screen but attached so `getBBox` is valid; then fits; then expands row heights downward only (`expandHeightTo`). |
| Do not force measure DIV width | `MeasureHost` / `SVGContext.resize` size the **SVG only**; DIV stays auto-width so CSS padding yields a true 5px grey frame under `border-box`. |
| Regression checks | `checkMeasureSvgContainsInk` — ink ⊆ viewBox **and** SVG sits inside the padded DIV (~5px L/R). |

### 7.4 Files touched by the boundary fix

- `src/midgard/engine/measureHost.ts` — `fitToContent`, `expandHeightTo`, no DIV width forcing  
- `src/midgard/engine/svgcontext.ts` — absolute resize; no element width / no scale compounding  
- `src/midgard/engraving/measureBounds.ts` — ink + grey-frame checks  
- `src/midgard/engraving/ordinaryMeasure.ts` / `measure0.ts` / `songEngraver.ts` — fit + attached staging  
- `src/main.ts` — wire bounds checks  

---

## 8. Verification results

Browser (`http://localhost:5173/`):

- Exactly **6** `.measure` containers; **2** `.measures-row` groups with **3** measures each  
- Each measure: **1** SVG root; distinct rendering contexts  
- Voices complete for M1–M5 (`ticksUsed=12288` for 6/8)  
- Stable note IDs present; hosts `l2-0-2`, `l3-0-3` resolved  
- Ossia group + `Ossia.` / `dolce` / `m. v.` text confirmed in SVG  
- **Ink ⊆ SVG viewBox** and **5px grey frame intact** on all six measures (measured L/R gaps = 5px)  
- Layout: `#app` ≥ 1200px; navy `#14263D`  
- **0** `<canvas>`; Phase B regression checks passed  
- IndexedDB / seed / migration probes passed (**0** `fail:`)  
- `tsc --noEmit` clean; `npm run build` clean  

---

## 9. Remaining visual discrepancies

- Cross-measure slurs/ties/hairpins not drawn (expected).  
- Absolute Ballade page baselines for hairpins approximated as mid inter-staff Y (no page `row.top+45` coordinates).  
- Existing IndexedDB Ballade documents seeded before `row1Edges` was added still rely on `firstMeasureSpan` + autoWidth for M2–M5 (widths may differ slightly from edition edges; SVG still grows via `fitToContent`).  
- Expression/dynamic placement is Annotation-anchored rather than Ballade free-text page Y.  
- Possible minor stem/fingering/collision differences vs Canvas metrics in `ballade.webp`.  
- Ossia sits below the bass staff inside the measure SVG (Ballade `getYForLine(6.2)`); SVG height grows to include it.

---

## 10. Deferred to later phases

| Item | Phase |
|------|-------|
| Cross-measure ties / slurs / hairpins / pedals across SVG boundaries | **D** |
| Measures 6–24 | **C1.2+** |
| Mid-measure clefs, bar-14 tuplet, short-stem heuristics | later C1 steps |
| Title / dedication / tempo lettering | D |
| Interactive editor / Convex | D |
| npm VexFlow / editing `reference/` | never |

---

## 11. Vertical staff alignment correction

### 11.1 Symptom

After `fitToContent()`, measures in the same row shared SVG **height** (via `expandHeightTo`) but not **staff screen Y**. Measure 2 sat lower than M0/M1; Measure 5 sat higher than M3/M4.

### 11.2 Root cause

`fitToContent` set each measure’s `viewBox.minY` from its own ink bounds. Stave **user** Y was identical (`treble ≈ 50.5`, `bass ≈ 167.5`), so different `viewBox.y` mapped those staves to different offsets inside the SVG:

| Measure | viewBox.y (before) | treble offset in SVG |
|---------|--------------------|----------------------|
| 0 | −29 | ~79.5 |
| 1 | −33.6 | ~84.1 |
| 2 | −68.6 | ~119.1 |
| 5 | −16 | ~66.5 |

Equalizing height downward alone cannot fix that — the shared band must also share `viewBox.y`.

### 11.3 Permanent row rule

Within one `.measures-row`:

- Identical visible treble Y and bass Y  
- Identical staff spacing (already from shared `spaceBetweenStaves`)  
- Identical SVG heights  
- **Independent** content-driven widths  

Algorithm (`alignMeasureRowVertically`):

1. For each measure, measure ink via `getBBox()` (+ margin).  
2. `sharedMinY = min(inkTop)`, `sharedMaxY = max(inkBottom)` across the row.  
3. `sharedHeight = ceil(sharedMaxY − sharedMinY)`.  
4. Each measure keeps its own horizontal extent; all receive `viewBox.y = sharedMinY` and height `sharedHeight`.

Extra headroom required by one measure (fingerings, `dolce`, ossia, …) becomes shared white space on the others — staves stay locked.

### 11.4 Verification

- `checkRowStaffAlignment`: rendered treble/bass tops and SVG heights within 1px per row.  
- Browser: row 0 and row 1 both `trebleΔ=0.0 bassΔ=0.0 heightΔ=0.0`.  
- Ink + 5px grey-frame checks still pass; widths remain independent (spread ~114px).  
- `tsc` + production build clean; **0** `fail:`.

### 11.5 Files

- `src/midgard/engraving/rowStaffAlignment.ts` — shared vertical geometry + row checks  
- `src/midgard/engine/measureHost.ts` — `setContentViewBox`  
- `src/midgard/engraving/songEngraver.ts` — align each row after per-measure fit  
- `src/main.ts` — wire row alignment + width-independence checks  

---

## 12. Approval ask

Please visually review Measures 0–5 again — confirm treble/bass lines align across each row (extra top padding on quieter measures is expected when a neighbour needs more headroom), grey frames remain intact, and widths stay independent — then approve before continuing past Measure 5.

---

*End of Phase C1.1 report.*
