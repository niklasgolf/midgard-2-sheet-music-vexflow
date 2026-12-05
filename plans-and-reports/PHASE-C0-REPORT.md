# Phase C0 Report — Song Database Architecture

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete (IndexedDB keyPath migration correction verified) — awaiting review before Phase C1  
**Plan:** `PHASE-C0-PLAN.md` (all six architectural decisions implemented)

---

## 0. IndexedDB initialization correction (post-C0)

### Root cause

Startup failed with:

> Failed to execute 'add' on 'IDBObjectStore': Evaluating the object store's key path did not yield a value.

**Cause:** An existing `midgard-sheet-music` database at **version 1** whose `songs` object store used an incompatible **root** `keyPath: "id"`. Songs are stored as `{ header, music }` with the primary key only at `header.id` (no root-level `id`). `IDBObjectStore.add(song)` therefore could not evaluate the store key path.

`onupgradeneeded` never ran on subsequent loads because the DB was already at version 1, so the incompatible store was never repaired.

This was reproduced in-browser: a probe store with `keyPath: "id"` yields the exact DataError when adding a canonical Song; a store with `keyPath: "header.id"` inserts successfully.

**Not the cause:** missing `header.id` on the Ballade seed, JSON serialization stripping fields, or a need for a duplicate root-level `id` workaround.

### Why earlier verification missed it

1. The Cursor browser profile had already created a **compatible** store (`keyPath: "header.id"`) during C0 development.  
2. After the first successful seed, reloads only `get()` existing records — they never re-`add()`.  
3. Verification did not assert the live store’s `keyPath` or exercise an incompatible pre-existing schema.  
4. Memory-only paths / TypeScript build cannot catch IndexedDB schema mismatch.

### Correction

| Change | Detail |
|--------|--------|
| DB version | Bumped **1 → 2** |
| Migration | If `songs` exists with a keyPath other than `header.id`, copy salvageable `{header,music}` rows, recreate the store with `keyPath: "header.id"`, restore rows. No silent wipe of recoverable Songs; no root-level `id` added. |
| Guards | Reject open if keyPath still wrong; assert `header.id` before `add`/`put`; `onblocked` surfaces multi-tab upgrade stalls. |
| Verification | Reports live keyPath + version; probe reproduces DataError + successful migration on a temporary DB. |

Architecture preserved: `Song = { header, music }` only; primary key remains `header.id`.

### Re-verification (browser)

- Live DB v2, `keyPath: "header.id"`, Ballade present  
- DataError reproduced on legacy `id` keyPath; migration probe inserts Song afterward  
- Song Library visible; Ballade selectable  
- M0 + M1 rendered from IndexedDB; 2 independent SVGs  
- Reload preserves Song; `ensureSeeded` does not overwrite edits  
- Phase B engraving regressions + no Canvas  
- `tsc` + production build pass  

---

## 1. Implementation summary

Phase C0 introduces an authoritative Song document stored in IndexedDB, loaded through `SongRepository`, and engraved by a composition-agnostic piano engraver.

| Deliverable | Result |
|-------------|--------|
| `Song = { header, music }` only | Yes — `schemaVersion` inside `header` |
| Music = JSON `EasyScoreCompositionSpec` + ContinuousOptions | Yes |
| midGard `measure0` + `noteAttachments` | Yes |
| IndexedDB `midgard-sheet-music` / `songs` | Yes |
| Ballade Op. 47 opening (24 measures) seeded | Yes — data-complete |
| Stable note IDs + validated references | Yes |
| General engraver renders M0 + M1 from Song | Yes |
| Song Library selector | Yes |
| No Canvas; no `reference/` runtime; no npm vexflow | Yes |

---

## 2. Final Song interfaces

```ts
interface Song {
  header: SongHeader; // midGard; includes schemaVersion
  music: SongMusic;   // composition + measure0
}

interface SongMusic {
  composition: SerializableCompositionSpec; // VF-aligned JSON
  measure0: Measure0Policy;                 // midGard
}
```

