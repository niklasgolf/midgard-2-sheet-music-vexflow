# Phase C3 Report — Complete the Third Musical Row (Measures 13–16)

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review  
**Scope:** Engrave ordinary Measures **13–16**, including Measure 14’s **7:5** tuplet; three Song rows **M0–M16**

---

## 1. Summary

Phase C3 raises `maxOrdinaryMeasure` to **16**. Row layout continues to come only from `Song.header.measureRows`:

```text
[0–6] · [7–12] · [13–16]
```

A **verified conversion error** in the Ballade seed for Measure 14’s tuplet membership was corrected (and migrated in place for existing IndexedDB records). General tuplet + per-note stem-override support in the engraver makes the VF flourish algorithm work without Ballade-specific bar tables.

---

## 2. Investigation

### 2.1 VexFlow 5.11.0 references

| Concern | Source |
|---------|--------|
| Bars 13–16 music | `tests/scores/ballade.js` — third system |
| System membership | `tests/demos/ballade.ts` — `[13,14,15,16]` |
| Flourish / 7:5 tuplet | `makeVoice(..., flourish)` — `new Tuplet(notes.slice(2), { numNotes: 7, notesOccupied: 5 })` + `score.beam(run)` + `notes[0].setStemDirection(-1)` |
| Mid-measure `;treble;` + end bass clef | M13 LH — same pattern as M9 |
| Tick multiplier | `tickable.ts` `addTuplet` → multiply by `notesOccupied/numNotes` (5/7) |
| Pedals / dynamics / accents | `pedals()`, `lettering()`, `decorate()` |

### 2.2 Measure 14 rhythmic math (VF-faithful)

RH events (10 timed notes):

| Index | Event |
|------:|-------|
| 0 | `(Ab4 Ab5)/q.` |
| 1 | `B4/16/r` |
| 2–9 | six 16th octaves + `B4/32/r` + `(F4 F5)/32` ← **tuplet members** |

VF places the tuplet on **`notes.slice(2)` = 8 events**, with ratio **7:5**.

With quarter = 4096 ticks (6/8 bar = 12288):

- Prefix: dotted quarter + 16th = 7168  
- Tuplet written sum 7168 × 5/7 = **5120**  
- Total = **12288** ✓

### 2.3 Conversion error found and fixed

| Item | Before (seed) | VF / corrected |
|------|---------------|----------------|
| Tuplet `count` | **7** | **8** (`slice(2)` through end) |
| Beam `count` | **7** | **8** |
| First-note stem down | Missing | `stemOverrides: [{ index: 0, direction: 'down' }]` |

Music pitches/rhythms in `BALLADE_BARS[12..15]` already matched VF. Only the tuplet/beam/stem metadata was wrong.

In-place migration (`migrateSongDocument`) patches existing Ballade documents without wiping user catalogue edits.

### 2.4 Other M13–M16 features (already in Song)

- M13 LH `;treble;` + end bass clef (general engraver rules from C2)  
- Short low-bass stems (C2)  
- Pedals 13–16; dynamics `f` / `meno f` / `p`; accents; fingerings; M14 hairpin; M15 stroke  

---

## 3. Implementation

### 3.1 Reused

- `engraveSong` + `header.measureRows`  
- Mid-clef / end-clef / short bass stem / pedals / attachments / hairpins  
- Console verification; measure frames  

### 3.2 New / corrected (general)

| Feature | Detail |
|---------|--------|
| Tuplet membership + ratio | `SerializableVoiceSpec.tuplets` with `start`/`count` + `numNotes`/`notesOccupied`; applied **before** `score.voice` |
| Explicit beams for tuplet runs | Existing `beams[]` path |
| `stemOverrides` | Per-note direction/length after EasyScore build |
| Seed + IDB migration | M14 count 8 + stem-down override |

### 3.3 Intentionally not drawn

Traditional slur/tie curves (data preserved). No new permanent exclusion decisions for other marks.

### 3.4 Files

| File | Change |
|------|--------|
| `src/main.ts` | `maxOrdinaryMeasure: 16`; three-row + M14 tuplet checks; C3 chrome |
| `src/midgard/engraving/ordinaryMeasure.ts` | Strict tuplet membership; `stemOverrides` |
| `src/midgard/song/types.ts` | `stemOverrides`; tuplet docs |
| `src/midgard/song/seed/balladeOp47.ts` | Correct M14 flourish metadata |
| `src/midgard/song/migrateSong.ts` | Patch stored Ballade M14 tuplet |
| `DEVELOPMENT-PLAN.md` / this report | Status |

---

## 4. Verification

### 4.1 Runtime (browser console, 2026-11-28)

**162** results · **0** failures · `__midgardVerification` exposed.

Confirmed:

- **17** measure DIVs / **17** SVG roots  
- **Three** rows: `0–6`, `7–12`, `13–16`  
- Staff alignment Δ=0 in all three rows (analysis + sheet)  
- M14 tuplet spec 8@7:5; durationTicks **12288**; tuplet glyphs; member IDs `r14-0-2…9`  
- All ordinary voices complete at 12288 ticks (including M14)  
- M13 `;treble;`; row-3 pedals/dynamics  
- M0–M12 regression retained  
- `tsc` + production build; no Canvas  

### 4.2 Remaining discrepancies vs VF print

| Item | Notes |
|------|--------|
| Absolute third-system edge widths | Natural `autoWidth` |
| Traditional slur/tie curves | Intentionally omitted |
| Measures 17–24 | Out of scope |

---

## 5. Visual review ask

Confirm three rows through **M16**, with Measure **14**’s chromatic flourish reading as a correct **7:5** tuplet (complete bar, beams, ratio), before approving C4.

---

*End of report.*
