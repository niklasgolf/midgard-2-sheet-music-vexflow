# Phase F3.1 Report — Staff Geometry and Margin Refinement

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Remove vertical chrome; enforce reserved 28-unit margins; compact M0/M1 widths

---

## 1. Summary

Phase F3.1 keeps the approved F3 musical engraving (chromatic pitch, hand colors, clefs, Ab key, 6/8) and fixes staff geometry:

- No vertical margin/box lines.
- Genuine reserved left/right margins (28 native units) free of musical ink.
- Measure widths derived from content + margins (M0 ≈ 174, M1 ≈ 225).
- Adjacent margins form a continuous 56-unit shaded strip; staff lines join.

---

## 2. Cause of the unwanted vertical lines

`SVGContext` stamps `stroke="black"` on the root `<svg>`. SVG presentation attributes **inherit**. midGard staff/margin/band `<rect>` elements were created with only `fill`, so they inherited a black stroke and rendered as outlined boxes — especially visible as vertical edges at every margin boundary.

Secondary contributors addressed in the midGard path only:

- VF `Stave.draw()` / barline modifier groups (suppressed via no-op `stave.draw` on midGard staves).
- Invisible VF pointer rects (stripped after draw).

Traditional engraving was not changed.

---

## 3. How they were removed

| Fix | Location |
|-----|----------|
| Explicit `stroke="none"` on all staff chrome rects | `staffChrome.ts` → `paintMidgardStaffChrome` |
| `svg.style.stroke = 'none'` on Special Staff roots | M0 / M1 engravers |
| No-op `stave.draw` (no VF stave/barline paint) | M0 geometry staves + M1 music stave |
| `stripUnwantedVerticalLines` removes vertical `<line>`s and opacity-0 pointer rects | After each midGard draw |

DOM verification: **0** unwanted vertical lines in both Special Staff SVGs.

---

## 4. Reserved margins

Constants unchanged: `MIDGARD_MARGIN_WIDTH = 28`, fill `rgba(128, 128, 128, 0.10)`.

- Staff bands and the 24 horizontal rules span the **full** measure width (through both margins).
- Music / intro symbols are formatted starting at `x ≥ 28`.
- Width ends with a 28-unit right margin.

Ink checks use **visible** glyph/`path` bounding boxes (not inflated VF `StaveNote` group boxes, which include phantom pointer geometry at `x=0`).

Verification: M0 and M1 musical ink stay clear of both margins.

---

## 5. Measure width calculation

**Measure 0:** Draw intro symbols → measure visible ink →  
`width = ceil(ink.right + pad + 28)`. Rebuild chrome at that width.

**Measure 1:** VF `System` at `x = 28`, `autoWidth`, `noPadding` → format →  
`width = ceil(28 + system.width + 28 + pad)`. Single `factory.draw({ retain: true })` (avoids the F3 bug where a second `draw()` reset the Factory queue and dropped all notes). Optionally tighten from visible ink.

Approximate results after F3.1: **M0 = 174**, **M1 = 225** (native SVG units = CSS px).

---

## 6. Visual inspection

Screenshot of `.special-staff-measures` after the fix showed:

- No vertical barlines or margin boundary strokes.
- Clefs / flats / 6/8 inside M0 content band.
- Purple RH + green LH notes, beams, fingerings inside M1 content band.
- Continuous center shaded strip (M0 right + M1 left = 56).
- Horizontal rules and pastel bands align across the join.

---

## 7. Verification

`tsc --noEmit` and `npm run build` passed.

Console Special Staff checks (all ok for F3.1 scope):

- Two measure DIVs / two SVG roots  
- 24 horizontal rules each  
- No unwanted vertical lines  
- Margins exactly 28; right margin at edge  
- Musical ink clear of margins  
- No Canvas  

(Pre-existing traditional pedal-collision fails elsewhere are unchanged and out of scope.)

---

## 8. Limitations

- Margin edges remain a soft tonal transition (gray wash on white); that is fill, not stroke.
- Visible-ink measurement ignores opacity-0 elements by design; if a future glyph uses unusual SVG shapes, extend the query list.
- Mathematical time and Measures 2+ remain out of scope.

---

## 9. Approval ask

Please confirm the Special Staff shows no vertical lines, margins stay empty of symbols, M0/M1 widths look appropriately compact, and the staff joins continuously between the two measures.

---

*End of Phase F3.1 report.*
