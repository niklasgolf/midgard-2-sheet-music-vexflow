# Phase B Report — Measure 0 + Measure 1

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Complete — awaiting approval before Phase C  
**Guiding principle:** VexFlow engraving algorithms · Pure SVG · One measure = one DIV = one SVG · Every song begins with Measure 0 · Fidelity before innovation

---

## Summary

Phase B engraves the opening of Chopin’s Ballade No. 3 as **two independent measure hosts**:

| Host | Role | Musical duration |
|------|------|------------------|
| Measure 0 (Type A) | Clefs, Ab key (4 flats), 6/8, piano brace, staff lines | **0** |
| Measure 1 | `bars[0]` music only; context known, signatures not redrawn | **full 6/8** |

Both use the adapted VexFlow **5.11.0** engraving stack under `src/midgard/engine/` with Phase A SVG-only graphics (no Canvas).

---

## Files created and modified

### Created (`src/midgard/ballade/`)

| File | Purpose |
|------|---------|
| `bars.ts` | Ordinary-measure musical data (from Ballade `bars`); layout constants for system 1 |
| `context.ts` | `MeasureContext` + `MeasureDisplayOptions`; Ballade opening presets |
| `measure0.ts` | Type A Measure 0 renderer; content-derived width via `getNoteStartX` |
| `measure1.ts` | Ordinary Measure 1 renderer (`makeVoice` / `bars[0]`) |
| `verifyMusical.ts` | Focused pure checks (data, context, display separation) |
| `index.ts` | Public ballade surface |

### Modified

| File | Change |
|------|--------|
| `src/main.ts` | Phase B side-by-side demo + runtime verification |
| `src/style.css` | White sheet; abutting measure DIVs; `overflow: visible` |
| `src/midgard/engine/renderer.ts` | Restored `LineEndType` + `drawDashedLine` (VF fidelity; SVG-only backends) |
| `src/midgard/engine/font.ts` | `FILES` / `TEXT_FONT_NAMES` / optional `load` URL (VF surface) |
| `src/midgard/engine/svgcontext.ts` | `toSVG` portable export helpers |
| `src/midgard/engine/canvascontext.ts` | Stub with correct signatures (construction still throws) |
| `src/midgard/engine/openinglayout.ts` | Remove Canvas `context2D` dependency |
| `src/midgard/engine/staverepetition.ts` / `stringnumber.ts` | `declare` overrides for TS |
| `DEVELOPMENT-PLAN.md` | Phase B marked complete |

### Removed

| File | Reason |
|------|--------|
| `src/midgard/engine/element-vf5.ts` | Leftover duplicate from port; conflicted with SVG `element.ts` |

### Not modified

- `reference/**` (forbidden)

---

## Original VexFlow modules adapted

Nearly the full VF **5.11.0** `src/` TypeScript surface lives under `src/midgard/engine/`, with midGard patches:

| Area | midGard change |
|------|----------------|
| `renderer.ts` | SVG backend only; Canvas construction throws |
| `canvascontext.ts` | Stub that always throws |
| `element.ts` | Text measurement via `TextMetricsCache` (SVG), not Canvas |
| `factory.ts` | Forces SVG path |
| `web.ts` | Canvas element helpers limited as needed |
| Phase A | `measureHost.ts`, `textmetricscache.ts`, Bravura loader |

Modules **actively used** for Measure 0 / 1:

`Factory`, `System`, `Stave`, `StaveConnector`, `Clef`, `KeySignature`, `TimeSignature`, `EasyScore`, `Voice`, `StaveNote`, `Beam` / `autoBeam`, `Accidental.applyAccidentals`, `Formatter` (via System), `Fraction`, `SVGContext`, `Renderer`, `Metrics`, glyphs / Bravura.

---

## Original algorithms preserved

- Begin-modifier packing → `Stave.getNoteStartX` / `Stave.formatBegModifiers` (Measure 0 width)
- System stave spacing from Ballade `((bass - top) * scale) / 10`
- `makeVoice`: EasyScore notes → `autoBeam` with `Fraction(3, 8)` → voice `time: '6/8'`
- Per-bar `Accidental.applyAccidentals(voices, 'Ab')`
- `System.addConnector('brace')` on Measure 0; `'singleRight'` on Measure 1
- No invented note coordinates; no hand-drawn glyphs

---

## MeasureContext

```ts
interface MeasureContext {
  trebleClef: ClefName;
  bassClef: ClefName;
  key: string;            // 'Ab'
  timeSignature: string;  // '6/8'
}

interface MeasureDisplayOptions {
  showClefs / showKeySignature / showTimeSignature / showBrace;
  showRightBarline / showLeftBarline;
}
```

- **Musical information** (`MeasureContext`) is always available to ordinary measures.
- **Graphical display** (`MeasureDisplayOptions`) decides what is drawn.
- Ballade presets: `BALLADE_OPENING_CONTEXT`, `MEASURE_0_DISPLAY`, `MEASURE_1_DISPLAY`.

