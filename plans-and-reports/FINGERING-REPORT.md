# Fingering Milestone Report

**Status:** Implemented (presentation + Song model + toolbar; click-to-edit flower still pending)  
**Schema:** `SONG_SCHEMA_VERSION = 3` — optional `composition.fingerings[]`  
**Scope:** midGard Special Staff Étude + Ballade; traditional engraving unchanged

---

## 1. Song identity — noteheads, original vs user

Each pitched head is addressed by a stable **`noteId`** plus **`headIndex`**:

| Field | Meaning |
|-------|---------|
| `noteId` | Event id of the form `{r\|l}{measure}-{voice}-{event}` (e.g. `r1-0-0`, `l1-1-0`) |
| `headIndex` | Chord member index within that event (`0` for a single head) |

Sparse rows live in `music.composition.fingerings?: HeadFingering[]`. Keys are `noteId#headIndex`.

| Field | Role |
|-------|------|
| `originalFinger` | Edition / MusicXML / migrated digit `0–5`. **Omit or missing → resolve as `0`.** |
| `originalProvenance` | `musicxml` \| `legacy-seed` \| `none` — never invent MusicXML when unknown |
| `userFinger` | Player choice `0–5` when present |

**Resolver (`resolveDisplayFinger`):**

- **Original score** → `originalFinger` only (missing = `0`).
- **My choices** → `userFinger` when the property is set; otherwise fall back to `originalFinger`.

**Meaning of 0 / unset / clear:**

| Concept | Storage | Display |
|---------|---------|---------|
| **`0` (undecided)** | Explicit digit `0` (for original: omit≡0; for user: **stored** `userFinger: 0`) | White head in colored modes; no digit in Numbers |
| **Unset user choice** | `userFinger` property **absent** | Falls back to original |
| **Clear choice** | `clearUserFinger` removes `userFinger` only | Same as unset — does not write `0` |

Explicit user `0` is therefore distinct from clearing: clear restores the original edition finger; user `0` means “I marked this undecided.”

Presentation never writes Song fingering. Palette / digits are chosen at render time only.

---

## 2. Étude seed, Ballade, MusicXML limits

### Étude M0–M5 personal fingerings

On first load of `chopin-etude-op10-no3-complete`:

1. Local MXL → Song (original fingers from supported MusicXML digits, often empty for this Édition).
2. Merge with any IndexedDB Song for the same id: **refresh music/originalFinger; keep `userFinger`**.
3. If `header.extras.etudeUserFingerSeed !== 'm0-m5-v1'`, seed **`userFinger`** once from `ETUDE_OPENING_FINGERINGS` (M0–M5 transcribed playing copy). Flag then set so the seed never overwrites later edits.
4. Persist via IndexedDB (`midgard-sheet-music` / `songs`).

M6+ stay undecided until the player sets a choice. Subsequent app opens reuse saved `userFinger` values.

### Ballade

Existing Ballade Songs keep legacy `noteAttachments` kind `'fingering'`. On migrate to schema v3, **single-digit** attachments become `originalFinger` with provenance **`legacy-seed`** (not claimed as MusicXML). Multi-digit / ambiguous legacy glyphs stay on attachments for traditional engraving only. Ballade remains selectable and opens with fingering data accessible.

### MusicXML forms still unsupported

Importer accepts a **single digit 1–5** under `notations/technical/fingering`. These are **not** stored as `originalFinger`:

- Multiple fingerings on one head
- `alternate="yes"` / `substitution="yes"`
- Non-digit fingering text
- Pluck and related technical marks (recorded as unsupported constructs)

Unsupported heads resolve original `0` and emit diagnostics; they are not invented away.

---

## 3. Toolbar — two independent controls

Both controls are presentation preferences. Switching either leaves the saved Song and both fingering values intact.

### Fingering display

| Mode | Heads | Digits | Preference key |
|------|-------|--------|----------------|
| **Numbers** | Uncolored black engraving; hand-colored stems/beams/flags only | Visible | `midgard.fingeringDisplay` = `numbers` |
| **New colors** | Opaque finger fills; black rims; hand-colored stems/beams/flags; extended ledgers | Hidden | `new-colors` (**default** when unset) |
| **Classic colors** | Same colored path; old/comparison palette; same hand stem/beam/flag ink | Hidden | `classic-colors` |

Legacy `midgard.coloredNoteheads` on/off migrates to New colors / Numbers.

**Approved midGard hand colors** (stems, beams, and flags — all three display modes):

| Hand | Name | Hex | Constant |
|------|------|-----|----------|
| Left | Fresh fern | `#318348` | `MIDGARD_STEM_BEAM_INK_LEFT` |
| Right | Medium-light gray | `#858585` | `MIDGARD_STEM_BEAM_INK_RIGHT` |

Traditional score stem/beam/flag ink is unchanged. Notehead palettes (New and Classic) are independent of these hand colors.

**New colors palette** (both hands):

