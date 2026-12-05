# Phase G4 Report — Complete Étude on Portrait A4 Pages

**Project:** midGard Sheet Music v2  
**Date:** 2026-12-05  
**Status:** **Complete for visual review** (four equal column slots + title-space slots + true-time + full-slot Type B M0)  
**Baseline:** `d409c25` (G3 close-out)  
**Primary target:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl` (gitignored; never bundled)

> **Scope:** Full-score MusicXML → one validated `Song` (all 78 source measures) on **portrait A4** in both notation systems. **midGard** reads **vertically** (measures engraved horizontally, then rotated 90° CW; two equal columns; **four equal-height slots** per column). **Traditional** stays **horizontal**. Cross-bar tie graphics, general import UI, and permanent IndexedDB remain **deferred**.

---

## 1. Final result

Complete Étude loads by default in the normal midGard tab (dev). Both views engrave from the same Song. midGard left; traditional right. Ballade remains selectable.

### Reading direction

| System | Reading | Page structure |
|--------|---------|----------------|
| **midGard** | Musical time **top → bottom** (90° CW per measure) | Two equal columns; **4 slots/column**; title slots on page-1 left only; side meta 90° CW |
| **Traditional** | Left → right (unchanged) | Width-packed rows; top meta |

### Page counts by Title space (live)

| Title space | Page-1 left | Page-1 right | midGard pages |
|------------:|-------------|--------------|--------------:|
| **0** | M0–M3 | M4–M7 | **10** |
| **1** | T + M0–M2 | M3–M6 | **10** |
| **2** (default) | T×2 + M0–M1 | M2–M5 | **10** |
| **3** | T×3 + M0 | M1–M4 | **11** |
| **4** | T×4 (no music) | M0–M3 | **11** |

Traditional: **16** pages (unchanged).

---

## 2. Title space = column slots

| Piece | Detail |
|-------|--------|
| Control | Options **0–4**, default **2** |
| Slot height | **`midgardSlotHeightPx()` = 270 px** (≈ **71.44 mm**; nominal 71.75 mm before border) |
| Placement | Exactly N blank slots at top of **page-1 left** only |
| Musical role | None — not in Song, numbering, page ranges, or inspector |
| Setting 2 | Two title slots; **M0 in left slot 3**, **M1 in left slot 4**; M2 top of right |

---

## 3. Page geometry + four-slot packing

| Piece | Detail |
|-------|--------|
| Page | Portrait A4 **210×297 mm** |
| midGard margins | Top/bottom **5 mm**; sides **12 mm** |
| Slots/column | **`MIDGARD_SLOTS_PER_COLUMN = 4`** |
| Slot height | `floor(bodyH / 4)` = **270 px** |
| Joins | Gap **0**; shaded margins (`MIDGARD_MARGIN_WIDTH = 6`) |
| Side meta | Far-left, 90° CW |
| Traditional | Unchanged |

### Measured regular column (live)

| Quantity | Value |
|----------|------:|
| Slot / bar height | **270 px** |
| Top / bottom page margins | **≈ 5.26 mm / ≈ 5.99 mm** |
| Inter-slot gaps | **0** |

---

## 3a. True-time (one ordinary bar = one slot)

| Piece | Detail |
|-------|--------|
| **UPQ** | **`MIDGARD_UNITS_PER_QUARTER = 117`** |
| Sixteenth step | **29.25** SVG px |
| Ordinary 2/4 width | **270** px |
| Edge pad | 12 (retained) |

---

## 3b. Type B M0 — full-slot SVG (this pass)

| Piece | Detail |
|-------|--------|
| Host / SVG width | **270 px** (= ordinary slot; staff bands + lines **0→270**) |
| Intro | Clefs, key, meter remain at the **left** (before rotation = top) |
| Pickup window | Right-aligned: `musicBlockLeft = width − margin − midgardMusicTimeWidth(span)` |
| Pickup duration | Still **1/8** at shared UPQ (not stretched) |
| Étude note X | B3 eighth + rest heads at **x = 193.5** (= timeOrigin); music ends at **252**; right margin at **264–270** |
| After 90° CW | Pickup near **bottom** of M0 slot; M1 directly below |
| Seam | Gap **0**; shaded margins meet M1 |
| Applies to | Type B anacrusis M0 generally (`engraveMeasure0.ts`) |
| Type A | Unchanged (compact signatures-only width) |

### Title space = 2 check (live)

| Check | Result |
|-------|--------|
| Left column | T×2, then **M0** (slot 3), **M1** (slot 4) |
| Right column | M2–M5 |
| M0 slot H / SVG W / M1 W | **270 / 270 / 270** |
| M0→M1 seam gap | **0** |
| 78/78 order | **Pass** |
| Pages | **10** |

---

## 4. Full-score import (unchanged)

78 measures; cross-bar curves deferred. MXL stays ignored / out of production bundle.

---

## 5. Verification

| Check | Result |
|-------|--------|
| Four-slot layout + title space 0–4 | **Pass** |
| M0 full-slot staff to seam (title space 2) | **Pass** (SVG/lines/bands width 270) |
| Pickup right-aligned, duration 1/8, near bottom after rotation | **Pass** (heads x=193.5) |
| Shaded seam + glyph clearance (edge pad 12) | **Pass** |
| 78 measures in order | **Pass** |
| Traditional unchanged (16 pages) | **Pass** |
| G2 / G3 | **75/0** / **79/0** |
| `tsc` + production build | **Pass** |

---

## 6. Overflow / clipping

Pitch-axis overflows vs column width still reported / clipped. Column-width review deferred.

---

## 7. Remaining / deferred

- Column widths for wide passages (pitch-axis clipping)
- Upright title + composer ink inside title slots
- Cross-bar tie/slur graphics; general import UI; IndexedDB permanence
- Grace lane; dense same-onset stem/beam polish without moving time
