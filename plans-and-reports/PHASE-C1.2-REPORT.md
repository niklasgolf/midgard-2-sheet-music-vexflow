# Phase C1.2 Report — Complete the First Musical Row (Measure 6)

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review  
**Scope:** Engrave ordinary Measure 6 so the first `header.measureRows` entry renders as **M0–M6**

---

## 1. Summary

Phase C1.2 extends the general piano engraver from Measures 0–5 to **Measures 0–6**, completing the first Ballade Song row declared in `Song.header.measureRows`:

```text
[0, 1, 2, 3, 4, 5, 6]
```

Musical content and intra-measure decorations for Measure 6 come from the IndexedDB Ballade Song via `SongRepository`. No Ballade-specific musical instructions were added to the general engraving engine — only `maxOrdinaryMeasure: 6` and verification/docs updates.

**Notation philosophy (documented in `DEVELOPMENT-PLAN.md`):** maximum musical precision, minimum visual distraction. Slur/tie **data** for Measure 6 boundaries remains in the Song; traditional slur/tie curves are not drawn (future midGard continuation markings).

---

## 2. Investigation — Measure 6 in VexFlow 5.11.0

### 2.1 Source references

| Concern | Reference |
|---------|-----------|
| Bar 6 music | `reference/vexflow-5.11.0/tests/scores/ballade.js` — `bars[5]` |
| First system edges | same file — `rows[0].edges` includes the sixth ordinary span (721→828) |
| System membership | `tests/demos/ballade.ts` — first system `[1,2,3,4,5,6]` |
| Stroke on RH chord 3 | `decorate()` — `right(6, 2, 0)` + `Stroke.ARPEGGIO_DIRECTIONLESS` |
| LH fingering `21` | `fingerings()` — `[6, 2, '21']` on left hand |
| Cross-boundary slur/tie | `decorate()` — slur/tie 5↔6 and chordTie/partial ties 6→7 |
| Cross-boundary hairpin | `hairpins()` — crescendo `left(5,1)` → `left(6,0)` |

### 2.2 Musical content (matches stored seed)

| Hand | EasyScore (VF / seed identical) |
|------|----------------------------------|
| RH | `(Ab3 Eb4)/q, (Ab3 B3 D4)/8, (Ab3 C4 Eb4)/q.` |
| LH | `C3/q, F3/8, Eb3/q.` |

One RH voice + one LH voice (6/8 complete). Chord stacks with shared Ab pedals in the right hand; simple bass line in the left.

### 2.3 Features required for midGard C1.2

| Feature | In Song DB? | Drawn in C1.2? |
|---------|-------------|----------------|
| RH/LH notes & rhythms | Yes (`BALLADE_BARS[5]`) | **Yes** |
| Accidentals (key-aware Ab) | Via stave key | **Yes** |
| Auto-beam groups | Voice `autoBeam` | **Yes** |
| Stroke arpeggio on `r6-0-2` | `noteAttachments` | **Yes** |
| Fingering `21` on `l6-0-2` | `noteAttachments` | **Yes** |
| Slurs/ties 5↔6 and 6→7 | `continuous.spans` | **No** — data only; continuation later |
| Hairpin LH 5→6 | `composition.spans` | **No** — cross-measure; deferred |

Stored Ballade composition already contained Measure 6 music and decorations from Phase C0 — **no seed music edits were required**.

---

## 3. Implementation details

### 3.1 Engraver

`engraveSong(song, { maxOrdinaryMeasure: 6 })` already loops ordinary measures generically. C1.2 only raises the call-site ceiling in `main.ts`.

Row layout continues to use `activeMeasureRows(song.header.measureRows, …)` — with M0–M6 engraved, the first plan row is fully present (length 7).

Optional width hint for Measure 6 comes from `row1Edges[5]→[6]` × scale when present on the Song (same general path as M2–M5).

### 3.2 Decorations

`applyNoteAttachments` attaches the Measure 6 stroke and fingering like any other measure.

`applyIntraMeasureSpans` now **skips** `slur` / `tie` kinds explicitly (philosophy), while still applying intra-measure hairpins for earlier measures. Cross-measure spans were already excluded by the “both ends in this measure” rule.

### 3.3 Files touched

| File | Change |
|------|--------|
| `src/main.ts` | `maxOrdinaryMeasure: 6`; row/M6 verification; C1.2 chrome copy |
| `src/midgard/engraving/songEngraver.ts` | Comment update |
| `src/midgard/engraving/applyDecorations.ts` | Skip traditional slur/tie drawing; comment |
| `DEVELOPMENT-PLAN.md` | C1.2 status + notation philosophy + row layout |
| `PHASE-C1.2-REPORT.md` | This report |

---

## 4. Verification

### 4.1 Runtime checks (browser console, 2026-11-28)

**106** results · **0** failures · `__midgardVerification` exposed.

Confirmed:

- Exactly **7** measure containers (M0–M6), each with **1** SVG root  
- **One** `.measures-row` with `data-measure-numbers=0,1,2,3,4,5,6` (shared screen Y)  
- Staff alignment `trebleΔ=0 bassΔ=0 heightΔ=0` for n=7 (analysis + sheet)  
- Ink contained in each SVG; Analysis 5px grey frames / Sheet flush modes pass  
- Measure 6 note IDs include `r6-0-2` and `l6-0-2`; voices complete (2)  
- **7** cross-boundary slur/tie spans involving M6 preserved in Song (not drawn)  
- Prior M1–M5 regression checks retained  
- `tsc` + production build clean; no Canvas  

### 4.2 Remaining discrepancies vs VF print demo

| Item | Notes |
|------|--------|
| Traditional slur/tie curves | Intentionally not drawn (philosophy / future continuation marks) |
| Cross-measure hairpin into M6 | Data stored; not drawn until multi-SVG span phase |
| Absolute page Y / edge pixel match | Not a goal — independent natural widths + shared row staff Y |
| Measures 7–24 | Out of scope for C1.2 |

---

## 5. Visual review ask

Confirm the first row shows **seven** abutting measure containers (M0–M6), with Measure 6’s RH arpeggio stroke and LH fingering visible, before approving C2.

---

*End of report.*
