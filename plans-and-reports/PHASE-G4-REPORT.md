# Phase G4 Report — Complete Étude on Synced A4 Pages (midGard Portrait / Traditional Landscape)

**Project:** midGard Sheet Music v2  
**Date:** 2026-12-06  
**Status:** **Complete for visual review** (four equal column slots + title-space + true-time + Type B M0 + **synced traditional landscape CSS Grid with uniform fit-scale fallback**)  
**Baseline:** `d409c25` (G3 close-out)  
**Primary target:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl` (gitignored; never bundled)

> **Scope:** Full-score MusicXML → one validated `Song` (all 78 source measures). **midGard** stays **portrait A4** (210×297 mm), reading **vertically** (measures engraved horizontally, then rotated 90° CW; two equal columns; **four equal-height slots** per column). **Traditional** is **landscape A4** (297×210 mm), horizontal systems, and **shares midGard’s page measure ranges**. The local Étude loader persists personal fingerings and midGard engraving overrides in IndexedDB. General import UI remains deferred.

---

## 1. Final result

Complete Étude loads by default in the normal midGard tab (dev). Both views engrave from the same Song. midGard left; traditional right. Ballade remains selectable.

### Reading direction

| System | Reading | Page structure |
|--------|---------|----------------|
| **midGard** | Musical time **top → bottom** (90° CW per measure) | Portrait A4; two equal columns; **4 slots/column**; title slots on page-1 left only; side meta 90° CW |
| **Traditional** | Left → right across each system, then the next system down | Landscape A4; **same measure IDs per page as midGard**; width/height-packed rows at **100%**; out-of-flow meta |

### Page-break rule (synced stacks)

**midGard is the page-break authority.** After packing midGard vertical pages (including Title space on page 1), each traditional page receives exactly that page’s ordered measure list (left column then right). Changing Title space rebuilds **both** stacks from the new live ranges. Ranges are derived from the layout — **not** hardcoded for the Étude. No special packing rules for pages 5–7.

### Page counts by Title space (live — both stacks identical)

| Title space | Page 1 | Page 2 | Final page | Pages |
|------------:|--------|--------|------------|------:|
| **0** | M0–M7 | M8–M15 | M72–M77 | **10** |
| **2** (default) | M0–M5 | M6–M13 | M70–M77 | **10** |
| **4** | M0–M3 | M4–M11 | M76–M77 | **11** |

All **78** measures appear once in each view. Title-space column detail (left/right blanks) is unchanged from §2.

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
| midGard page | Portrait A4 **210×297 mm** |
| Traditional page | Landscape A4 **297×210 mm** |
| midGard margins | Top/bottom **5 mm**; sides **12 mm** |
| Traditional margins | **12 mm** all sides |
| Slots/column | **`MIDGARD_SLOTS_PER_COLUMN = 4`** |
| Slot height | `floor(bodyH / 4)` = **270 px** |
| Joins | Gap **0**; shaded margins (`MIDGARD_MARGIN_WIDTH = 6`) |
| Side meta | Far-left, 90° CW (midGard); out-of-flow (traditional) |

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

78 measures. See §10 for cross-measure tie rendering. The MXL stays ignored and out of the production bundle.

---

## 5. Verification

| Check | Result |
|-------|--------|
| Four-slot layout + title space 0–4 | **Pass** |
| M0 full-slot staff to seam (title space 2) | **Pass** (SVG/lines/bands width 270) |
| Pickup right-aligned, duration 1/8, near bottom after rotation | **Pass** (heads x=193.5) |
| Shaded seam + glyph clearance (edge pad 12) | **Pass** |
| 78 measures in order (both editions) | **Pass** |
| Traditional synced to midGard ranges (Title space 0 / 2 / 4) | **Pass** |
| midGard portrait 210×297; traditional landscape 297×210 (screen) | **Pass** |
| G2 / G3 | **75/0** / **79/0** |
| `tsc` + production build | **Pass** |

---

## 6. Overflow / clipping

Pitch-axis overflows vs column width still reported / clipped. Column-width review deferred.

---

## 7. Colored noteheads ON refinements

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

The inward-rim overlay used a `<clipPath>` under SVG `<defs>`. The clip glyph did **not** inherit Bravura `font-size` from the stave subtree. **Fix:** `stampExplicitTextFont` copies computed font-size / family onto the clip clone.

### Verification

| Check | Result |
|-------|--------|
| Screen: M0 center visibly `#B6DDFE`; clip font 40px; clip bbox matches base | **Pass** |
| Screen: gray stems/beams `#595959`; outer footprint unchanged | **Pass** |
| Screen: ON ledgers past outer rim; min same-Y gap ≈ **35.19** | **Pass** |
| Toggle OFF → ledger length **17.813**; traditional engraving untouched | **Pass** |
| Physical A4 print | **Open** (print-media CSS checked; no PDF dialog) |
| Comparison crops | Kept **local only** (`agent-tools/verify-crops/`; not for commit) |

---

## 8. Traditional visual-ink + 100% fit (prior pass)

**Policy:** midGard ranges stay authoritative. Traditional notehead size / staff-line spacing / VexFlow scale stay fixed. **No per-page CSS scale.** Measures are never moved to another page to hide a shortfall.