Defined in `src/midgard/song/types.ts`. Strongly typed `NoteAttachment` variants cover stroke, tremolo, fingering, articulation, ornament, dynamic, and expression.

---

## 3. Database architecture

| Item | Value |
|------|--------|
| Database | `midgard-sheet-music` |
| Version | **2** (v1→v2 migrates incompatible `songs` keyPath) |
| Object store | `songs` |
| Key path | `header.id` (nested — not root `id`) |
| Abstraction | `SongRepository` |
| Implementations | `IndexedDbSongRepository`, `MemorySongRepository` |
| Seed | `ensureSeeded()` inserts Ballade iff missing — never overwrites |

Engraving code under `src/midgard/engraving/` and `src/midgard/engine/` does not import IndexedDB. Future Convex swaps the repository only.

**Never stored:** SVG, images, PDFs, HTML, Canvas, executable JS, Factory/Voice runtime objects.

---

## 4. Files created and modified

### Created

| Path | Role |
|------|------|
| `src/midgard/song/types.ts` | Song / composition / attachment types |
| `src/midgard/song/serialize.ts` | JSON clone / safety |
| `src/midgard/song/validate.ts` | Shape, unique IDs, ref integrity |
| `src/midgard/song/repository.ts` | Repository interface |
| `src/midgard/song/indexedDbRepository.ts` | IndexedDB implementation |
| `src/midgard/song/memoryRepository.ts` | In-memory implementation |
| `src/midgard/song/index.ts` | Public exports |
| `src/midgard/song/seed/balladeBars.ts` | Original 24-bar table |
| `src/midgard/song/seed/balladeDecorations.ts` | ID-based spans / attachments / ossia |
| `src/midgard/song/seed/balladeOp47.ts` | Compiler → Song + conversion checklist |
| `src/midgard/song/seed/easyScoreIds.ts` | EasyScore ID injection / quiet→skip |
| `src/midgard/song/seed/syntheticFixture.ts` | Non-library test Song (C / 4/4) |
| `src/midgard/engraving/*` | Context, Spec slice, M0, ordinary measure, songEngraver |
| `src/midgard/ui/songLibrary.ts` | Song Library `<select>` |
| `PHASE-C0-REPORT.md` | This report |

### Modified

| Path | Change |
|------|--------|
| `src/main.ts` | Phase C0: repository → engraver → verification |
| `src/style.css` | Song Library styles |
| `src/midgard/ballade/*` | Thin compatibility / verify helpers; music authority moved to seed |
| `DEVELOPMENT-PLAN.md` | C0 complete; C1/D updated |
| `PHASE-C0-PLAN.md` | (prior investigation; unchanged this implementation) |

### Unchanged (by design)

- `src/midgard/engine/**` algorithms (reused; no Canvas)  
- `reference/**` (never modified; not a runtime dependency)

---

## 5. Ballade conversion checklist

Source: `reference/vexflow-5.11.0/tests/scores/ballade.js` (opening 24 measures — not the complete Ballade).

| Item | Status | Notes |
|------|--------|-------|
| 24 measures × 2 staves × voices | complete | From `BALLADE_BARS` |
| Stable note IDs | complete | `r\|l{bar}-{voice}-{index}` |
| Multi-voice measures | complete | |
| Mid-measure clef (`;treble;`) | complete | |
| Quiet rests → skip | complete | Typed `{ skip, id }` |
| Stem directions | complete | `voice.stem` from makeVoice rules |
| Beaming / bar-14 tuplet | complete | autoBeam 3/8; flourish tuplets+beams |
| Slurs / ties | complete | `continuous.spans` (logical; break fragments deferred) |
| Grace notes | complete | Typed `grace` on hosts (m3, m22) |
| Fingerings | complete | `noteAttachments` |
| Articulations | complete | `noteAttachments` |
| Arpeggios (Stroke) | complete | `noteAttachments` stroke |
| Hairpins | complete | `composition.spans`; baselines excluded |
| Pedals | complete | continuous pedal; baselines excluded |
| Dynamics / expression | complete | `noteAttachments` |
| Ossia m3 | complete | `continuous.ossias` + mordent mark |
| Title / dedication / tempo | complete | `header` |
| Page rows/edges/Y layout | excluded | Not music |
| Absolute hairpin/pedal baselines | excluded | Engraving layout |
| Bass short stem length 16 | partial | Direction stored; fixed length deferred |

