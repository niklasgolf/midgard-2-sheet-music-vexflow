# midGard Sheet Music v2 — Architecture & Development Plan

**Status:** Phase G4 complete for visual review — complete Étude Op. 10 No. 3 on portrait A4 pages in both notation systems; next is visual/print review then any G4 follow-ups.  
**Date:** 2026-12-05  
**Guiding principle:** VexFlow engraving algorithms · Pure SVG · One measure = one DIV = one SVG · Measure 0 for signatures · Maximum musical precision, minimum visual distraction  
**Phase A detail:** See `PHASE-A-REPORT.md`  
**Phase B detail:** See `PHASE-B-REPORT.md`  
**Phase C0 detail:** See `PHASE-C0-REPORT.md` / `PHASE-C0-PLAN.md`  
**Phase C1.1 detail:** See `PHASE-C1.1-REPORT.md`  
**Measure row layout:** See `PHASE-MEASURE-ROWS-REPORT.md`  
**Phase C1.2 detail:** See `PHASE-C1.2-REPORT.md`  
**Phase C2 detail:** See `PHASE-C2-REPORT.md`  
**Phase C3 detail:** See `PHASE-C3-REPORT.md`  
**Phase C4 detail:** See `PHASE-C4-REPORT.md`  
**Phase C5 detail:** See `PHASE-C5-REPORT.md`  
**Phase E1 detail:** See `PHASE-E1-REPORT.md`  
**Phase E1.1 detail:** See `PHASE-E1.1-REPORT.md`  
**Phase F1 detail:** Special Staff panel under `src/midgard/specialStaff/`  
**Phase F2 detail:** See `PHASE-F2-REPORT.md`  
**Phase F3 detail:** See `PHASE-F3-REPORT.md`  
**Phase F3.1 detail:** See `PHASE-F3.1-REPORT.md`  
**Phase F3.2 detail:** See `PHASE-F3.2-REPORT.md`  
**Phase F4 detail:** See `PHASE-F4-REPORT.md`  
**Phase F4.1 detail:** See `PHASE-F4.1-REPORT.md`  
**Phase F4.2 detail:** See `PHASE-F4.2-REPORT.md`  
**Phase F5 detail:** See `PHASE-F5-REPORT.md`  
**Phase F5.1 detail:** See `PHASE-F5.1-REPORT.md`  
**Phase F6 detail:** See `PHASE-F6-REPORT.md`  
**Phase G1 detail:** See `PHASE-G1-REPORT.md`  
**Phase G2 detail:** See `PHASE-G2-REPORT.md`  
**Phase G3 detail:** See `PHASE-G3-REPORT.md` (complete for opening-preview scope)  
**Phase G4 detail:** See `PHASE-G4-REPORT.md` (complete Étude on portrait A4 — visual review)

**Plans and reports:** All phase plans and reports (`DEVELOPMENT-PLAN.md`, `PHASE-*-PLAN.md`, `PHASE-*-REPORT.md`) live under `plans-and-reports/`. Keep new phase plans and reports there (do not add them at the project root).

---

## Guiding philosophy

> **Follow the VexFlow way for musical engraving, and the midGard way for application architecture.**

| Layer | Approach |
|-------|----------|
| Engraving algorithms | Stay extremely close to VexFlow **5.11.0** — names, ticks, Formatter, glyphs, constants |
| Graphics | **SVG only** — no Canvas, OffscreenCanvas, WebGL, or raster sheet music |
| Application structure | midGard: independent per-measure SVG hosts; HTML/CSS for later page composition |
| Scope growth | Implement complete VF solutions when a feature is needed — not simplified approximations, and not unused features early |

### midGard notation philosophy

> **Maximum musical precision. Minimum visual distraction.**

midGard is primarily a **technical learning tool** for advanced pianists studying difficult repertoire efficiently — not a facsimile of every artistic edition marking.

| Prefer | De-emphasize / defer |
|--------|----------------------|
| Exact pitches, rhythms, voices, fingerings, strokes, ossias needed for learning | Decorative traditional slur/tie curves as primary UI |
| Clear per-measure SVG hosts; database-driven row layout | Reproducing every editorial phrase mark from the print source |
| Stored slur/tie/continuation **data** in the Song | Drawing traditional cross-measure slurs/ties now |

Cross-boundary note continuity will later use **special continuation markings** designed for midGard (not traditional slur/tie engraving). That system is explicitly out of scope until its own phase.

