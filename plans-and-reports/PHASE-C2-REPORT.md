# Phase C2 Report — Complete the Second Musical Row (Measures 7–12)

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review  
**Scope:** Engrave ordinary Measures **7–12** so `header.measureRows` yields two rows: **M0–M6** and **M7–M12**

---

## 1. Summary

Phase C2 raises the general engraver ceiling to `maxOrdinaryMeasure: 12` and adds a few **composition-agnostic** engraving behaviours required by the second VF system: low-bass short stems, bass-staff end-clef restoration after inline treble, and intra-measure text pedals.

Musical content for Measures 7–12 was already present in the Ballade Song seed (Phase C0). **No Song music edits** were required after comparing `BALLADE_BARS[6..11]` with `reference/vexflow-5.11.0/tests/scores/ballade.js` `bars[6..11]`.

---

## 2. Investigation — Measures 7–12

### 2.1 Original VexFlow 5.11.0 references

| Concern | Source |
|---------|--------|
| Bars 7–12 music | `tests/scores/ballade.js` — second system (`bars[6..11]`) |
| System membership | `tests/demos/ballade.ts` — `[7,8,9,10,11,12]` |
| Inline `;treble;` + small ClefNote | `makeVoice()` in `ballade.js` |
| End bass clef on bars 9 / 13 | `measure()` — `stave.addEndClef('bass', 'small')` |
| Short low-bass stem | `makeVoice()` — `setStemLength(16).setStemDirection(-1)` |
| Pedals 9–24 | `pedals()` — `PedalMarking` text style |
| Articulations / accents from bar 9 | `decorate()` loops |
| Dynamics `f` / `meno f` / `p` | `lettering()` |
| Stem policy LH 9–20 | `measure()` stem `'up'` then first-note override |

### 2.2 Musical challenges by measure

| Measure | Notable content |
|---------|-----------------|
| **7** | Rising RH chords; LH dotted rhythm; intra-measure crescendo hairpin; RH fingerings |
| **8** | Similar texture; decrescendo hairpin; fingerings |
| **9** | High RH Ab5/Ab6 octaves + ledger lines; LH low Ab1/Ab2 then **mid-measure treble** for high chords; end bass clef; staccato on LH; accent on RH; dynamic **f**; **Ped.**; short low-bass stem |
| **10** | Octave figures; LH chords with accidentals (Fb); hairpin; accent; **meno f**; Ped.; fingerings |
| **11** | Rest + octave pattern RH; LH octaves/chords; **p**; Ped.; articulations; fingerings |
| **12** | Similar to 11; Ped.; articulations; fingerings |

### 2.3 Seed comparison

| Item | Result |
|------|--------|
| EasyScore RH/LH strings M7–M12 | **Match** VF `bars[6..11]` |
| `;treble;` in M9 LH | **Present** in stored EasyScore string |
| Stem `'up'` for LH M9–M12 | **Present** via `stemFor()` |
| Pedal / articulation / dynamic / fingering / hairpin data | **Present** in decorations |
| End-clef as stored field | **Not stored** — inferred at engrave time when bass voice has inline treble (general rule) |
| Conversion errors requiring music edits | **None found** |

---

## 3. Implementation

### 3.1 Reused (no Ballade hardcoding)

- `engraveSong` loop + `header.measureRows` / `activeMeasureRows`
- EasyScore string voices, auto-beam 3/8, accidentals, fingerings, articulations, dynamics, hairpins
- Mid-measure `;treble;` → small treble `ClefNote` (`buildNotesFromString`)
- SVG `fitToContent`, per-row vertical staff alignment, measure-frames modes
- Console verification; SongRepository path

### 3.2 New general engraving behaviour

| Feature | Implementation |
|---------|----------------|
| Low-bass short stem | After building a **bass** voice with stored `stem: 'up'`, if the first note’s keys are at octave ≤ 2 → `setStemLength(16)` + `Stem.DOWN` (VF `makeVoice` algorithm without bar-number tables) |
| End bass clef | If bass measure voices contain `;treble;` / `{ change: { clef: 'treble' } }` → `stave.addEndClef('bass', 'small')` |
| Intra-measure pedals | `continuous.spans` kind `pedal` with both ends in the measure → `Factory.PedalMarking` (text), baseline after format |

### 3.3 Intentionally not drawn

| Marking | Status |
|---------|--------|
| Traditional slur / tie curves | Data kept; not drawn (continuation markings later) |
| Cross-measure hairpins / pedals | Only intra-measure ends render |
| Absolute page Y / second-system edge table | Natural `autoWidth` for M7–M12 (row1Edges only covers first system) |

No new permanent “exclude this marking forever” decisions beyond the existing slur/tie continuation policy.

### 3.4 Files touched

| File | Change |
|------|--------|
| `src/main.ts` | `maxOrdinaryMeasure: 12`; two-row + M7–M12 verification; C2 chrome |
| `src/midgard/engraving/ordinaryMeasure.ts` | Short bass stem; end clef; pedal baselines |
| `src/midgard/engraving/applyDecorations.ts` | Pedal span drawing + `placePedalBaselines` |
| `src/midgard/engraving/songEngraver.ts` | Comment |
| `src/midgard/song/seed/balladeOp47.ts` | Checklist: short-stem item → complete |
| `DEVELOPMENT-PLAN.md` | C2 status |
| `PHASE-C2-REPORT.md` | This report |

---

## 4. Verification

### 4.1 Runtime (browser console, 2026-11-28)

**134** results · **0** failures · `__midgardVerification` exposed.

Confirmed:

- **13** measure DIVs / **13** SVG roots (M0–M12)  
- **Two** rows: `0,1,2,3,4,5,6` and `7,8,9,10,11,12`  
- Staff alignment Δ=0 within each row (analysis + sheet; n=7 and n=6)  
- Ink inside SVG bounds; Analysis / Sheet modes  
- M9 `;treble;` in Song; clef graphics in M9 SVG  
- Pedals / dynamics (`f`, `meno f`, `p`) / articulations present for M9–M12  
- **18** slur/tie spans touching the row preserved, not drawn  
- Prior M0–M6 regression checks  
- `tsc` + production build clean; no Canvas  

### 4.2 Remaining discrepancies vs VF print demo

| Item | Notes |
|------|--------|
| Absolute system edge widths for row 2 | Not applied — independent natural widths |
| Row-2 staff spacing vs VF `rows[1]` Y | Uses Song `system.spaceBetweenStaves` (row-1-derived seed value) |
| Traditional slur/tie curves | Intentionally omitted |
| Measures 13–24 | Out of scope |

---

## 5. Visual review ask

Confirm two rows (M0–M6 · M7–M12), with Measure 9’s mid-measure treble clef, high/low ledger material, pedals and dynamics readable in both frame modes, before approving C3.

---

*End of report.*
