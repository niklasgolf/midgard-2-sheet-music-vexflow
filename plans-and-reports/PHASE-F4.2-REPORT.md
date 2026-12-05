# Phase F4.2 Report — Native VexFlow Ledger Lines for the midGard Staff

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** midGard chromatic ledger rules + original VexFlow ledger stroke rendering; Measure 5 lowest-note investigation

---

## 1. Summary

Custom gray DOM ledger stubs are gone. Special Staff ledgers now use **midGard pitch-class geometry** to decide which lines are needed, and **VexFlow `StaveNote.drawLedgerLines`** for the actual strokes (thickness, length, color, draw order, chord merging).

Measure 5’s lowest green note (D♯1, MIDI 27) is complete: center ledger through the notehead, stem fully inside the padded SVG, no clip.

---

## 2. Measure 5 lowest note — investigation

| Hypothesis | Finding |
|------------|---------|
| Notehead glyph defect | No — Bravura notehead renders fully |
| Stem truncated | No — stem tip at local y≈356.5; ≈29.5px clearance to SVG bottom |
| SVG height / clipping | Not the root cause (F4.1 pads already keep ink inside) |
| Paint order | Old custom ledgers were drawn **after** noteheads as thin `#888` stubs |
| Missing / wrong ledger | **Yes** — D♯ requires a **center** ledger; old midGard ledgers looked like staff-rule extensions and did not match VF engraving |

**Correction (general):** install midGard `getLedgerLines` + keep VF `drawLedgerLines` (ledgers under noteheads, `lineWidth: 2`, `#444`, `strokePx` padding). No Measure-5-specific workaround.

---

## 3. Architecture

```
midGard (geometry)          VexFlow (rendering)
─────────────────           ───────────────────
midgardLedgerKind(midi)  →  which Ys
midgardLedgerYs(midi)    →  vertical centers
computeMidgardLedgerSegments → {x,y,width}[]
installMidgardLedgerDrawing  → overrides getLedgerLines only
                            StaveNote.drawLedgerLines() unchanged
```

Traditional five-line ledger eligibility (`highestLine` / `lowestLine` loops) is **not** applied to Special Staff notes.

---

## 4. midGard ledger rules (normal six-group range)

Determined from **sounding MIDI** (enharmonics share a pitch class):

| Pitch class | Examples | Ledgers |
|-------------|----------|---------|
| 1 | C♯ / D♭ | One through notehead center |
| 2 | D | One above + one below (no center); Ys = adjacent C♯ / D♯ |
| 3 | D♯ / E♭ | One through notehead center |
| All others | C, E, F, … | None |

Works across octaves, both hands, single notes and chords (heads sharing a ledger Y merge into one VF segment spanning the outermost heads ± `strokePx`).

---

## 5. Original VexFlow functions reused

From adapted VF 5.11.0 engraving (`src/midgard/engine/stavenote.ts`):

| Function | Role in F4.2 |
|----------|----------------|
| **`StaveNote.drawLedgerLines`** | **Reused as-is** — `ctx.save` → apply ledger style → horizontal `moveTo`/`lineTo`/`stroke` → `restore`. Called before noteheads. |
| **`StaveNote.getLedgerLines`** | **Replaced per note** with `computeMidgardLedgerSegments` (same `{x,y,width}` contract). Width math mirrors the original: notehead displacement span + `2 * strokePx` (`LEDGER_LINE_OFFSET` / `renderOptions.strokePx`, default 3). |
| **`Stave.getDefaultLedgerLineStyle`** | Style baseline — `lineWidth: 2`, fallback stroke `#444`. Special Staff sets `setLedgerLineStyle({ lineWidth: 2, strokeStyle: '#444' })` so hand colors do not tint ledgers under `drawWithStyle`. |

No second independent SVG ledger painter.

---

## 6. Deferred — extreme pitches

Notes outside the six colored groups keep correct Y and still receive C♯/D/D♯ rules by pitch class when applicable.  
**Not designed yet:** additional ledger cascades for pitches far above/below the staff. Documented limitation only.

---

## 7. Preserved

- Six colored groups + geometry, margins 6, Bravura sizes  
- Hand colors (RH `#502568`, LH `#185C37`)  
- M0 clef / key / time placement  
- Fingering, expression, ossia  
- Song / IndexedDB, traditional sheet, Data Inspector  
- Independent measure DIV + SVG; SVG only; Special Staff still M0–M6  

---

## 8. Verification

- All 12 pitch classes × octaves 2–5: kind + Y geometry checks pass  
- Enharmonics C♯≡D♭, D♯≡E♭  
- Live DOM: no `[data-ledger="midgard"]`; VF strokes `stroke-width="2"`, `#444`, width ≈17.81 (matches traditional single-head ledgers)  
- M1–M5 ledger Ys only at C♯/D/D♯ chromatic positions  
- M5 D♯1 center ledger at y=340.5; note + stem inside SVG  
- `tsc --noEmit` and `npm run build` passed  
- Browser visual review of Special Staff M1–M5  

---

## 9. Files

| File | Change |
|------|--------|
| `src/midgard/specialStaff/ledgerLines.ts` | **New** — rules, segment builder, install helper |
| `src/midgard/specialStaff/engraveMeasure1.ts` | Install midGard/VF ledgers instead of disabling VF + DOM gray lines |
| `src/midgard/specialStaff/geometry.ts` | Old incorrect `midgardLedgerYs` removed (lives in `ledgerLines.ts`) |
| `src/midgard/specialStaff/index.ts` | Export ledger module |
| `src/main.ts` | F4.2 badge + ledger verification checks |

---

## 10. Stop

Awaiting visual approval. No Git commands executed.
