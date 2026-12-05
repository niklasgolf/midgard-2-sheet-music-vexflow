# Phase F5 Report — Adaptive Staff Range

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Dual full/minimized Special Staff for the first musical row (M0–M6); instant CSS switch

---

## 1. Summary

The Special Staff now engraves **two complete versions** of the first Song row whenever the Song loads:

| Version | Groups | Staff height (chrome) |
|---------|--------|------------------------|
| **Full** (default) | 0–5 (six colored groups) | 331 |
| **Minimized** | 2–5 (blue + two lower red) for Ballade M0–M6 | 211 |

**Minimize staff** toggles visibility only (localStorage `midgard.minimizeStaff`, default off). No re-engrave on click. Traditional sheet and Data Inspector are untouched.

---

## 2. Toolbar

Order on the Song Library row:

1. **Minimize staff**
2. Data inspector
3. Measure frames

Same pressed styling as the other toggles. Preference persisted like Data inspector / Measure frames.

---

## 3. Staff-range algorithm

Module: `src/midgard/specialStaff/staffLayout.ts`

**Rules**

- Groups **2 and 3** (pastel blue) always remain.
- Outer pastel red groups (0, 1 and/or 4, 5) may drop.
- Kept set is always a **contiguous** inclusive range (no holes).
- Pitch↔Y mapping (`midgardNoteY`) is unchanged; crop uses `yOffset` so SVG-local Y = absolute Y + offset.
- Gaps between remaining groups are not compressed; glyph sizes unchanged.

**Inputs:** sounding MIDI for the whole row — both hands, all voices, chords, grace notes, enharmonics — plus Measure 0 clef/key anchors when M0 is in the row.

**Group retention:** a group is required when a notehead or midGard ledger Y falls inside that group’s colored band. Result expands to `[min…max]` with blue core enforced.

**Hypothetics (verified)**

| Pitch set | Result |
|-----------|--------|
| High + low (e.g. MIDI 95 & 29) | Groups 0–5 |
| Mid-range only (G4, C4, F3) | Groups 2–3 only |

---

## 4. Ballade M0–M6 pitch range

Row analysis (not hardcoded) yields **groups 2–5**:

- **Removed:** 0 and 1 (two upper red groups) — unused by sounding pitches in the row.
- **Kept:** both blue groups + both lower red groups.

Matches the expected minimized staff for this row.

---

## 5. Dual-version architecture

```
createSpecialStaffPanel(song)
  └─ engraveMidgardSpecialStaffDual(song, fullHost, minimizedHost)
       ├─ engraveRowWithLayout(…, FULL_STAFF_LAYOUT)
       └─ engraveRowWithLayout(…, minimizedLayout, forcedWidths=full.widths)
```

- Shared engravers (`engraveMidgardMeasure0`, `engraveMidgardOrdinaryMeasure`) take optional `StaffLayout`.
- Minimized ordinary measures use **forced widths** from the full pass so notes do not jump horizontally.
- Text placement, ossia relocation, and row pads run **independently** per version against that layout’s white zones / staff height.
- Both SVG trees stay in the DOM; `#app.minimize-staff-on` shows minimized / hides full (CSS only).
- Never stored in IndexedDB.

---

## 6. Preserved

- Bravura / glyph sizes, durations, stems, beams, hand colors  
- Chromatic pitch mapping, VF ledger strokes, C♯/D/D♯ rules  
- Measure 0 clef / key / time placement (Y shifted with layout)  
- Margins 6, independent measure DIV+SVG, pure SVG  
- Traditional sheet + Data Inspector  

---

## 7. Verification

- `tsc --noEmit` and `npm run build` passed  
- Full version: six groups; minimized: blue core + lower reds (2–5)  
- Both versions present before toggle; switch keeps same SVG roots  
- Ordinary-measure widths match across versions  
- Hypothetical six-group and blue-only ranges OK  
- No Canvas  
- Focused browser review of complete and minimized Special Staff  

---

## 8. Files

| File | Role |
|------|------|
| `staffLayout.ts` | Range math, MIDI collection, `StaffLayout` |
| `engraveSong.ts` | Dual-row engraving |
| `specialStaffPanel.ts` | Two version hosts |
| `ui/minimizeStaffToggle.ts` | Toolbar + localStorage |
| `staffChrome.ts` / measure engravers / text / ossia / ledgers | Layout-aware Y and height |
| `style.css` / `main.ts` | Toggle UI + F5 checks |

---

## 9. Limitations

- Extreme out-of-range ledger cascades still deferred (F4.2).  
- Minimized top/bottom pads can grow when annotations or signature flats sit above/below the cropped staff (external white), by design.  
- Only the first `measureRows` row is engraved on the Special Staff (unchanged scope).  

---

## 10. Stop

Awaiting visual approval. No Git commands executed.
