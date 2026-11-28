# Phase C4 Report — Complete the Fourth Musical Row (Measures 17–20)

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting visual review  
**Scope:** Engrave ordinary Measures **17–20**; four Song rows **M0–M20**

---

## 1. Summary

Phase C4 raises `maxOrdinaryMeasure` to **20**. Row layout continues exclusively from `Song.header.measureRows`:

```text
[0–6] · [7–12] · [13–16] · [17–20]
```

Investigation found **no conversion errors** in `BALLADE_BARS[16..19]` versus VF 5.11.0 `bars[16..19]`. Multi-voice RH, quiet-rest → GhostNote skip, stroke, fingerings, hairpins and pedals were already stored and supported by the general engraver (paths proven in earlier phases). No Song music edits and **no new IndexedDB migration** were required.

---

## 2. Investigation

### 2.1 VexFlow 5.11.0 references

| Concern | Source |
|---------|--------|
| Bars 17–20 music | `tests/scores/ballade.js` — fourth system |
| System membership | `tests/demos/ballade.ts` — `[17,18,19,20]` |
| Multi-voice RH (19–20) | `bars[18]`, `bars[19]` as RH string arrays |
| Quiet rest M20 | `B4/q/r.[quiet="yes"]` in upper RH voice |
| Intra-measure ties M17 | `decorate()` — `tie(right(17,2), right(17,3), …)` |
| Stroke M19 voice 1 | `right(19, 2, 1)` + `ARPEGGIO_DIRECTIONLESS` |
| Hairpins / expressions | `hairpins()`, `lettering()` — `poco cresc.`, `dim.` |
| Stem policy | Multi-voice up/down; LH 9–20 stem up + short low-bass stem |

### 2.2 Musical challenges by measure

| Measure | Notable content |
|---------|-----------------|
| **17** | Octave figures RH; low LH octaves/chords; **intra-measure ties** (data only); crescendo hairpin; Ped.; fingerings |
| **18** | Similar texture; expression **poco cresc.**; paired short slur data; Ped. |
| **19** | **Two RH voices** (sustained upper + chordal lower); stroke on `r19-1-2`; accents/fingerings; decrescendo; Ped. |
| **20** | **Two RH voices**; upper voice **quiet rest → skip**; hairpin on voice 1; **dim.**; Ped.; fingerings on voice 1 |

### 2.3 Seed comparison

| Item | Result |
|------|--------|
| EasyScore RH/LH strings M17–M20 | **Match** VF |
| Multi-voice arrays M19–M20 | **Present** |
| Quiet rest conversion M20 | **Present** (typed `skip`) |
| Decorations (ties, stroke, hairpins, pedals, expressions) | **Present** |
| Conversion errors requiring music edits | **None** |

---

## 3. Implementation

### 3.1 Reused (no Ballade hardcoding)

- `engraveSong` + `header.measureRows` / `activeMeasureRows`  
- Multi-voice stave voices (as in M3/M5) with independent stems  
- Quiet rest → `GhostNote` skip duration handling  
- Attachments (stroke, fingering, articulation, expression/dynamic)  
- Intra-measure hairpins; text pedals; short bass stems  
- Slur/tie **data** kept; curves not drawn  
- SVG fit-to-content; per-row staff alignment; measure frames; console verification  

### 3.2 New general engraving code

None required beyond raising the progressive ceiling to Measure 20 and verification/docs.

### 3.3 Intentionally not drawn

| Marking | Status |
|---------|--------|
| Traditional slur/tie curves (incl. M17 intra-measure ties) | Data in `continuous.spans`; not drawn (continuation markings later) |
| Cross-measure hairpin 18→19 | Ends not both in one SVG; deferred |

### 3.4 Files

| File | Change |
|------|--------|
| `src/main.ts` | `maxOrdinaryMeasure: 20`; four-row + M17–M20 verification; C4 chrome |
| `src/midgard/engraving/songEngraver.ts` | Comment |
| `DEVELOPMENT-PLAN.md` | C4 status |
| `PHASE-C4-REPORT.md` | This report |

---

## 4. Verification

### 4.1 Runtime (browser) — 2026-11-28

| Check | Result |
|-------|--------|
| Measure DIVs / SVG roots | **21** / **21** |
| Rows / `data-measure-numbers` | **4** — `0–6`, `7–12`, `13–16`, `17–20` |
| Shared height per row | 370 / 476 / 476 / **406** |
| Staff alignment (sheet + analysis) | trebleΔ=0 bassΔ=0 heightΔ=0 in all four rows |
| M19 / M20 Song RH voices | **2** each |
| M19 / M20 engraved voices | **3** (2 RH + LH); ticksUsed=**12288** |
| M20 quiet rest → skip | Present |
| M19 stroke host `r19-1-2` | Present |
| M17 intra-measure ties (data) | **2** spans; curves not drawn |
| M17–M20 pedals / expressions | 4 pedals; `poco cresc.`, `dim.` |
| M14 7:5 tuplet regression | Pass (ratio graphics + 12288 ticks) |
| Ink containment M0–M20 | All pass |
| Analysis / Sheet modes | 5px grey padding + borders vs clean sheet |
| Canvas | **0** |
| `__midgardVerification` | **189 ok / 0 fail** |
| `tsc --noEmit` + `vite build` | Clean |

### 4.2 Remaining discrepancies vs VF print

| Item | Notes |
|------|--------|
| Absolute fourth-system edge widths | Natural `autoWidth` |
| Traditional slur/tie curves | Intentionally omitted |
| Cross-measure hairpin 18→19 | Ends not both in one SVG; deferred |
| Measures 21–24 | Out of scope |

---

## 5. Visual review ask

Confirm four rows through **M20**, with Measures **19–20** reading as clear multi-voice piano writing (independent stems, complete bars), before approving C5.

---

*End of report.*