We create our own TypeScript under `src/`. The `reference/` directory is knowledge only, never a runtime dependency. It is listed in `.gitignore` and is not required to install, build, or run the published project.

---

## 1. Reference materials (obtained & verified)

### Directory structure

```text
reference/
  VEXFLOW-5.11.0-VERIFICATION.md   # Provenance & checksums
  vexflow-5.11.0/                  # PRIMARY engine reference (exact release)
  vexflow-master/                  # VexFlow 4.2.6 — unchanged, secondary/historical
  ballade-original.js              # Full upstream Ballade score + renderer
  ballade.webp                     # Visual golden image
  chopin-ballade-no-3.js           # Musical bars data only (preserved)
```

### VexFlow 5.11.0 verification

| Field | Value |
|-------|--------|
| Source | Official GitHub tag `5.11.0` |
| Repository | https://github.com/vexflow/vexflow |
| Annotated tag | `4c185c321c00a6fc580738fceada446165722369` |
| Tagged commit | `cc51c02768c0b979808023827e88be277c6754d7` |
| Published | 2026-11-24 |
| `package.json` | **`5.11.0`** (verified; not substituted) |
| Obtained via | `https://api.github.com/repos/vexflow/vexflow/tarball/5.11.0` |
| File count | 676 (matches tarball) |

### Ballade compatibility

| Check | Result |
|-------|--------|
| `ballade-original.js` ≡ `vexflow-5.11.0/tests/scores/ballade.js` | Identical |
| `chopin-ballade-no-3.js` `bars` vs original | **24/24 measures identical** |
| `ballade.webp` | Present (182 184 bytes, WebP) |
| Visual demo URL | https://www.vexflow.com/tests/all.html?module=Demo%20-%20Ballade%20No.%203%20in%20A-flat%20major |
| `vexflow-master/` (4.2.6) | Untouched |

### Licensing present in VF 5.11.0

- Root `LICENSE` — MIT (VexFlow)
- `licenses/Bravura.txt` — SIL OFL (required when embedding Bravura)
- Additional font licenses (Gonville, Petaluma, Academico) — ship only if those fonts are embedded

**Before shipping the app:** copy MIT + Bravura OFL notices into a project `NOTICE` / `licenses/` (implementation phase).

---

## 2. Architectural decisions

### 2.1 SVG is the only graphics technology

| Allowed | Forbidden |
|---------|-----------|
| SVG elements and attributes | Canvas / `CanvasRenderingContext2D` |
| HTML/CSS for app chrome & later measure layout | `OffscreenCanvas` |
| Web fonts (`FontFace`) for Bravura / text | Canvas-based font measurement |
| `ballade.webp` for human visual comparison | WebGL / rasterized notation as output |

All visible sheet music must be **generated SVG**.

### 2.2 One measure = one DIV = one SVG

```html
<div class="measure" data-measure="1">
  <svg><!-- treble + bass for measure 1 --></svg>
</div>
<div class="measure" data-measure="2">
  <svg><!-- treble + bass for measure 2 --></svg>
</div>
```

Rules:

- Each measure has its **own** rendering context and **local** SVG coordinate system.
- Piano treble + bass live in the **same** measure SVG (never one SVG per staff).
- **No** single page-sized SVG for the whole song/system/page.
- **No** shared SVG overlays spanning measures.
- Independent rendering does **not** mean repeating clefs/key/time on every ordinary measure — see **Measure 0** (§2.3). Knowing context ≠ displaying it.
- **Row membership** is declared per Song in `header.measureRows` (HTML `.measures-row` groups only). See `PHASE-MEASURE-ROWS-REPORT.md`.

### 2.3 Measure 0 — every song’s graphical introduction

**Rule:** Every midGard song begins with **Measure 0**, itself a full measure unit:

`ONE MEASURE = ONE DIV = ONE SVG` (including Measure 0).

Measure 0 holds the song’s initial graphical front matter:

- Clefs (piano: treble + bass in the **same** SVG)
- Key signature
- Time signature
- Optional pickup / anacrusis notes and rests

#### Type A — Introduction only (no musical time)

- Clefs, key, time only  
- **No** notes or rests  
- **No** artificial whole-measure rests  
- Consumes **no** musical duration  

#### Type B — Introduction with anacrusis

- Pickup notes/chords/voices/rests live in Measure 0  
- Duration may be **shorter** than a full measure  
- Do **not** force a complete measure of time  

#### Ordinary measures (1, 2, …)

