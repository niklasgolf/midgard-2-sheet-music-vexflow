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

## 7. Colored noteheads ON refinements (this pass)

Quiet fingering-colored heads on the Special Staff (Étude; Title space 2). Classic **OFF**, traditional engraving, true-time UPQ, and the four-slot A4 layout are unchanged.

| Piece | Detail |
|-------|--------|
| Stems / beams / flags | **`MIDGARD_STEM_BEAM_INK = #595959`** (gray; not black musical ink) |
| Outer notehead footprint | Unchanged — base stroke **`MIDGARD_NOTEHEAD_OUTLINE_WIDTH = 5.0`** |
| Inward black rim | Clipped overlay stroke; final **`MIDGARD_NOTEHEAD_INSET_RIM = 1.25`** (visible inward weight; overlay SW = 2× inset = **2.5**) |
| Ledger length (ON only) | **`endPad = OUTLINE_WIDTH/2 + MIDGARD_LEDGER_PAST_OUTER_RIM_PX`** with **`PAST_OUTER_RIM = 3.25`** → endPad **5.75** |
| Measured ledger path | Head ≈ **11.813** → ON length **23.313**; OFF keeps strokePx **3** → **17.813** |
| OFF / traditional ledgers | Original VF strokePx padding only |

### M0 pickup regression (B3 `r0-0-0`, finger 2 → `#B6DDFE`)

The inward-rim overlay used a `<clipPath>` under SVG `<defs>`. The clip glyph did **not** inherit Bravura `font-size` from the stave subtree (M0 often omits an explicit `font-size` on the head `<text>`). Clip computed ≈ **13.33px** vs head **40px** → clip bbox ≈ **3.94** wide vs base **11.81** → the light-blue center was clipped away and the opaque black base read as a solid head even though `fill="#B6DDFE"` was present.

**Fix:** `stampExplicitTextFont` copies computed font-size / family (and non-default style/weight) onto the clip clone — shared by every Special Staff rim head. Combined with inset **1.25**, the finger-2 center reads at A4 size.

### Verification

| Check | Result |
|-------|--------|
| Screen: M0 center visibly `#B6DDFE`; clip font 40px; clip bbox matches base | **Pass** |
| Screen: gray stems/beams `#595959`; outer footprint unchanged | **Pass** |
| Screen: ON ledgers past outer rim (center + pair); min same-Y gap ≈ **35.19** (no new overlaps) | **Pass** |
| Toggle OFF → ledger length **17.813**; traditional engraving untouched | **Pass** |
| `Emulation.setEmulatedMedia("print")`: M0 blue + ON ledger length held | **Pass** |
| Physical A4 print | **Open** — not yet checked on paper |
| Comparison crops | Kept **local only** (`agent-tools/verify-crops/`; not for commit) |

---

## 8. Remaining / deferred

- Column widths for wide passages (pitch-axis clipping)
- Upright title + composer ink inside title slots
- Cross-bar tie/slur graphics; general import UI; IndexedDB permanence
- Grace lane; dense same-onset stem/beam polish without moving time
- Physical A4 print check for Colored noteheads ON (gray stems, inward rim, M0 blue, extended ledgers)
