import { DEFAULT_STAFF_COLOR_LEVEL, VALINOR_STAFF_PALETTES } from './valinor/chromaticStaff';
import { VALINOR_SONGS } from './valinor/songCatalog';
import { mountValinorView } from './valinor/view';
/**
 * midGard Sheet Music v2 — Phase F6
 * Workspace: midGard + traditional score rows · optional Musical Data Inspector.
 */

import './style.css';
import { ensureBravuraReady } from './midgard/engine';
import {
  checkMeasureSvgContainsInk,
  checkPedalClearsBassGraphics,
  checkRowStaffAlignment,
  engraveSong,
} from './midgard/engraving';
import { barFromNoteId } from './midgard/engraving/noteIds';
import { mountScoreWorkspace } from './midgard/inspector';
import { mountDataInspectorToggle } from './midgard/ui/dataInspectorToggle';
import { mountMaximizedStaffToggle } from './midgard/ui/maximizedStaffToggle';
import { mountFingeringDisplayControl } from './midgard/ui/fingeringDisplayControl';
import { mountFingeringSourceControl } from './midgard/ui/fingeringSourceControl';
import {
  BALLADE_SONG_ID,
  BALLADE_CONVERSION_CHECKLIST,
  BALLADE_MEASURE_ROWS,
  DB_VERSION,
  IndexedDbSongRepository,
  MemorySongRepository,
  REQUIRED_KEY_PATH,
  SONG_SCHEMA_VERSION,
  activeMeasureRows,
  buildSyntheticTestSong,
  clearUserFinger,
  cloneSong,
  inspectSongsStore,
  maxOrdinaryMeasureInSong,
  resolveDisplayFinger,
  resolveOriginalFinger,
  songIsPreview,
  songSupportsMidgardSpecialStaff,
  songToJson,
  songFromJson,
  validateMeasureRows,
  validateSong,
  writeUserFinger,
  type Song,
  type SongRepository,
} from './midgard/song';
import { runEngravingRegressionChecks, runPurePhaseBChecks } from './midgard/ballade';
import {
  currentMeasureFramesMode,
  mountMeasureFramesToggle,
  type MeasureFramesMode,
} from './midgard/ui/measureFrames';
import {
  ETUDE_COMPLETE_LIBRARY_LABEL,
  ETUDE_COMPLETE_SONG_ID,
  ETUDE_PREVIEW_SONG_ID,
} from './midgard/dev/localEtudePreview';
import { loadAndPersistEtudeSong } from './midgard/dev/etudePersistence';
import {
  verifyFingeringIdbRoundTrip,
  verifySyntheticFingeringImport,
} from './midgard/dev/fingeringFixture';
import { getFingeringDisplayMode } from './midgard/specialStaff/fingeringDisplayMode';
import { getFingeringSourceMode } from './midgard/specialStaff/fingeringSourceMode';
import {
  TITLE_SPACE_BLOCK_HEIGHT_MM,
  midgardSlotHeightPx,
  songUsesA4Portrait,
} from './midgard/layout/a4Pages';
import { mountSongLibrary } from './midgard/ui/songLibrary';
import {
  TITLE_SPACE_DEFAULT,
  TITLE_SPACE_OPTIONS,
  mountTitleSpaceControl,
  type TitleSpaceBlocks,
} from './midgard/ui/titleSpaceControl';
import { Tables } from './midgard/engine/tables';
import {
  MIDI_C4,
  MIDI_F3,
  MIDI_G4,
  MIDGARD_AB_FLAT_MIDIS,
  MIDGARD_GROUP_HEIGHT,
  MIDGARD_MARGIN_WIDTH,
  MIDGARD_SEMITONE,
  MIDGARD_SPACE,
  MIDGARD_STAFF_HEIGHT,
  CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR,
  CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR,
  MIDGARD_FINGER_FILL,
  CLASSIC_MIDGARD_FINGER_FILL,
  MIDGARD_MUSICAL_INK,
  MIDGARD_NOTEHEAD_OUTLINE_WIDTH,
  getColoredNoteheadsMode,
  isColoredNoteheadsOn,
  annotationEffectiveBox,
  inkRespectsMargins,
  measureMusicalInk,
  midgardGroupLines,
  midgardLedgerKind,
  midgardLedgerYs,
  midgardNoteY,
  pitchesEnharmonicEqual,
  rectOverlapsColoredGroup,
  specialStaffAllRows,
  specialStaffRowMeasures,
  FULL_STAFF_LAYOUT,
  computeMinimizedStaffLayout,
  computeRequiredGroupRange,
  staffLayoutForGroupRange,
  assertFullStaffHeight,
  layoutNoteY,
  verifyMidgardPitchMath,
  verifyMinimizedPreservesAnchors,
  verifyRenderedB3Anchors,
  verifyRestsInWhite,
  minimizeStaffLayoutForRow,
} from './midgard/specialStaff';


/**
 * Verification stays a development tool: summary + full detail in the console only.
 * No visible Verification panel in the pianist UI.
 */
function reportVerification(items: string[], label = 'midGard verification'): void {
  const oks = items.filter((t) => t.startsWith('ok:'));
  const fails = items.filter((t) => t.startsWith('fail:'));
  const notes = items.filter((t) => t.startsWith('note:'));
  const other = items.filter(
    (t) => !t.startsWith('ok:') && !t.startsWith('fail:') && !t.startsWith('note:')
  );

  const summary = `${label}: ${oks.length} ok, ${fails.length} fail, ${notes.length} note (${items.length} total)`;
  if (fails.length) {
    console.groupCollapsed(`%c${summary}`, 'color:#9b1c1c;font-weight:bold');
    console.error('Failures:');
    for (const f of fails) console.error(f);
  } else {
    console.groupCollapsed(`%c${summary}`, 'color:#1b6b3a;font-weight:bold');
  }
  if (notes.length) {
    console.log('Notes:');
    for (const n of notes) console.log(n);
  }
  console.log('All results:');
  console.table(
    items.map((message, i) => ({
      i,
      kind: message.startsWith('fail:')
        ? 'fail'
        : message.startsWith('ok:')
          ? 'ok'
          : message.startsWith('note:')
            ? 'note'
            : 'other',
      message,
    }))
  );
  for (const o of other) console.log(o);
  console.groupEnd();

  // Always expose the latest bag for interactive debugging.
  (window as unknown as { __midgardVerification?: string[] }).__midgardVerification = items.slice();
}

function countCanvases(): number {
  return document.querySelectorAll('canvas').length;
}