- **Do not** redraw the initial clefs / key / time  
- Contain the actual music  
- Still receive full **musical context** for engraving (active clefs, key, key signature, time signature)  
- Mid-piece clef/key/meter **changes** are a later concern  

#### Width

- Measure 0 width is **content-derived** via VexFlow spacing (begin modifiers → `getNoteStartX` / `Stave.formatBegModifiers`; with pickups, Formatter `preCalculateMinTotalWidth` / System `autoWidth`)  
- **No** arbitrary fixed width  
- Type A: visually abut Measure 1 **without** an artificial barline between signatures and the first notes (no right barline on M0; no redundant left barline on M1 when composed later)

#### Chopin Ballade No. 3 — Measure 0 is **Type A**

| Check | Result |
|-------|--------|
| Anacrusis? | **No** — piece begins on the downbeat of measure 1 |
| `bars[0]` duration | Full 6/8 (RH and LH each sum to 6 eighths) |
| Notes in Measure 0? | **None** — do not move notes from measure 1 into Measure 0 |
| Measure 0 displays | Treble + bass clefs, A♭ key (4 flats), 6/8 time, brace |
| Measure 1 displays | Notes/rests/beams only; context still A♭ / 6/8 / treble+bass |

Upstream VexFlow Ballade puts clef/key/time **inside** its first System (`if (!offset) { addClef; addKeySignature; if (bar===1) addTimeSignature }`). midGard **splits** that display into Measure 0 while keeping VF engraving of those modifiers.

Preserve original measure numbering: `bars[0]` remains **measure 1**.

### 2.4 Each measure is an independent miniature song

| Host | Content |
|------|---------|
| Measure 0 | Signatures (Type A for Ballade) or signatures + pickup (Type B songs) |
| Measure 1 | First ordinary full measure (`bars[0]`) |
| … | … |
| Measure 24 | `bars[23]` |

We are **not** initially building a multi-measure page composer. We engrave independent one-measure SVGs, starting with **0 and 1**.

### 2.5 First musical milestone

1. **Measure 0** (Type A) — clefs, A♭ key, 6/8, brace; content-sized width; no notes; no artificial barline to the right.  
2. **Measure 1** — first ordinary measure notes only (same pitches/rhythms as VF `bars[0]`); musical context present; signatures not redrawn.

Both independently rendered. Compare the combined visual of M0+M1 (side by side) to the left portion of system 1 in `ballade.webp`.

### 2.7 Cross-measure elements — deferred

Documented now; **not** implemented in the first milestone:

- Slurs / ties spanning barlines  
- Hairpins across measures  
- Pedal markings spanning notes in adjacent bars  
- Continuous expressions, system-break half-ties  

Later: study previous midGard for multi-SVG strategies. Until then, prefer **intra-measure** decorations only; skip or stub cross-bar ones.

### 2.8 Page composition — Phase G4 (Étude)

Ballade already uses `header.measureRows` for on-screen row groups. **Phase G4** promotes that idea to **portrait A4 pages** for the **complete Étude**, in **both** notation systems:

| Rule | Detail |
|------|--------|
| Atomic unit | Still **one measure = one DIV = one SVG** |
| Rows | Complete measure rows form from those DIVs/SVGs |
| Pages | Complete rows flow onto portrait A4 pages |
| Dual columns | **midGard pages stack on the left**; **traditional pages stack on the right** |
| Page breaks | **Independent** per notation system (midGard and traditional may break at different row boundaries) |
| On screen | Thin **red page outlines** show page boundaries |
| Print | **One notation at a time**; page outlines are **not** printed |

Older plan language that split “first complete musical row” (former G4) and “complete Étude composition” (former G5) is **superseded**: G4 now means the **full Étude on A4 pages** in both systems. Import permanence / general import UI remain later (post-G3 deferred work; not a G4 prerequisite to start page layout).

### 2.9 Folder structure

```text
src/
  main.ts
  style.css
  midgard/
    engine/          # Adapted VexFlow engraving (preserve VF filenames/classes)
    ballade/         # Musical data + Ballade-specific measure instructions
```

Grow subfolders only when needed. Engine code lives under the **midGard** namespace, not a separate `vexflow/` package name in `src/`.

---

## 3. Canvas dependencies in VexFlow’s SVG pipeline

### Finding (critical)

Even when the **drawing** backend is SVG, VexFlow 5.11.0 still uses **Canvas / OffscreenCanvas for text measurement**.

