# Phase F4.1 Report — Refine the midGard Staff Layout

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Margins 6; ossia below staff; no cropped ink; Measure 0 time signature beside F-clef

---

## 1. Summary

Approved 6-unit margins kept. Three final visual corrections:

1. **Ossia** placed immediately below the lowest pink group (small gap); no longer covered by pad rects.  
2. **Low notes** (e.g. Measure 5) remain visible in the white space below the staff — root cause was paint order, not SVG height alone.  
3. **Measure 0** time signature sits to the right of the F-clef and is vertically centered on it; key signature stays beside the G-clef.

Row height is derived from tight musical ink (406 = staff 331 + shared pads). Fingering / expression algorithms unchanged.

---

## 2. Margins (unchanged this pass)

`MIDGARD_MARGIN_WIDTH = 6`. Adjacent join = 12. Fill `rgba(128, 128, 128, 0.10)`.

---

## 3. Ossia — root cause and fix

**Why it “disappeared”:** `applySpecialStaffRowPads` painted the bottom white pad **after** the content wrap, so the pad covered everything below `MIDGARD_STAFF_HEIGHT` — including the relocated ossia and low notes.

**Fixes:**

- Pad / margin rects are painted **behind** the content wrap.  
- `relocateMidgardOssiasBelow` uses tight child-glyph ink (not inflated group `getBBox`) and a **10px** gap under `midgardStaffBottom()`.  
- Ossia label moves with the group; text placement skips ossia contents.  
- In-wrap paper height extends through the bottom pad so ink sits on white paper.

Verified: ossia top ≈ **360.5**, lowest staff line ≈ **350.5** (with row shift).

---

## 4. Cropped Measure 5 note — root cause and fix

**Why height alone failed:** Increasing SVG height while leaving the white pad **on top of** the content still hid any ink below the staff. Secondary issue: SMuFL `getBBox` em-boxes (~160px) inflated row padding and misled overflow checks.

**General fixes (all measures / songs):**

- Paint-order fix above (pads behind content).  
- `measureContentVerticalOverflow` uses **tight** glyph spans (baseline ± font-size fraction) plus stems / ledgers / ossia ink.  
- `overflow: visible` on Special Staff measure DIVs and SVGs.  
- Shared row pads from the max overflow across the row (staff groups stay aligned).

Lowest real M5 notehead baseline sits just below the lowest staff line and inside the SVG viewport.

---

## 5. Measure 0 signature layout

General rule in `drawIntroSymbols`:

| Symbol | Placement |
|--------|-----------|
| G-clef | Anchor G4 (unchanged) |
| Key signature | Beside G-clef (unchanged flat pitches) |
| F-clef | Anchor F3 (unchanged) |
| Time signature | Right of F-clef; stave line 2 centered on F3 |

Bravura glyphs / Metrics sizes unchanged. One key + one time signature. Verified: time-sig mid Y = **210.5** = F-clef mid.

---

## 6. Verification

- `tsc --noEmit` and `npm run build` passed  
- Margins 6; ink clear; groups aligned; no Canvas  
- Ossia below staff; pad rects behind content  
- Time signature centered on F-clef  
- Browser screenshot reviewed  

---

## 7. Approval ask

Confirm visually: ossia just under the staff, low notes fully visible in white space, no large empty pad waste, and 6/8 beside the F-clef (not crowding the G-clef / flats).

---

*End of Phase F4.1 report.*
