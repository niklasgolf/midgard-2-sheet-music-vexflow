# Phase A Report — SVG-only technical foundation

**Date:** 2026-11-28  
**Status:** Complete — awaiting approval before Phase B (measure 1 engraving)

---

## Summary

Phase A establishes an independent, Canvas-free SVG rendering foundation under `src/midgard/engine/`, adapted from VexFlow **5.11.0**, plus a three-container technical demo. Ballade engraving has **not** started.

---

## Files created and modified

### Created

| Path | Role |
|------|------|
| `src/midgard/engine/util.ts` | RuntimeError, prefix, normalizeAngle, cloneValue |
| `src/midgard/engine/web.ts` | isHTMLDiv (SVG host check) |
| `src/midgard/engine/boundingbox.ts` | BoundingBox |
| `src/midgard/engine/tables.ts` | RENDER_PRECISION_PLACES stub |
| `src/midgard/engine/metrics.ts` | Minimal CommonMetrics / Metrics.get |
| `src/midgard/engine/font.ts` | FontInfo, Font.validate/load/toCSSString |
| `src/midgard/engine/textmetricscache.ts` | **SVG-native** TextMetricsCache |
| `src/midgard/engine/element.ts` | Element with SVG measureText |
| `src/midgard/engine/rendercontext.ts` | Abstract RenderContext |
| `src/midgard/engine/svgcontext.ts` | SVGContext drawing backend |
| `src/midgard/engine/renderer.ts` | SVG-only Renderer |
| `src/midgard/engine/glyphs.ts` | SMuFL subset for demo |
| `src/midgard/engine/fonts/bravura.ts` | Embedded Bravura WOFF2 data URI |
| `src/midgard/engine/fonts/loadBravura.ts` | FontFace load helper |
| `src/midgard/engine/measureHost.ts` | One DIV = one SVG host |
| `src/midgard/engine/index.ts` | Public exports |
| `src/midgard/ballade/.gitkeep` | Placeholder for Phase B+ |
| `licenses/VexFlow-MIT.txt` | VexFlow MIT license copy |
| `licenses/Bravura.txt` | SIL OFL for Bravura |
| `PHASE-A-REPORT.md` | This report |

### Modified

| Path | Change |
|------|--------|
| `src/main.ts` | Phase A technical demo (replaced Vite starter) |
| `src/style.css` | Minimal inspection UI |
| `index.html` | Title → midGard Sheet Music |
| `DEVELOPMENT-PLAN.md` | Phase A marked complete |

### Removed (starter)

| Path |
|------|
| `src/counter.ts` |
| `src/assets/*` (Vite demo assets) |

### Unchanged

- Entire `reference/` tree (including `vexflow-5.11.0/` and `vexflow-master/`)
- No new npm dependencies
- No `vexflow` npm package

---

## Original VexFlow 5.11.0 files studied

| Upstream path | Use in Phase A |
|---------------|----------------|
| `src/svgcontext.ts` | Adapted → our SVGContext |
| `src/rendercontext.ts` | Adapted → RenderContext |
| `src/renderer.ts` | Adapted → SVG-only Renderer |
| `src/element.ts` | Adapted; Canvas measurement removed |
| `src/textmetricscache.ts` | Reimplemented with SVG probes |
| `src/font.ts` | Adapted Font / FontFace.load |
| `src/fonts/bravura.ts` | Copied embedded font data |
| `src/boundingbox.ts` | Adapted |
| `src/util.ts` | Subset (no structured-clone-es dep) |
| `src/web.ts` | isHTMLDiv only |
| `src/metrics.ts` / CommonMetrics | Minimal defaults |
| `src/tables.ts` | RENDER_PRECISION_PLACES |
| `src/glyphs.ts` | Subset of SMuFL codes |
| `entry/vexflow-bravura.ts` | Load pattern for Bravura |
| `factory.ts` | Studied; **not** ported yet (not required for Phase A demo) |

---

## Original algorithms and interfaces preserved

- SVGContext path/rect/text/group/save-restore API and attribute model
- RenderContext abstract surface
- Renderer.getSVGContext / resize / buildContext pattern
- Element text/font setters, `measureText` return field names (`width`, `actualBoundingBoxAscent/Descent/Left/Right`, …)
- Font.validate / toCSSString / FontFace `load(name, url)`
- BoundingBox geometry helpers
- SMuFL codepoints for included glyphs (identical to VF Glyphs)
- Measure coordinate rounding via `Tables.RENDER_PRECISION_PLACES`

---

## Necessary midGard adaptations

