# Phase B Report — Measure 0 + Measure 1

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-28  
**Status:** Visual stem correction applied — awaiting re-approval before Phase C  
**Guiding principle:** VexFlow engraving algorithms · Pure SVG · One measure = one DIV = one SVG · Every song begins with Measure 0 · Fidelity before innovation

---

## Stem-length defect — root cause and fix

### Symptom

In Measure 1, flagged notes drew stems that extended far above the treble staff and far below the bass staff (lengths on the order of the Bravura **font em-box**, ~160px at 30pt), with flags floating at the distant tips.

### Original VexFlow 5.11.0 behaviour

1. `StemmableNote.buildFlag()` sets the flag glyph text.
2. `getStemExtension()` reads `flag.getHeight()` → `Element.measureText()` → Canvas `TextMetrics.actualBoundingBoxAscent/Descent` (**ink** bounds).
3. For an 8th flag at 30pt Bravura, ink height ≈ **32.8px**.
4. `Stem.HEIGHT` (`Tables.STEM_HEIGHT`) = **35**.
5. Extension = `flagHeight > Stem.HEIGHT ? flagHeight - Stem.HEIGHT : 0` → **0**.
6. Drawn stem length ≈ 35px (beamed stems vary with beam slope, typically &lt; ~3× Stem.HEIGHT).

Canvas also exposes `fontBoundingBoxAscent/Descent` ≈ **80+80 = 160** at 30pt — the typographic em-box. VF correctly uses **actual** (ink), not font box.

### Incorrect midGard behaviour (before fix)

Phase A replaced Canvas measurement with SVG `<text>.getBBox()`.

For Bravura SMuFL glyphs, **SVG `getBBox()` returns the font em-box**, numerically matching Canvas `fontBoundingBox*`, **not** Canvas `actualBoundingBox*` (ink):

| Glyph (30pt Bravura) | Canvas ink height | SVG getBBox height |
|----------------------|-------------------|--------------------|
| `flag8thUp` | ≈ 32.8 | ≈ 160 |
| `noteheadBlack` | ≈ 10 | ≈ 160 |

`Element.getHeight()` therefore reported ~160 for flags → `getStemExtension()` ≈ **125** → stem length ≈ **160**. No change was needed in `Stem` / `StaveNote` algorithms; the **metric inputs** were wrong.

Advance width via `getComputedTextLength()` was already close to Canvas; horizontal layout was largely unaffected. Stem extension is specifically height-sensitive.

### Correction

Runtime remains **Canvas-free**. `TextMetricsCache` now:

1. Still measures advance width with SVG (`getComputedTextLength` / getBBox width).
2. Still records SVG getBBox vertical extents as **`fontBoundingBox*`**.
3. For Bravura, fills **`actualBoundingBox*`** from a precomputed per-codepoint **ink table** (`fonts/bravuraInkMetrics.ts`), scaled by font-size in px — values match Canvas `actualBoundingBox*` / `width` fractions of em.

Stem / Flag / StemmableNote code is unchanged and again receives VF-compatible heights.

### Files touched for this fix

| File | Role |
|------|------|
| `src/midgard/engine/fonts/bravuraInkMetrics.ts` | Bravura ink metrics (em units) for SMuFL + ASCII |
| `src/midgard/engine/textmetricscache.ts` | Use ink table for `actualBoundingBox*`; keep SVG for width / font box |
| `src/midgard/ballade/verifyEngraving.ts` | Regression checks (ink ≪ em-box; flag ≤ Stem.HEIGHT; stem lengths sane) |
| `src/main.ts` | Run engraving regressions after render |

### Numerical verification (post-fix)

| Check | Value |
|-------|--------|
| `flag8thUp` ink height @ 30pt | ≈ 32.8 (&lt; Stem.HEIGHT 35) → extension 0 |
| Measure 1 vertical stem segments | max ≈ 54px (beamed); flagged ≈ 32–35px |
| Stems outside SVG viewBox | none |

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
| `verifyEngraving.ts` | Stem / flag / Bravura ink metric regressions |
| `index.ts` | Public ballade surface |
| `src/midgard/engine/fonts/bravuraInkMetrics.ts` | Precomputed Bravura ink metrics (Canvas-compatible) |

### Modified

| File | Change |
|------|--------|
| `src/main.ts` | Phase B side-by-side demo + runtime / engraving verification |
| `src/style.css` | White sheet; abutting measure DIVs; `overflow: visible` |
| `src/midgard/engine/textmetricscache.ts` | SVG advance + Bravura ink `actualBoundingBox*` |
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

### Post-fix visual comparison (M0 + M1)

| Aspect | Result |
|--------|--------|
| Stem lengths / flags | Corrected — match VF Stem.HEIGHT behaviour |
| Clefs, key (4 flats), 6/8, brace | Present; proportions consistent with Bravura |
| Noteheads, beams, rests, accidentals | Present from `bars[0]` via EasyScore / Accidental.applyAccidentals |
| Ledger lines | None required for this bar’s written pitches |
| Staff geometry / alignment across hosts | Shared paddingY + spaceBetweenStaves |

### Remaining visual discrepancies (not stem-related)

1. **Independent SVG seam** — staff lines meet at the M0/M1 boundary but are two path segments (inherent to one-SVG-per-measure).
2. **Brace padding** — combined CSS width includes left brace overhang (~28px) outside the upstream edge-x convention.
3. **Sub-pixel metric deltas** — ink table matches Canvas actualBoundingBox at generation time; tiny rounding vs live Canvas possible.
4. **Stave stroke `#999999`** — upstream VF `MetricsDefaults.Stave.strokeStyle`; not overridden.
5. **Decorations omitted** — slurs, hairpins, pedals, fingerings, tempo/title lettering are Phase C/D (not this milestone).
6. **Note spacing density** — M1 width approximates original note field; absolute tick justification may still differ slightly from the single-system original that packed signatures into the same System width.

No compensatory stem caps, clipping, or per-note nudges were introduced.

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
| Bravura flag ink ≪ font em-box | ok (`verifyEngraving`) |
| flag8thUp height ≤ Stem.HEIGHT (extension 0) | ok |
| Measure 1 stem lengths ≤ 3× Stem.HEIGHT | ok |

Pure checks: `verifyMusical.ts`. Engraving regressions: `verifyEngraving.ts`. Both run from `main.ts` at startup.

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