### 8a–8c. Visual-ink diagnosis and fix

Bravura `<text>` `getBBox()` returns the font em-box (~160 px at 40 px), not painted ink. `measureSvgVisualInkBounds` + Bravura glyph ink tables trim viewBoxes; row align still shares one vertical frame per row. CSS row gap remains **`TRADITIONAL_A4_ROW_GAP_PX = 8`**; ink margin **`TRADITIONAL_A4_INK_MARGIN_PX = 4`**.

---

## 9. Traditional landscape A4 + CSS Grid + fit-scale fallback (this pass)

### 9a. Geometry and packing

| Piece | Detail |
|-------|--------|
| Page box | **297 × 210 mm** (screen + print) |
| Page padding | **Top/bottom 0**; left/right **12 mm** (far-right rotated label) |
| Body | CSS Grid — one track per system shell; base **gap 0** |
| Available body H | Full landscape height − 2 px border ≈ **792 px** |
| Printable width | ≈ **1032 px** |
| Surplus | `align-content: space-evenly` after the music fits (100% or scaled) |
| Authority | midGard page ranges; Title space rebuilds both stacks |
| midGard | Portrait layout/scale unchanged |

### 9b. Fit fallback order (any Song / any page)

1. Take the ordered midGard page range; pack complete horizontal systems; tight SVG bounds; try **100%** with gap **0**.
2. If it fits → keep **100%**; `space-evenly` for surplus.
3. If it still overflows → smallest uniform scale `min(1, availW/reqW, availH/reqH)` with **`TRADITIONAL_A4_FIT_EDGE_CLEARANCE_PX = 4`** on each edge. Scale all systems together in both axes. A4 page + rotated label stay full size.
4. Reserve scaled footprint via `.a4-traditional-system-shell` sized to `unscaled × scale` (inner `transform: scale(s)`); do **not** leave an unscaled layout box. Remaining space → `space-evenly`.
5. Scales **&lt; 0.95** (`TRADITIONAL_A4_SUBSTANTIAL_SCALE_BELOW`) are reported for review. No hardcoded song IDs, page numbers, or scale %.

### 9c. Live scales — Title space 2 (default)

| Page | Range | Fit scale | Unscaled req H | Notes |
|-----:|-------|----------:|---------------:|-------|
| 1–5, 7–10 | (synced) | **100%** | fits | space-evenly |
| **6** | **M38–M45** | **91.55%** (~92%) | **856** → scaled **784** | shell stack 784; overflow bottom **0**; space-evenly shares ≈2 px |

Verification case matches the prior shortfall math: (792 − 2×4) / 856 ≈ **0.916**.

### 9d. Title space reflow (fallback follows overflow, not page #)

| Title space | Scaled page(s) | Range | Scale | 78/78 + ranges match |
|------------:|----------------|-------|------:|:--------------------:|
| **0** | P6 | M40–M47 | **85.3%** | Pass |
| **2** | P6 | M38–M45 | **91.6%** | Pass |
| **4** | **P7** (not P6) | M44–M51 | **90.8%** | Pass |

### 9e. Print

Checked with CDP print-media emulation + `data-print-notation` (not OS print dialog / physical PDF):

| Check | Result |
|-------|--------|
| Traditional print | Landscape A4; P6 transform scale ≈0.916 retained; midGard column hidden |
| midGard print | Portrait A4; traditional column hidden |
| Diagnostic backgrounds | Cleared in print |
| Page label | Absolute, far-right, full size |
| Physical printer margins / generated PDF | **Not measured** |

---

## 10. Grace notes, ties, and playing-copy overrides

midGard places before-graces immediately ahead of their main note on the time
axis and remaps them onto their chromatic pitch lanes. Grace heads use the
same saved fingering source and palette as ordinary heads, with a thinner
outline at grace size. The midGard view omits grace slurs. Cross-measure ties
show held keys with two separate Light caramel half-curves, one per measure.
The incoming head, stem, and its ledger lines use the same caramel ink.

The optional Song header field `midgardEngraving` stores presentation choices
by stable note ID. The local Étude loader seeds it from
`etudeEngravingOverrides.json` when absent and preserves saved choices across
MusicXML reimports. The renderer reads the overrides without rewriting the
imported notes or personal fingerings.

- M7 and M8 show the red A♯4 grace heads before their saffron G♯4 main notes.
  Both M7 inner-voice beams and the first M8 inner-voice beam point left and
  use the right-hand transparency rule.
- The M20 grace group keeps its source IDs and fingerings. In midGard, its
  red G♯4 and saffron F♯4 display just before the blue E4 at the start of M21.
  The traditional edition keeps the source group attached to M20.
- Visually checked the M7/M8 grace colors and the M20/M21 placement in Chrome.
  The production build passed. Printed output of these changes is unverified.

## 11. Remaining / deferred

- Column widths for wide midGard passages (pitch-axis clipping)
- Upright title + composer ink inside title slots
- General import UI and an editor for saved midGard engraving overrides
- Dense same-onset stem/beam polish without moving time
- Physical PDF / print-dialog check (hardware margins vs CSS)
- Optional: revisit midGard packing if substantial traditional scales become common