#### Call chain

1. `SVGContext.measureText(text)`  
   → builds a temporary `Element`, sets font/text  
   → `Element.getBoundingBox()` / width / height  

2. `Element.measureText()` (`src/element.ts`)  
   - Explicit TODO in upstream: *“What about SVG.getBBox()?”*  
   - Calls `Element.getTextMeasurementCanvas()?.getContext('2d')`  
   - Defaults: `document.createElement('canvas')` or `new OffscreenCanvas(300, 150)`  
   - Uses `CanvasRenderingContext2D.measureText` via `TextMetricsCache`  

3. `Element.measureWidth` / glyph & text layout throughout the engraver rely on those metrics.

4. Full `CanvasContext` backend exists (`canvascontext.ts`, `Renderer.Backends.CANVAS`) — we will **not** port or enable it for output.

5. Other Canvas uses (not needed for Ballade measure engraving): `publication.ts`, Node `canvas` package comments, test helpers.

### midGard SVG-native adaptation (required)

| Concern | Approach |
|---------|----------|
| Output drawing | Port / use `SVGContext` only; omit Canvas renderer |
| Text & music-font metrics | Replace Canvas measurement with an **SVG-native** measurer that returns the same logical fields VexFlow expects (`width`, `actualBoundingBoxAscent/Descent`, etc.) |
| Suggested technique | Hidden or off-DOM SVG `<text>` + `getBBox()` / `SVGTextContentElement.getComputedTextLength()`, with a cache shaped like `TextMetricsCache` |
| Goal | Preserve VF spacing **behaviour**; change only the **measurement substrate** |
| Risk | Subpixel differences vs Canvas `measureText` — verify against measure 1 / `ballade.webp` and tune if needed |
| Forbidden | Keeping a hidden Canvas “just for measurement” |

This is classified as a **necessary SVG-only adaptation**, not an engraving-algorithm redesign.

---

## 4. Adapting VexFlow to one SVG per measure

### What already helps

Upstream Ballade **already creates one `System` per measure** with its own `x`, `y`, `width`, and `spaceBetweenStaves` derived from `rows.edges`. Engraving of a single bar is naturally isolated.

What we must change is the **host & coordinate model**, not the core Formatter/note algorithms.

### Upstream vs midGard

| Aspect | VexFlow Ballade demo | midGard v2 |
|--------|----------------------|------------|
| Host | One DIV → one large SVG (full page) | One DIV + one SVG **per measure** |
| Coordinates | Absolute page space (`edges * scale`, `top * scale`) | **Local** measure space (origin near padding; width = measure width) |
| Factory / context | One `Factory` / one context for all 24 systems | One context (and typically one Factory lifecycle) **per measure** |
| `factory.draw()` | Formats & draws all queued systems once | Draw **only that measure’s** system into its SVG |
| Cross-bar Curve/Tie/Hairpin/Pedal | Drawn in shared page space | **Deferred** |
| Title / lettering / ossia | Page-level, after draw | Deferred until page composition (ossia may attach to measure 3 later) |

### Adaptation strategy (preserve algorithms)

1. **Measure renderer API** (conceptual): given bar index + context (key, time, clefs, show signatures?, width, stave spacing) → populate one System → format → draw into that measure’s `SVGContext`.
2. **Localize coordinates:** map Ballade’s measure width `(edges[i+1]-edges[i])*scale` to SVG `width`; place staves with local `x`/`y` padding instead of page `edges[i]*scale` / `top*scale`. Keep the same widths and `spaceBetweenStaves` formulas so Formatter input matches VF.
3. **Signatures:** first bar of a system (and bar 1 time signature) follow Ballade/`measure()` rules via context flags — not by inventing new rules.
4. **Do not** invent a new spacing engine; call the same `System.format` → `Formatter` path.
5. **Engine packaging:** copy/adapt VF modules into `src/midgard/engine/` with MIT headers; Ballade data/instructions in `src/midgard/ballade/`.

### Classification of changes

