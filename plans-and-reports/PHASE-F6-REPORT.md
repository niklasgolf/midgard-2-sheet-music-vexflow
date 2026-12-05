# Phase F6 Report — Complete Adaptive midGard Staff

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** All Song rows on the Special Staff; minimized default; notation-first workspace

---

## 1. Summary

Phase F6 extends the F5.1 adaptive midGard Special Staff from the first Ballade row to **every** `Song.header.measureRows` entry (25 measures / 5 rows), flips the default presentation to the **minimized** staff, and hides the Musical Data Inspector (and Spring Green outlines / measure frames) on startup so the workspace focuses on the two notation systems.

Both full and minimized versions remain pre-engraved per row; Maximized staff / Data inspector / Measure frames are CSS visibility toggles only (no re-engraving).

---

## 2. Default workspace presentation

| Control | Storage key | Startup |
|---------|-------------|---------|
| Maximized staff | `midgard.maximizedStaff.f6` | **off** → minimized staff visible |
| Data inspector | `midgard.dataInspector.f6` | **off** → inspector column `display:none` (width 0) |
| Measure frames | `midgard.measureFrames.f6` | **off** |

F6-specific keys ensure older F5 / E1 preferences cannot reopen the inspector or force the full six-group staff.

Toolbar order (all initially inactive):

1. Maximized staff  
2. Data inspector  
3. Measure frames  

When the inspector becomes visible again, Spring Green selection outlines follow the existing selection state. Toggling inspector or staff version does not recreate SVG roots.

---

## 3. Multi-row pairing

Each `.score-row` contains:

1. `.special-staff-row` (dual full + minimized hosts)  
2. `.sheet-row-segment` (traditional engraving)

Row plan continues to come from `specialStaffAllRows(song)` → `Song.header.measureRows` (Ballade: 7 / 6 / 4 / 4 / 4). No Ballade-specific row hardcoding in the Special Staff engine.

---

## 4. Per-row adaptive geometry

Each row independently runs `minimizeStaffLayoutForRow` on its own sounding midis (F5.1 pipeline: retained groups → chrome → white zones → near-staff text → white external pads).

### Retained groups and heights (Ballade opening)

| Row | Measures | Retained groups | Full staff H | Min staff H | Full rendered H | Minimized rendered H |
|-----|----------|-----------------|--------------|-------------|-----------------|----------------------|
| 0 | M0–M6 | **2–5** | 331 | 211 | 416.5 | **312** |
| 1 | M7–M12 | **1–5** | 331 | 271 | 486.5 | **439.5** |
| 2 | M13–M16 | **1–5** | 331 | 271 | 486.5 | **439.5** |
| 3 | M17–M20 | **2–5** | 331 | 211 | 487.63 | **383** |
| 4 | M21–M24 | **1–5** | 331 | 271 | 487.63 | **431** |

- Both blue core groups (2 and 3) are retained on every row.  
- Outer red group 0 is dropped on all five rows for this Song; group 1 is dropped only where the music does not need it (rows 0 and 3).  
- Full version always keeps groups 0–5 (`staffHeight` 331).  
- Rendered height = staffHeight + topPad + bottomPad (pads from actual ink / annotations).

---

## 5. Mid-song clef changes

Traditional mid-measure / mid-song `ClefNote` tickables remain in the voice so MIDI / context parsing is unchanged. On the Special Staff they are **not drawn** (`draw` no-op, width cleared). Sounding pitch stays on the chromatic Y from `remapToMidgardLines`; a drawn clef must never shift vertical position.

Measure 0 signature clefs on the Special Staff are unchanged (opening context chrome).

---

## 6. Musical content coverage

Same IndexedDB Song path as traditional engraving. Supported across rows 0–4:

- Notes, chords, rests; multiple voices; beams / flags / stems; dots  
- Grace notes (incl. M22 grace chord); tuplets (incl. 7:5)  
- Dynamics / expressions; pedal; articulations / ornaments; M3 ossia  
- RH dark purple / LH dark green; no ordinary accidentals on midGard noteheads  
- Established ledger rules + VF ledger strokes; margins 6  

Not introduced this phase: mathematical time; fingering redesign; traditional slur/tie drawing (data preserved; continuation deferred).

---

## 7. Verification

- `tsc --noEmit` / `npm run build` passed  
- 5 score rows; 25 Special Staff measures; midGard left of traditional in each row  
- Dual versions pre-built; Maximized switch keeps the same SVG roots  
- Minimized default; inspector hidden (column width 0); frames off; all three buttons inactive  
- Per-row layouts match the table above; blue cores preserved  
- No `<canvas>` introduced  
- Console verification: F6 structural checks green  

Known non-blocking residuals (pre-existing / documented):

- Traditional pedal–notehead collision checks still fail on several later measures (traditional engraving; unchanged this phase)  
- A small number of Special Staff text annotations may still overlap colored bands (placement conflicts; same class of issue as F5.1)  
- Cross-boundary slur/tie curves remain deferred  

---

## 8. Files touched (principal)

| Area | Files |
|------|--------|
| Dual all-rows engraving | `specialStaff/engraveSong.ts`, `specialStaff/specialStaffPanel.ts` |
| Clef suppress | `specialStaff/engraveMeasure1.ts` |
| Defaults / toggles | `ui/maximizedStaffToggle.ts`, `ui/dataInspectorToggle.ts`, `ui/measureFrames.ts` |
| Layout / CSS | `style.css` (score-row, maximized-staff, inspector hide) |
| Workspace / verify | `main.ts` |
| Docs | `PHASE-F6-REPORT.md`, `DEVELOPMENT-PLAN.md` |

---

## 9. Stop

Awaiting visual approval of all five minimized rows (especially dense rows 3–5), Maximized staff toggle, and inspector show/hide. No Git commands executed.
