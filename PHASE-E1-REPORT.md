# Phase E1 Report — Musical Data Inspector

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review  
**Scope:** Two-column workspace — engraved sheet music + Song database inspector

---

## 1. Summary

Phase E1 adds a **Musical Data Inspector** beside the existing engraving. Both paths read the **same selected Song** from IndexedDB via SongRepository. Row membership for music and data comes only from `Song.header.measureRows`. Engraving algorithms were not changed.

```text
IndexedDB → SongRepository → Selected Song
  ├─ general piano engraver (left)
  └─ Musical Data Inspector (right, narrow)
```

---

## 2. Layout

| Element | Behaviour |
|---------|-----------|
| `#app` beige wrapper | Expands horizontally for music + inspector |
| Navy page background | Unchanged |
| Song Library + Measure frames | Unchanged |
| `.workspace` | CSS grid: `max-content` music column + `22rem` inspector |
| Paired rows | Each `header.measureRows` entry → one music row + one inspector row (tops aligned) |
| Shared data | Top of inspector column (not a measure card) |

Measure cards: white/off-white (`#fbfaf7`), subtle border, 10px radius, monospaced body, scroll when tall.

---

## 3. Data displayed

Actual Song schema values — no SVG reconstruction, no invented format.

**Per measure card**

| Source | Content |
|--------|---------|
| `composition.staves[*].measures[i]` | Staff state + voices (notes, stem, beams, tuplets, stemOverrides, grace wrappers) |
| Measure 0 | `music.measure0` + opening staff state from staves |
| `noteAttachments` | Entries whose `noteId` belongs to that measure |
| `continuous.spans` | Spans whose `from`/`to` touch that measure |
| `composition.spans` | Hairpins (and any other compose spans) touching that measure |
| `continuous.ossias` | Ossias anchored in that measure |

**Shared section**

- Full `Song.header` (including `measureRows`)
- Composition policies / `system` / `sheet` hints
- Continuous options (counts for spans/ossias; per-measure lists live on cards)
- Stave summary lines

---

## 4. Rendered vs omitted colouring

Presentation-only (`src/midgard/inspector/renderStatus.ts`). **Nothing is written back to IndexedDB.**

| Tone | Colour | Meaning |
|------|--------|---------|
| `ink` | `#292929` | Currently represented by the engraver |
| `omitted` | `#8B2020` | Stored in Song but not drawn |
| `structural` | muted italic | Catalogue / policies / comments |

### How classification is decided

Mirrors `applyDecorations.ts` / ordinary measure behaviour:

| Kind | Engraved? | Inspector |
|------|-----------|-----------|
| Voice notes, stems, beams, tuplets, stemOverrides | Yes | `#292929` |
| Quiet rest → `skip` / GhostNote | Yes (spacing) | `#292929` |
| Grace notes (+ GraceNoteGroup `slur`) | Yes | `#292929` |
| `noteAttachments` stroke / fingering / articulation / ornament / dynamic / expression | Yes | `#292929` |
| Continuous `pedal` with both ends in same measure | Yes | `#292929` |
| Compose `hairpin` / `curve` / `tie` with both ends in same measure | Yes (Factory path) | `#292929` |
| Continuous `slur` / `tie` (any) | **No** — philosophy / continuation later | `#8B2020` |
| Continuous kinds other than pedal (beam, ottava, …) | **No** — not wired | `#8B2020` |
| Cross-measure hairpin / pedal endpoints split across SVGs | **No** in either SVG | `#8B2020` on both touching cards |
| Header / measureRows / policies | Used by layout/engine | structural |

Mixed objects (e.g. a grace wrapper) colour individual properties where needed (`grace.slur` stays ink because GraceNoteGroup still draws it).

---

## 5. Files

| File | Role |
|------|------|
| `src/midgard/inspector/*` | Collect + classify + DOM (separate from engraver) |
| `src/main.ts` | Workspace mount; E1 verification; song-select refresh |
| `src/style.css` | Two-column workspace + card styles + ink/omitted colours |
| `DEVELOPMENT-PLAN.md` | E1 status |
| `PHASE-E1-REPORT.md` | This report |

---

## 6. Verification

| Check | Expected |
|-------|----------|
| Measure music DIVs / SVG roots | 25 / 25 |
| Measure data cards | 25 (including Measure 0) |
| Music ↔ inspector row `data-measure-numbers` | Match `header.measureRows` |
| Omitted (dark red) lines | Present (slurs/ties) |
| Shared section | Present |
| Engraving regressions / pedal collision / no Canvas | Unchanged console suite |
| `tsc` + production build | Clean |
| Browser automation | Not prolonged — confirm visually |

---

## 7. Visual review ask

Confirm the inspector rows track the five musical rows, that Measure cards show real Song JSON, and that dark red correctly marks stored-but-undrawn markings (especially slurs/ties).

---

*End of report.*