| Category | Examples |
|----------|----------|
| **Original VexFlow functionality** (port faithfully) | EasyScore, Voice, ticks/`Fraction`, StaveNote, Stem, Beam, Accidental, System, Formatter, glyphs/Bravura, clef/key/time modifiers, Tuplet, GraceNote, … |
| **Necessary SVG-only adaptations** | No Canvas backend; SVG-native `Element.measureText` / metrics cache; SVG-only `Renderer` entry |
| **Necessary midGard architectural adaptations** | Per-measure DIV/SVG host; local coordinates; Factory/context lifecycle per measure; **Measure 0** vs ordinary measures (display vs context); content-sized M0 width; no artificial barline between Type A M0 and M1 |
| **Deferred / later phases** | Cross-measure slurs/ties/hairpins/pedals; title/dedication/lettering; mid-piece signature changes |  
| **Phase G4** | Portrait A4 page composition for the complete Étude (both notation systems; see §2.8) |

---

## 5. Original Ballade execution path (reference)

Upstream source of truth for **musical content** and VF engraving of modifiers:

```
ChopinBallade.draw(VF, factory)
  EasyScore(+ quiet) → for each row/edge: measure()
    System → makeVoice RH/LH → addStave ×2
    if first in system: addClef + addKeySignature; if bar===1: addTimeSignature
    brace / barline connectors
  decorate() / pedals / lettering / ossia  → DEFER for early midGard
```

### midGard split of the first System

| Upstream (one System) | midGard |
|-----------------------|---------|
| Begin modifiers: clef, key, time on bar 1 | **Measure 0** SVG (Type A) |
| Voices = `bars[0]` music | **Measure 1** SVG |
| Brace on first measure of system | Brace on Measure 0 |
| `singleRight` barline after bar 1 | Right barline on Measure 1 (not between M0 and M1) |
| Fixed width from `edges` | M0: content/auto width; M1: may use VF edge span or auto later |

System breaks (future composition; song-level numbering unchanged):

```
[0 + 1–6], [7–12], [13–16], [17–20], [21–24]
```

---

## 6. Musical context vs graphical display

| Concern | Measure 0 (Ballade) | Measure 1+ |
|---------|---------------------|------------|
| Display clefs / key / time | Yes | No (initial signatures) |
| Know active clefs | Yes (defines them) | Yes (context input) |
| Know key / key signature | Yes (`Ab`) | Yes |
| Know time signature | Yes (`6/8`) | Yes |
| Notes / rests | No (Type A) | Yes |

Implementation sketch (Phase B): a small immutable `MeasureContext` `{ clefs, key, timeSignature, … }` produced by Measure 0 / song setup and passed into ordinary measure engraving. Display flags (`showClef`, `showKey`, `showTime`) are separate from context values.

---

## 7. First milestone requirements (Measure 0 + Measure 1)

### Measure 0 (Type A)

| Item | Detail |
|------|--------|
| Host | Own DIV + SVG (`data-measure="0"`) |
| Staves | Treble + bass, brace |
| Modifiers | `addClef` / `addKeySignature('Ab')` / `addTimeSignature('6/8')` via VF APIs |
| Notes | None — no filler rests |
| Width | Derived from begin-modifier extents (VF `getNoteStartX` / `formatBegModifiers` / padding) — not a magic constant |
| Barlines | No artificial barline separating M0 from M1 |
| Time | No musical duration |

### Measure 1 (ordinary)

| Item | Detail |
|------|--------|
| Host | Own DIV + SVG (`data-measure="1"`) |
| Music | RH `Eb4/q, F4/8, (Eb4 G4)/8, (Eb4 Ab4)/8, (Eb4 Bb4)/8` · LH `D3/q/r, D4/8, Db4/8, C4/8, G3/8` |
| Beams | `autoBeam` with `[Fraction(3, 8)]` |
| Accidentals | `applyAccidentals(..., 'Ab')` using context key |
| Display signatures | **No** |
| Context | Clefs treble/bass, key Ab, time 6/8 |
| Layout | Right barline; width comparable to VF first-measure **note field** (original edge span minus signature inset, or Formatter-driven) |

**Visual check:** place M0 then M1 horizontally; compare to system 1 left side of `ballade.webp` (signatures + first bar music).

---

## 8. Features by later measures (growth drivers)

| Measures | New demands (examples) |
|----------|------------------------|
| 0 | Dual stave, clef/key/time modifiers, brace, content width (no notes) |
| 1 | Chords, rests, beams, Formatter, context without redrawing signatures |
| 3, 5, 19–20, 23–24 | Multiple voices / `quiet` |
| 3, 22 | Grace notes |
| 9, 13 | Inline treble `ClefNote`, end bass clef |
| 14 | Tuplet 7:5 |
| Various | Articulations, strokes (intra-bar first) |
| Type B songs (later) | Anacrusis notes inside Measure 0 |