---

## Measure 0 (Type A)

- Two staves, brace, treble/bass clefs, Ab key signature (4 flats), 6/8.
- **No notes or rests**; **no closing barline**; left barline off (matches `System.addStave` default in `ballade.js`).
- `durationTicks = 0`.
- **Width:** two-pass Factory/System — format on a temporary width, then  
  `contentWidth = max(getNoteStartX) - paddingX + Stave.rightPadding`, resize host, redraw.
- Left `paddingX` (~28px) reserves space for the brace (draws left of stave X).
- Architecture leaves room for Type B (anacrusis voices) later; not implemented now.

---

## Measure 1

- Music from `bars[0]` only (unchanged pitches/durations/chords/rests).
- Context supplies clefs/key/time for EasyScore + accidentals; **display flags suppress** clefs, key, time, brace.
- Stem `'auto'` for single-voice hands (bar 1).
- Right barline via stave option + `singleRight` connector (as upstream).
- **Width:** `balladeFirstMeasureSpan() - measure0ContentWidth` so M0+M1 approximate the upstream first edge span’s note field after signatures.

---

## Content-derived Measure 0 width

Observed in browser verification:

| Quantity | Value |
|----------|-------|
| Measure 0 `contentWidth` | ~124.5 px |
| Measure 0 SVG width (incl. brace pad) | ~153 px |
| Upstream first edge span `(288−102)×1.5` | 279 px |
| Measure 1 width | ~155 px |
| Combined SVG widths | ~308 px (= brace pad + content + M1) |

Width is **not** a magic constant; it comes from VF begin-modifier extents.

---

## SVG alignment and coordinates

- Shared `paddingY` and `system1SpaceBetweenStaves()` → identical staff-line Y (`50.5, 60.5, …` in both SVGs).
- CSS: flex row, `gap: 0`, no measure borders/padding; SVG `overflow: visible`.
- Measured DOM gap between SVGs: **0**.
- No artificial barline between M0 and M1 (`showRightBarline` false on M0; `showLeftBarline` false on M1).
- Each host: one DIV → one SVG → one `SVGContext`.

---

## Visual comparison vs `reference/ballade.webp`

Compared opening (signatures + first bar) against the golden WebP / `ballade-original.js` instructions:

| Aspect | Result |
|--------|--------|
| Clefs, 4 flats, 6/8, brace | Present on Measure 0 only |
| First-bar RH/LH material | Matches `bars[0]` (quarter + eighths / rest + eighths; beams; Ab accidentals) |
| No signatures on Measure 1 | Confirmed |
| Closing barline | Measure 1 only |
| Staff alignment | Treble/bass Y match across hosts |

### Known discrepancies

1. **Independent SVG seam** — staff lines meet at the M0/M1 boundary but are two path segments (inherent to one-SVG-per-measure).
2. **Brace padding** — combined CSS width includes left brace overhang (~28px) outside the upstream edge-x convention.
3. **SVG-native metrics** — glyph advances may differ slightly from Canvas-era golden renders; no arbitrary offsets applied.
4. **Stave stroke `#999999`** — upstream VF `MetricsDefaults.Stave.strokeStyle`; not overridden.
5. **Decorations omitted** — slurs, hairpins, pedals, fingerings, tempo/title lettering are Phase C/D (not this milestone).
6. **Note spacing density** — M1 width approximates original note field; absolute tick justification may still differ slightly from the single-system original that packed signatures into the same System width.

No compensatory “nudge” transforms were introduced.

---

## Technical verification

| Check | Result |
|-------|--------|
| Exactly two measure containers | ok |
| One SVG per measure | ok |
| Independent rendering contexts | ok |
| Measure 0 duration 0 | ok |
| Measure 1 voices complete 6/8 (`ticksUsed === total === 12288`) | ok |
| `bars[0]` preserved | ok |
| MeasureContext Ab / 6/8 / clefs | ok |
| Signatures only on Measure 0 | ok |
| No `<canvas>` | ok (count 0) |
| Bravura loaded | ok |
| `tsc --noEmit` | pass |
| `npm run build` | pass |
| Phase A SVG-only invariants | still hold |

Pure checks live in `verifyMusical.ts` and run from `main.ts` at startup.

---

## Remaining challenges

- Measures **2–24** and feature growth (multi-voice `quiet`, mid-measure clefs, tuplets, graces).
- Cross-measure slurs/ties/hairpins/pedals (multi-SVG strategy).
- General page / system composition.
- Type B Measure 0 (anacrusis) for other songs.
- Optional tightening of M1 justification vs golden WebP without breaking content-derived M0 rules.

---

## How to run

```bash
npm run dev      # http://localhost:5173/
npm run build
```

---

*Phase B complete. Awaiting approval before Phase C.*
