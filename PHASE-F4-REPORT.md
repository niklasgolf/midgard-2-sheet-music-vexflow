# Phase F4 Report — First Complete midGard Musical Row and Intelligent Text Placement

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Remove temporary Special Staff title; engrave first `measureRows` row (M0–M6); reusable white-space text placement

---

## 1. Summary

The left column now shows the **first musical row** of the selected Song as seven independent SVG measures:

**M0 · M1 · M2 · M3 · M4 · M5 · M6**

The temporary “midGard Special Staff” title is removed. Ordinary textual annotations (fingerings, expressions, letter dynamics, ossia labels) are moved **vertically** into white spaces between / outside the colored staff groups, keeping their horizontal association with musical events. Traditional engraving and the Data Inspector are unchanged.

---

## 2. Title removal

`createSpecialStaffPanel` no longer creates `.special-staff-title`. The panel chrome (card background, border, padding) is unchanged. CSS for the title class was removed as unused.

---

## 3. First musical row

`engraveMidgardSpecialStaff` reads `song.header.measureRows[0]` (Ballade: `[0,1,2,3,4,5,6]`).

| Measure | Engraver |
|---------|----------|
| 0 | `engraveMidgardMeasure0` (clefs, Ab key, 6/8) |
| 1–6 | `engraveMidgardOrdinaryMeasure` (shared chromatic stave, hand colors) |

Architecture preserved:

- One measure = one DIV = one SVG  
- Dynamic content widths; reserved **28**-unit empty margins  
- Shared Metrics / Bravura / `Tables.STAVE_LINE_DISTANCE` geometry  
- Purple RH / green LH; no ordinary accidentals  
- Workspace / Special Staff column use `width: max-content` — horizontal scroll when needed; no SVG shrink

After optional external pads, all seven SVG heights match (measured **399** = staff **331** + unified top pad).

---

## 4. Text-placement algorithm

Module: `src/midgard/specialStaff/textPlacement.ts`  
Song / IndexedDB data are not modified — placement is engraving-only.

### 4.1 White zones (seven)

Built from the same geometry as the colored groups (`midgardGroupLines`):

| Zone | Kind | Role |
|------|------|------|
| `above` | external-above | Fallback above highest pink group |
| `gap-0` … `gap-4` | internal | Five white channels between the six groups |
| `below` | external-below | Fallback below lowest pink group |

Colored spans are reserved (group line 1→4 ± clearance). Time signatures / clefs are **not** moved (M0 musical symbols).

### 4.2 Candidates

- VF `g.vf-annotation` (expressions, letter dynamics)  
- Bare FretHandFinger digits (Times bold numbers drawn inside `.vf-notehead`)  
- Orphan expression-like text (e.g. “Ossia.”)

### 4.3 Priorities

1. Prefer **internal** gaps over external pads  
2. Among equals, prefer zone whose midpoint is closest to the annotation’s original mid-Y  
3. Prefer larger free capacity when distances tie  
4. Preserve **X**; only apply `translate(0, dy)`  
5. Entire text bbox must fit in the zone with clearance  
6. Reject slots that collide with noteheads, stems, beams, ledgers, other music, or already-placed text  
7. If no slot fits → leave glyph visible and record a **conflict** (never delete)

### 4.4 External fallback & row alignment

Placement may use virtual external extents. Required `topPad` / `bottomPad` are collected per measure; the **max** across the row is applied via `applySpecialStaffRowPads`:

- Wrap measure content in `translate(0, topPad)`  
- Expand every SVG to the same height  
- Colored groups stay vertically aligned across M0–M6  

### 4.5 First-row results (Ballade)

- **15** annotations placed; **0** unresolved conflicts  
- Examples: “m. v.”, “dolce”, fingerings `1`–`5` / `21` / `45`, “Ossia.”  
- Verification: effective boxes (including `data-midgard-text-dy`) clear of colored groups  

---

## 5. Verification

`tsc --noEmit` and `npm run build` passed.

Live DOM checks (Special Staff scope):

- No temporary title  
- 7 measure DIVs / 7 SVG roots, order `0…6`, single horizontal row  
- Group tops aligned; heights uniform (399)  
- Margins 28; no vertical staff chrome; no Canvas  
- Notehead size still shared with traditional (11.81 @ 30pt)  
- Text clear of colored groups; no placement conflicts  

Pre-existing traditional pedal-collision fails (M9–M24) remain out of scope.

---

## 6. Files touched

| File | Role |
|------|------|
| `specialStaff/textPlacement.ts` | White zones, collector, placer, row pads |
| `specialStaff/engraveMeasure1.ts` | Generalized ordinary-measure engraver |
| `specialStaff/engraveSong.ts` | First-row orchestration + unified pads |
| `specialStaff/specialStaffPanel.ts` | Title removed |
| `style.css` | Title CSS removed; `overflow-x: auto` on html/body |
| `main.ts` | Phase F4 verification |

---

## 7. Limitations

- Cross-measure slurs/ties/hairpins still deferred (Phase D)  
- Ossia notes use the shared midGard stave Y helper from traditional `drawMeasureOssias` (label is placed as text)  
- Very crowded future measures may need external pads more often; conflicts are reported explicitly  

---

## 8. Approval ask

Please confirm visually that:

1. The temporary title is gone  
2. M0–M6 form one continuous Special Staff row with aligned colored groups  
3. Fingerings / “m. v.” / “dolce” sit in white spaces and stay horizontally tied to their notes  
4. Traditional sheet and Data Inspector look unchanged  

---

*End of Phase F4 report.*