---

## 9. Proposed `src/` layout (Phase B+)

```text
src/
  main.ts                 # Host: Measure 0 + Measure 1 inspection view
  style.css

  midgard/
    engine/
      # Adapted VF 5.11.0 modules (Factory, System, Stave, …)
      measureHost.ts      # Already: one DIV = one SVG

    ballade/
      bars.ts             # Ordinary measures 1–24 (unchanged numbering)
      context.ts          # MeasureContext + display flags
      measure0.ts         # Type A (Ballade) / later Type B helper
      measure.ts          # Ordinary measure engraving (makeVoice path)
      layout.ts           # Optional edge widths for ordinary bars
```

No runtime imports from `reference/`.

---

## 10. Revised incremental development plan

Each step ends with visual verification against `ballade.webp` / the online demo.

### Phase A — Foundations — **COMPLETE**

| Step | Goal | Status |
|------|------|--------|
| A0–A5 | SVG foundation, metrics, Bravura, MeasureHost demo | Done |

Details: `PHASE-A-REPORT.md`.

### Phase B — Measure 0 + Measure 1 — **COMPLETE**

| Step | Goal | Status |
|------|------|--------|
| B0 | `MeasureContext` + display flags; two MeasureHosts | Done |
| B1 | Measure 0 Type A (clefs/Ab/6/8/brace; content width; no notes; no right barline) | Done |
| B2–B4 | VF note/voice/formatter/EasyScore stack + per-host Factory/System | Done |
| B5 | Measure 1 music only (`bars[0]`); context on, signatures off | Done |
| B6 | Side-by-side M0+M1 vs `ballade.webp` | Done |

Details: `PHASE-B-REPORT.md`.

### Phase C0 — Song database architecture — **COMPLETE**

| Step | Goal | Status |
|------|------|--------|
| C0 | `Song = { header, music }`; IndexedDB + SongRepository; Ballade 24-bar seed; general engraver M0+M1; Song Library | Done |

Details: `PHASE-C0-REPORT.md`. Musical core = JSON `EasyScoreCompositionSpec` + ContinuousOptions; Measure 0 policy; `noteAttachments` for Stroke/Tremolo-class gaps.

### Phase C1 — Progressive remaining measures

| Step | Goal | Status |
|------|------|--------|
| **C1.1** | Engrave Measures 0–5 + intra-measure decorations (fingerings, stroke, hairpins, grace, M3 ossia) from stored Song | **Done** — see `PHASE-C1.1-REPORT.md` |
| **Measure rows** | Permanent `Song.header.measureRows` layout; Ballade page-1 systems from VF 5.11.0; remove hardcoded 3/row | **Done** — see `PHASE-MEASURE-ROWS-REPORT.md` |
| **C1.2** | Measure 6 — complete first Song row (M0–M6) | **Done** — see `PHASE-C1.2-REPORT.md` |
| **C2** | Measures 7–12 — mid-measure clefs, short bass stems, pedals, articulations/dynamics | **Done** — see `PHASE-C2-REPORT.md` |
| **C3** | Measures 13–16 — M14 7:5 tuplet, mid-clef M13, pedals/dynamics | **Done** — see `PHASE-C3-REPORT.md` |
| **C4** | Measures 17–20 — multi-voice RH (M19–M20), quiet skip, stroke, ties-as-data | **Done** — see `PHASE-C4-REPORT.md` |
| **C5** | Measures 21–24 — M22 grace chord, multi-voice M23–M24; complete opening page | **Done** — see `PHASE-C5-REPORT.md` |

#### Permanent layout standard — `header.measureRows`

Every Song declares its HTML row structure in **`Song.header.measureRows: number[][]`** (presentation, not music).

Ballade Op. 47 opening page (VF 5.11.0 systems + midGard Measure 0):

```text
[[0,1,2,3,4,5,6], [7..12], [13..16], [17..20], [21..24]]
```

The general engraver reads the selected Song’s plan (never hardcodes Ballade). Progressive rendering filters the plan to engraved measures only — **C5 completes the five-row opening page (M0–M24)**.

### Phase E — Inspection / tooling

