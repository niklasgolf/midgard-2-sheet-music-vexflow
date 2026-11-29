# Phase F3.2 Report — Unified Musical Symbol Size and Staff Geometry

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Derive midGard staff spacing from traditional engraving; keep shared Metrics/Bravura symbol sizes; recalculate vertical geometry (no SVG scale)

---

## 1. Summary

Phase F3.2 makes the traditional VexFlow engraving engine the single authority for:

- Musical glyph size (`Metrics` + Bravura)
- Staff line spacing (`Tables.STAVE_LINE_DISTANCE`)
- Staff line thickness (`Tables.STAVE_LINE_THICKNESS`)

The midGard Special Staff no longer uses an independent space of **14**. Absolute geometry is recalculated from `Tables.STAVE_LINE_DISTANCE` (**10**). Relative chromatic relationships (6×4-line groups, 3-space gaps, semitone = half space) are unchanged.

SVG roots are **not** scaled. Horizontal margins stay **28**. Measure widths remain content-derived. Traditional engraving is untouched.

---

## 2. Shared traditional engraving sources

| Concern | Traditional source | midGard consumer |
|---------|-------------------|------------------|
| Line spacing | `Tables.STAVE_LINE_DISTANCE` (= 10) | `MIDGARD_SPACE` |
| Semitone step | half of line spacing | `MIDGARD_SEMITONE` |
| Line stroke | `Tables.STAVE_LINE_THICKNESS` | `MIDGARD_STROKE` |
| Noteheads, stems, flags, beams, rests | `StaveNote` / `Beam` / `Metrics` / Bravura | Measure 1 Factory path (same classes) |
| Clefs | `Clef` + `Metrics` / Bravura | Measure 0 anchored clefs |
| Accidentals (M0 only) | `Element` + `Metrics.get('Accidental.fontSize')` + Bravura flat | Measure 0 flats |
| Time signature | `TimeSignature` + `Tables.STAVE_LINE_DISTANCE` for digit stack | Measure 0 6/8 |
| Fingerings | same modifier stack as traditional | Measure 1 modifiers |

There is **no** midGard-only font size or scale factor for musical ink.

---

## 3. Geometry before → after

Derived (with `SPACE = Tables.STAVE_LINE_DISTANCE`):

| Quantity | Formula | Before (SPACE=14) | After (SPACE=10) |
|----------|---------|-------------------|------------------|
| Line spacing (adjacent lines) | `SPACE` | 14 | **10** |
| Four-line group height (lines 1–4) | `3 × SPACE` | 42 | **30** |
| Gap between groups | `3 × SPACE` | 42 | **30** |
| Chromatic semitone | `SPACE / 2` | 7 | **5** |
| Octave distance | `12 × SEMITONE` | 84 | **60** |
| C4 Y | `STROKE/2 + 17.5×SPACE` | 245.625 | **175.5** |
| Total staff height | `(3×9+2×3)×SPACE + STROKE` | 463.25 | **331** |
| Notehead glyph width (rendered) | Bravura @ Metrics 30pt | ~11.81 | **11.81** (identical) |
| Notehead `font-size` | Metrics | 30pt | **30pt** (identical) |
| Horizontal margins | constant | 28 | **28** |

Traditional rendered stave (Measure 1 treble paths): Y = 50.5, 60.5, 70.5, 80.5, 90.5 → **lines 1–4 span = 30**, step = **10**.  
midGard every group (measured SVG `data-midgard-line`): span = **30**, step = **10**.

---

## 4. What changed in code

| File | Change |
|------|--------|
| `src/midgard/specialStaff/geometry.ts` | `MIDGARD_SPACE = Tables.STAVE_LINE_DISTANCE`; height/group/gap/pitch/ledger formulas use that constant |
| `engraveMeasure0.ts` | Geometry staves / time-sig stack use `Tables.STAVE_LINE_DISTANCE` (not a midGard-only spacing) |
| `engraveMeasure1.ts` | Continues Factory + shared Metrics; stave spacing = `MIDGARD_SEMITONE` for chromatic remap |
| `verifyBlankStaff.ts` | Asserts against dynamic group tops |
| `src/main.ts` | Phase F3.2 label + rendered checks (SPACE, group span vs traditional paths, notehead width/font-size, clef anchors) |

Chrome painting, margins, hand colors, accidental stripping in ordinary measures, and traditional M0–M24 are unchanged in intent.

---

## 5. Verification

**Build:** `tsc --noEmit` and `npm run build` passed.

**Rendered SVG measurements (live DOM):**

- midGard M0/M1 `height="331"`
- All six groups: step 10, span 30
- Traditional treble lines 1–4 span 30
- Notehead `.vf-notehead text`: traditional and midGard both **width 11.8125**, **font-size 30pt**
- Margins 28; ink clear; no vertical staff/margin lines; no Canvas
- G4 / F3 clef anchors 7 semitones from C4

Console F3.2 Special Staff checks: all **ok**. Pre-existing traditional pedal-collision fails (M9–M24) are out of scope.

---

## 6. Visual inspection

Special Staff M0–M1 sit beside traditional Measure 1. Clefs, flats, 6/8, noteheads, beams, and fingerings read at the same ink size as the center sheet. Colored four-line bands are proportionally closer to a traditional five-line staff height (30 vs 40 for five lines).

---

## 7. Limitations / out of scope

- Mathematical time and Special Staff Measures 2+ not introduced
- Pedal collision regression on traditional later measures unchanged
- Special Staff still M0–M1 only; Song / IndexedDB unchanged

---

## 8. Approval ask

Please confirm visually that:

1. midGard noteheads / clefs / accidentals / time signature match traditional size  
2. Four-line groups feel correctly proportioned vs the center staff  
3. Chromatic layout, hand colors, margins, and seamless M0→M1 join remain correct  

---

*End of Phase F3.2 report.*
