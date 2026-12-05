# Phase G4 Report — Complete Étude on Portrait A4 Pages

**Project:** midGard Sheet Music v2  
**Date:** 2026-12-05  
**Status:** **Complete for visual review** (title-space control + vertical midGard)  
**Baseline:** `d409c25` (G3 close-out)  
**Primary target:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl` (gitignored; never bundled)

> **Scope:** Full-score MusicXML → one validated `Song` (all 78 source measures) on **portrait A4** in both notation systems. **midGard** reads **vertically** (measures engraved horizontally, then rotated 90° CW; two equal columns per page). **Traditional** stays **horizontal**. Cross-bar tie graphics, general import UI, and permanent IndexedDB remain **deferred**.

---

## 1. Final result

Complete Étude loads by default in the normal midGard tab (dev). Both views engrave from the same Song. midGard pages stack left (vertical reading); traditional right (horizontal). Ballade remains selectable.

### Reading direction

| System | Reading | Page structure |
|--------|---------|----------------|
| **midGard** | Musical time **top → bottom** (each measure DIV/SVG rotated **90° CW** after horizontal engraving) | Exactly **two equal-width columns**; fill left downward, then right, then next page; optional title-space blanks on page-1 left only |
| **Traditional** | Left → right, rows → pages (unchanged) | Width-packed rows |

### Actual page counts (live app, title space default = 2)

| Notation | Pages | Notes |
|----------|------:|-------|
| **midGard (vertical)** | **12** | M0–M6 … M73–M77 |
| **Traditional (horizontal)** | **16** | Independent breaks |

midGard page metas at default title space = 2 (40 mm blocks): M0–M6 · M7–M12 · M13–M19 · M20–M27 · M28–M32 · M33–M37 · M38–M44 · M45–M51 · M52–M57 · M58–M64 · M65–M72 · M73–M77.

---

## 2. Title space (this pass)

| Piece | Detail |
|-------|--------|
| Control | Toolbar **Title space** select: **0 / 1 / 2 / 3 / 4**, default **2** (`mountTitleSpaceControl`) |
| Block height | **40 mm** fixed physical height per blank DIV (`TITLE_SPACE_BLOCK_HEIGHT_MM`; CSS `height: 40mm`; packing uses matching px at 96 dpi ≈ 151.18 px). Setting **4** reserves **160 mm** (4×40). |
| Placement | N blank `.a4-title-space-block` DIVs at the **top of page-1 left column only**; later pages and right column never get them |
| Setting 0 | Pickup (M0) at top of first column — no blanks |
| Musical role | **None** — layout space only; not measures; absent from measure numbering, page measure-range metas, Song, and Data Inspector |
| Repack | Changing the control reflows midGard pages from the pickup without re-engraving (`reflowMidgardTitleSpace`); traditional column untouched |
| Print | Blank blocks remain in the midGard page flow (not chrome); control itself is `.app-chrome` and hidden when printing |

### Page-1 column fill by setting (live)

| Title space | Page-1 left | Page-1 right | midGard pages |
|------------:|-------------|--------------|--------------:|
| 0 | M0–M3 | M4–M6 | **12** |
| 1 | T + M0–M3 | M4–M6 | 12 |
| 2 (default) | T×2 + M0–M2 | M3–M6 | **12** |
| 3 | T×3 + M0–M1 | M2–M4 | 12 |
| 4 | T×4 + M0 | M1–M3 | **12** (p.1 meta M0–M3; later ranges shift) |

At **40 mm** blocks, setting **4** reserves **160 mm** and pushes more music off page-1 left; page **count** remains 12 for settings 0 / 2 / 4 while page-1 measure ranges change at 4.

Key files: `a4Pages.ts` (`titleSpaceBlocks`, `createTitleSpaceBlock`), `titleSpaceControl.ts`, `musicalDataInspector.ts` (reflow), `style.css`, `main.ts` (mount + verify 0–4).

---

## 3. Vertical midGard layout (prior pass, still in force)

| Piece | Detail |
|-------|--------|
| Engraving | Unchanged horizontal renderer / Song |
| Rotation | Finished measure host only (`a4-midgard-rotate-inner`); page/columns stay upright |
| Footprint | Slot reserves rotated size: engraved **width → vertical** extent; engraved **height → cross-column** extent |
| Pitch align | Full-staff frame; min/max versions shifted so absolute `midgardNoteY` shares column X |
| Overflows | **Reported**, not cropped/shrunk — see §6 |

---

## 4. Full-score import (unchanged from earlier G4)

78 measures; grace / tuplets / mid-clefs / ties as before. 25 continuous tie spans; cross-bar curves deferred. MXL stays ignored / out of production bundle.

---

## 5. Verification

| Check | Result |
|-------|--------|
| Title space control default 2; options 0–4 | **Pass** (live app) |
| Blocks only top-left page 1; height 40 mm | **Pass** (all five settings) |
| Setting 4 reserves 160 mm; pickup below blanks | **Pass** |
| 78/78 midGard source order after each setting | **Pass** |
| Page counts at title space 0 / 2 / 4 | **12 / 12 / 12** |
| Title blocks absent from ranges / Song / inspector | **Pass** |
| Traditional view unchanged | **Pass** |
| 78/78 traditional order | **Pass** (prior) |
| Shared pitch X / 90° CW / scale | **Pass** (unchanged this pass) |
| Print CSS: chrome hidden; title blanks print with midGard | **Pass** (stylesheet); interactive print dialog **not** opened |
| Ballade still opens | **Pass** (title-space reflow no-ops off A4) |
| `tsc --noEmit` | **Pass** after this pass |

---

## 6. Overflow / clipping (default title space = 2)

Prior “page 7” wide-passage candidates at **title space = 2**:

| Measure | Placement | Cross extent vs column (~346 px) | Still clips? |
|--------:|-----------|----------------------------------|--------------|
| M41 | p.7 left | ~373 px | **Yes** (`overflow: hidden` on page/body) |
| M42 | p.7 right | ~371 px | **Yes** |
| M43 | p.7 right | ~350 px | **Yes** |
| M44 | p.7 right | ~401 px | **Yes** |
| M45 | p.8 left | ~350 px | **Yes** |
| M46 | p.8 left | ~382 px | **Yes** |
| M57 | p.9 right | ~386 px | **Yes** |
| M58 | p.10 left | ~361 px | **Yes** |
| M59 | p.10 left | ~361 px | **Yes** |

Title space does **not** change these overflows. This pass does **not** mask overflow or rescale music; column-width review is deferred.

---

## 7. Remaining / deferred

- Review / adjust column widths for wide passages (M41–46, M57–59 still clip)
- Interactive print preview confirmation
- Upright title + composer ink inside the reserved blocks
- Cross-bar tie/slur graphics; general import UI; IndexedDB permanence