| Step | Goal | Status |
|------|------|--------|
| **E1** | Musical Data Inspector — two-column Song view; engraved vs stored-but-undrawn styling | **Done** — see `PHASE-E1-REPORT.md` |
| **E1.1** | Tabbed panels locked to row height; two-way selection; Data inspector toggle; editor-ready selection API | **Done** — see `PHASE-E1.1-REPORT.md` |
| **E1.2** | Soft Rose unused-data bands; Spring Green measure selection outline | **Done** (CSS) |
| **E1.3** | Selection outline visible only while Data Inspector is on | **Done** (CSS) |
| E2 (future) | Musical Data Editor column (edit / validate / undo / save) — not started | Not started |

### Phase F — midGard Special Staff

| Step | Goal | Status |
|------|------|--------|
| **F1** | Left-column Special Staff foundation (title only); three-column workspace | **Done** |
| **F2** | Blank midGard Special Staff (V1 geometry); one measure SVG under title | **Done** — see `PHASE-F2-REPORT.md` |
| **F3** | Engrave Special Staff M0–M1 (chromatic pitch, shared Song, hand colors) | **Done** — see `PHASE-F3-REPORT.md` |
| **F3.1** | Reserved 28-unit margins; remove vertical chrome; compact M0/M1 widths | **Done** — see `PHASE-F3.1-REPORT.md` |
| **F3.2** | Unify symbol sizes + derive midGard spacing from `Tables.STAVE_LINE_DISTANCE` | **Done** — see `PHASE-F3.2-REPORT.md` |
| **F4** | First Special Staff row (M0–M6); remove title; white-space text placement | **Done** — see `PHASE-F4-REPORT.md` |
| **F4.1** | Margins 6; ossia below staff; general no-crop row padding | **Done** — see `PHASE-F4.1-REPORT.md` |
| **F4.2** | midGard chromatic ledger rules + native VF ledger stroke rendering | **Done** — see `PHASE-F4.2-REPORT.md` |
| **F5** | Adaptive staff range — dual full/minimized versions; Minimize staff toggle | **Done** — see `PHASE-F5-REPORT.md` |
| **F5.1** | True adaptive geometry — margins, white zones, annotations, pads from retained groups | **Done** — see `PHASE-F5.1-REPORT.md` |
| **F6** | All Song rows on Special Staff; minimized default; inspector hidden by default | **Done** — see `PHASE-F6-REPORT.md` |
| F7+ | Mathematical time / further hand distinction / continuation (later) | Not started |

### Phase G — MusicXML import & Étude pages

| Step | Goal | Status |
|------|------|--------|
| **G1** | Investigate MXL / MusicXML / OSMD / Song mapping; architecture decision | **Done** — see `PHASE-G1-REPORT.md` |
| **G2** | MXL extraction + MusicXML → importer IR; M0/M1 verification | **Done** — see `PHASE-G2-REPORT.md` |
| **G3** | IR → Song (M0+M1) + Type B engraving in traditional + midGard; local Étude auto-preview | **Done** — see `PHASE-G3-REPORT.md` |
| **G4** | **Complete Étude** on **portrait A4 pages** in **both** notation systems (measure DIVs → rows → pages; midGard left / traditional right; independent breaks; on-screen red outlines; print one notation without outlines) | **Complete for visual review** — see `PHASE-G4-REPORT.md` |
| Later | General MusicXML import UI; permanent IndexedDB for imports; cross-bar tie graphics | Deferred (called out in G3 remaining limitations) |

**G3 verified highlights (opening preview):** scientific MIDI octave fix; white-field rests; green LH stems down; chromatic same-key longer-hold omit (Song + traditional keep both events); `verify:g2` / `verify:g3` / `tsc` / production build green. Preview remains **in memory** only.

### Phase D — Deferred (explicitly later)

| Step | Goal |
|------|------|
| D1 | Cross-boundary **continuation markings** (midGard-designed; not traditional slur/tie priority) + remaining multi-SVG spans |
| D2 | Further page/system polish beyond G4 Étude A4 (Ballade / multi-song page UX as needed) |
| D3 | Title, dedication, tempo, composer lettering (header already stores text) |
| D4 | Cross-SVG continuous polish (ossia data + draw already in C1.1 for M3) |
| D5 | Convex `SongRepository`; interactive editor |

---

## 11. Technical challenges & open risks

