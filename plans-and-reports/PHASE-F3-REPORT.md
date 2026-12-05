# Phase F3 Report — First Musical Engraving in the midGard System

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting visual review  
**Scope:** Engrave Chopin Ballade No. 3 Measures 0–1 on the midGard Special Staff

---

## 1. Summary

The left column now shows **Measure 0** (clefs, one Ab key signature, one 6/8) and **Measure 1** (RH + LH on one chromatic staff) beside each other. Both notation systems read the **same Song** from IndexedDB. Traditional engraving and the Data Inspector are unchanged.

Architecture remains **one measure = one DIV = one SVG**. Glyphs use Bravura at the same Metrics font size as traditional engraving (1 SVG user unit = 1 CSS px).

---

## 2. Mathematical pitch mapping

Ported from Version 1 `midgardNoteY` (`midgard-sheet-music/src/engraving/midgard-geometry.ts`):

```
MIDGARD_SPACE = 14
MIDGARD_SEMITONE = 7
middleC_Y = STROKE/2 + 17.5 × SPACE = 245.625
Y(midi) = middleC_Y − (midi − 60) × MIDGARD_SEMITONE
```

Verified reference coordinates (B4…C3) match the Phase F3 brief.

Enharmonic spellings share MIDI → share Y (e.g. C♯4 / D♭4).

**VF stave line bridge** (for reusing StaveNote / Beam / Formatter):

```
spacingBetweenLinesPx = 7
spaceAboveStaffLn = 0
stave.y = midgardNoteY(60)
midgardStaveLine(midi) = midi − 55
⇒ getYForNote(midgardStaveLine(midi)) === midgardNoteY(midi)
```

---

## 3. Clef anchors

| Clef | Anchor pitch | Y | Method |
|------|--------------|---|--------|
| G-clef | G4 (MIDI 67) | 196.625 | VF `Clef` glyph; `getGlyphY` forced to `midgardNoteY(67)` |
| F-clef | F3 (MIDI 53) | 294.625 | VF `Clef` glyph; `getGlyphY` forced to `midgardNoteY(53)` (dots surround F3) |

Both clefs share one horizontal start X on the unified staff. Font size = Metrics default (same as traditional).

---

## 4. Key signature placement

Ab major — **four flats once**, traditional order **Bb, Eb, Ab, Db**.

**Octave choice (documented):** Bb4, Eb5, Ab4, Db5 (MIDI 70, 75, 68, 73) — the common treble key-signature octave set, mapped to chromatic Y. Black ink. Not stored in Song data.

Time signature **6/8** appears once (VF `TimeSignature`), placed near the upper staff region with traditional 10px digit spacing.

---

## 5. Measure 1 engraving

- Voices built with exported `makeVoiceFromSpec` from the traditional engraver (EasyScore strings / content from Song).
- RH + LH voices attached to **one** midGard stave (shared chromatic staff).
- Sounding MIDI taken from EasyScore key spellings via `Tables.keyProperties` — **Accidental.applyAccidentals is not called** (avoids double-applying the key; no accidental glyphs beside ordinary notes).
- Note lines remapped with `midgardStaveLine`; VF ledger drawing disabled; Version 1 `midgardLedgerYs` drawn instead.
- Horizontal spacing: VF Formatter / System autoWidth (traditional rhythmic principles; no midGard mathematical time yet).
- Intra-measure attachments/spans from Song decorations are applied where the shared decoration helpers support them.

### Temporary hand colors (presentation constants only)

| Hand | Color |
|------|-------|
| Left | Forest Green `#185C37` |
| Right | Deep Purple `#502568` |
| Intro symbols | Black |

Applied to noteheads, stems, flags, beams, and dots. Middle C has **no** special color.

---

## 6. Reuse vs new code

| Reused (VF-derived / existing) | New (midGard-specific) |
|--------------------------------|------------------------|
| EasyScore, Factory, System, Formatter | `geometry` pitch helpers / ledger Ys |
| StaveNote, Stem, Flag, Beam, Dot, Rest | `engraveMeasure0` / `engraveMeasure1` |
| Clef, TimeSignature, Glyphs, Metrics, Bravura | Hand-color presentation constants |
| `makeVoiceFromSpec`, decoration helpers | Chromatic line remap + accidental strip |
| Song / IndexedDB / opening context | Panel layout for M0\|M1 side by side |
| Version 1 staff bands / margins / spacing | |

Traditional `ordinaryMeasure` / `measure0` paths were not redesigned; only `makeVoiceFromSpec` was exported for sharing.

---

## 7. Layout

- Special Staff column uses **natural content width** (no shrink-to-narrow-column).
- M0 and M1 sit in a horizontal flex row with `gap: 0` so staff lines abut.
- Workspace remains `width: max-content`; overflow scrolls horizontally.
- Staff height fixed at **463.25** (no `fitToContent` reframing that would break joins).

---

## 8. Verification

`tsc --noEmit` and `npm run build` passed.

Console checks cover: same Song source, two measure DIVs/SVGs, pitch→Y table, G4/F3 anchors, enharmonics, four flats, no M1 accidentals, hand-color constants, no Canvas, native heights.

---

## 9. Limitations / possible visual discrepancies

- Intro symbol horizontal spacing may need polish after review.
- Key-signature octave set is a documented choice; another octave band may look better.
- Rest vertical placement uses fixed hand bands (B4 / G3 regions), not VF’s traditional rest lines.
- Stem lengths follow chromatic line distances (semitone spacing = 7px), so wide intervals look taller than on a diatonic staff — expected.
- Cross-measure decorations and mathematical time are out of scope.
- Only Measures 0–1 are engraved in the Special Staff.

---

## 10. Approval ask

Please confirm visually that M0 intro symbols and M1 notation read correctly on the chromatic staff, hand colors are clear, glyph size matches the traditional sheet, and staff lines join between the two Special Staff measures.

---

*End of Phase F3 report.*
