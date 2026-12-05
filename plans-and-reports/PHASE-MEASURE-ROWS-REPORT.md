# midGard — Database-Driven Measure Row Layout

**Date:** 2026-11-28  
**Scope:** Permanent `Song.header.measureRows` standard; Ballade seed + IndexedDB migration; general layout engine  
**Not in scope:** Measure 6+ engraving (C1.2), Git commits, musical algorithm changes

---

## 1. Investigation — VexFlow 5.11.0 Ballade page 1

Source of truth (local reference, never imported at runtime):

| File | Evidence |
|------|----------|
| `reference/vexflow-5.11.0/tests/demos/ballade.ts` | Asserts five systems: `[1–6], [7–12], [13–16], [17–20], [21–24]` |
| `reference/vexflow-5.11.0/tests/scores/ballade.js` | `rows[].first` / `edges` for the same five systems on the first printed page |

Comment in the demo: the reference turns the page after bar 24, with six bars in each of the first two systems. The demo runs **one page**, not consecutive pages.

midGard adds **Measure 0** (Type A signatures) ahead of ordinary bar 1. Therefore the midGard header plan is:

```ts
[
  [0, 1, 2, 3, 4, 5, 6],  // VF system 1 + Measure 0
  [7, 8, 9, 10, 11, 12],  // VF system 2
  [13, 14, 15, 16],       // VF system 3
  [17, 18, 19, 20],       // VF system 4
  [21, 22, 23, 24],       // VF system 5
]
```

Stored Ballade composition already has **24** ordinary measures on both staves (`BALLADE_BARS.length === 24`), matching the VF page.

---

## 2. Song header extension

```ts
interface SongHeader {
  // …
  measureRows: number[][]; // presentation only — not Song.music
}
```

- `SONG_SCHEMA_VERSION` → **2**
- Validation: every measure `0..maxOrdinary` appears **exactly once**, flattened order **chronological**
- Ballade seed: `BALLADE_MEASURE_ROWS`
- Synthetic fixture: `[[0, 1]]`

---

## 3. IndexedDB migration

- **No** IndexedDB database version bump (store keyPath unchanged at v2 / `header.id`)
- `ensureSeeded()` still never overwrites music or user catalogue edits
- If the Ballade record lacks a valid `measureRows`, it is patched in place via `migrateSongDocument`
- User title edits survive `ensureSeeded` while `measureRows` remains present

---

## 4. General layout engine

| Before | After |
|--------|--------|
| Hardcoded `MEASURES_PER_ROW = 3` | `Song.header.measureRows` |
| Chunk engraved hosts by 3 | `activeMeasureRows(plan, engravedNumbers)` then layout |

`engraveSong` aligns and lays out rows from the **selected Song’s** header only — no Ballade constants in the engraver.

**Current progressive scope:** still engraves only Measures **0–5**.  
With the Ballade plan, the first header row is `[0..6]`; after filtering, the UI shows **one row: M0–M5**.

---

## 5. Preserved architecture

- One measure = one DIV = one SVG  
- Pure SVG; independent widths; per-row vertical staff alignment  
- Measure frames toggle; console verification  
- IndexedDB + SongRepository  

---

## 6. Verification (runtime)

Checks added/updated for:

- `header.measureRows` shape and Ballade equality to `BALLADE_MEASURE_ROWS`
- Row lengths `7,6,4,4,4`
- Partial render → single DOM row of six measures (`data-measure-numbers=0,1,2,3,4,5`)
- Migration + user-edit preservation
- Existing engraving / frames / regression checks retained

`npx tsc --noEmit` and `npm run build` are part of the acceptance gate for this change.

---

## 7. Files touched (summary)

| Area | Files |
|------|--------|
| Model | `types.ts`, `measureRows.ts`, `validate.ts`, `migrateSong.ts` |
| Seed / repos | `balladeOp47.ts`, `syntheticFixture.ts`, `indexedDbRepository.ts`, `memoryRepository.ts`, `index.ts` |
| Layout | `measureLayout.ts`, `songEngraver.ts`, `style.css` |
| App / docs | `main.ts`, `DEVELOPMENT-PLAN.md`, this report |

---

## 8. Visual review ask

Confirm Measures **0–5** appear on **one** horizontal row (Analysis and Sheet modes), with staff alignment intact, before approving C1.2 (Measure 6).

---

*End of report.*