| Finger | Hex | Role |
|--------|-----|------|
| 0 | `#FFFFFF` | Undecided |
| 1 | `#8A2BE2` | Thumb — violet |
| 2 | `#B6DDFE` | Index — light blue |
| 3 | `#36C236` | Middle — green |
| 4 | `#FFA51F` | Ring — orange |
| 5 | `#DC143C` | Little — crimson |

**Classic colors palette** (both hands; final):

| Finger | Hex | Role |
|--------|-----|------|
| 0 | `#FFFFFF` | Undecided |
| 1 | `#757B83` | Thumb — silver gray |
| 2 | `#FFFFFF` | Index — pure white |
| 3 | `#009FE3` | Middle — bright blue |
| 4 | `#FFB800` | Ring — bright saffron |
| 5 | `#EF3B36` | Little — scarlet |

**Deliberate Classic white for 0 and 2:** comparison with the old printed score accepts that undecided and index look the same on screen. Song data keeps them distinct (`0` vs `2`).

### Fingering source

| Mode | Resolver input |
|------|----------------|
| **Original score** | `originalFinger` only |
| **My choices** | `userFinger` if set, else original |

Works with all three display modes.

---

## 4. Verification actually performed

### IndexedDB / fixture (dev harness in `main`)

- Synthetic MusicXML chord: fingers 3 and 5 on separate heads; bare head → original `0`
- Write / clear `userFinger`; clear ≠ explicit `0`
- Round-trip stamp → IndexedDB → reload preserves user digits
- Étude seed: M0 pickup `userFinger = 2` once; flag prevents re-seed
- Ballade still opens with fingering data accessible

### Browser (normal app, Étude)

- Toolbar: Numbers / New colors / Classic colors + Original score / My choices
- Classic + My choices — M1: E2 blue `#009FE3`, G#3 thumb gray (final `#757B83`), E4 scarlet `#EF3B36`; final melody chord saffron + scarlet; M0 finger-2 and M6 undecided both `#FFFFFF`
- New colors — M0 pickup returns to light blue `#B6DDFE`; undecided stays white
- Numbers — digits visible; uncolored heads
- Source switch does not wipe IDB fingerings; Original score on Étude reads white where `originalFinger` is absent
- Reload restores saved display preference (including `classic-colors`)
- Print media emulation: Classic fills and hand-colored stems still present in SVG
- Hand stem/beam/flag SVG colors verified in **Numbers**, **New colors**, and **Classic colors**: left `#318348`, right `#858585`; traditional score and notehead palettes unchanged

### Automated

- `npm run verify:g2` / `verify:g3`, `tsc`, production `build` — run at milestone close-out (see completion block)

### Still unverified / pending

- **Click-to-edit flower** UI — not implemented; writes exist in the Song API only
- Physical A4 print of Classic / New colors on paper
- General MusicXML import UI; unsupported fingering forms remain out of scope
- Comparison photo / scratch crops stay **local only** (not for commit)

---

## 5. Key files

| Area | Path |
|------|------|
| Model / resolver / writes | `src/midgard/song/fingering.ts`, `types.ts` |
| Étude seed + IDB merge | `src/midgard/dev/etudePersistence.ts`, `etudeOpeningFingerings.ts` |
| Display / source modes | `fingeringDisplayMode.ts`, `fingeringSourceMode.ts` |
| Toolbar | `fingeringDisplayControl.ts`, `fingeringSourceControl.ts` |
| Palettes + colored heads | `handColors.ts`, `notePresentation.ts` |
| MXL read limits | `musicxml/interpret.ts` (`readFingering`) |
| Fixture checks | `dev/fingeringFixture.ts` |

---

## 6. Remaining limitations

1. No on-score flower / click editor yet — player choices beyond the Étude seed require API or future UI.
2. Classic colors: finger 2 and undecided share pure white visually.
3. Étude MusicXML often has little/no `originalFinger`; Original score mode is white until edition digits exist.
4. Alternates, substitutions, multi-finger marks unsupported.
5. Cross-bar ties, general import UI, and related G4 deferred items unchanged.

## 7. Étude pages 2–10 backfill

The nine public JSON transcriptions cover M6–M77. The Étude loader matches note
rows by musical onset and pitch, checks bar-start holds against ties, and
matches grace notes separately. It seeds only unset personal fingerings on
fresh and existing IndexedDB saves. Existing choices, including explicit 0,
and score-original values are preserved. The M0–M5 seed remains separate.

Cursor's browser verification reported 1,758 colored source entries mapped
to 1,803 saved heads, including 45 same-key duplicates. A fresh save had
1,921 personal fingering records including page 1. Reload added zero records,
and both a personal override and an explicit 0 survived reseeding. The 33
null entries supply no fingering. Thirteen PDF-only heads were excluded at
transcription time.

If a transcription file fails to load, the score still opens. The completion
flag is recorded only when the matcher reports no unresolved colored entries,
so a later reopen can retry an incomplete backfill. The source PDF is a local
reference.