| Adaptation | Reason |
|------------|--------|
| `MeasureHost` | One measure = one DIV = one SVG; isolated context & local coords |
| SVG-only Renderer | Rejects `RendererBackends.CANVAS` |
| SVG `TextMetricsCache` | No Canvas / OffscreenCanvas for metrics |
| No `structured-clone-es` | Use platform `structuredClone` |
| `as const` instead of TypeScript `enum` | Project `erasableSyntaxOnly` |
| Phase A Metrics/Tables stubs | Full tables arrive with notation |
| Glyphs subset | Full enum when engraving needs more symbols |
| Engine under `src/midgard/engine/` | midGard namespace (not a separate vexflow package) |

---

## SVG-native text measurement

### Upstream behaviour

`Element.measureText()` → hidden `HTMLCanvasElement` / `OffscreenCanvas` → `CanvasRenderingContext2D.measureText` → `TextMetricsCache`.

`SVGContext.measureText` already delegated to `Element.getBoundingBox()`, so SVG drawing still depended on Canvas metrics.

### midGard implementation

1. Hidden off-screen SVG (`position: absolute; left: -100000px`) with a single `<text>`.
2. Set CSS `font` shorthand; set `dominant-baseline="alphabetic"` (Canvas default baseline).
3. Read `getBBox()` and `getComputedTextLength()`.
4. Map to Canvas-like fields:
   - `width` ← `getComputedTextLength()`
   - `actualBoundingBoxAscent` ← `max(0, -bbox.y)`
   - `actualBoundingBoxDescent` ← `max(0, bbox.y + bbox.height)`
   - `actualBoundingBoxLeft/Right` from `bbox.x` / width
5. `fontBoundingBox*` / `emHeight*` approximated from the ink box (SVG has no font tables).
6. Cache keyed by `[fontCSS, text]`; cleared on FontFace load / font set changes.
7. `ensureBravuraReady()` awaits FontFace + `document.fonts.ready` before demo draw/measure.

---

## Known differences from original VexFlow

| Topic | Difference | Likely impact |
|-------|------------|---------------|
| Measurement substrate | SVG getBBox vs Canvas measureText | Sub-pixel / rounding deltas possible |
| `fontBoundingBoxAscent/Descent` | Approximated with ink box | Vertical layout that trusts font BB may differ slightly |
| Baseline tables (`hangingBaseline`, …) | Set to 0 | Unused in Phase A; revisit if VF code paths need them |
| Canvas backend | Not implemented (throws) | Intentional |
| Factory / full Element registry | Not ported | Phase B+ |
| Full Metrics / Tables / Glyphs | Stubs / subsets | Grow with engraving |
| `structuredClone` | Platform vs `structured-clone-es` | Negligible for Attributes |
| TypeScript enums | `as const` objects | Same runtime values |

Observed demo metrics (Bravura 38pt gClef): stable repeated width; ascent values are large relative to CSS pt because SMuFL glyph design space is tall — consistent across hosts.

---

## Verification results

### Commands

- `npx tsc --noEmit` — **pass**
- `npx vite build` — **pass** (21 modules; ~353 KB JS incl. Bravura)
- Browser at `http://localhost:5173/` — **pass**

### Runtime checks (all ok)

- Measure 1 / 2 / 3 each have exactly **1** SVG root  
- Repeated notehead measurement stable  
- Distinct rendering contexts per host  
- **0** `<canvas>` elements after measurement  
- Bravura FontFace loaded  
- Host sizes `[280×140, 340×150, 260×160]` (host 2 resized independently)  
- Bravura clefs / noteheads / sharp visible in all three SVGs  

### Source inspection

No Canvas measurement or drawing implementation under `src/` (only comments, rejection of Canvas backend, and Canvas-compatible metric *names*).

---

## Remaining technical challenges (before / during Phase B)

1. Validate SVG metrics against VF Canvas metrics on real noteheads/clefs when StaveNote lands.  
2. Port Factory / System / Formatter / EasyScore / StaveNote for measure 1.  
3. Expand Glyphs + Metrics to full VF5 needs for bar 1.  
4. Confirm Bravura glyph vertical registration matches VF stave-line placement.  
5. Keep MeasureHost local coordinates aligned with Ballade measure widths from `rows.edges`.

---

## Licensing

- VexFlow MIT notices retained in adapted source headers; full text in `licenses/VexFlow-MIT.txt`.  
- Bravura SIL OFL in `licenses/Bravura.txt`; font data adapted from VF 5.11.0 `src/fonts/bravura.ts`.

---

## Next milestone (not started)

**Phase B:** Engrave Chopin Ballade No. 3 **measure 1** into one DIV / one SVG, following VexFlow 5.11.0 algorithms.

Awaiting approval.
