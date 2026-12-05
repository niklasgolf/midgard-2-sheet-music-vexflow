# Phase C5 Report — Complete the Fifth Musical Row (Measures 21–24)

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review  
**Scope:** Engrave ordinary Measures **21–24**; five Song rows **M0–M24** (opening page)

---

## 1. Summary

Phase C5 raises `maxOrdinaryMeasure` to **24**. Row layout continues exclusively from `Song.header.measureRows`:

```text
[0–6] · [7–12] · [13–16] · [17–20] · [21–24]
```

`BALLADE_BARS[20..23]` matches VF 5.11.0. One **verified conversion error** was fixed: Measure 22’s grace was stored as three monophonic grace notes; VF uses **one GraceNote chord** with keys `eb/5`, `ab/5`, `eb/6`. Seed + non-destructive IndexedDB migration updated. No Ballade-specific engraving paths were added.

---

## 2. Investigation

### 2.1 VexFlow 5.11.0 references

| Concern | Source |
|---------|--------|
| Bars 21–24 music | `reference/vexflow-5.11.0/tests/scores/ballade.js` — fifth system |
| System membership | `tests/demos/ballade.ts` — `[21, 22, 23, 24]` |
| Grace chord M22 | `decorate()` — `GraceNoteGroup({ notes: [GraceNote({ keys: ['eb/5','ab/5','eb/6'], … })] })` |
| Multi-voice RH M23–M24 | `bars[22]`, `bars[23]` as RH string arrays |
| Quiet rests | Upper RH voices in M23–M24 |
| Pedals / dynamics / fingerings / ties | `decorate()`, `lettering()`, `fingerings()` |

### 2.2 Musical challenges by measure

| Measure | Notable content |
|---------|-----------------|
| **21** | Dense RH/LH; **rf**; hairpin; intra-measure ties (data); Ped.; fingerings |
| **22** | **Grace chord** on `r22-0-5`; similar figuration; Ped.; fingering |
| **23** | **Two RH voices**; quiet rest → skip; multi-voice stems; Ped. |
| **24** | **Two RH voices**; quiet rest → skip; **poco dim.**; Ped.; fingerings |

### 2.3 Conversion error found and fixed

| Item | Before | VF / corrected |
|------|--------|----------------|
| M22 grace | 3 GraceNotes × 1 key each | **1 GraceNote × 3 keys** |

Migration: `patchBalladeMeasure22GraceChord` in `migrateSong.ts` (preserves catalogue edits).

EasyScore RH/LH strings for M21–M24 already matched VF; no other music edits.

---

## 3. Implementation

### 3.1 Reused

- `engraveSong` + `header.measureRows` / `activeMeasureRows`
- Multi-voice, quiet skip → GhostNote, attachments, hairpins, pedals
- GraceNoteGroup path (proven on M3)
- Slur/tie **data** kept; traditional curves not drawn
- SVG fit-to-content; per-row staff alignment; measure frames; console verification

### 3.2 New general engraving code

| Feature | Notes |
|---------|--------|
| `placePedalBaselines` | Baseline = max(stave floor, lowest bass ink + Ped. ascent + pad, stem tip + 23). Clears noteheads/stems/modifiers on participating bass voices — no measure tables. |
| `applyLowBassEntranceStem` | Matches VF: short down-stem on low bass entrances regardless of voice stem policy (was gated on `stem === 'up'`, which skipped M21–24). |
| `checkPedalClearsBassGraphics` | DOM regression: Ped. / * must not overlap `.vf-notehead` ink. |

### 3.3 Files

| File | Change |
|------|--------|
| `src/main.ts` | `maxOrdinaryMeasure: 24`; five-row + M21–M24 verification; pedal collision regression; C5 chrome |
| `src/midgard/song/seed/balladeOp47.ts` | Grace host rewrite → one chord GraceNote |
| `src/midgard/song/migrateSong.ts` | M22 grace-chord migration patch |
| `src/midgard/engraving/applyDecorations.ts` | General pedal baseline from lowest bass ink + glyph ascent |
| `src/midgard/engraving/ordinaryMeasure.ts` | VF-faithful low-bass entrance stem (any stem policy) |
| `src/midgard/engraving/pedalCollision.ts` | Pedal × notehead collision check |
| `src/midgard/engraving/songEngraver.ts` | Comment |
| `DEVELOPMENT-PLAN.md` | C5 status |
| `PHASE-C5-REPORT.md` | This report |

---

## 4. Verification

### 4.1 Runtime (browser) — captured before CDP hang

Prior session results (before IndexedDB CDP probe stalled):

| Check | Result |
|-------|--------|
| Measure DIVs / SVG roots | **25** / **25** |
| Rows | **5** — `0–6`, `7–12`, `13–16`, `17–20`, `21–24` |
| `__midgardVerification` | **216 ok / 0 fail** |
| M22 grace chord in Song | VF-accurate (1×3 keys) on `r22-0-5` |
| M23–M24 multi-voice + quiet skip | Pass; ticksUsed=12288 |
| Staff alignment (all 5 rows) | trebleΔ=0 bassΔ=0 heightΔ=0 |
| M14 7:5 tuplet regression | Pass |
| Canvas | **0** |

A later IndexedDB introspection via CDP hung; no further browser automation was repeated. Fifth row is visible in the running app for visual review.

### 4.2 Tooling

| Check | Result |
|-------|--------|
| `tsc --noEmit` | Clean |
| `vite build` | Clean |

### 4.3 Pedal overlap fix (post visual review)

**Problem:** In M21–24, Ped. overlapped low bass noteheads/ledger lines. Root cause: (1) low-bass short down-stem only ran when voice `stem === 'up'` (VF always shortens low bass entrances); (2) pedal baseline used only the first note’s stem tip, which sits *above* the staff when stems point up, so `staveFloor` did not clear deep ledger notes.

**Fix:** General bass-ink + Ped. ascent clearance in `placePedalBaselines`, plus VF-faithful low-bass entrance stems. Regression `checkPedalClearsBassGraphics` runs for every engraved measure that draws pedals.

### 4.4 Remaining discrepancies vs VF print

| Item | Notes |
|------|--------|
| Absolute fifth-system edge widths | Natural `autoWidth` |
| Traditional slur/tie curves (incl. M21/M22 intra-measure ties) | Intentionally omitted |
| Grace-group slur curve | Still drawn by VF GraceNoteGroup when `slur: true` (same as M3); not a phrase slur |
| Cross-measure hairpin / phrase spans | Ends not both in one SVG where applicable; deferred |

---

## 5. Visual review ask

Confirm five rows through **M24**, with Measure **22** grace chord and multi-voice Measures **23–24**, before approving Phase D work.

---

*End of report.*
