# Phase F5.1 Report — True Adaptive Staff Geometry

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Correct minimized-staff vertical geometry (margins, white zones, annotations, pads)

---

## 1. Summary

F5 already built both versions from a `StaffLayout`, but the minimized row still looked wrong: tall shaded margins through empty space, and annotations floating far above the music.

F5.1 fixes the vertical pipeline so **retained groups are the sole authority** for staff chrome, white zones, annotation placement, and external pads.

| Version | Staff (chrome) | External pads (top+bottom) | **Rendered SVG row height** |
|---------|----------------|----------------------------|-----------------------------|
| Full (6 groups) | 331 | 30.5 + 55 = 85.5 | **417** |
| Minimized (groups 2–5) | 211 | 46 + 55 = 101 | **312** |

Minimized is **~25% shorter** than full (312 vs 417), down from ~472 before this fix.

---

## 2. Root cause

Three coupled defects — not “missing colored rects”:

1. **`applySpecialStaffRowPads` painted shaded `margin-ext` through the entire SVG height** (including external pads). Gray strips therefore ran through the white space left after removing upper groups.
2. **External annotation slot search** used a 120px virtual band and tried slots from the **far outer edge first**, so fingerings / expressions often landed ~120px above the staff, forcing huge `topPad`.
3. **Row pads ignored `placeSpecialStaffText`’s own pad hints** and only used overflow measurement after those distant placements — amplifying the empty gap.

Removing groups alone never corrected margins or placement: both still behaved as if a tall residual frame remained.

---

## 3. Mathematical geometry (unchanged contract, enforced end-to-end)

`StaffLayout` remains authoritative:

- Contiguous retained groups (always include blue 2–3).
- `yOffset` so SVG-local Y = canonical `midgardNoteY` + offset (pitch meaning preserved).
- `staffHeight` from first→last staff line of retained groups.
- Chrome, ledgers, text zones, ossia, and pads all receive the same layout.

Supports 2–6 groups without song-specific branches.

---

## 4. Revised layout pipeline

1. Analyze row midis → required groups.  
2. Build `StaffLayout` (full or minimized).  
3. Engrave notes/symbols with that layout.  
4. **`placeSpecialStaffText(svg, { layout })`** — white zones from retained groups only; external slots prefer **near-staff** positions (`EXTERNAL_SEARCH_EXTENT = 40`).  
5. Merge text pads + `measureContentVerticalOverflow` for true ink bounds.  
6. **`applySpecialStaffRowPads`** — white external pads only; **no shaded margin extension**; in-wrap margins stay first→last staff line.

Dual-version architecture preserved: both versions prepared up front; toggle is CSS-only.

---

## 5. Shaded margins

- In-wrap `[data-margin]` height ≈ staff band (minimized ≈ 210 for staffHeight 211).  
- Starts at first staff line (`y ≈ 0.5`), ends at last.  
- External pads are `#FFFFFF` only — no `margin-ext-*` rects.  
- Horizontal width remains 6 units.

---

## 6. Verification

- `tsc --noEmit` / `npm run build` passed  
- Full: six groups; minimized: 2–5; blue core kept  
- No residual margin-ext geometry  
- Rendered heights reported above  
- Widths match; switch does not re-engrave  
- Focused visual review of both versions  
- Known: a few temporary fingering placement conflicts may still log (not perfected this phase)

---

## 7. Files touched

| File | Change |
|------|--------|
| `textPlacement.ts` | Near-staff external slots; no margin-ext pads; layout-aware obstacles |
| `engraveSong.ts` | Merge text + overflow pads per layout |
| `main.ts` | Phase F5.1 badge + height/margin checks |
| `DEVELOPMENT-PLAN.md` | Status update |

---

## 8. Stop

Awaiting visual approval. No Git commands executed.
