# midGard Sheet Music v2

Pure-SVG sheet music engraving experiment built around **independent musical measures**. The engraving algorithms are adapted from **VexFlow 5.11.0**; the application architecture is midGard’s own.

Current demo: the opening of Frédéric Chopin’s *Ballade No. 3 in A-flat major, Op. 47* — **Measure 0** (signatures) and **Measure 1** (first complete 6/8 bar) as two side-by-side SVG hosts.

## Architectural principles

| Principle | Meaning |
|-----------|---------|
| **VexFlow engraving algorithms** | Preserve VF 5.11.0 names, ticks, Formatter behaviour, glyphs, and musical rules. Fidelity before innovation. |
| **Pure SVG graphics** | No Canvas / OffscreenCanvas for drawing or font measurement. |
| **One measure = one DIV = one SVG** | Each measure has its own host, rendering context, and local coordinates. Piano treble + bass share one SVG. |
| **Every song begins with Measure 0** | Initial clefs, key, time (and later optional anacrusis) live in Measure 0. Ordinary measures know context without redrawing signatures. |
| **No VexFlow npm dependency** | Adapted TypeScript lives under `src/midgard/engine/`. |

## Current status

Architecture and phase progress: [`plans-and-reports/DEVELOPMENT-PLAN.md`](plans-and-reports/DEVELOPMENT-PLAN.md).


| Phase | Status |
|-------|--------|
| **A** — SVG foundation, Bravura, `MeasureHost` | Complete (`plans-and-reports/PHASE-A-REPORT.md`) |
| **B** — Measure 0 (Type A) + Measure 1 | Complete (`plans-and-reports/PHASE-B-REPORT.md`) |
| **C** — Remaining Ballade measures | Not started |

Phase B is a minimal side-by-side demonstration, not a full page layout engine. Known engraving/layout discrepancies vs the golden Ballade image are documented in `plans-and-reports/PHASE-B-REPORT.md`.

## Requirements

- Node.js (current LTS recommended)
- npm

No other system packages are required. The app embeds Bravura via `FontFace`.

## Install, build, run

```bash
npm install
npm run dev      # development server (Vite)
npm run build    # TypeScript check + production build → dist/
npm run preview  # serve the production build
```

Open the URL printed by Vite (typically `http://localhost:5173/`).

## Project layout

```text
src/
  main.ts                 # Phase B demo + runtime verification
  style.css
  midgard/
    engine/               # Adapted VexFlow 5.11.0 engraving (SVG-only)
    ballade/              # Ballade musical data, Measure 0 / 1, context
licenses/                 # Third-party license texts
NOTICE                    # Attribution summary
LICENSE                   # midGard project license (MIT)
plans-and-reports/        # Phase plans + reports (incl. DEVELOPMENT-PLAN.md)
```

A local `reference/` directory may exist for private study of upstream VexFlow and Ballade assets. It is **gitignored** and **not required** to install, build, or run the application.

## License and attribution

- **midGard application code:** MIT — see `LICENSE`
- **Adapted VexFlow sources:** MIT — see `licenses/VexFlow-MIT.txt` and `NOTICE`
- **Bravura font:** SIL OFL 1.1 — see `licenses/Bravura.txt` and `NOTICE`

Please keep `NOTICE` and the files under `licenses/` when redistributing.
