# Phase E1.1 Report — Independent Tabbed Musical Data Inspector

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Presentation/interaction only — tabbed inspectors locked to musical row heights

---

## 1. Summary

Phase E1.1 replaces stacked measure cards with **one independent tabbed inspector panel per musical row**. Sheet music remains dimensionally authoritative: inspector panels are absolutely positioned to match each `.sheet-row-segment` top/height and cannot grow music rows, change measure widths, or recreate SVGs.

---

## 2. Layout solution

| Piece | Behaviour |
|-------|-----------|
| `.workspace-music-stack` | Natural column of sheet segments; owns all musical dimensions |
| `.workspace-inspector-stack` | Narrow column; height set in JS from music stack |
| `.inspector-panels-host` | Absolute fill of inspector stack |
| `.inspector-panel` | `position: absolute`; `top`/`height` copied from the matching music segment via `ResizeObserver` + `syncHeights()` |
| Shared data | `<details>` overlay above the inspector column (`top: -2.55rem`) — does not shift musical rows |

**Why not `height: 100%` alone?** In a flex/grid pairing, inspector intrinsic content can still contribute to row size. Absolute panels inside a host whose height is assigned from the music stack contribute **zero** in-flow size, so long data can only scroll inside `.inspector-scroll`.

Row membership still comes only from `Song.header.measureRows` (via `activeMeasureRows`).

---

## 3. Tab architecture

- One panel per active measure row.
- Tabs generated dynamically: `M{n}` for each measure in that row.
- Initial selection: first measure of each row (independent per panel).
- Chrome (tabs + heading + Copy) stays fixed; body scrolls.
- Copy button writes the selected measure’s inspector text to the clipboard.

---

## 4. Measure selection (future editor ready)

`createMeasureSelection()` (`src/midgard/inspector/measureSelection.ts`) is a small pub/sub controller:

- Inspector tab → `selection.select(n, 'inspector-tab')` + outline on the musical measure.
- Musical measure click → `selection.select(n, 'measure-click')` + matching tab (`showMeasure`, no re-notify loop).
- Highlight: `.measure.is-inspector-selected > svg { outline }` — no padding/border-box change.
- No re-engraving; SVG node identity preserved.

A future Musical Data Editor can subscribe to the same controller and reuse `collectMeasureData` / `collectSharedData` without restructuring the inspector.

---

## 5. Data Inspector toggle

- Button **Data inspector** beside **Measure frames** (same styling / `aria-pressed` / localStorage).
- Key: `midgard.dataInspector` (`on`/`off`).
- Class on `#app`: `data-inspector-on`.
- When off, `.workspace-inspector-stack { display: none }` — music stack size unchanged (verified).

---

## 6. Colour convention (E1.2)

| Style | Meaning |
|--------|---------|
| `#292929` text, neutral background | Currently engraved |
| Soft Rose `#FBE3E6` full-line background + `#292929` text | Stored but not engraved |
| Spring Green `#45C77B` 2px SVG outline | Selected measure |

Classification still lives in `renderStatus.ts` (presentation only).

---

## 7. Files

| File | Change |
|------|--------|
| `src/midgard/inspector/musicalDataInspector.ts` | Tabbed panels, height sync, two-way selection |
| `src/midgard/inspector/measureSelection.ts` | Independent selection controller |
| `src/midgard/ui/dataInspectorToggle.ts` | Visibility toggle + persistence |
| `src/style.css` | Music-authoritative workspace + panel/tab/scroll styles |
| `src/main.ts` | E1.1 verification; mount toggles; dispose on song change |
| `DEVELOPMENT-PLAN.md` | E1.1 status |
| `PHASE-E1.1-REPORT.md` | This report |

**Not modified:** Song schema, Ballade seed music, VexFlow engraving algorithms.

---

## 8. Verification (console)

Extended checks include:

- 25 measure DIVs / 25 SVG roots / five music rows  
- One inspector panel per row; tabs = measures in `measureRows`  
- Panel height/top equals musical segment (±1.5px)  
- Tab switch does not recreate SVGs or change music stack size  
- Hiding Data inspector does not change music dimensions  
- Internal `.inspector-scroll` present; omitted (Soft Rose) lines present  
- Prior engraving / pedal / frames regressions still run  

`tsc --noEmit` and production build: clean.  
Browser automation: not used — visual review by Niklas.

---

## 9. Visual review ask

Confirm each inspector panel’s top/bottom edges match its musical row, tabs switch without moving the score, and the Data inspector toggle leaves engraving geometry unchanged.

---

*End of report.*