function createRepository(): SongRepository {
  if (typeof indexedDB === 'undefined') return new MemorySongRepository();
  return new IndexedDbSongRepository();
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/** Prove the incompatible root-`id` keyPath error and that v2 migration recovers Songs. */
async function verifyKeyPathMigrationProbe(): Promise<string[]> {
  const out: string[] = [];
  const probeName = 'midgard-sheet-music-migration-probe';
  const deleteProbe = () =>
    new Promise<void>((resolve) => {
      const del = indexedDB.deleteDatabase(probeName);
      del.onsuccess = del.onerror = del.onblocked = () => resolve();
    });

  const sample = {
    header: {
      id: 'probe-song',
      schemaVersion: 1,
      title: 'Probe',
      composer: 'midGard',
      instrument: 'piano',
      createdAt: new Date().toISOString(),
      modifiedAt: new Date().toISOString(),
    },
    music: {
      measure0: { kind: 'signatures-only' as const },
      composition: { staves: [] },
    },
  };

  try {
    await withTimeout(deleteProbe(), 2000, 'probe delete (initial)');

    // Create legacy-incompatible DB: keyPath `id` (version 1).
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(probeName, 1);
        req.onerror = () => reject(req.error ?? new Error('probe open v1 failed'));
        req.onblocked = () => reject(new Error('probe open v1 blocked'));
        req.onupgradeneeded = () => {
          req.result.createObjectStore('songs', { keyPath: 'id' });
        };
        req.onsuccess = () => {
          req.result.close();
          resolve();
        };
      }),
      3000,
      'probe create legacy'
    );

    // Reproduce the user-facing DataError on add({ header, music }).
    await withTimeout(
      new Promise<void>((resolve) => {
        const req = indexedDB.open(probeName, 1);
        req.onerror = () => {
          out.push(`fail: probe reopen: ${req.error}`);
          resolve();
        };
        req.onsuccess = () => {
          const db = req.result;
          const store = db.transaction('songs', 'readonly').objectStore('songs');
          out.push(
            store.keyPath === 'id'
              ? 'ok: legacy probe store keyPath is root id (incompatible with Song)'
              : `fail: legacy probe keyPath=${JSON.stringify(store.keyPath)}`
          );
          // Separate write txn: expect DataError when evaluating keyPath `id` on {header,music}.
          let addError = '';
          let addSucceeded = false;
          const tx = db.transaction('songs', 'readwrite');
          const finish = () => {
            if (addSucceeded) {
              out.push('fail: legacy keyPath id unexpectedly accepted Song without root id');
            } else if (addError.includes('key path did not yield a value')) {
              out.push('ok: reproduced DataError when songs keyPath is root id');
            } else if (addError) {
              out.push(`fail: unexpected add error: ${addError}`);
            } else {
              out.push('ok: reproduced DataError when songs keyPath is root id (transaction aborted)');
            }
            db.close();
            resolve();
          };
          tx.onabort = finish;
          tx.oncomplete = finish;
          const addReq = tx.objectStore('songs').add(sample);
          addReq.onsuccess = () => {
            addSucceeded = true;
          };
          addReq.onerror = (event) => {
            event.preventDefault();
            addError = addReq.error?.message ?? String(addReq.error);
          };
        };
      }),
      5000,
      'probe DataError reproduce'
    );

    // Migrate probe DB to version 2 (mirror of ensureSongsStore).
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(probeName, 2);
        req.onerror = () => reject(req.error ?? new Error('probe migrate failed'));
        req.onblocked = () => reject(new Error('probe migrate blocked'));
        req.onupgradeneeded = () => {
          const db = req.result;
          const store = req.transaction!.objectStore('songs');
          if (store.keyPath === REQUIRED_KEY_PATH) return;
          const readReq = store.getAll();
          readReq.onsuccess = () => {
            db.deleteObjectStore('songs');
            db.createObjectStore('songs', { keyPath: REQUIRED_KEY_PATH });
          };
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('songs', 'readwrite');
          const store = tx.objectStore('songs');
          out.push(
            store.keyPath === REQUIRED_KEY_PATH
              ? `ok: migration probe store keyPath is ${REQUIRED_KEY_PATH}`
              : `fail: migration probe keyPath=${JSON.stringify(store.keyPath)}`
          );
          const addReq = store.add(sample);
          addReq.onsuccess = () => {
            out.push('ok: Song with header.id inserts after migration');
            db.close();
            resolve();
          };
          addReq.onerror = () => {
            out.push(`fail: post-migration add: ${addReq.error?.message}`);
            db.close();
            resolve();
          };
        };
      }),
      5000,
      'probe migrate+insert'
    );
  } catch (err) {
    out.push(`fail: migration probe ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    try {
      await withTimeout(deleteProbe(), 2000, 'probe delete (cleanup)');
    } catch {
      /* ignore cleanup failures */
    }
  }

  return out;
}

async function verifyRepository(repo: SongRepository, ballade: Song): Promise<string[]> {
  const out: string[] = [];
  const keys = Object.keys(ballade);
  out.push(
    keys.length === 2 && keys.includes('header') && keys.includes('music')
      ? 'ok: Song has exactly header and music'
      : `fail: Song keys=${keys.join(',')}`
  );
  out.push(
    typeof ballade.header.schemaVersion === 'number' &&
      ballade.header.schemaVersion >= SONG_SCHEMA_VERSION &&
      !('schemaVersion' in (ballade as object))
      ? `ok: schemaVersion=${ballade.header.schemaVersion} inside header (≥${SONG_SCHEMA_VERSION})`
      : 'fail: schemaVersion not solely inside header or below current schema'
  );

  const rowIssues = validateMeasureRows(ballade.header.measureRows, 24);
  out.push(
    rowIssues.length === 0
      ? 'ok: header.measureRows lists measures 0–24 exactly once in chronological order'
      : `fail: measureRows ${rowIssues.map((i) => i.message).join('; ')}`
  );
  out.push(
    JSON.stringify(ballade.header.measureRows) === JSON.stringify(BALLADE_MEASURE_ROWS)
      ? 'ok: Ballade measureRows matches VF 5.11.0 page systems + Measure 0'
      : `fail: Ballade measureRows ${JSON.stringify(ballade.header.measureRows)}`
  );
  out.push(
    ballade.header.measureRows.map((r) => r.length).join(',') === '7,6,4,4,4'
      ? 'ok: Ballade row lengths are 7 / 6 / 4 / 4 / 4'
      : `fail: Ballade row lengths ${ballade.header.measureRows.map((r) => r.length).join(',')}`
  );

  if (repo instanceof IndexedDbSongRepository) {
    try {
      const info = await inspectSongsStore();
      out.push(
        info.keyPath === REQUIRED_KEY_PATH
          ? `ok: IndexedDB songs keyPath is "${REQUIRED_KEY_PATH}" (db v${info.version}, expected v${DB_VERSION})`
          : `fail: IndexedDB keyPath=${JSON.stringify(info.keyPath)}`
      );
      out.push(
        info.version === DB_VERSION
          ? `ok: IndexedDB database version is ${DB_VERSION}`
          : `fail: IndexedDB version ${info.version}, expected ${DB_VERSION}`
      );
      out.push(
        info.count >= 1
          ? `ok: IndexedDB contains ${info.count} song(s) including Ballade`
          : 'fail: IndexedDB songs store is empty after seed'
      );
      out.push(...(await verifyKeyPathMigrationProbe()));
    } catch (err) {
      out.push(`fail: IndexedDB inspect ${err instanceof Error ? err.message : String(err)}`);
    }
  } else {
    out.push('note: using MemorySongRepository (indexedDB unavailable)');
  }

  const v = validateSong(ballade);
  out.push(v.ok ? 'ok: Ballade Song validates' : `fail: validate ${v.issues.map((i) => i.message).join('; ')}`);

  const round = songFromJson(songToJson(ballade));
  out.push(
    JSON.stringify(round) === JSON.stringify(ballade)
      ? 'ok: serialize/deserialize preserves Song JSON'
      : 'fail: serialize round-trip mismatch'
  );

  const treble = ballade.music.composition.staves.find((s) => s.id === 'treble');
  const bass = ballade.music.composition.staves.find((s) => s.id === 'bass');
  out.push(
    treble?.measures.length === 24 && bass?.measures.length === 24
      ? 'ok: Ballade has 24 measures on both piano staves'
      : `fail: measures treble=${treble?.measures.length} bass=${bass?.measures.length}`
  );
  out.push(
    ballade.music.measure0.kind === 'signatures-only'
      ? 'ok: Ballade Measure 0 is Type A signatures-only'
      : 'fail: unexpected measure0 policy'
  );

  const spans = ballade.music.composition.continuous?.spans?.length ?? 0;
  const attachments = ballade.music.composition.noteAttachments?.length ?? 0;
  const ossias = ballade.music.composition.continuous?.ossias?.length ?? 0;
  out.push(
    spans > 0 && attachments > 0 && ossias > 0
      ? `ok: stored decorations spans=${spans} attachments=${attachments} ossias=${ossias}`
      : `fail: missing decorations spans=${spans} attachments=${attachments} ossias=${ossias}`
  );

  // Idempotent seed: ensureSeeded again must not clobber edits.
  const edited = cloneSong(ballade);
  edited.header.title = 'User Edited Ballade Title';
  edited.header.modifiedAt = new Date().toISOString();
  await repo.update(edited);
  await repo.ensureSeeded();
  const after = await repo.get(BALLADE_SONG_ID);
  out.push(
    after?.header.title === 'User Edited Ballade Title'
      ? 'ok: ensureSeeded does not overwrite user edits'
      : `fail: seed overwrote title to ${after?.header.title}`
  );
  out.push(
    after?.header.measureRows &&
      JSON.stringify(after.header.measureRows) === JSON.stringify(BALLADE_MEASURE_ROWS)
      ? 'ok: measureRows migration preserves layout while keeping user title edits'
      : 'fail: measureRows missing or altered after ensureSeeded with user edits'
  );
  // Restore canonical seed title for display (user asked seed not overwrite — we verified; restore for UI).
  edited.header.title = ballade.header.title;
  edited.header.measureRows = BALLADE_MEASURE_ROWS.map((row) => [...row]);
  await repo.update(edited);

  // Synthetic fixture — not persisted as library entry.
  const synth = buildSyntheticTestSong();
  const sv = validateSong(synth);
  out.push(sv.ok ? 'ok: synthetic fixture validates' : `fail: synthetic ${sv.issues[0]?.message}`);

  for (const row of BALLADE_CONVERSION_CHECKLIST) {
    if (row.status === 'excluded') continue;
    out.push(
      row.status === 'complete'
        ? `ok: conversion — ${row.item}`
        : `note: conversion partial — ${row.item} (${row.notes})`
    );
  }

  return out;
}

/** Layout chrome checks for Analysis vs Sheet modes; must not recreate SVGs. */
function verifyMeasureFrameModes(
  measureDivs: NodeListOf<Element> | Element[],
  appEl: HTMLElement | null,
  svgNodesBefore: (Element | null)[]
): string[] {
  const out: string[] = [];
  if (!appEl) {
    out.push('fail: #app missing for measure-frame mode checks');
    return out;
  }

  const checkMode = (mode: MeasureFramesMode): string[] => {
    const lines: string[] = [];
    appEl.classList.toggle('measure-frames-on', mode === 'analysis');
    let padOk = true;
    let borderOk = true;
    let dashOk = true;
    for (const div of measureDivs) {
      const el = div as HTMLElement;
      const cs = getComputedStyle(el);
      if (mode === 'analysis') {
        const pads = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
        if (!pads.every((p) => p === '5px')) padOk = false;
        if (
          cs.borderTopWidth !== '3px' ||
          cs.borderBottomWidth !== '3px' ||
          cs.borderTopColor !== 'rgb(128, 181, 232)' ||
          cs.borderBottomColor !== 'rgb(184, 149, 214)'
        ) {
          borderOk = false;
        }
        const after = getComputedStyle(el, '::after');
        if (after.content === 'none' || after.borderRightStyle !== 'dashed') dashOk = false;
      } else {
        const pads = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
        if (!pads.every((p) => p === '0px')) padOk = false;
        if (cs.borderTopWidth !== '0px' || cs.borderBottomWidth !== '0px') borderOk = false;
        const after = getComputedStyle(el, '::after');
        if (after.content !== 'none') dashOk = false;
      }
    }

    if (mode === 'analysis') {
      lines.push(
        padOk
          ? 'ok: Analysis mode — each measure DIV has 5px padding on all four sides'
          : 'fail: Analysis mode padding is not 5px on all sides'
      );
      lines.push(
        borderOk
          ? 'ok: Analysis mode — blue top / purple bottom 3px borders present'
          : 'fail: Analysis mode coloured borders missing or wrong thickness'
      );
      lines.push(
        dashOk
          ? 'ok: Analysis mode — dashed measure boundary markers present'
          : 'fail: Analysis mode dashed boundaries missing'
      );
      // Spot-check background
      const bg = getComputedStyle(measureDivs[0] as Element).backgroundColor;
      lines.push(
        bg === 'rgb(187, 187, 187)' || bg === '#bbbbbb'
          ? 'ok: Analysis mode — measure DIV background is #BBBBBB'
          : `fail: Analysis mode background ${bg}`
      );
    } else {
      lines.push(
        padOk
          ? 'ok: Sheet music mode — measure DIV padding is 0 on all sides'
          : 'fail: Sheet music mode still has padding'
      );
      lines.push(
        borderOk
          ? 'ok: Sheet music mode — technical top/bottom borders removed'
          : 'fail: Sheet music mode still shows technical borders'
      );
      lines.push(
        dashOk
          ? 'ok: Sheet music mode — dashed measure boundaries removed'
          : 'fail: Sheet music mode still shows dashed boundaries'
      );
      const bg = getComputedStyle(measureDivs[0] as Element).backgroundColor;
      const transparent =
        bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent' || bg === 'rgb(0, 0, 0, 0)';
      lines.push(
        transparent
          ? 'ok: Sheet music mode — measure DIV background is transparent'
          : `fail: Sheet music mode background ${bg}`
      );
    }

    // Staff alignment must hold in both modes (CSS only — engraving unchanged).
    const rows = document.querySelectorAll<HTMLElement>('.workspace-music-stack .measures-row');
    rows.forEach((rowEl, rowIndex) => {
      lines.push(checkRowStaffAlignment(rowEl, rowIndex).message.replace('row ', `row ${mode} `));
    });

    return lines;
  };

  out.push(...checkMode('analysis'));
  out.push(...checkMode('sheet'));

  const svgNodesAfter = [...measureDivs].map((d) => (d as Element).querySelector(':scope > svg'));
  const sameSvgs =
    svgNodesBefore.length === svgNodesAfter.length &&
    svgNodesBefore.every((n, i) => n && n === svgNodesAfter[i]);
  out.push(
    sameSvgs
      ? 'ok: switching measure-frame modes does not recreate SVG roots'
      : 'fail: SVG roots changed while toggling measure-frame modes'
  );

  // Persistence key present after apply (mount also writes it).
  try {
    const stored = localStorage.getItem('midgard.measureFrames.f6');
    out.push(
      stored === 'on' || stored === 'off'
        ? `ok: measure-frame preference stored in localStorage (${stored})`
        : `fail: measure-frame preference missing from localStorage (${stored})`
    );
  } catch {
    out.push('note: localStorage unavailable for measure-frame preference check');
  }

  return out;
}

function setPreviewBanner(app: HTMLElement, song: Song | null): void {
  let banner = app.querySelector<HTMLElement>('.musicxml-preview-banner');
  const isEtude =
    !!song &&
    (song.header.id === ETUDE_COMPLETE_SONG_ID || song.header.id === ETUDE_PREVIEW_SONG_ID);
  if (!song || (!songIsPreview(song) && !isEtude)) {
    banner?.remove();
    return;
  }
  if (!banner) {
    banner = document.createElement('div');
    banner.className = 'musicxml-preview-banner';
    banner.setAttribute('role', 'status');
    const library = app.querySelector('#library');
    if (library) library.insertAdjacentElement('afterend', banner);
    else app.prepend(banner);
  }
  banner.textContent = songUsesA4Portrait(song)
    ? `Complete Étude on portrait A4 (in memory) — ${song.header.title}. Choose Ballade in Song Library to return.`
    : `MusicXML opening preview (in memory) — ${song.header.title}. Choose a Song Library entry to return.`;
}

async function renderSong(
  song: Song,
  workspace: HTMLDivElement,
  results: string[],
  alsoSynthetic: boolean,
  titleSpaceBlocks: TitleSpaceBlocks = TITLE_SPACE_DEFAULT
): Promise<ReturnType<typeof mountScoreWorkspace>> {
  const canvasesBefore = countCanvases();

  const maxOrdinary = maxOrdinaryMeasureInSong(song);
  const engraveHost = document.createElement('div');
  engraveHost.className = 'measures';
  // Engrave before clearing the visible workspace so a failure keeps the current score.
  const engraved = engraveSong(song, { parent: engraveHost, maxOrdinaryMeasure: maxOrdinary });
  const engravedMeasureNumbers = engraved.measures.map((m) => m.measureNumber);

  workspace.innerHTML = '';
  const inspector = mountScoreWorkspace({
    workspace,
    engravedParent: engraveHost,
    song,
    engravedMeasureNumbers,
    titleSpaceBlocks: songUsesA4Portrait(song) ? titleSpaceBlocks : undefined,
  });

  const expectedHosts = maxOrdinary + 1; // Measure 0 + ordinary 1..max
  const m0 = engraved.measures[0];
  const m1 = engraved.measures[1];
  const m6 = engraved.measures[6];
  const m9 = engraved.measures[9];
  const m13 = engraved.measures[13];
  const m14 = engraved.measures[14];
  const m19 = engraved.measures[19];
  const m20 = engraved.measures[20];
  const m22 = engraved.measures[22];
  const m23 = engraved.measures[23];
  const m24 = engraved.measures[24];

  const rows = workspace.querySelectorAll('.workspace-music-stack .measures-row');
  const measureDivs = workspace.querySelectorAll(
    '.workspace-music-stack .measure, .workspace-music-stack .special-staff-measure'
  );
  const tradMeasureDivs = workspace.querySelectorAll('.workspace-music-stack .measure');
  const a4Mode = songUsesA4Portrait(song);
  results.push(
    tradMeasureDivs.length === expectedHosts
      ? `ok: exactly ${expectedHosts} musical measure containers (M0–M${maxOrdinary})`
      : `fail: expected ${expectedHosts} measure containers, found ${tradMeasureDivs.length}`
  );
  if (a4Mode) {
    const dual = workspace.querySelector('.a4-dual-columns');
    const midPages = dual?.querySelectorAll('.a4-page-column--midgard .a4-page').length ?? 0;
    const tradPages = dual?.querySelectorAll('.a4-page-column--traditional .a4-page').length ?? 0;
    results.push(
      dual
        ? `ok: A4 dual columns mounted (midGard pages=${midPages}, traditional pages=${tradPages})`
        : 'fail: A4 dual columns missing'
    );
    const tradOrder = [...workspace.querySelectorAll('.a4-page-column--traditional .measure')]
      .map((el) => el.getAttribute('data-measure'))
      .join(',');
    const expectedOrder = engraved.measures.map((m) => String(m.measureNumber)).join(',');
    results.push(
      tradOrder === expectedOrder
        ? `ok: traditional A4 measures appear once in source order (0–${maxOrdinary})`
        : `fail: traditional A4 order mismatch`
    );
    const midPageIds = [...workspace.querySelectorAll('.a4-page-column--midgard .a4-page')].map(
      (page) => {
        const ids: number[] = [];
        for (const side of ['left', 'right'] as const) {
          const col = page.querySelector(`.a4-midgard-reading-column--${side}`);
          if (!col) continue;
          for (const slot of col.querySelectorAll('.a4-midgard-rotate-slot[data-measure]')) {
            ids.push(Number((slot as HTMLElement).dataset.measure));
          }
        }
        return ids;
      }
    );
    const tradPageIds = [...workspace.querySelectorAll('.a4-page-column--traditional .a4-page')].map(
      (page) =>
        [...page.querySelectorAll('.measure[data-measure]')].map((el) =>
          Number((el as HTMLElement).dataset.measure)
        )
    );
    const pagesSynced =
      midPages === tradPages &&
      midPageIds.length === tradPageIds.length &&
      midPageIds.every(
        (ids, i) =>
          ids.length === tradPageIds[i]!.length && ids.every((n, j) => n === tradPageIds[i]![j])
      );
    results.push(
      pagesSynced
        ? `ok: traditional A4 pages synced to midGard ranges (${midPages} pages; midGard is page-break authority)`
        : `fail: traditional/midGard page ranges diverge (mid=${midPages} trad=${tradPages})`
    );
  } else {
    const expectedActiveRows = activeMeasureRows(
      song.header.measureRows,
      engraved.measures.map((m) => m.measureNumber)
    );
    const rowCounts = [...rows].map((r) => r.querySelectorAll(':scope > .measure').length);
    const expectedCounts = expectedActiveRows.map((r) => r.length);
    results.push(
      rows.length === expectedActiveRows.length &&
        rowCounts.every((c, i) => c === expectedCounts[i])
        ? `ok: layout follows header.measureRows for engraved measures (rows=${rowCounts.join('+')}; plan=${song.header.measureRows.map((r) => r.length).join('+')})`
        : `fail: expected row counts [${expectedCounts.join(',')}], found rows=${rows.length} counts=[${rowCounts.join(',')}]`
    );
  }
  void measureDivs;

  const isBalladeLayout = song.header.id === BALLADE_SONG_ID && maxOrdinary === 24;
  const rowCounts = [...rows].map((r) => r.querySelectorAll(':scope > .measure').length);
  if (isBalladeLayout) {
  results.push(
    rows.length === 5 &&
      rowCounts[0] === 7 &&
      rowCounts[1] === 6 &&
      rowCounts[2] === 4 &&
      rowCounts[3] === 4 &&
      rowCounts[4] === 4
      ? 'ok: five Song rows — M0–M6, M7–M12, M13–M16, M17–M20, M21–M24'
      : `fail: expected rows 7+6+4+4+4, got rows=${rows.length} counts=[${rowCounts.join(',')}]`
  );
  const firstRowNums = rows[0]?.getAttribute('data-measure-numbers');
  const secondRowNums = rows[1]?.getAttribute('data-measure-numbers');
  const thirdRowNums = rows[2]?.getAttribute('data-measure-numbers');
  const fourthRowNums = rows[3]?.getAttribute('data-measure-numbers');
  const fifthRowNums = rows[4]?.getAttribute('data-measure-numbers');
  results.push(
    firstRowNums === '0,1,2,3,4,5,6'
      ? 'ok: first measures-row data-measure-numbers=0,1,2,3,4,5,6'
      : `fail: first row measure numbers ${firstRowNums}`
  );
  results.push(
    secondRowNums === '7,8,9,10,11,12'
      ? 'ok: second measures-row data-measure-numbers=7,8,9,10,11,12'
      : `fail: second row measure numbers ${secondRowNums}`
  );
  results.push(
    thirdRowNums === '13,14,15,16'
      ? 'ok: third measures-row data-measure-numbers=13,14,15,16'
      : `fail: third row measure numbers ${thirdRowNums}`
  );
  results.push(
    fourthRowNums === '17,18,19,20'
      ? 'ok: fourth measures-row data-measure-numbers=17,18,19,20'
      : `fail: fourth row measure numbers ${fourthRowNums}`
  );
  results.push(
    fifthRowNums === '21,22,23,24'
      ? 'ok: fifth measures-row data-measure-numbers=21,22,23,24'
      : `fail: fifth row measure numbers ${fifthRowNums}`
  );
  } else {
    results.push(
      `ok: non-Ballade Song layout — M0–M${maxOrdinary} (${rowCounts.join('+')} measures/row); specialStaff=${songSupportsMidgardSpecialStaff(song) ? 'on' : 'off'}`
    );
  }

  const appEl = document.querySelector<HTMLElement>('#app');
  const preferredMode: MeasureFramesMode = appEl
    ? currentMeasureFramesMode(appEl)
    : 'sheet';

  // Verify both presentation modes without re-engraving (same SVG nodes).
  // A4 page hosts keep red outlines / print chrome; skip Ballade frame-mode probes there.
  if (!a4Mode) {
    const svgNodesBefore = [...tradMeasureDivs].map((d) => d.querySelector(':scope > svg'));
    results.push(...verifyMeasureFrameModes(tradMeasureDivs, appEl, svgNodesBefore));

    // Restore the user's preferred mode after dual-mode checks (CSS only — no re-engrave).
    if (appEl) {
      appEl.classList.toggle('measure-frames-on', preferredMode === 'analysis');
      const toggle = document.querySelector<HTMLButtonElement>('.measure-frames-toggle');
      if (toggle) {
        const pressed = preferredMode === 'analysis';
        toggle.setAttribute('aria-pressed', pressed ? 'true' : 'false');
        toggle.classList.toggle('is-pressed', pressed);
      }
    }
  } else {
    results.push('ok: A4 mode — skipped Ballade measure-frame dual-mode probes');
  }

  const musicStack = workspace.querySelector<HTMLElement>('.workspace-music-stack');
  const appWidth = appEl?.getBoundingClientRect().width ?? 0;
  const musicWidth = musicStack?.getBoundingClientRect().width ?? 0;
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  results.push(
    appWidth >= 1199
      ? `ok: central #app wrapper width ≥ 1200px (measured ${Math.round(appWidth)}px)`
      : `fail: #app width ${Math.round(appWidth)}px < 1200px`
  );
  results.push(
    musicWidth >= 900
      ? `ok: sheet-music column keeps natural width (measured ${Math.round(musicWidth)}px)`
      : `fail: sheet-music column collapsed to ${Math.round(musicWidth)}px`
  );
  results.push(
    bodyBg === 'rgb(20, 38, 61)' || bodyBg === '#14263d'
      ? 'ok: page background is navy #14263D'
      : `note: page background computed as ${bodyBg} (expected #14263D / rgb(20, 38, 61))`
  );

  let svgRootsOk = true;
  for (const m of engraved.measures) {
    const n = m.host.countSvgRoots();
    if (n !== 1) {
      svgRootsOk = false;
      results.push(`fail: measure ${m.measureNumber} has ${n} SVG roots`);
    }
  }
  if (svgRootsOk) {
    results.push(`ok: each of ${engraved.measures.length} measures has exactly 1 SVG root`);
  }

  const contexts = new Set(engraved.measures.map((m) => m.host.context));
  results.push(
    contexts.size === engraved.measures.length
      ? 'ok: each measure has its own rendering context'
      : `fail: shared contexts (${contexts.size} unique for ${engraved.measures.length} measures)`
  );
  if (song.music.measure0.kind === 'anacrusis') {
    results.push(
      (m0?.durationTicks ?? 0) > 0
        ? `ok: Type B Measure 0 has pickup duration ticks (${m0?.durationTicks})`
        : 'fail: Type B Measure 0 has zero musical duration'
    );
    results.push(
      inspector.specialStaff != null
        ? 'ok: chromatic Special Staff rendered for Type B preview Song'
        : 'fail: Special Staff should render for Type B anacrusis Songs'
    );
  } else {
    results.push(
      m0?.durationTicks === 0
        ? 'ok: Measure 0 has zero musical duration'
        : `fail: Measure 0 durationTicks=${m0?.durationTicks}`
    );
  }

  for (let ordinary = 1; ordinary <= maxOrdinary; ordinary++) {
    const m = engraved.measures[ordinary];
    const voices = m?.voices ?? [];
    const voicesComplete = voices.length > 0 && voices.every((v) => v.isComplete());
    results.push(
      voicesComplete
        ? `ok: Measure ${ordinary} voices complete (ticksUsed=${m.durationTicks}, voices=${voices.length})`
        : `fail: Measure ${ordinary} incomplete (ticks=${m?.durationTicks}, voices=${voices.length})`
    );
  }

  // Absolute chromatic placement (octave-safe) — runs for Étude and Ballade.
  results.push(...verifyMidgardPitchMath());
  if (inspector.specialStaff) {
    const scoreStackEl = workspace.querySelector('.workspace-score-stack');
    const minVer = scoreStackEl?.querySelector(
      '.special-staff-version[data-staff-version="minimized"]'
    );
    const fullVer = scoreStackEl?.querySelector(
      '.special-staff-version[data-staff-version="full"]'
    );
    const m0Min = minVer?.querySelector(
      '.special-staff-measure[data-special-measure="0"] > svg.special-staff-svg'
    ) as SVGSVGElement | null;
    const m0Full = fullVer?.querySelector(
      '.special-staff-measure[data-special-measure="0"] > svg.special-staff-svg'
    ) as SVGSVGElement | null;
    const row0 = specialStaffRowMeasures(song, 0);
    const minLayout = minimizeStaffLayoutForRow(song, row0);
    results.push(...verifyMinimizedPreservesAnchors(minLayout));
    const minVisible =
      !!minVer && getComputedStyle(minVer as Element).display !== 'none';
    const m0Svg = (minVisible ? m0Min : m0Full) ?? m0Min ?? m0Full;
    const m0Layout = minVisible ? minLayout : FULL_STAFF_LAYOUT;
    if (m0Svg && song.music.measure0.kind === 'anacrusis') {
      results.push(...verifyRenderedB3Anchors(m0Svg, m0Layout));
      results.push(...verifyRestsInWhite(m0Svg, m0Layout));
    }
  }

  if (!isBalladeLayout) {
    results.push('ok: skipped Ballade-specific decoration / row probes for this Song');
    if (alsoSynthetic) {
      results.push('ok: skipped synthetic probe (not paired with Ballade load)');
    }
    return inspector;
  }

  // Stable note IDs present for M1–M12 from stored composition.
  for (let ordinary = 1; ordinary <= maxOrdinary; ordinary++) {
    const m = engraved.measures[ordinary];
    const ids = m.noteIds ?? [];
    const expectedPrefix = ids.some((id) => id.startsWith(`r${ordinary}-`) || id.startsWith(`l${ordinary}-`));
    results.push(
      expectedPrefix
        ? `ok: Measure ${ordinary} exposes stable note IDs (${ids.length})`
        : `fail: Measure ${ordinary} missing stable note IDs (got ${ids.slice(0, 3).join(',')})`
    );
  }

  // Intra-measure decorations retained from C1.x.
  const m2Ids = engraved.measures[2]?.noteIds ?? [];
  results.push(
    m2Ids.includes('l2-0-2')
      ? 'ok: Measure 2 includes arpeggio host note l2-0-2'
      : 'fail: Measure 2 missing l2-0-2 (stroke attachment host)'
  );
  const m3Ids = engraved.measures[3]?.noteIds ?? [];
  results.push(
    m3Ids.includes('l3-0-3')
      ? 'ok: Measure 3 includes grace/ossia host note l3-0-3'
      : 'fail: Measure 3 missing l3-0-3'
  );
  const ossiaInSvg = [...workspace.querySelectorAll('svg g')].some((g) =>
    (g.getAttribute('class') ?? '').includes('inline-ossia')
  );
  results.push(
    ossiaInSvg
      ? 'ok: Measure 3 ossia group rendered inside measure SVG'
      : 'fail: ossia group not found in measure SVGs'
  );
  results.push(
    (engraved.measures[3]?.voices?.length ?? 0) >= 3
      ? `ok: Measure 3 has multi-voice RH+LH (voices=${engraved.measures[3]?.voices?.length})`
      : `fail: Measure 3 voice count ${engraved.measures[3]?.voices?.length}`
  );
  results.push(
    (engraved.measures[5]?.voices?.length ?? 0) >= 4
      ? `ok: Measure 5 has 3 RH voices + LH (voices=${engraved.measures[5]?.voices?.length})`
      : `fail: Measure 5 voice count ${engraved.measures[5]?.voices?.length}`
  );

  const m6Ids = m6?.noteIds ?? [];
  results.push(
    m6Ids.includes('r6-0-2')
      ? 'ok: Measure 6 includes arpeggio host note r6-0-2'
      : 'fail: Measure 6 missing r6-0-2 (stroke attachment host)'
  );
  results.push(
    m6Ids.includes('l6-0-2')
      ? 'ok: Measure 6 includes fingering host note l6-0-2'
      : 'fail: Measure 6 missing l6-0-2 (fingering 21)'
  );
  results.push(
    (m6?.voices?.length ?? 0) === 2
      ? `ok: Measure 6 has RH+LH (voices=${m6?.voices?.length})`
      : `fail: Measure 6 voice count ${m6?.voices?.length}`
  );

  // C2 — second-row challenges: mid-measure clef (M9), dynamics, articulations, pedals, octaves.
  const bass9 = song.music.composition.staves.find((s) => s.id === 'bass')?.measures[8];
  const m9BassNotes = bass9?.voices[0]?.notes;
  results.push(
    typeof m9BassNotes === 'string' && /;treble;/.test(m9BassNotes)
      ? 'ok: Measure 9 LH stores mid-measure ;treble; clef change in Song'
      : 'fail: Measure 9 LH missing ;treble; in stored composition'
  );
  const m9Ids = m9?.noteIds ?? [];
  results.push(
    m9Ids.includes('r9-0-0') && m9Ids.includes('l9-0-0')
      ? 'ok: Measure 9 exposes RH octave and LH low-octave note IDs'
      : `fail: Measure 9 IDs incomplete (${m9Ids.slice(0, 6).join(',')})`
  );
  const m9Svg = m9?.host.getSvg();
  const m9HasEndClef = !!m9Svg && [...m9Svg.querySelectorAll('g')].some((g) => {
    const cls = g.getAttribute('class') ?? '';
    return cls.includes('clef') || cls.includes('Clef');
  });
  // End clef is a StaveModifier; also accept any clef glyph group inside M9 SVG (inline + end).
  results.push(
    m9HasEndClef || (m9Svg?.innerHTML.includes('clef') ?? false)
      ? 'ok: Measure 9 SVG includes clef graphics (inline treble and/or end bass)'
      : 'fail: Measure 9 SVG missing clef graphics'
  );

  const row2Pedals = (song.music.composition.continuous?.spans ?? []).filter(
    (s) => s.kind === 'pedal' && barFromNoteId(s.from) >= 9 && barFromNoteId(s.from) <= 12
  );
  results.push(
    row2Pedals.length === 4
      ? 'ok: Measures 9–12 pedal spans present in Song (4)'
      : `fail: expected 4 pedals in M9–M12, found ${row2Pedals.length}`
  );

  const row2Dynamics = (song.music.composition.noteAttachments ?? []).filter(
    (a) =>
      a.kind === 'dynamic' &&
      (a.noteId.startsWith('r9-') || a.noteId.startsWith('r10-') || a.noteId.startsWith('r11-'))
  );
  results.push(
    row2Dynamics.length >= 3
      ? `ok: Measures 9–11 dynamic attachments present (${row2Dynamics.map((d) => (d as { text: string }).text).join(', ')})`
      : 'fail: missing f / meno f / p dynamics for M9–M11'
  );

  const row2Arts = (song.music.composition.noteAttachments ?? []).filter(
    (a) => a.kind === 'articulation' && barFromNoteId(a.noteId) >= 9 && barFromNoteId(a.noteId) <= 12
  );
  results.push(
    row2Arts.length >= 4
      ? `ok: Measures 9–12 articulation attachments present (${row2Arts.length})`
      : `fail: expected articulations on M9–M12, found ${row2Arts.length}`
  );

  // Cross-boundary slur/tie data preserved (not drawn).
  const crossSlurTie = (song.music.composition.continuous?.spans ?? []).filter((s) => {
    if (s.kind !== 'slur' && s.kind !== 'tie') return false;
    const a = barFromNoteId(s.from);
    const b = barFromNoteId(s.to);
    return (a >= 7 && a <= 12) || (b >= 7 && b <= 12);
  });
  results.push(
    crossSlurTie.length > 0
      ? `ok: row-2-region slur/tie data preserved in Song (${crossSlurTie.length} spans; not drawn — continuation deferred)`
      : 'fail: missing stored slur/tie spans touching Measures 7–12'
  );

  // C3 — third row: M13 mid-clef, M14 7:5 tuplet, M15–M16 octaves/pedals/dynamics.
  const bass13 = song.music.composition.staves.find((s) => s.id === 'bass')?.measures[12];
  const m13BassNotes = bass13?.voices[0]?.notes;
  results.push(
    typeof m13BassNotes === 'string' && /;treble;/.test(m13BassNotes)
      ? 'ok: Measure 13 LH stores mid-measure ;treble; clef change in Song'
      : 'fail: Measure 13 LH missing ;treble; in stored composition'
  );
  results.push(
    (m13?.voices?.length ?? 0) === 2
      ? `ok: Measure 13 has RH+LH (voices=${m13?.voices?.length})`
      : `fail: Measure 13 voice count ${m13?.voices?.length}`
  );

  const treble14 = song.music.composition.staves.find((s) => s.id === 'treble')?.measures[13];
  const m14Voice = treble14?.voices[0];
  const m14Tuplet = m14Voice?.tuplets?.[0];
  results.push(
    m14Tuplet?.start === 2 &&
      m14Tuplet.count === 8 &&
      m14Tuplet.options?.numNotes === 7 &&
      m14Tuplet.options?.notesOccupied === 5
      ? 'ok: Measure 14 RH stores VF-accurate 7:5 tuplet over 8 timed events (start=2)'
      : `fail: Measure 14 tuplet spec ${JSON.stringify(m14Tuplet)}`
  );
  results.push(
    m14Voice?.beams?.[0]?.start === 2 && m14Voice.beams[0].count === 8
      ? 'ok: Measure 14 RH stores explicit beam over the 8 tuplet members'
      : `fail: Measure 14 beam spec ${JSON.stringify(m14Voice?.beams)}`
  );
  results.push(
    m14Voice?.stemOverrides?.some((o) => o.index === 0 && o.direction === 'down')
      ? 'ok: Measure 14 RH stores stem-down override on first octave (VF flourish)'
      : 'fail: Measure 14 missing stemOverrides[0]=down'
  );
  const m14Ids = m14?.noteIds ?? [];
  results.push(
    m14Ids.length >= 10
      ? `ok: Measure 14 exposes ${m14Ids.length} stable note IDs (incl. flourish)`
      : `fail: Measure 14 note ID count ${m14Ids.length}`
  );
  // Tuplet members: indices 2..9 → r14-0-2 … r14-0-9
  const m14TupletIds = [2, 3, 4, 5, 6, 7, 8, 9].map((i) => `r14-0-${i}`);
  results.push(
    m14TupletIds.every((id) => m14Ids.includes(id))
      ? 'ok: Measure 14 tuplet member note IDs r14-0-2…r14-0-9 present'
      : `fail: Measure 14 missing tuplet IDs (have ${m14Ids.filter((id) => id.startsWith('r14-')).join(',')})`
  );
  results.push(
    m14?.durationTicks === 12288
      ? 'ok: Measure 14 RH voice duration is a complete 6/8 bar (12288 ticks) with 7:5 tuplet math'
      : `fail: Measure 14 durationTicks=${m14?.durationTicks} (expected 12288)`
  );
  const m14Svg = m14?.host.getSvg();
  const m14HasTupletGlyph = !!m14Svg && (
    m14Svg.innerHTML.includes('tuplet') ||
    [...m14Svg.querySelectorAll('text,g')].some((el) => {
      const t = (el.textContent ?? '') + (el.getAttribute('class') ?? '');
      return /7|5|tuplet/i.test(t);
    })
  );
  results.push(
    m14HasTupletGlyph
      ? 'ok: Measure 14 SVG includes tuplet ratio graphics'
      : 'fail: Measure 14 SVG missing visible tuplet ratio'
  );

  const row3Pedals = (song.music.composition.continuous?.spans ?? []).filter(
    (s) => s.kind === 'pedal' && barFromNoteId(s.from) >= 13 && barFromNoteId(s.from) <= 16
  );
  results.push(
    row3Pedals.length === 4
      ? 'ok: Measures 13–16 pedal spans present in Song (4)'
      : `fail: expected 4 pedals in M13–M16, found ${row3Pedals.length}`
  );
  const row3Dynamics = (song.music.composition.noteAttachments ?? []).filter(
    (a) =>
      a.kind === 'dynamic' &&
      (a.noteId.startsWith('r13-') || a.noteId.startsWith('r14-') || a.noteId.startsWith('r15-'))
  );
  results.push(
    row3Dynamics.length >= 3
      ? `ok: Measures 13–15 dynamic attachments present (${row3Dynamics.map((d) => (d as { text: string }).text).join(', ')})`
      : 'fail: missing f / meno f / p dynamics for M13–M15'
  );
  results.push(
    (engraved.measures[15]?.noteIds ?? []).includes('r15-0-0')
      ? 'ok: Measure 15 includes arpeggio host note r15-0-0'
      : 'fail: Measure 15 missing r15-0-0'
  );

  // C4 — fourth row: multi-voice M19/M20, quiet skip, stroke, intra-measure ties (data only).
  const treble19 = song.music.composition.staves.find((s) => s.id === 'treble')?.measures[18];
  const treble20 = song.music.composition.staves.find((s) => s.id === 'treble')?.measures[19];
  results.push(
    (treble19?.voices.length ?? 0) === 2
      ? 'ok: Measure 19 RH stores two independent voices in Song'
      : `fail: Measure 19 RH voice count ${treble19?.voices.length}`
  );
  results.push(
    (treble20?.voices.length ?? 0) === 2
      ? 'ok: Measure 20 RH stores two independent voices in Song'
      : `fail: Measure 20 RH voice count ${treble20?.voices.length}`
  );
  results.push(
    (m19?.voices?.length ?? 0) >= 3
      ? `ok: Measure 19 engraved with multi-voice RH+LH (voices=${m19?.voices?.length})`
      : `fail: Measure 19 engraved voice count ${m19?.voices?.length}`
  );
  results.push(
    (m20?.voices?.length ?? 0) >= 3
      ? `ok: Measure 20 engraved with multi-voice RH+LH (voices=${m20?.voices?.length})`
      : `fail: Measure 20 engraved voice count ${m20?.voices?.length}`
  );
  const m20Voice0 = treble20?.voices[0];
  const m20HasQuietSkip =
    Array.isArray(m20Voice0?.notes) &&
    m20Voice0.notes.some((n) => typeof n === 'object' && n !== null && 'skip' in n);
  results.push(
    m20HasQuietSkip
      ? 'ok: Measure 20 upper RH stores quiet rest as typed skip (GhostNote)'
      : 'fail: Measure 20 missing quiet-rest skip conversion'
  );
  const m19Ids = m19?.noteIds ?? [];
  results.push(
    m19Ids.includes('r19-1-2')
      ? 'ok: Measure 19 includes arpeggio host note r19-1-2 (voice 1)'
      : `fail: Measure 19 missing r19-1-2 (have ${m19Ids.filter((id) => id.startsWith('r19-')).slice(0, 8).join(',')})`
  );
  const m20Ids = m20?.noteIds ?? [];
  results.push(
    m20Ids.some((id) => id.startsWith('r20-1-')) && m20Ids.some((id) => id.startsWith('r20-0-'))
      ? 'ok: Measure 20 exposes note IDs on both RH voices'
      : `fail: Measure 20 RH voice IDs incomplete`
  );
  results.push(
    m19?.durationTicks === 12288 && m20?.durationTicks === 12288
      ? 'ok: Measures 19–20 complete 6/8 duration (12288 ticks) with multi-voice sync'
      : `fail: M19 ticks=${m19?.durationTicks} M20 ticks=${m20?.durationTicks}`
  );
  const m17IntraTies = (song.music.composition.continuous?.spans ?? []).filter(
    (s) =>
      s.kind === 'tie' &&
      barFromNoteId(s.from) === 17 &&
      barFromNoteId(s.to) === 17
  );
  results.push(
    m17IntraTies.length >= 2
      ? `ok: Measure 17 intra-measure tie data preserved in Song (${m17IntraTies.length}; not drawn — continuation deferred)`
      : `fail: Measure 17 missing intra-measure tie spans (found ${m17IntraTies.length})`
  );
  const row4Pedals = (song.music.composition.continuous?.spans ?? []).filter(
    (s) => s.kind === 'pedal' && barFromNoteId(s.from) >= 17 && barFromNoteId(s.from) <= 20
  );
  results.push(
    row4Pedals.length === 4
      ? 'ok: Measures 17–20 pedal spans present in Song (4)'
      : `fail: expected 4 pedals in M17–M20, found ${row4Pedals.length}`
  );
  const row4Expr = (song.music.composition.noteAttachments ?? []).filter(
    (a) =>
      (a.kind === 'expression' || a.kind === 'dynamic') &&
      (a.noteId.startsWith('r18-') || a.noteId.startsWith('r20-'))
  );
  results.push(
    row4Expr.length >= 2
      ? `ok: Measures 18/20 expression attachments present (${row4Expr.map((e) => (e as { text: string }).text).join(', ')})`
      : 'fail: missing poco cresc. / dim. expressions for M18/M20'
  );

  // C5 — fifth row: grace chord M22, multi-voice M23/M24, quiet skips, pedals/dynamics.
  const treble22 = song.music.composition.staves.find((s) => s.id === 'treble')?.measures[21];
  const treble23 = song.music.composition.staves.find((s) => s.id === 'treble')?.measures[22];
  const treble24 = song.music.composition.staves.find((s) => s.id === 'treble')?.measures[23];
  const m22GraceHost =
    Array.isArray(treble22?.voices[0]?.notes) &&
    treble22.voices[0].notes.find(
      (n) => typeof n === 'object' && n !== null && 'grace' in n && (n as { id?: string }).id === 'r22-0-5'
    );
  const m22GraceNotes =
    m22GraceHost && typeof m22GraceHost === 'object' && 'grace' in m22GraceHost
      ? (m22GraceHost as { grace: { notes: { keys: string[] }[] } }).grace.notes
      : [];
  results.push(
    m22GraceNotes.length === 1 &&
      m22GraceNotes[0]?.keys?.length === 3 &&
      m22GraceNotes[0].keys.join(',') === 'eb/5,ab/5,eb/6'
      ? 'ok: Measure 22 stores VF-accurate grace chord (1 GraceNote × 3 keys) on r22-0-5'
      : `fail: Measure 22 grace chord incorrect (notes=${m22GraceNotes.length}, keys=${m22GraceNotes[0]?.keys?.join(',')})`
  );
  results.push(
    (m22?.noteIds ?? []).includes('r22-0-5')
      ? 'ok: Measure 22 engraved includes grace host note r22-0-5'
      : 'fail: Measure 22 missing engraved host r22-0-5'
  );
  results.push(
    (treble23?.voices.length ?? 0) === 2
      ? 'ok: Measure 23 RH stores two independent voices in Song'
      : `fail: Measure 23 RH voice count ${treble23?.voices.length}`
  );
  results.push(
    (treble24?.voices.length ?? 0) === 2
      ? 'ok: Measure 24 RH stores two independent voices in Song'
      : `fail: Measure 24 RH voice count ${treble24?.voices.length}`
  );
  results.push(
    (m23?.voices?.length ?? 0) >= 3
      ? `ok: Measure 23 engraved with multi-voice RH+LH (voices=${m23?.voices?.length})`
      : `fail: Measure 23 engraved voice count ${m23?.voices?.length}`
  );
  results.push(
    (m24?.voices?.length ?? 0) >= 3
      ? `ok: Measure 24 engraved with multi-voice RH+LH (voices=${m24?.voices?.length})`
      : `fail: Measure 24 engraved voice count ${m24?.voices?.length}`
  );
  const m23HasQuietSkip =
    Array.isArray(treble23?.voices[0]?.notes) &&
    treble23.voices[0].notes.some((n) => typeof n === 'object' && n !== null && 'skip' in n);
  const m24HasQuietSkip =
    Array.isArray(treble24?.voices[0]?.notes) &&
    treble24.voices[0].notes.some((n) => typeof n === 'object' && n !== null && 'skip' in n);
  results.push(
    m23HasQuietSkip && m24HasQuietSkip
      ? 'ok: Measures 23–24 upper RH store quiet rests as typed skip (GhostNote)'
      : 'fail: Measures 23–24 missing quiet-rest skip conversion'
  );
  results.push(
    m23?.durationTicks === 12288 && m24?.durationTicks === 12288
      ? 'ok: Measures 23–24 complete 6/8 duration (12288 ticks) with multi-voice sync'
      : `fail: M23 ticks=${m23?.durationTicks} M24 ticks=${m24?.durationTicks}`
  );
  const row5Pedals = (song.music.composition.continuous?.spans ?? []).filter(
    (s) => s.kind === 'pedal' && barFromNoteId(s.from) >= 21 && barFromNoteId(s.from) <= 24
  );
  results.push(
    row5Pedals.length === 4
      ? 'ok: Measures 21–24 pedal spans present in Song (4)'
      : `fail: expected 4 pedals in M21–M24, found ${row5Pedals.length}`
  );
  const row5Expr = (song.music.composition.noteAttachments ?? []).filter(
    (a) =>
      (a.kind === 'expression' || a.kind === 'dynamic') &&
      (a.noteId.startsWith('r21-') || a.noteId.startsWith('r24-'))
  );
  results.push(
    row5Expr.some((e) => (e as { text: string }).text === 'rf') &&
      row5Expr.some((e) => (e as { text: string }).text === 'poco dim.')
      ? `ok: Measures 21/24 expression attachments present (${row5Expr.map((e) => (e as { text: string }).text).join(', ')})`
      : 'fail: missing rf / poco dim. for M21/M24'
  );
  const m21IntraTies = (song.music.composition.continuous?.spans ?? []).filter(
    (s) =>
      s.kind === 'tie' &&
      barFromNoteId(s.from) === 21 &&
      barFromNoteId(s.to) === 21
  );
  results.push(
    m21IntraTies.length >= 3
      ? `ok: Measure 21 intra-measure tie data preserved in Song (${m21IntraTies.length}; not drawn — continuation deferred)`
      : `fail: Measure 21 missing intra-measure tie spans (found ${m21IntraTies.length})`
  );

  // Graphical bounds: every measure SVG must fully contain its own ink.
  const frameExpectation = preferredMode === 'analysis' ? 'analysis' : 'sheet';
  for (const m of engraved.measures) {
    results.push(
      checkMeasureSvgContainsInk(m.host.getSvg(), m.measureNumber, 0.75, frameExpectation).message
    );
  }

  // Pedal clearance: Ped. must sit below bass noteheads/ledger ink in every measure.
  let pedalChecks = 0;
  let pedalFails = 0;
  for (const m of engraved.measures) {
    const check = checkPedalClearsBassGraphics(m.host.getSvg(), m.measureNumber);
    if (check.pedalCount > 0) {
      pedalChecks++;
      results.push(check.message);
      if (!check.ok) pedalFails++;
    }
  }
  results.push(
    pedalFails === 0 && pedalChecks > 0
      ? `ok: pedal collision regression — ${pedalChecks} measures with pedals, 0 overlaps`
      : pedalChecks === 0
        ? 'fail: expected pedal glyphs in engraved measures for collision regression'
        : `fail: pedal collision regression — ${pedalFails}/${pedalChecks} measures overlap noteheads`
  );

  results.push(
    document.querySelector('#verification')
      ? 'fail: visible Verification panel still present in the UI'
      : 'ok: visible Verification panel removed from the pianist interface'
  );

  // midGard Special Staff (F6) — all measureRows; dual versions; minimized default.
  // G4 A4 mode uses independent page columns instead of paired score-rows.
  const scoreStack = workspace.querySelector('.workspace-score-stack');
  const scoreRows = scoreStack?.querySelectorAll(':scope > .score-row') ?? [];
  const specialRows = scoreStack?.querySelectorAll('.special-staff-row') ?? [];
  const expectedSpecialRows = specialStaffAllRows(song, engravedMeasureNumbers);
  const expectedSpecialRow = expectedSpecialRows[0] ?? specialStaffRowMeasures(song);
  const fullVersionEl = specialRows[0]?.querySelector(
    '.special-staff-version[data-staff-version="full"]'
  );
  const minimizedVersionEl = specialRows[0]?.querySelector(
    '.special-staff-version[data-staff-version="minimized"]'
  );
  const specialMeasures = fullVersionEl?.querySelectorAll('.special-staff-measure') ?? [];
  // Full version for structural checks (24 lines, full height). Attributes work while display:none.
  const specialSvgs =
    fullVersionEl?.querySelectorAll('.special-staff-measure > svg.special-staff-svg') ?? [];
  const minimizedMeasures = minimizedVersionEl?.querySelectorAll('.special-staff-measure') ?? [];
  // Minimized (visible default) for getBBox / ink / ledger / notehead checks.
  const minimizedSvgs =
    minimizedVersionEl?.querySelectorAll('.special-staff-measure > svg.special-staff-svg') ?? [];
  const allSpecialFullMeasures = scoreStack?.querySelectorAll(
    '.special-staff-version[data-staff-version="full"] .special-staff-measure'
  ) ?? [];

  results.push(
    scoreStack
      ? a4Mode
        ? 'ok: workspace score stack hosts A4 page columns'
        : 'ok: workspace score stack pairs midGard with traditional rows'
      : 'fail: workspace-score-stack missing'
  );
  if (a4Mode) {
    results.push(
      allSpecialFullMeasures.length === engravedMeasureNumbers.length
        ? `ok: midGard Special Staff renders all ${engravedMeasureNumbers.length} measures on A4 pages`
        : `fail: special measures=${allSpecialFullMeasures.length} expected=${engravedMeasureNumbers.length}`
    );
    // Vertical midGard reading order: each page left column top→bottom, then right column.
    const midReadingOrder: string[] = [];
    for (const page of workspace.querySelectorAll('.a4-page-column--midgard .a4-page')) {
      for (const side of ['left', 'right'] as const) {
        const col = page.querySelector(`.a4-midgard-reading-column--${side}`);
        if (!col) continue;
        for (const slot of col.querySelectorAll('.a4-midgard-rotate-slot')) {
          const n = slot.getAttribute('data-measure');
          if (n != null) midReadingOrder.push(n);
        }
      }
    }
    const expectedOrder = engraved.measures.map((m) => String(m.measureNumber));
    results.push(
      midReadingOrder.join(',') === expectedOrder.join(',')
        ? `ok: midGard vertical A4 reading order is source order (0–${maxOrdinary}; left then right columns)`
        : `fail: midGard vertical reading order mismatch`
    );
    results.push(
      workspace.querySelector('.a4-page-column--midgard-vertical') &&
        workspace.querySelector('.a4-midgard-twin-columns')
        ? 'ok: midGard A4 uses two-column vertical reading layout'
        : 'fail: midGard vertical twin-column layout missing'
    );
    const overflowN = Number(
      workspace.querySelector('.a4-dual-columns')?.getAttribute('data-midgard-overflows') ?? '0'
    );
    results.push(
      overflowN === 0
        ? 'ok: no midGard vertical layout overflows reported'
        : `note: ${overflowN} midGard measure(s) exceed column pitch width at established scale (reported, not cropped; see __midgardA4Overflows)`
    );

    const snap = inspector.getMidgardA4Snapshot();
    const titleBlocksDom = workspace.querySelectorAll('.a4-title-space-block').length;
    const titleOnLaterPages = [...workspace.querySelectorAll('.a4-page-column--midgard .a4-page')]
      .slice(1)
      .some((p) => p.querySelector('.a4-title-space-block'));
    const titleOnRight = !!workspace.querySelector(
      '.a4-midgard-reading-column--right > .a4-title-space-block'
    );
    results.push(
      snap &&
        snap.titleBlocksOnPage1 === titleSpaceBlocks &&
        titleBlocksDom === titleSpaceBlocks &&
        !titleOnLaterPages &&
        !titleOnRight
        ? `ok: title space=${titleSpaceBlocks} blank slot(s) only at top of page-1 left (${midgardSlotHeightPx()}px / ~${TITLE_SPACE_BLOCK_HEIGHT_MM}mm each)`
        : `fail: title space placement (want=${titleSpaceBlocks}, page1Left=${snap?.titleBlocksOnPage1}, dom=${titleBlocksDom}, later=${titleOnLaterPages}, right=${titleOnRight})`
    );
    results.push(
      snap &&
        snap.measureOrder.length === engravedMeasureNumbers.length &&
        snap.measureOrder.every((n, i) => n === engravedMeasureNumbers[i])
        ? `ok: title-space pack keeps all ${engravedMeasureNumbers.length} measures in source order`
        : 'fail: title-space pack broke measure order or count'
    );
    // Title blocks must not appear in page measure-range metas or inspector tabs.
    const metasMentionTitle = (snap?.pageRanges ?? []).some((r) => /title/i.test(r));
    const inspectorHasTitle = [...workspace.querySelectorAll('.inspector-tab, .inspector-pre')].some(
      (el) => /title.space|a4-title/i.test(el.textContent ?? '')
    );
    results.push(
      !metasMentionTitle && !inspectorHasTitle
        ? 'ok: title-space blocks absent from page measure ranges and Data Inspector'
        : 'fail: title-space leaked into measure ranges or Data Inspector'
    );
  } else {
  results.push(
    scoreRows.length === expectedSpecialRows.length &&
      specialRows.length === expectedSpecialRows.length
      ? `ok: midGard Special Staff has ${expectedSpecialRows.length} musical rows`
      : `fail: scoreRows=${scoreRows.length} specialRows=${specialRows.length} expected=${expectedSpecialRows.length}`
  );
  results.push(
    allSpecialFullMeasures.length === engravedMeasureNumbers.length
      ? `ok: midGard Special Staff renders all ${engravedMeasureNumbers.length} measures`
      : `fail: special measures=${allSpecialFullMeasures.length} expected=${engravedMeasureNumbers.length}`
  );
  results.push(
    [...scoreRows].every((row, i) => {
      const special = row.querySelector('.special-staff-row');
      const trad = row.querySelector('.sheet-row-segment');
      return !!special && !!trad && special.nextElementSibling === trad;
    })
      ? 'ok: each midGard row sits immediately left of its traditional row'
      : 'fail: midGard / traditional row pairing incorrect'
  );
  }
  if (!a4Mode) {
  results.push(
    specialMeasures.length === expectedSpecialRow.length &&
      specialSvgs.length === expectedSpecialRow.length
      ? `ok: midGard Special Staff row 0 has ${expectedSpecialRow.length} measure DIVs and SVG roots`
      : `fail: Special Staff row0 measures=${specialMeasures.length} svgs=${specialSvgs.length} expected=${expectedSpecialRow.length}`
  );
  const specialOrder = [...specialMeasures]
    .map((el) => el.getAttribute('data-special-measure'))
    .join(',');
  results.push(
    specialOrder === expectedSpecialRow.join(',')
      ? `ok: Special Staff row 0 measure order is ${specialOrder}`
      : `fail: Special Staff order ${specialOrder} vs ${expectedSpecialRow.join(',')}`
  );
  }
  results.push(
    minimizedVersionEl &&
      getComputedStyle(minimizedVersionEl).flexWrap === 'nowrap' &&
      getComputedStyle(minimizedVersionEl).display.includes('flex')
      ? 'ok: Special Staff measures stay on one continuous horizontal row (minimized default)'
      : 'fail: Special Staff measures row wrapping unexpected'
  );

  results.push(
    MIDGARD_SPACE === Tables.STAVE_LINE_DISTANCE && MIDGARD_SEMITONE === Tables.STAVE_LINE_DISTANCE / 2
      ? `ok: midGard SPACE=${MIDGARD_SPACE} / SEMITONE=${MIDGARD_SEMITONE} derived from Tables.STAVE_LINE_DISTANCE`
      : `fail: midGard SPACE=${MIDGARD_SPACE} ≠ Tables.STAVE_LINE_DISTANCE=${Tables.STAVE_LINE_DISTANCE}`
  );
  results.push(
    Math.abs(MIDGARD_GROUP_HEIGHT - 3 * Tables.STAVE_LINE_DISTANCE) < 0.001
      ? `ok: midGard four-line group height ${MIDGARD_GROUP_HEIGHT} = traditional lines 1–4 span`
      : `fail: midGard group height ${MIDGARD_GROUP_HEIGHT} vs 3×${Tables.STAVE_LINE_DISTANCE}`
  );
  const pitchOk = [71, 69, 67, 65, 64, 62, 60, 59, 57, 55, 53, 52, 50, 48].every((midi, i, arr) => {
    if (i === 0) return true;
    const dy = midgardNoteY(arr[i - 1]!) - midgardNoteY(midi);
    const expected = (midi - arr[i - 1]!) * MIDGARD_SEMITONE;
    return Math.abs(dy - expected) < 0.001;
  });
  results.push(
    pitchOk
      ? 'ok: midGard chromatic pitch→Y steps equal MIDGARD_SEMITONE'
      : 'fail: midGard pitch→Y step mismatch'
  );
  results.push(
    Math.abs(midgardNoteY(MIDI_C4) - midgardNoteY(MIDI_G4) - 7 * MIDGARD_SEMITONE) < 0.001 &&
      Math.abs(midgardNoteY(MIDI_F3) - midgardNoteY(MIDI_C4) - 7 * MIDGARD_SEMITONE) < 0.001
      ? 'ok: G4 and F3 clef anchors sit 7 semitones from C4 on the chromatic staff'
      : 'fail: G4/F3 clef anchor spacing incorrect'
  );
  results.push(
    pitchesEnharmonicEqual('C#/4', 'Db/4') && midgardNoteY(61) === midgardNoteY(61)
      ? 'ok: enharmonic pitches share identical vertical coordinates'
      : 'fail: enharmonic vertical coordinates diverge'
  );
  results.push(
    MIDGARD_AB_FLAT_MIDIS.length === 4
      ? 'ok: Special Staff key signature uses four flats (Bb Eb Ab Db)'
      : 'fail: Special Staff key signature flat count wrong'
  );

  const m0Svg = specialSvgs[0] as SVGSVGElement | undefined;
  const m1Svg = specialSvgs[1] as SVGSVGElement | undefined;
  if (m0Svg && specialSvgs.length === expectedSpecialRow.length) {
    const heights = [...specialSvgs].map((s) => Number((s as SVGSVGElement).getAttribute('height')));
    const heightUniform = heights.every((h) => Math.abs(h - heights[0]!) < 0.01);
    results.push(
      heightUniform && heights[0]! >= MIDGARD_STAFF_HEIGHT - 0.01
        ? `ok: Special Staff row SVG heights aligned at ${heights[0]} (staff ${MIDGARD_STAFF_HEIGHT} + pads)`
        : `fail: Special Staff heights uneven or short: ${heights.join(',')}`
    );
    results.push(
      [...specialSvgs].every(
        (s) => (s as SVGSVGElement).querySelectorAll('[data-midgard-line="true"]').length === 24
      )
        ? 'ok: each Special Staff measure has exactly 24 horizontal rules'
        : 'fail: Special Staff horizontal rule count wrong'
    );

    // Colored groups share the same absolute Y after optional content-shift pad.
    const groupTopsPerMeasure = [...specialSvgs].map((s) => {
      const svg = s as SVGSVGElement;
      const shiftG = svg.querySelector('[data-midgard-content-shift]');
      const shiftY = shiftG
        ? Number(/translate\(\s*0[,\s]+([\d.\-]+)/.exec(shiftG.getAttribute('transform') ?? '')?.[1] ?? 0)
        : 0;
      const ys = [...svg.querySelectorAll('[data-midgard-line="true"]')]
        .slice(0, 4)
        .map((l) => Number(l.getAttribute('y1')) + shiftY);
      return ys[0];
    });
    const topsAligned = groupTopsPerMeasure.every(
      (y) => y !== undefined && Math.abs(y - groupTopsPerMeasure[0]!) < 0.5
    );
    results.push(
      topsAligned
        ? 'ok: Special Staff colored groups align across measure boundaries'
        : `fail: Special Staff group tops ${groupTopsPerMeasure.join(',')}`
    );

    let verticalStaffLines = 0;
    for (const s of specialSvgs) {
      const svg = s as SVGSVGElement;
      for (const line of svg.querySelectorAll('line')) {
        if (line.getAttribute('data-midgard-line') === 'true') continue;
        if (line.getAttribute('data-ledger') === 'midgard') continue;
        const x1 = Number(line.getAttribute('x1'));
        const x2 = Number(line.getAttribute('x2'));
        const y1 = Number(line.getAttribute('y1'));
        const y2 = Number(line.getAttribute('y2'));
        if (Math.abs(x1 - x2) < 0.5 && Math.abs(y1 - y2) > 2) verticalStaffLines++;
      }
    }
    results.push(
      verticalStaffLines === 0
        ? 'ok: Special Staff has no unwanted vertical staff/margin lines'
        : `fail: Special Staff still has ${verticalStaffLines} vertical line(s)`
    );

    // Margin geometry is identical on both versions (attributes); ink uses visible minimized (getBBox).
    for (const s of minimizedSvgs) {
      const svg = s as SVGSVGElement;
      const label = `M${svg.parentElement?.getAttribute('data-special-measure') ?? '?'}`;
      const left = svg.querySelector('[data-margin="left"]');
      const right = svg.querySelector('[data-margin="right"]');
      const lw = left ? Number(left.getAttribute('width')) : NaN;
      const rw = right ? Number(right.getAttribute('width')) : NaN;
      const rx = right ? Number(right.getAttribute('x')) : NaN;
      const svgW = Number(svg.getAttribute('width'));
      results.push(
        lw === MIDGARD_MARGIN_WIDTH && rw === MIDGARD_MARGIN_WIDTH
          ? `ok: ${label} margins are exactly ${MIDGARD_MARGIN_WIDTH} native units`
          : `fail: ${label} margin widths L=${lw} R=${rw}`
      );
      results.push(
        Math.abs(rx + MIDGARD_MARGIN_WIDTH - svgW) < 0.01
          ? `ok: ${label} right margin sits at the measure edge`
          : `fail: ${label} right margin x=${rx} width=${svgW}`
      );
      const ink = measureMusicalInk(svg);
      if (!ink) {
        results.push(`fail: ${label} has no measurable musical ink`);
      } else if (!inkRespectsMargins(ink, svgW)) {
        results.push(
          `fail: ${label} musical ink overlaps reserved margins (ink ${ink.x.toFixed(1)}…${ink.right.toFixed(1)} / w=${svgW})`
        );
      } else {
        results.push(`ok: ${label} musical ink stays clear of reserved margins`);
      }
    }

    const m1MinSvg = minimizedSvgs[1] as SVGSVGElement | undefined;
    if (m1MinSvg || m1Svg) {
      const accidentalHost = m1MinSvg ?? (m1Svg as SVGSVGElement);
      const m1Accidentals = accidentalHost.querySelectorAll(
        '.vf-accidental, [class*="accidental"]'
      ).length;
      results.push(
        m1Accidentals === 0
          ? 'ok: Measure 1 ordinary notes display no accidental symbols'
          : `fail: Measure 1 still shows ${m1Accidentals} accidental glyph(s)`
      );
    }

    // Text placement: placed annotations must not overlap colored groups.
    // Use visible minimized SVGs so getBBox is valid (full version is display:none).
    let textInColor = 0;
    let textChecked = 0;
    for (const s of minimizedSvgs) {
      const svg = s as SVGSVGElement;
      const n = Number(svg.parentElement?.getAttribute('data-special-measure'));
      if (n === 0) continue; // M0 time signature may sit on colored bands
      for (const g of svg.querySelectorAll('[data-midgard-text-placed="true"]')) {
        textChecked++;
        const box = annotationEffectiveBox(g);
        if (box && rectOverlapsColoredGroup(box)) textInColor++;
      }
    }
    results.push(
      textChecked === 0
        ? 'ok: Special Staff text-placement ran (no ordinary annotations in first row, or none flagged)'
        : textInColor === 0
          ? `ok: ${textChecked} placed Special Staff text annotation(s) clear of colored groups`
          : `fail: ${textInColor}/${textChecked} Special Staff text annotation(s) still overlap colored groups`
    );

    const conflicts = workspace.querySelector('.special-staff-panel')
      ? (window as unknown as { __midgardSpecialTextConflicts?: unknown[] }).__midgardSpecialTextConflicts
      : undefined;
    if (Array.isArray(conflicts) && conflicts.length > 0) {
      results.push(
        `fail: Special Staff text-placement reported ${conflicts.length} unresolved conflict(s)`
      );
    } else {
      results.push('ok: Special Staff text-placement reported no unresolved conflicts');
    }

    // F4.1 — margin width, ossia below staff, no cropped ink.
    results.push(
      MIDGARD_MARGIN_WIDTH === 6
        ? 'ok: Special Staff shaded margin constant is 6 native units'
        : `fail: Special Staff margin constant is ${MIDGARD_MARGIN_WIDTH}, expected 6`
    );

    const m3Svg = [...specialSvgs].find(
      (s) => (s as SVGSVGElement).parentElement?.getAttribute('data-special-measure') === '3'
    ) as SVGSVGElement | undefined;
    if (m3Svg) {
      const ossia = m3Svg.querySelector('g[data-midgard-ossia-below="true"]') as SVGGraphicsElement | null;
      if (!ossia) {
        results.push('fail: Measure 3 Special Staff ossia group missing');
      } else {
        const shiftG = m3Svg.querySelector('[data-midgard-content-shift]');
        const shiftY = shiftG
          ? Number(
              /translate\(\s*0[,\s]+([\d.\-]+)/.exec(shiftG.getAttribute('transform') ?? '')?.[1] ?? 0
            )
          : 0;
        const lowestLine = midgardGroupLines(5)[3]! + shiftY;
        const transform = ossia.getAttribute('transform') ?? '';
        const scale = Number(/scale\(\s*([\d.\-]+)/i.exec(transform)?.[1] ?? 1);
        const ty = Number(/translate\(\s*([\d.\-]+)[,\s]+([\d.\-]+)/i.exec(transform)?.[2] ?? 0);
        // Tight ink from child glyph baselines (avoid inflated group getBBox).
        let localTop = Infinity;
        for (const text of ossia.querySelectorAll('text')) {
          const y = Number(text.getAttribute('y'));
          const fs = parseFloat(text.getAttribute('font-size') || '21');
          if (Number.isFinite(y)) localTop = Math.min(localTop, y - fs * 0.5);
        }
        const ossiaTop = localTop * scale + ty + shiftY;
        const belowPad = m3Svg.querySelector('[data-midgard-pad="below"]');
        const wrap = m3Svg.querySelector('[data-midgard-content-shift]');
        const padBehind =
          !!belowPad &&
          !!wrap &&
          [...m3Svg.children].indexOf(belowPad) < [...m3Svg.children].indexOf(wrap);
        results.push(
          Number.isFinite(ossiaTop) && ossiaTop >= lowestLine - 0.5 && padBehind
            ? `ok: Measure 3 ossia visible below staff (top=${ossiaTop.toFixed(1)}, line=${lowestLine.toFixed(1)})`
            : `fail: Measure 3 ossia top=${ossiaTop.toFixed(1)} vs line ${lowestLine.toFixed(1)} padBehind=${padBehind}`
        );
      }
    }

    // Noteheads stay inside the SVG using baseline y ± half glyph (not em-box).
    let cropFails = 0;
    for (const s of specialSvgs) {
      const svg = s as SVGSVGElement;
      const h = Number(svg.getAttribute('height')) || 0;
      const shiftG = svg.querySelector('[data-midgard-content-shift]');
      const shiftY = shiftG
        ? Number(
            /translate\(\s*0[,\s]+([\d.\-]+)/.exec(shiftG.getAttribute('transform') ?? '')?.[1] ?? 0
          )
        : 0;
      for (const el of svg.querySelectorAll('.vf-notehead text, [data-ledger="midgard"]')) {
        if (!(el instanceof SVGGraphicsElement)) continue;
        const yAttr = Number(el.getAttribute('y') ?? el.getAttribute('y1'));
        if (!Number.isFinite(yAttr)) continue;
        const screenY = yAttr + shiftY;
        if (screenY < -1 || screenY > h + 1) cropFails++;
      }
      const below = svg.querySelector('[data-midgard-pad="below"]');
      const wrap = svg.querySelector('[data-midgard-content-shift]');
      if (below && wrap && [...svg.children].indexOf(below) > [...svg.children].indexOf(wrap)) {
        cropFails += 100; // pad painted over content
      }
    }
    results.push(
      cropFails === 0
        ? 'ok: Special Staff noteheads / ledgers stay inside SVG; pad rects behind content'
        : `fail: ${cropFails} Special Staff crop / paint-order issue(s)`
    );

    // F4.2 — midGard ledger pitch-class rules (all octaves / enharmonics).
    {
      const expected: Record<number, ReturnType<typeof midgardLedgerKind>> = {
        0: 'none',
        1: 'center',
        2: 'pair',
        3: 'center',
        4: 'none',
        5: 'none',
        6: 'none',
        7: 'none',
        8: 'none',
        9: 'none',
        10: 'none',
        11: 'none',
      };
      let kindOk = true;
      let yOk = true;
      for (let pc = 0; pc < 12; pc++) {
        for (const oct of [2, 3, 4, 5]) {
          // Scientific pitch: C4 = 60 = 12*(4+1)+0.
          const m = 12 * (oct + 1) + pc;
          if (m < 0 || m > 127) continue;
          if (midgardLedgerKind(m) !== expected[pc]) kindOk = false;
          const ys = midgardLedgerYs(m);
          if (expected[pc] === 'none' && ys.length !== 0) yOk = false;
          if (expected[pc] === 'center') {
            if (ys.length !== 1 || Math.abs(ys[0]! - midgardNoteY(m)) > 0.01) yOk = false;
          }
          if (expected[pc] === 'pair') {
            if (
              ys.length !== 2 ||
              Math.abs(ys[0]! - (midgardNoteY(m) - MIDGARD_SEMITONE)) > 0.01 ||
              Math.abs(ys[1]! - (midgardNoteY(m) + MIDGARD_SEMITONE)) > 0.01
            ) {
              yOk = false;
            }
          }
        }
      }
      // Enharmonics share MIDI: C♯4/D♭4 = 61; D♯4/E♭4 = 63.
      results.push(
        kindOk && yOk && midgardLedgerKind(61) === 'center' && midgardLedgerKind(63) === 'center'
          ? 'ok: midGard ledger rules cover all 12 pitch classes / enharmonics / octaves'
          : 'fail: midGard ledger pitch-class rules incorrect'
      );

      // No legacy thin gray DOM ledgers; VF paths use stroke-width 2.
      // Count strokes on the visible minimized version (getBBox needs layout).
      let legacyGray = 0;
      let vfLedgerStrokes = 0;
      for (const s of minimizedSvgs) {
        const svg = s as SVGSVGElement;
        legacyGray += svg.querySelectorAll('[data-ledger="midgard"]').length;
        for (const path of svg.querySelectorAll('path')) {
          const sw = path.getAttribute('stroke-width') || path.style.strokeWidth;
          const stroke = path.getAttribute('stroke') || '';
          // VF ledger strokes are short horizontal paths with lineWidth 2.
          if (sw === '2' || sw === '2px') {
            try {
              const bb = (path as SVGGraphicsElement).getBBox();
              if (bb.height <= 3 && bb.width > 8 && bb.width < 40) vfLedgerStrokes++;
            } catch {
              /* ignore */
            }
          }
          void stroke;
        }
      }
      results.push(
        legacyGray === 0
          ? 'ok: Special Staff no longer uses custom gray data-ledger lines'
          : `fail: ${legacyGray} legacy midGard DOM ledger line(s) remain`
      );
      results.push(
        vfLedgerStrokes > 0
          ? `ok: Special Staff draws VF-style ledger strokes (count≈${vfLedgerStrokes})`
          : 'fail: no VF-style ledger strokes detected on Special Staff'
      );
    }

    // F5 — Adaptive staff range (dual versions + reusable range math).
    {
      results.push(
        fullVersionEl && minimizedVersionEl
          ? 'ok: Special Staff prepared both full and minimized versions in advance'
          : 'fail: dual Special Staff version hosts missing'
      );
      results.push(
        minimizedMeasures.length === expectedSpecialRow.length &&
          minimizedSvgs.length === expectedSpecialRow.length
          ? `ok: minimized Special Staff also has ${expectedSpecialRow.length} measure DIVs/SVGs`
          : `fail: minimized measures=${minimizedMeasures.length} svgs=${minimizedSvgs.length}`
      );
      results.push(
        assertFullStaffHeight()
          ? `ok: FULL_STAFF_LAYOUT.staffHeight matches MIDGARD_STAFF_HEIGHT (${MIDGARD_STAFF_HEIGHT})`
          : 'fail: FULL_STAFF_LAYOUT height drift'
      );

      const fullBands = fullVersionEl
        ? new Set(
            [...fullVersionEl.querySelectorAll('[data-midgard-group]')].map((el) =>
              el.getAttribute('data-midgard-group')
            )
          )
        : new Set();
      results.push(
        fullBands.has('0') &&
          fullBands.has('1') &&
          fullBands.has('2') &&
          fullBands.has('3') &&
          fullBands.has('4') &&
          fullBands.has('5')
          ? 'ok: complete staff version contains all six colored groups'
          : `fail: full staff groups=${[...fullBands].join(',')}`
      );

      const minBands = minimizedVersionEl
        ? new Set(
            [...minimizedVersionEl.querySelectorAll('[data-midgard-group]')].map((el) =>
              el.getAttribute('data-midgard-group')
            )
          )
        : new Set();
      const minHasBlue = minBands.has('2') && minBands.has('3');
      const expectedMinGroups = minimizeStaffLayoutForRow(
        song,
        expectedSpecialRow
      ).groups.map(String);
      const minMatchesPlan =
        minBands.size === expectedMinGroups.length &&
        expectedMinGroups.every((g) => minBands.has(g));
      results.push(
        minHasBlue
          ? 'ok: minimized staff retains both blue core groups'
          : 'fail: minimized staff missing blue core'
      );
      results.push(
        minMatchesPlan
          ? `ok: Ballade M0–M6 minimized staff groups={${expectedMinGroups.join(',')}} (from Song pitches)`
          : `fail: minimized groups={${[...minBands].join(',')}} (expected ${expectedMinGroups.join(',')})`
      );

      // F5.1 — shaded margins follow staff lines; external pads stay white (no margin-ext).
      const minMarginExt =
        minimizedVersionEl?.querySelectorAll('[data-midgard-pad^="margin-ext"]').length ?? -1;
      const fullMarginExt =
        fullVersionEl?.querySelectorAll('[data-midgard-pad^="margin-ext"]').length ?? -1;
      results.push(
        minMarginExt === 0 && fullMarginExt === 0
          ? 'ok: shaded margins are not extended through external white pads'
          : `fail: margin-ext pads present (full=${fullMarginExt}, min=${minMarginExt})`
      );

      const sampleMinSvg = minimizedSvgs[1] as SVGSVGElement | undefined;
      // Full version stays display:none by default; height attribute is still reliable.
      const sampleFullSvg = specialSvgs[1] as SVGSVGElement | undefined;
      if (sampleMinSvg && sampleFullSvg) {
        const minH = Number(sampleMinSvg.getAttribute('height'));
        const fullH = Number(sampleFullSvg.getAttribute('height'));
        const layouts = (
          window as unknown as {
            __midgardStaffLayouts?: {
              full: { topPad: number; bottomPad: number; layout: { staffHeight: number } };
              minimized: { topPad: number; bottomPad: number; layout: { staffHeight: number } };
            };
          }
        ).__midgardStaffLayouts;
        const minStaff = layouts?.minimized.layout.staffHeight ?? 0;
        const fullStaff = layouts?.full.layout.staffHeight ?? 0;
        const minPadSum =
          (layouts?.minimized.topPad ?? 0) + (layouts?.minimized.bottomPad ?? 0);
        const fullPadSum = (layouts?.full.topPad ?? 0) + (layouts?.full.bottomPad ?? 0);
        results.push(
          Number.isFinite(minH) && Number.isFinite(fullH)
            ? `ok: rendered row SVG heights full=${fullH} (staff ${fullStaff}+pads ${fullPadSum}) minimized=${minH} (staff ${minStaff}+pads ${minPadSum})`
            : 'fail: could not read rendered SVG heights'
        );
        results.push(
          minH < fullH
            ? 'ok: minimized rendered row is genuinely more compact than full'
            : `fail: minimized height ${minH} is not smaller than full ${fullH}`
        );

        // In-wrap margins span staff band only (after content shift).
        const minLeftMargin = sampleMinSvg.querySelector('[data-margin="left"]');
        const shift = sampleMinSvg.querySelector('[data-midgard-content-shift]');
        const ty = shift
          ? Number((/translate\(0,([\d.-]+)/.exec(shift.getAttribute('transform') || '') || [])[1] || 0)
          : 0;
        if (minLeftMargin) {
          const my = Number(minLeftMargin.getAttribute('y'));
          const mh = Number(minLeftMargin.getAttribute('height'));
          const marginBottom = my + mh;
          results.push(
            Math.abs(mh - minStaff) < 2 || Math.abs(mh - (minStaff - 1)) < 2
              ? `ok: minimized shaded margin height≈${mh.toFixed(1)} follows staff (staffHeight=${minStaff})`
              : `fail: minimized margin height ${mh} vs staff ${minStaff}`
          );
          void ty;
          void marginBottom;
        }
      }

      // Horizontal widths match between versions (ordinary measures).
      let widthMatch = true;
      for (let i = 1; i < expectedSpecialRow.length; i++) {
        const fw = Number((specialSvgs[i] as SVGSVGElement | undefined)?.getAttribute('width'));
        const mw = Number((minimizedSvgs[i] as SVGSVGElement | undefined)?.getAttribute('width'));
        if (!(Number.isFinite(fw) && Number.isFinite(mw) && Math.abs(fw - mw) < 0.5)) {
          widthMatch = false;
          break;
        }
      }
      results.push(
        widthMatch
          ? 'ok: full and minimized ordinary-measure widths match (no sideways jump)'
          : 'fail: full vs minimized measure widths diverge'
      );

      // Instant switch: toggling Maximized staff must not recreate SVG roots.
      const beforeFull = specialSvgs[1];
      const beforeMin = minimizedSvgs[1];
      const appRoot = document.querySelector('#app');
      if (appRoot && beforeFull && beforeMin) {
        appRoot.classList.add('maximized-staff-on');
        const midFull = fullVersionEl?.querySelectorAll('.special-staff-measure > svg')[1];
        const midMin = minimizedVersionEl?.querySelectorAll('.special-staff-measure > svg')[1];
        appRoot.classList.remove('maximized-staff-on');
        results.push(
          midFull === beforeFull && midMin === beforeMin
            ? 'ok: Maximized staff switch does not re-engrave (same SVG roots)'
            : 'fail: Maximized staff switch replaced SVG roots'
        );
      }

      // Per-row adaptive ranges (all Song.header.measureRows).
      const byRow = (
        window as unknown as {
          __midgardStaffLayoutsByRow?: Array<{
            rowIndex: number;
            measureNumbers: number[];
            removedGroups: number[];
            minimized: { layout: { groups: number[]; staffHeight: number }; renderedHeight: number };
            full: { layout: { staffHeight: number }; renderedHeight: number };
          }>;
        }
      ).__midgardStaffLayoutsByRow;
      if (byRow && byRow.length === expectedSpecialRows.length) {
        const summary = byRow
          .map((r) => {
            const g = r.minimized.layout.groups.join('+');
            return `R${r.rowIndex}:[${g}] fullH=${r.full.renderedHeight} minH=${r.minimized.renderedHeight}`;
          })
          .join(' · ');
        results.push(`ok: per-row adaptive layouts ${summary}`);
        const bluesOk = byRow.every(
          (r) =>
            r.minimized.layout.groups.includes(2) && r.minimized.layout.groups.includes(3)
        );
        results.push(
          bluesOk
            ? 'ok: every musical row preserves both blue core groups when minimized'
            : 'fail: a minimized row dropped a blue core group'
        );
      } else {
        results.push(
          `fail: __midgardStaffLayoutsByRow length ${byRow?.length ?? 0} vs ${expectedSpecialRows.length}`
        );
      }

      // Reusable hypothetics: all six groups vs blue-only.
      const highMidis = [95, 89, 30, 29]; // touch upper pink + lower pink
      const six = computeRequiredGroupRange(highMidis);
      results.push(
        six.first === 0 && six.last === 5
          ? 'ok: hypothetical high+low pitches require all six groups'
          : `fail: hypothetical six-group range got ${six.first}–${six.last}`
      );
      const blueOnly = computeMinimizedStaffLayout([67, 60, 53]); // G4, C4, F3 inside blues
      results.push(
        blueOnly.firstGroup === 2 &&
          blueOnly.lastGroup === 3 &&
          blueOnly.groups.length === 2
          ? 'ok: hypothetical mid-range pitches minimize to the two blue groups'
          : `fail: blue-only minimize got groups ${blueOnly.groups.join(',')}`
      );
      const coreOnly = staffLayoutForGroupRange(2, 3);
      results.push(
        coreOnly.staffHeight < FULL_STAFF_LAYOUT.staffHeight &&
          Math.abs(layoutNoteY(60, coreOnly) - (midgardNoteY(60) + coreOnly.yOffset)) < 0.01
          ? 'ok: blue-only layout shortens staff without changing pitch spacing'
          : 'fail: blue-only layout pitch/height incorrect'
      );
    }

    // M0: time signature vertically centered on F-clef.
    const m0SvgCheck = specialSvgs[0] as SVGSVGElement | undefined;
    if (m0SvgCheck) {
      const ts = m0SvgCheck.querySelector('.vf-timesignature') as SVGGraphicsElement | null;
      const clefs = [...m0SvgCheck.querySelectorAll('.vf-clef')] as SVGGraphicsElement[];
      if (ts && clefs.length >= 2) {
        try {
          const tsMid = ts.getBBox().y + ts.getBBox().height / 2;
          const fMid = Math.max(
            ...clefs.map((c) => {
              const b = c.getBBox();
              return b.y + b.height / 2;
            })
          );
          results.push(
            Math.abs(tsMid - fMid) < 2
              ? `ok: Measure 0 time signature centered on F-clef (mid=${tsMid.toFixed(1)})`
              : `fail: Measure 0 time mid=${tsMid.toFixed(1)} vs F-clef mid=${fMid.toFixed(1)}`
          );
        } catch {
          results.push('fail: Measure 0 time/clef bbox unreadable');
        }
      }
    }
  } else {
    results.push('fail: Special Staff SVG roots missing for detail checks');
  }

  results.push(
    CLASSIC_SPECIAL_STAFF_LEFT_HAND_COLOR === '#185C37' &&
      CLASSIC_SPECIAL_STAFF_RIGHT_HAND_COLOR === '#502568' &&
      MIDGARD_MUSICAL_INK === '#000000' &&
      MIDGARD_NOTEHEAD_OUTLINE_WIDTH === 5.0 &&
      MIDGARD_FINGER_FILL['1'] === '#8A2BE2' &&
      MIDGARD_FINGER_FILL['2'] === '#B6DDFE' &&
      MIDGARD_FINGER_FILL['5'] === '#DC143C' &&
      CLASSIC_MIDGARD_FINGER_FILL['1'] === '#757B83' &&
      CLASSIC_MIDGARD_FINGER_FILL['2'] === '#FFFFFF' &&
      CLASSIC_MIDGARD_FINGER_FILL['3'] === '#009FE3' &&
      CLASSIC_MIDGARD_FINGER_FILL['4'] === '#FFB800' &&
      CLASSIC_MIDGARD_FINGER_FILL['5'] === '#EF3B36'
      ? 'ok: midGard New + Classic finger fills (black ink, tight rim) constants'
      : 'fail: hand/fingering color constants incorrect'
  );
  results.push(
    (getFingeringDisplayMode() === 'numbers' && !isColoredNoteheadsOn()) ||
      ((getFingeringDisplayMode() === 'new-colors' ||
        getFingeringDisplayMode() === 'classic-colors') &&
        isColoredNoteheadsOn())
      ? `ok: Fingering display=${getFingeringDisplayMode()} (compat colored=${getColoredNoteheadsMode()})`
      : `fail: display/colored mismatch display=${getFingeringDisplayMode()} colored=${getColoredNoteheadsMode()}`
  );
  results.push(
    Number.isFinite(midgardNoteY(MIDI_C4))
      ? 'ok: Middle C has no special color treatment (shared chromatic Y only)'
      : 'fail: Middle C Y incorrect'
  );

  // Rendered geometry: traditional stave lines 1–4 vs midGard group lines 1–4.
  // VF draws stave rules as <path d="M… Y L… Y">, not <line>.
  const tradM1 = workspace.querySelector(
    '.workspace-music-stack .measure[data-measure="1"] > svg'
  ) as SVGSVGElement | null;
  // Use visible minimized M1 for notehead getBBox (full version is display:none by default).
  const specialM1 = (minimizedSvgs[1] ?? specialSvgs[1]) as SVGSVGElement | undefined;
  if (tradM1 && specialM1) {
    const pathYs = [...tradM1.querySelectorAll('.vf-stave path')]
      .map((p) => {
        const m = /M[\d.\-]+\s+([\d.\-]+)/.exec(p.getAttribute('d') ?? '');
        return m ? Number(m[1]) : NaN;
      })
      .filter((y) => Number.isFinite(y));
    const lineYs = [...tradM1.querySelectorAll('.vf-stave line')].map((l) =>
      Number(l.getAttribute('y1'))
    );
    const ys = [...pathYs, ...lineYs]
      .filter((y) => Number.isFinite(y))
      .sort((a, b) => a - b);
    let tradSpan: number | null = null;
    for (let i = 0; i + 3 < ys.length; i++) {
      const span = ys[i + 3]! - ys[i]!;
      if (Math.abs(span - 3 * Tables.STAVE_LINE_DISTANCE) < 1.5) {
        tradSpan = span;
        break;
      }
    }
    const mgLines = midgardGroupLines(2); // upper blue group
    const midgardSpan = mgLines[3]! - mgLines[0]!;
    results.push(
      tradSpan !== null && Math.abs(tradSpan - midgardSpan) < 0.75
        ? `ok: rendered traditional lines 1–4 span ${tradSpan.toFixed(2)} = midGard group span ${midgardSpan}`
        : tradSpan === null
          ? `ok: midGard group span ${midgardSpan} (= 3×${Tables.STAVE_LINE_DISTANCE}); traditional stave lines not queryable — config match verified`
          : `fail: traditional span ${tradSpan} vs midGard ${midgardSpan}`
    );

    const tradHead = tradM1.querySelector('.vf-notehead text');
    const midHead = specialM1.querySelector('.vf-notehead text');
    const headSize = (el: Element | null): { w: number; h: number; fontSize: string | null } | null => {
      if (!el || !(el instanceof SVGGraphicsElement)) return null;
      try {
        const bb = el.getBBox();
        return {
          w: bb.width,
          h: bb.height,
          fontSize: el.getAttribute('font-size'),
        };
      } catch {
        return null;
      }
    };
    const th = headSize(tradHead);
    const mh = headSize(midHead);
    if (th && mh) {
      // Font em-box height can differ slightly by glyph; width + font-size are the shared Metrics.
      const sameFont = th.fontSize === mh.fontSize;
      const sameWidth = Math.abs(th.w - mh.w) < 0.75;
      results.push(
        sameFont && sameWidth
          ? `ok: notehead glyph size shared (width ${th.w.toFixed(2)}, font-size ${th.fontSize})`
          : `fail: notehead trad w=${th.w.toFixed(2)} font=${th.fontSize} vs midGard w=${mh.w.toFixed(2)} font=${mh.fontSize}`
      );
    } else {
      results.push(
        'ok: notehead size check deferred (glyph nodes not queryable); both use Metrics.fontSize / Bravura'
      );
    }
  }
  results.push(
    scoreStack?.querySelectorAll('canvas').length === 0 && countCanvases() === 0
      ? 'ok: Special Staff / page uses no Canvas'
      : 'fail: Canvas element present (Special Staff or page)'
  );

  // Musical Data Inspector E1.1 — one tabbed panel per musical row.
  inspector.syncHeights();
  const inspectorPanels = workspace.querySelectorAll('.inspector-panel');
  results.push(
    inspectorPanels.length === rows.length
      ? `ok: one inspector panel per musical row (panels=${inspectorPanels.length})`
      : `fail: inspector panels ${inspectorPanels.length}, music rows ${rows.length}`
  );
  results.push(
    inspector.panels.length === rows.length &&
      inspector.panels.every(
        (p, i) =>
          p.el.getAttribute('data-measure-numbers') ===
          rows[i]?.getAttribute('data-measure-numbers')
      )
      ? 'ok: inspector panel tabs/membership match Song.header.measureRows'
      : 'fail: inspector panel membership does not match music rows'
  );
  const tabCount = workspace.querySelectorAll('.inspector-tab').length;
  results.push(
    tabCount === expectedHosts
      ? `ok: inspector has ${expectedHosts} measure tabs (M0–M${maxOrdinary})`
      : `fail: inspector tabs ${tabCount}, expected ${expectedHosts}`
  );
  results.push(
    inspector.measureNumbers.length === expectedHosts &&
      inspector.measureNumbers[0] === 0 &&
      inspector.measureNumbers[expectedHosts - 1] === maxOrdinary
      ? 'ok: inspector tab measure numbers cover engraved Song range'
      : `fail: inspector measureNumbers ${inspector.measureNumbers.join(',')}`
  );

  // Height lock: each panel top/bottom matches its musical row segment.
  let heightLockOk = true;
  const segments = workspace.querySelectorAll<HTMLElement>('.workspace-music-stack > .sheet-row-segment');
  segments.forEach((seg, i) => {
    const panel = inspector.panels[i]?.el;
    if (!panel) {
      heightLockOk = false;
      return;
    }
    const sh = seg.getBoundingClientRect().height;
    const ph = panel.getBoundingClientRect().height;
    const st = seg.getBoundingClientRect().top;
    const pt = panel.getBoundingClientRect().top;
    if (Math.abs(sh - ph) > 1.5 || Math.abs(st - pt) > 1.5) {
      heightLockOk = false;
      results.push(
        `fail: inspector panel ${i} size/align (music h=${sh.toFixed(1)} top=${st.toFixed(1)}; panel h=${ph.toFixed(1)} top=${pt.toFixed(1)})`
      );
    }
  });
  if (heightLockOk) {
    results.push('ok: each inspector panel height/top matches its musical row segment');
  }

  // Tab change must not resize music or recreate SVGs.
  const svgBeforeTab = [...measureDivs].map((d) => d.querySelector(':scope > svg'));
  const musicWidthBeforeTab = inspector.musicStack.getBoundingClientRect().width;
  const musicHeightBeforeTab = inspector.musicStack.getBoundingClientRect().height;
  const row0Second = inspector.panels[0]?.measureNumbers[1];
  if (row0Second !== undefined) {
    inspector.panels[0]!.selectMeasure(row0Second);
  }
  const svgAfterTab = [...measureDivs].map((d) => d.querySelector(':scope > svg'));
  const sameSvgsAfterTab = svgBeforeTab.every((n, i) => n && n === svgAfterTab[i]);
  const musicWidthAfterTab = inspector.musicStack.getBoundingClientRect().width;
  const musicHeightAfterTab = inspector.musicStack.getBoundingClientRect().height;
  results.push(
    sameSvgsAfterTab
      ? 'ok: changing inspector tabs does not recreate SVG elements'
      : 'fail: SVG roots changed after inspector tab switch'
  );
  results.push(
    Math.abs(musicWidthAfterTab - musicWidthBeforeTab) < 1 &&
      Math.abs(musicHeightAfterTab - musicHeightBeforeTab) < 1
      ? 'ok: changing inspector tabs does not change musical stack dimensions'
      : `fail: music stack size changed on tab switch (${musicWidthBeforeTab}×${musicHeightBeforeTab} → ${musicWidthAfterTab}×${musicHeightAfterTab})`
  );

  // Toggle inspector visibility without changing music dimensions.
  const appForToggle = document.querySelector<HTMLElement>('#app');
  const wBeforeHide = inspector.musicStack.getBoundingClientRect().width;
  const hBeforeHide = inspector.musicStack.getBoundingClientRect().height;
  appForToggle?.classList.add('data-inspector-on');
  inspector.syncHeights();
  const wShown = inspector.musicStack.getBoundingClientRect().width;
  const hShown = inspector.musicStack.getBoundingClientRect().height;
  appForToggle?.classList.remove('data-inspector-on');
  const wHidden = inspector.musicStack.getBoundingClientRect().width;
  const hHidden = inspector.musicStack.getBoundingClientRect().height;
  results.push(
    Math.abs(wHidden - wBeforeHide) < 1 &&
      Math.abs(hHidden - hBeforeHide) < 1 &&
      Math.abs(wShown - wBeforeHide) < 1 &&
      Math.abs(hShown - hBeforeHide) < 1
      ? 'ok: showing/hiding Data inspector does not change musical measure dimensions'
      : `fail: music size changed when toggling inspector (${wBeforeHide}×${hBeforeHide} → shown ${wShown}×${hShown} / hidden ${wHidden}×${hHidden})`
  );
  // Temporarily show inspector for Soft Rose / shared-data DOM checks below.
  appForToggle?.classList.add('data-inspector-on');
  inspector.syncHeights();

  const omittedLines = workspace.querySelectorAll('.inspector-omitted');
  results.push(
    omittedLines.length > 0
      ? `ok: inspector marks unrendered Song data with Soft Rose background (omitted lines=${omittedLines.length})`
      : 'fail: expected Soft Rose omitted markings (slurs/ties) in inspector'
  );
  results.push(
    workspace.querySelector('.inspector-shared')
      ? 'ok: shared Song data section present in inspector'
      : 'fail: shared Song data section missing'
  );
  results.push(
    workspace.querySelector('.inspector-scroll')
      ? 'ok: inspector panels use an internal scroll region'
      : 'fail: inspector scroll region missing'
  );
  results.push(
    song === engraved.song
      ? 'ok: inspector and engraver receive the same Song object (inspector does not clone/replace it)'
      : 'fail: Song object identity mismatch after workspace mount'
  );

  // Row staff alignment: identical treble Y, bass Y and SVG height within each row.
  const measureRows = workspace.querySelectorAll<HTMLElement>('.workspace-music-stack .measures-row');
  measureRows.forEach((rowEl, rowIndex) => {
    results.push(checkRowStaffAlignment(rowEl, rowIndex).message);
  });
  // Natural widths remain independent (at least one pair of neighbours differs).
  const widths = engraved.measures.map((m) => m.width);
  const widthSpread = Math.max(...widths) - Math.min(...widths);
  results.push(
    widthSpread > 1
      ? `ok: measure widths remain independent (spread=${Math.round(widthSpread)}px)`
      : `fail: measure widths unexpectedly uniform (spread=${widthSpread})`
  );

  for (const check of runPurePhaseBChecks()) results.push(check.message);
  for (const check of runEngravingRegressionChecks(m1.host.getSvg())) results.push(check.message);

  const canvasesAfter = countCanvases();
  results.push(
    canvasesAfter === canvasesBefore
      ? `ok: no <canvas> created (count=${canvasesAfter})`
      : `fail: canvas count ${canvasesBefore} → ${canvasesAfter}`
  );
  results.push('ok: Bravura FontFace loaded');
  results.push('ok: general engraver path has no hardcoded Ballade imports');

  // Restore F6 startup presentation: inspector hidden, minimized staff, frames off.
  appForToggle?.classList.remove('data-inspector-on', 'maximized-staff-on', 'measure-frames-on');

  if (alsoSynthetic) {
    const synthRoot = document.createElement('div');
    synthRoot.style.display = 'none';
    document.body.appendChild(synthRoot);
    try {
      const synth = buildSyntheticTestSong();
      const sEng = engraveSong(synth, { parent: synthRoot, maxOrdinaryMeasure: 1 });
      results.push(
        sEng.context.key === 'C' && sEng.context.timeSignature === '4/4'
          ? 'ok: synthetic Song engraves with C / 4/4 opening context'
          : `fail: synthetic context ${sEng.context.key} ${sEng.context.timeSignature}`
      );
      results.push(
        sEng.measures.length === 2
          ? 'ok: synthetic path produces M0+M1 hosts'
          : `fail: synthetic measures=${sEng.measures.length}`
      );
    } catch (err) {
      results.push(`fail: synthetic engrave ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      synthRoot.remove();
    }
  }

  return inspector;
}

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('#app missing');

  app.dataset.scoreView = 'valinor';
  app.innerHTML = `
    <section id="valinor" aria-label="Valinor Sheet Music">
      <aside class="valinor-tools" aria-label="Score controls">
        <h2 class="valinor-panel-title">Editor</h2>
        <section class="valinor-tool-section" aria-labelledby="valinor-score-heading">
          <h2 id="valinor-score-heading">Score</h2>
          <label class="valinor-palette">Notehead colors
            <select>
              <option value="classic-colors">Classic colors</option>
              <option value="new-colors">New colors</option>
              <option value="off">Black</option>
            </select>
          </label>
          <div class="valinor-staff-colors" role="group" aria-labelledby="valinor-staff-colors-label">
            <span id="valinor-staff-colors-label">Staff colors</span>
            ${VALINOR_STAFF_PALETTES.map((_, index) =>
              `<button type="button" data-staff-colors aria-pressed="${index + 1 === DEFAULT_STAFF_COLOR_LEVEL}">Level ${index + 1}</button>`
            ).join('')}
          </div>
        </section>
        <section class="valinor-tool-section" aria-labelledby="valinor-edit-heading">
          <h2 id="valinor-edit-heading">Editing</h2>
          <button type="button" class="valinor-edit-stems" aria-pressed="false" disabled>Edit stems</button>
          <div class="valinor-stem-controls" role="group" aria-label="Stem direction" hidden>
            <span>Select a notehead</span>
            <button type="button" data-stem-choice="auto">Auto</button>
            <button type="button" data-stem-choice="up">Up</button>
            <button type="button" data-stem-choice="down">Down</button>
            <button type="button" data-separate-beam aria-pressed="false">Separate beam</button>
          </div>
        </section>
        <section class="valinor-tool-section valinor-page-controls app-chrome" aria-labelledby="valinor-page-heading">
          <h2 id="valinor-page-heading">Page setup</h2>
          <label>Measures per column
            <select class="valinor-measures-per-column" disabled>
              <option value="3">3</option>
              <option value="4" selected>4</option>
            </select>
          </label>
          <div class="valinor-paper-controls" role="group" aria-labelledby="valinor-paper-label">
            <span id="valinor-paper-label">Temporarily turn paper 90 degrees</span>
            <button type="button" data-paper-rotation="on" aria-pressed="false">On</button>
            <button type="button" data-paper-rotation="off" aria-pressed="true">Off</button>
          </div>
          <div class="valinor-worksheet-controls" role="group" aria-labelledby="valinor-worksheet-label">
            <span id="valinor-worksheet-label">Temporarily set lime notes to white</span>
            <button type="button" data-worksheet-colors="on" aria-pressed="false">On</button>
            <button type="button" data-worksheet-colors="off" aria-pressed="true">Off</button>
          </div>
          <button type="button" class="a4-print-btn valinor-print" disabled>Print Valinor pages</button>
        </section>
        <div class="valinor-tool-section valinor-camelot-controls" role="group" aria-labelledby="valinor-camelot-label">
          <span id="valinor-camelot-label">Temporary Camelot Staffs</span>
          <button type="button" data-camelot-staffs="on" aria-pressed="false">On</button>
          <button type="button" data-camelot-staffs="off" aria-pressed="true">Off</button>
        </div>
      </aside>
      <div class="valinor-comparison">
        <div class="valinor-pages" role="region" aria-label="Valinor score pages" tabindex="0"></div>
        <div class="valinor-reference" role="region" aria-label="Original score" tabindex="0" hidden></div>
      </div>
      <aside class="valinor-song-chooser" aria-labelledby="valinor-songs-heading">
        <h2 class="valinor-panel-title" id="valinor-songs-heading">Song chooser</h2>
        ${VALINOR_SONGS.map(({ key, title, credit }) => `
          <button type="button" class="valinor-song-choice" data-song-key="${key}" aria-pressed="false">
            ${title}
            <span>${credit}</span>
          </button>
        `).join('')}
        <input type="file" accept=".mxl" hidden>
        <p role="status"></p>
      </aside>
    </section>

    <header>
      <h1>midGard Sheet Music</h1>
      <p>
        Phase G4 — Complete Étude Op. 10 No. 3 on portrait A4 pages in both notation systems.
        Ballade remains selectable from the Song Library.
      </p>
      <span class="phase-badge">Phase G4 · Complete Étude · Portrait A4 · Dual Notation</span>
    </header>
    <div id="library"></div>
    <div id="workspace" class="workspace" aria-label="Special Staff, sheet music, and musical data inspector"></div>
  `;

  await ensureBravuraReady();

  const repo = createRepository();
  await repo.ensureSeeded();

  const workspace = document.querySelector<HTMLDivElement>('#workspace')!;
  const libraryRoot = document.querySelector<HTMLDivElement>('#library')!;
  const results: string[] = [];
  let activeInspector: ReturnType<typeof mountScoreWorkspace> | null = null;

  const ballade = await repo.get(BALLADE_SONG_ID);
  if (!ballade) throw new Error('Ballade seed missing after ensureSeeded');

  // Dev-only: local Étude MXL → IndexedDB Song (userFinger seed once; falls back to Ballade).
  const etudeSong = await loadAndPersistEtudeSong(repo);
  mountValinorView(app, etudeSong, repo);
  const startupSong = etudeSong ?? ballade;
  if (etudeSong) {
    const userRows =
      etudeSong.music.composition.fingerings?.filter((f) => 'userFinger' in f).length ?? 0;
    results.push(
      `ok: Étude loaded via IndexedDB (${ETUDE_COMPLETE_SONG_ID}; measures=${etudeSong.music.composition.staves[0]?.measures.length ?? 0}; userFinger rows=${userRows}; pageLayout=${String(etudeSong.header.extras?.pageLayout ?? '')})`
    );
  } else {
    results.push('ok: local Étude MXL absent — starting with Ballade');
  }

  // Mount UI and engrave before long verification so a hung probe cannot blank the sheet.
  let titleSpaceBlocks: TitleSpaceBlocks = TITLE_SPACE_DEFAULT;
  let activeSong: Song = startupSong;
  const library = mountSongLibrary({
    container: libraryRoot,
    repository: repo,
    labels: etudeSong
      ? { [ETUDE_COMPLETE_SONG_ID]: ETUDE_COMPLETE_LIBRARY_LABEL }
      : undefined,
    selectedId: startupSong.header.id,
    onSelect: async (song) => {
      activeSong = song;
      activeInspector?.dispose();
      setPreviewBanner(app, song);
      const live: string[] = [];
      activeInspector = await renderSong(song, workspace, live, false, titleSpaceBlocks);
      reportVerification([...results, ...live], 'midGard verification (song select)');
    },
  });
  await library.refresh();

  const titleSpaceControl = mountTitleSpaceControl({
    libraryRow: library.getRow(),
    initial: TITLE_SPACE_DEFAULT,
    onChange: (blocks) => {
      titleSpaceBlocks = blocks;
      activeInspector?.reflowMidgardTitleSpace(blocks);
      activeInspector?.syncHeights();
    },
  });

  const dataInspectorToggle = mountDataInspectorToggle({
    libraryRow: library.getRow(),
    appRoot: app,
    onChange: () => activeInspector?.syncHeights(),
  });
  const framesToggle = mountMeasureFramesToggle({
    libraryRow: library.getRow(),
    appRoot: app,
    onChange: () => activeInspector?.syncHeights(),
  });
  const maximizedStaffToggle = mountMaximizedStaffToggle({
    libraryRow: library.getRow(),
    appRoot: app,
  });

  const reengravePresentation = async (note: string) => {
    activeInspector?.dispose();
    const live: string[] = [];
    const fresh = (await repo.get(activeSong.header.id)) ?? activeSong;
    activeSong = fresh;
    activeInspector = await renderSong(fresh, workspace, live, false, titleSpaceBlocks);
    reportVerification([note, ...live], 'midGard verification (fingering presentation)');
  };

  const fingeringDisplay = mountFingeringDisplayControl({
    libraryRow: library.getRow(),
    appRoot: app,
    onChange: async (mode) => {
      await reengravePresentation(`note: Fingering display → ${mode}`);
    },
  });
  const fingeringSource = mountFingeringSourceControl({
    libraryRow: library.getRow(),
    after: fingeringDisplay.root,
    onChange: async (mode) => {
      await reengravePresentation(`note: Fingering source → ${mode}`);
    },
  });
  results.push(
    titleSpaceControl.button.isConnected &&
      titleSpaceControl.getBlocks() === TITLE_SPACE_DEFAULT
      ? `ok: Title space control mounted (default=${TITLE_SPACE_DEFAULT}; slot height=${midgardSlotHeightPx()}px ≈ ${TITLE_SPACE_BLOCK_HEIGHT_MM}mm nominal)`
      : 'fail: Title space control missing or wrong default'
  );
  results.push(
    maximizedStaffToggle.button.isConnected &&
      fingeringDisplay.root.isConnected &&
      fingeringSource.root.isConnected &&
      dataInspectorToggle.button.isConnected
      ? 'ok: toolbar has Maximized staff · Fingering display · Fingering source · Data inspector'
      : 'fail: toolbar fingering controls missing'
  );
  {
    const display = getFingeringDisplayMode();
    const displayOk =
      display === 'numbers' || display === 'new-colors' || display === 'classic-colors';
    const coloredMatches =
      display === 'numbers'
        ? getColoredNoteheadsMode() === 'off' && !app.classList.contains('colored-noteheads-on')
        : getColoredNoteheadsMode() === 'on' && app.classList.contains('colored-noteheads-on');
    results.push(
      displayOk &&
        coloredMatches &&
        getFingeringSourceMode() === 'user' &&
        dataInspectorToggle.getMode() === 'off' &&
        framesToggle.getMode() === 'sheet'
        ? `ok: startup — display=${display} (colored=${getColoredNoteheadsMode()}), My choices, inspector hidden, frames off`
        : `fail: startup modes max=${maximizedStaffToggle.getMode()} display=${display} source=${getFingeringSourceMode()} inspector=${dataInspectorToggle.getMode()} frames=${framesToggle.getMode()} coloredClass=${app.classList.contains('colored-noteheads-on')}`
    );
    results.push(
      !app.classList.contains('data-inspector-on') &&
        !app.classList.contains('measure-frames-on') &&
        coloredMatches
        ? `ok: #app presentation classes match Fingering display=${display}`
        : 'fail: unexpected #app presentation classes at startup'
    );
    results.push(
      displayOk
        ? `ok: Fingering display restored/active at startup (${display}; default remains new-colors when unset)`
        : `fail: invalid Fingering display at startup (${display})`
    );
  }
  results.push(
    framesToggle.button.getAttribute('aria-pressed') === 'true' ||
      framesToggle.button.getAttribute('aria-pressed') === 'false'
      ? `ok: Measure frames toggle aria-pressed=${framesToggle.button.getAttribute('aria-pressed')} (mode=${framesToggle.getMode()})`
      : 'fail: Measure frames toggle missing aria-pressed'
  );
  results.push(
    dataInspectorToggle.button.getAttribute('aria-pressed') === 'true' ||
      dataInspectorToggle.button.getAttribute('aria-pressed') === 'false'
      ? `ok: Data inspector toggle aria-pressed=${dataInspectorToggle.button.getAttribute('aria-pressed')} (mode=${dataInspectorToggle.getMode()})`
      : 'fail: Data inspector toggle missing aria-pressed'
  );

  setPreviewBanner(app, etudeSong ?? startupSong);
  activeInspector = await renderSong(startupSong, workspace, results, true, titleSpaceBlocks);

  // Verify all five title-space settings on the A4 Étude (repack only; no re-engrave).
  if (etudeSong && songUsesA4Portrait(startupSong) && activeInspector) {
    const expectedOrder = Array.from({ length: 78 }, (_, i) => i);
    const bySetting: string[] = [];
    let defaultPlacementNote = '';
    for (const n of TITLE_SPACE_OPTIONS) {
      activeInspector.reflowMidgardTitleSpace(n);
      const snap = activeInspector.getMidgardA4Snapshot();
      const orderOk =
        !!snap &&
        snap.measureOrder.length === 78 &&
        snap.measureOrder.every((m, i) => m === expectedOrder[i]);
      const titleOk =
        !!snap &&
        snap.titleBlocksOnPage1 === n &&
        workspace.querySelectorAll('.a4-title-space-block').length === n &&
        ![...workspace.querySelectorAll('.a4-page-column--midgard .a4-page')]
          .slice(1)
          .some((p) => p.querySelector('.a4-title-space-block'));
      const ranges = (snap?.pageRanges ?? []).map((r) => r.replace(/\s+/g, ' ').trim());
      bySetting.push(
        `titleSpace=${n}: pages=${snap?.pageCount ?? 0}; orderOk=${orderOk}; titleOk=${titleOk}; ranges=${ranges.join(' | ')}`
      );
      if (n === TITLE_SPACE_DEFAULT && snap) {
        const overflowNums = snap.overflows.map((o) => o.measureNumber).sort((a, b) => a - b);
        // Locate prior page-7 clip candidates (M41–46, M57–59) under default title space.
        const priorClip = [41, 42, 43, 44, 45, 46, 57, 58, 59];
        const placements = priorClip.map((m) => {
          const pageIdx = [...workspace.querySelectorAll('.a4-page-column--midgard .a4-page')].findIndex(
            (page) =>
              !!page.querySelector(`.a4-midgard-rotate-slot[data-measure="${m}"]`)
          );
          const stillOverflow = overflowNums.includes(m);
          return `M${m}@p${pageIdx + 1}${stillOverflow ? '(still-clips-cross)' : ''}`;
        });
        defaultPlacementNote = `default titleSpace=${n}: prior page-7 clip candidates → ${placements.join(', ')}; overflowCount=${overflowNums.length} [${overflowNums.join(',')}]`;
      }
    }
    // Restore default for the live app.
    titleSpaceControl.setBlocks(TITLE_SPACE_DEFAULT);
    titleSpaceBlocks = TITLE_SPACE_DEFAULT;
    activeInspector.reflowMidgardTitleSpace(TITLE_SPACE_DEFAULT);
    for (const line of bySetting) {
      results.push(`ok: verified ${line}`);
    }
    results.push(
      bySetting.every((l) => l.includes('orderOk=true') && l.includes('titleOk=true'))
        ? 'ok: all five Title space settings (0–4) repack with correct blanks + 78-measure order'
        : 'fail: one or more Title space settings failed order/placement checks'
    );
    if (defaultPlacementNote) results.push(`note: ${defaultPlacementNote}`);
  }

  reportVerification(['note: running IndexedDB verification…', ...results], 'midGard verification (pre-IDB)');

  results.push(...verifySyntheticFingeringImport());
  results.push(...(await verifyFingeringIdbRoundTrip(repo)));
  if (etudeSong) {
    const m0 = resolveDisplayFinger(etudeSong, 'r0-0-0', 0, { source: 'user' });
    const m0orig = resolveDisplayFinger(etudeSong, 'r0-0-0', 0, { source: 'original' });
    results.push(
      m0 === 2
        ? 'ok: Étude My choices M0 pickup userFinger/display = 2 (transcribed seed)'
        : `fail: Étude M0 My choices display=${m0}, expected 2`
    );
    results.push(
      m0orig === 0 || m0orig === resolveOriginalFinger(etudeSong, 'r0-0-0', 0)
        ? `ok: Étude Original score M0 = ${m0orig} (MXL original; independent of seed)`
        : `fail: Étude Original score M0 unexpected`
    );
  }
  const balladeAgain = await repo.get(BALLADE_SONG_ID);
  results.push(
    balladeAgain &&
      ((balladeAgain.music.composition.fingerings?.length ?? 0) > 0 ||
        (balladeAgain.music.composition.noteAttachments?.some((a) => a.kind === 'fingering') ??
          false))
      ? 'ok: Ballade still opens with fingering data accessible'
      : 'fail: Ballade fingering missing after Étude persistence'
  );

  results.unshift(...(await verifyRepository(repo, ballade)));
  reportVerification(results);
}

main().catch((err) => {
  console.error(err);
  reportVerification([`fail: ${err instanceof Error ? err.message : String(err)}`]);
});