Runtime verification reported: **79** continuous spans, **100** attachments, **1** ossia.

---

## 6. Data completeness vs engraving completeness

| Layer | C0 status |
|-------|-----------|
| **Data** | Ballade musical content (notes, voices, relationships, decorations) stored in Song |
| **Engraving** | Measure 0 + Measure 1 note/rest music + signatures (Phase B parity). Stored slurs/ties/pedals/fingerings/ossia/hairpins are **not drawn yet** (C1/D) |

No musical fields were dropped solely because the engraver cannot render them yet.

---

## 7. Independent measure strategy (implemented)

- Spec data stored whole; engraving orchestrated **measure-by-measure**.  
- ONE MEASURE = ONE DIV = ONE SVG; both piano staves in one SVG.  
- Stock full-page `ContinuousLayout` / `compose()` **not** used for UI.  
- Cross-measure ink deferred to Phase D; relationships remain in Song data.

---

## 8. Verification results

Browser verification (localhost Vite) — all required checks green, including:

- Song shape + `schemaVersion` in header  
- IndexedDB v2 + live `keyPath: "header.id"` + Ballade row present  
- Legacy `keyPath: "id"` DataError reproduced; migration probe inserts afterward  
- Validate + JSON round-trip  
- 24×2 measures; Type A Measure 0  
- Decorations present as data  
- `ensureSeeded` does not overwrite user edits  
- Synthetic C/4/4 fixture engraves (not a library entry)  
- Exactly 2 measure DIVs / 2 SVG roots / independent contexts  
- M0 duration 0; M1 voices complete (`ticksUsed=12288`)  
- Phase B Bravura ink / stem regressions  
- Zero `<canvas>`  
- General engraver path (no composition-specific hardcoding in render)

`tsc` + `vite build` succeed.

---

## 9. Remaining limitations / risks

| Item | Notes |
|------|-------|
| Decorations not drawn | Data ready; C1/D draw intra- then cross-measure |
| Type B anacrusis engraver | Policy typed; C0 engraver implements Type A only |
| IDB stale seed content | `ensureSeeded` never overwrites musical edits — bump seed id or manual update to refresh seed body during develop |
| Multi-tab IDB upgrade | Opening v2 while another tab holds v1 may block; error message asks to close other tabs |
| Bass stem length heuristic | Partial |
| Interactive editor | Not in C0 (authority rules documented) |
| Convex | Not in C0 |

---

## 10. Deviations from plan

| Deviation | Justification |
|-----------|----------------|
| Expression/dynamics as `noteAttachments` rather than only timed `{ direction }` voices | Matches Ballade lettering attachment to first RH note; serializable without inventing layout Y |
| Grace stored by materializing host voice to typed content | Required for `grace` groups; still one authority per voice |
| Ballade layout edge span kept as `sheet.midgardLayoutHints` | Display width hint only; not musical authority |
| `renderMeasure1` Ballade helper reduced to span export | Avoid dual engraving paths; `main` uses `engraveSong` only |

No new notation language. No executable profiles in the database.

---

## 11. Next

**Phase C1:** progressive engraving of measures 2–24 from the stored Ballade Song, applying intra-measure decorations from stored data where possible.

---

*End of Phase C0 report.*
