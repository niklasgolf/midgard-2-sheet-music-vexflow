# Phase G2 Report — MusicXML Extraction and Musical Interpretation

**Project:** midGard Sheet Music v2  
**Date:** 2026-11-29  
**Status:** Complete — awaiting approval before Phase G3  
**Approach:** C (own importer; OSMD algorithms studied, not runtime-imported)  
**Target file:** `mxl-files/f-chopin-etude-in-e-major-op10-no3-tristesse.mxl`

---

## 1. Summary

Phase G2 adds a standalone MusicXML foundation under `src/midgard/musicxml/`:

1. **MXL extraction** — ZIP reader (central directory + deflate via `DecompressionStream`) → `META-INF/container.xml` → rootfile XML text.  
2. **MusicXML interpretation** — `DOMParser` (with a Node-safe minimal XML fallback) → temporary serializable IR with exact rational onsets/durations.

No Song schema changes, no IndexedDB writes, no engraving/UI changes, no new npm dependencies, no Git commands.

**Automated verification:** `npm run verify:g2` → **75 passed, 0 failed.**

---

## 2. Files created / modified

### Created (`src/midgard/musicxml/`)

| File | Role |
|------|------|
| `rational.ts` | Exact `n/d` arithmetic; `durationFromMusicXml(duration, divisions)` |
| `inflate.ts` | Raw DEFLATE via `DecompressionStream('deflate-raw')` |
| `zip.ts` | Minimal ZIP reader (EOCD + central directory; store/deflate) |
| `mxl.ts` | MXL → MusicXML text; also plain MusicXML byte load |
| `xmlDom.ts` | `DOMParser` adapter + minimal XML fallback |
| `types.ts` | Temporary IR types |
| `interpret.ts` | score-partwise → `MusicXmlScoreIR` |
| `g2Verification.ts` | Automated checks (synthetic + Étude M0/M1) |
| `runG2Cli.ts` | Node CLI entry |
| `index.ts` | Public exports |
| `NOTICE-OSMD.md` | BSD-3-Clause study attribution |
| `node-shims.d.ts` | Ambient Node types for CLI (no `@types/node` install) |

### Other

| File | Change |
|------|--------|
| `tsconfig.musicxml.json` | Emit CommonJS to `dist-musicxml/` for verification |
| `package.json` | Script `verify:g2` |
| `.gitignore` | `dist-musicxml/` |
| `DEVELOPMENT-PLAN.md` | G2 status |

### Not modified

Traditional / midGard engravers, Song schema, IndexedDB, Song Library, UI/CSS, Ballade data, `reference/`, `reference-osmd/`, original MXL.

---

## 3. Architecture

```text
Uint8Array (.mxl or .musicxml)
        │
        ▼
 loadMusicXmlText / extractMusicXmlFromMxl
        │  zip.ts + inflate.ts + container.xml rootfile
        ▼
   MusicXML string
        │
        ▼
 interpretMusicXml  (xmlDom + interpret)
        │
        ▼
 MusicXmlScoreIR  (temporary only)
```

Separation is intentional so uncompressed `.musicxml` and `.mxl` share one interpreter.

---

## 4. OSMD algorithms studied / adapted

| Topic | OSMD source | midGard adaptation |
|-------|-------------|--------------------|
| MXL rootfile resolution | `Common/FileIO/Mxl.ts` | `mxl.ts` / `resolveMxlRootfilePath` (no JSZip) |
| Timeline formula | `InstrumentReader`: `Fraction(duration, 4 * divisions)` | `rational.durationFromMusicXml` |
| Cursor + chord + grace | `InstrumentReader.readNextXmlMeasure` | `interpret.ts` |
| backup / forward | same | `interpret.ts` |
| Type duration (grace) | `NoteTypeHandler.getNoteDurationFromType` | `durationFromNoteType` + `applyDots` |
| Rational simplify | `Fraction.ts` | `rational.ts` (rewritten) |

Graphical / VexFlowConverter / MusicSheetCalculator paths were **not** ported.

---

## 5. MXL extraction strategy (**verified**)

| Step | Result for this Étude |
|------|------------------------|
| ZIP signature | Local headers + EOCD present |
| Compression | Method 8 (deflate) on both entries; GP UTF-8 bit set; **no** data-descriptor bit |
| Entries | `META-INF/container.xml`, `score.xml` |
| Rootfile | `score.xml` (from container `full-path`) |
| Inflate | `DecompressionStream('deflate-raw')` — works in Node 26 and browsers |

Fallback if container missing / bad path: first `*.musicxml`, else first non-META `*.xml` (studied from OSMD).

Handled / tested: stored vs deflated (deflate verified on this file; store path coded), central-directory size authority, truncated EOCD errors. Data-descriptor archives with zero central sizes throw a clear `ZipError` (not silently misread).

---

## 6. Intermediate representation (temporary)

Core fields on each note/rest event:

- `staff`, `voice` (MusicXML values as written — **not** MuseScore-hardcoded remapping)
- `onset`, `duration` as reduced rationals in **whole notes**
- `durationDivisions`, active `divisions`
- `type`, `dots`, `chord`, `grace`, `graceSlash`
- `pitch: { step, alter, octave }` from `<pitch>` (alter defaults to 0)
- `tieStart` / `tieStop`, `timeModification`