| Challenge | Severity | Mitigation |
|-----------|----------|------------|
| Canvas metrics in upstream SVG path | Addressed in Phase A | SVG-native `TextMetricsCache` |
| Possible metric deltas vs VF Canvas | Medium | Compare M0+M1 to `ballade.webp` |
| **Measure 0 width without voices** | Medium | Use VF begin-modifier / `getNoteStartX` / padding; avoid inventing widths; System `autoWidth` when Type B has voices |
| **Seamless M0→M1 join** | Medium | Suppress artificial barline between them; align stave Y/spacing; later CSS abutment |
| M1 width vs VF edge that included signatures | Medium | Subtract signature inset or size M1 note field to match reference crop |
| Context vs display discipline | Low | Explicit `MeasureContext` + display flags |
| Cross-measure notation | High (later) | Deferred |
| Mid-piece / new-system courtesy signatures | Later | Not Measure 0; separate feature |
| Type B anacrusis (other songs) | Later | Same Measure 0 host; partial-duration Voice |

### Missing / not required now

- Previous midGard multi-SVG slur code — Phase D  
- npm `vexflow` — **do not install**  
- Editing `reference/` — **forbidden**

---

## 12. Progress checklist

- [x] VexFlow **5.11.0** reference + Ballade assets  
- [x] Phase A — SVG foundation  
- [x] Measure 0 architecture investigated & documented  
- [x] Ballade confirmed **Type A** (no anacrusis; no notes moved from m1)  
- [x] **Phase B** — Engrave Measure 0 + Measure 1  
- [x] **Phase C0** — Song DB, Ballade seed, general engraver M0+M1, Song Library  
- [x] No VexFlow npm package; no runtime imports from `reference/`  
- [x] **Phase C1.1** — Engrave Measures 0–5 + intra-measure decorations (incl. M3 ossia)  
- [x] **Database-driven measure rows** — `header.measureRows`; Ballade VF page systems  
- [x] **Phase C1.2** — Measure 6; first Song row complete (M0–M6)  
- [x] **Phase C2** — Measures 7–12; second Song row complete (M0–M12)  
- [x] **Phase C3** — Measures 13–16; third Song row + general 7:5 tuplet (M0–M16)  
- [x] **Phase C4** — Measures 17–20; fourth Song row + multi-voice patterns (M0–M20)  
- [x] **Phase C5** — Measures 21–24; fifth Song row + M22 grace chord (M0–M24 opening page)  
- [x] **Phase E1** — Musical Data Inspector beside sheet music (same Song / measureRows)  
- [x] **Phase E1.1** — Tabbed inspectors; music-authoritative heights; Data inspector toggle  
- [x] **Phase E1.2 / E1.3** — Soft Rose unused bands; Spring Green selection tied to inspector visibility  
- [x] **Phase F1** — midGard Special Staff left column foundation  
- [x] **Phase F2** — Blank midGard Special Staff (Version 1 geometry)  
- [x] **Phase F3** — Special Staff musical engraving (Ballade M0–M1)  
- [x] **Phase F3.1** — Reserved margins; no vertical chrome; compact widths  
- [x] **Phase F3.2** — Shared traditional symbol sizes; midGard spacing from `Tables.STAVE_LINE_DISTANCE`  
- [x] **Phase F4** — First Special Staff row (M0–M6); title removed; intelligent text placement  
- [x] **Phase F4.1** — Margins 6; ossia below staff; general no-crop row padding  
- [x] **Phase F4.2** — Native VF ledger strokes; midGard C♯/D/D♯ ledger rules  
- [x] **Phase F5** — Adaptive staff range (full + minimized dual versions)  
- [x] **Phase F5.1** — True adaptive staff geometry (margins / pads / annotations)  
- [x] **Phase F6** — All Song rows; minimized + notation-first defaults  
- [x] **Phase G1** — MusicXML import investigation (Étude Op. 10 No. 3)  
- [x] **Phase G2** — MXL extraction + musical IR; Étude M0/M1 verified (`npm run verify:g2`)  
- [x] **Phase G3** — IR → Song (M0+M1) + Type B traditional/midGard; Étude opening preview (`npm run verify:g3`)  
- [x] **Phase G4** — Complete Étude on portrait A4 pages (both notation systems; independent page breaks) — visual review pending  
- [ ] **Phase D** — Continuation markings / remaining multi-SVG spans / Convex / editor  
- [ ] Later — General MusicXML import UI; IndexedDB permanence for imports; cross-bar tie graphics  

---

## 13. Next phase

Phase **G3** is closed for the agreed opening-preview scope (`PHASE-G3-REPORT.md`).  

**Next:** Visual / print review of Phase **G4** (complete Étude on portrait A4 in both views). Then deferred work: general import UI, permanent IndexedDB, cross-bar tie graphics.

---

*End of plan.*
