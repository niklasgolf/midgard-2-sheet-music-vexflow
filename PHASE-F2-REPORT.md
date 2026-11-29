# Phase F2 Report — Blank midGard Special Staff

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Reintroduce Version 1 blank Special Staff (pure SVG) into the left column

---

## 1. Summary

Phase F2 draws one blank midGard Special Staff measure under the existing title **midGard Special Staff**. Geometry, colors, stroke, margins, and draw order match Version 1. No musical content is engraved on the Special Staff yet. Traditional sheet music, Song/IndexedDB, Inspector, selection, and toggles are unchanged.

---

## 2. Native geometry

| Constant | Value |
|----------|-------|
| Measure width | 400 |
| Measure height | 463.25 |
| Staff space | 14 |
| Line stroke | 1.25 |
| Side margin width | 28 |

Group tops (line centers): `0.625`, `84.625`, `168.625`, `252.625`, `336.625`, `420.625`.

Six groups × four lines = **24** horizontal lines (`#888888`).

Colored bands between consecutive lines in each group = **18** (`#FEEFEE` / `#ECF3FD` as in Version 1). Remaining gaps stay white (`#FFFFFF`).

Side margins: two rects filled `rgba(128, 128, 128, 0.10)`.

---

## 3. Drawing order

1. White paper background  
2. Colored staff bands  
3. Translucent side margins  
4. Horizontal staff lines  

Omitted (as required): notes, rests, ledger lines, measure numbers, tick labels, pickup markers, MIDI warnings, vertical barlines, enclosing borders inside the SVG.

---

## 4. Module layout

| File | Role |
|------|------|
| `src/midgard/specialStaff/geometry.ts` | Fixed vertical constants + group helpers |
| `src/midgard/specialStaff/blankMeasureStaff.ts` | `createBlankMidgardMeasureSvg({ width? })` + `drawBlankMidgardMeasureStaff` |
| `src/midgard/specialStaff/specialStaffPanel.ts` | Title + one measure DIV hosting one SVG |
| `src/midgard/specialStaff/verifyBlankStaff.ts` | Structural checks (24 / 18 / 2 / viewBox / colors) |

**Architecture prep:** measure width is optional; vertical geometry and native margin widths stay fixed so future adjacent measures can join seamlessly (ONE MEASURE = ONE DIV = ONE SVG). Multiple measures are not implemented yet.

Display: SVG `viewBox` keeps native units; CSS `width: 100%; height: auto` fits the left column while preserving aspect ratio.

---

## 5. Verification

Console checks (`__midgardVerification`) include:

- Exactly 24 horizontal lines  
- Exactly 18 colored bands  
- Exactly two shaded side margins  
- Native viewBox `400×463.25`  
- Group tops match Version 1  
- Band colors 12× Soft Pink + 6× Soft Blue  
- No Canvas on the page  

`npx tsc --noEmit` and `npm run build` both succeeded.

---

## 6. Preserved

- Traditional VF engraving / measure SVG sizes  
- IndexedDB / Song data  
- Musical Data Inspector, measure selection, Spring Green / Soft Rose  
- Toggle buttons and musical row layout  

---

## 7. Approval ask

Please confirm visually that the blank Special Staff in the left column matches Version 1 proportions and colors, fits the column without distortion, and does not disturb the traditional sheet music.

---

*End of Phase F2 report.*