Measure: `number`, `implicit`, attributes snapshots, `timelineEnd`, `unsupported[]`.

**Not** a permanent midGard format. Destination remains existing `Song`.

---

## 7. Measure 0 — verified against MusicXML

| Check | Result |
|-------|--------|
| `implicit="yes"` | Yes |
| Type B anacrusis candidate | Yes (`timelineEnd` 1/8 ≠ full 2/4 = 1/2) |
| divisions | 12 |
| key | fifths=4 → E major |
| time | 2/4 |
| clefs | staff1 G2, staff2 F4 |
| RH | B3 eighth, onset 0/1, duration 1/8, voice 1, staff 1 |
| LH | eighth rest, onset 0/1, duration 1/8, voice 5, staff 2 |
| timelineEnd | **1/8** |

Matches Phase G1. Type B **engraving** still not implemented (by design).

---

## 8. Measure 1 — complete interpreted events (**verified**)

`timelineEnd = 1/2` (two quarter notes). Four voices, MusicXML staff/voice ids preserved.

### Staff 1, voice 1

| Pitch | Onset | Duration | Notes |
|-------|-------|----------|-------|
| E4 | 0/1 | 1/8 | |
| D#4 | 1/8 | 1/16 | alter=1 from `<pitch>` |
| E4 | 3/16 | 1/16 | |
| D#4 | 1/4 | 1/4 | `tieStart` |
| F#4 | 1/4 | 1/4 | `chord` + `tieStart` |

### Staff 1, voice 2

G#3 B3 G#3 B3 A3 B3 A3 B3 — eight 16ths from onset 0 through 7/16.

### Staff 2, voice 5

| Pitch | Onset | Duration |
|-------|-------|----------|
| E2 | 0/1 | 1/16 |
| B2 | 1/16 | 1/8 |
| B2 | 3/16 | 1/16 |
| B1 | 1/4 | 1/16 |
| B2 | 5/16 | 1/8 |
| B2 | 7/16 | 1/16 |

### Staff 2, voice 6

| Pitch | Onset | Duration |
|-------|-------|----------|
| E2 | 0/1 | 1/4 |
| B1 | 1/4 | 1/4 |

All four voices end at **1/2**. Simultaneous alignment uses `<backup>` (verified). G1 report examples match; no G1 inaccuracies found for M0/M1.

---

## 9. Mathematical timing

\[
\text{length in whole notes} = \frac{\texttt{duration}}{4 \times \texttt{divisions}}
\]

Examples with `divisions=12`: duration 12→1/4, 6→1/8, 3→1/16, 2→1/24 (triplet 16th absolute time). Divisions are **not** hardcoded; synthetic tests cover `divisions` 1 and 4 across measures.

---

## 10. Automated tests

Command: `npm run verify:g2`

Coverage:

- Rational / divisions helpers  
- Chord onset, backup, forward  
- Divisions changes between measures  
- Grace (no timeline advance)  
- Tuplet absolute durations + preserved `time-modification`  
- Invalid root / malformed XML  
- MXL ZIP extract + plain MusicXML path  
- Full Étude traverse: **78** measures  
- Detailed M0 + M1 musical checks  

**Result: 75 passed, 0 failed.**

Also: `tsc --noEmit` (app) and `npm run build` passed; MusicXML modules are not wired into the UI bundle.

---

## 11. Unsupported / recorded constructs

Present in the Étude and recorded in IR / `unsupportedSummary` (not discarded silently):

| Construct | G2 handling |
|-----------|-------------|
| `print`, `direction`, `barline` | Listed; not modelled |
| Slurs, articulations, fermatas | Listed under `notations/*` |
| Ties | Flags on events (`tieStart`/`tieStop`); Song spans later |
| Tuplets | `timeModification` on events; Song `tuplets` later |
| Grace | Events with `grace=true`; absolute type duration; cursor unchanged |

Not yet in IR (future if needed): lyrics, harmony chord symbols as music-theory objects, repeats/voltas, ornaments as pitch-affecting operations.

---

## 12. Recommendations for Phase G3

1. Map IR → existing `Song` for **Measure 0 + Measure 1** only.  
2. Implement **Type B anacrusis engraving** (`music.measure0.kind === 'anacrusis'`) — schema already allows it; engraver currently throws.  
3. Map staff 1 / staff 2 → `treble` / `bass`; keep voice ids ordered within each staff.  
4. Emit EasyScore strings (or typed content) with stable note ids; record ties for later spans.  
5. Defer decorations (dynamics, slurs, pedal, fingering).  
6. Keep importer IR internal; do not promote it to a second Song format.  
7. Golden-check G3 output pitches/durations against this report’s M0/M1 tables.

---

## 13. Verified vs assumptions

| Item | Status |
|------|--------|
| MXL extract + M0/M1 IR for this file | **Verified** |
| 78 measures traversable | **Verified** |
| OSMD formula / cursor rules | **Verified** by tests against MusicXML |
| Other MusicXML versions / partwise-only | G2 supports **score-partwise** only (**limitation**) |
| Timewise MusicXML | Not supported yet |
| Browser DecompressionStream for this MXL | Expected (same API as Node 26); CLI verified in Node |

---

## 14. Stop

Phase G2 is complete.  
Awaiting approval before Song conversion or Type B engraving (Phase G3).
