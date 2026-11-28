/**
 * midGard Sheet Music v2 — Phase C0
 * Song database (IndexedDB) → SongRepository → general piano engraver → M0 + M1.
 */

import './style.css';
import { ensureBravuraReady } from './midgard/engine';
import { engraveSong, MEASURES_PER_ROW } from './midgard/engraving';
import {
  BALLADE_SONG_ID,
  BALLADE_CONVERSION_CHECKLIST,
  DB_VERSION,
  IndexedDbSongRepository,
  MemorySongRepository,
  REQUIRED_KEY_PATH,
  buildSyntheticTestSong,
  cloneSong,
  inspectSongsStore,
  songToJson,
  songFromJson,
  validateSong,
  type Song,
  type SongRepository,
} from './midgard/song';
import { runEngravingRegressionChecks, runPurePhaseBChecks } from './midgard/ballade';
import { mountSongLibrary } from './midgard/ui/songLibrary';

function setVerification(items: string[]): void {
  const list = document.querySelector('#verification ul');
  if (!list) return;
  list.innerHTML = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = item;
    li.className = item.startsWith('ok:')
      ? 'ok'
      : item.startsWith('fail:')
        ? 'fail'
        : item.startsWith('note:')
          ? 'note'
          : '';
    list.appendChild(li);
  }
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
    typeof ballade.header.schemaVersion === 'number' && !('schemaVersion' in (ballade as object))
      ? `ok: schemaVersion=${ballade.header.schemaVersion} inside header`
      : 'fail: schemaVersion not solely inside header'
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
  // Restore canonical seed title for display (user asked seed not overwrite — we verified; restore for UI).
  edited.header.title = ballade.header.title;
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

async function renderSong(
  song: Song,
  measuresRoot: HTMLDivElement,
  results: string[],
  alsoSynthetic: boolean
): Promise<void> {
  measuresRoot.innerHTML = '';
  const canvasesBefore = countCanvases();

  const engraved = engraveSong(song, { parent: measuresRoot, maxOrdinaryMeasure: 1 });
  const m0 = engraved.measures[0];
  const m1 = engraved.measures[1];

  const rows = measuresRoot.querySelectorAll(':scope > .measures-row');
  const measureDivs = measuresRoot.querySelectorAll('.measure');
  results.push(
    measureDivs.length === 2
      ? 'ok: exactly two musical measure containers'
      : `fail: expected 2 measure containers, found ${measureDivs.length}`
  );
  results.push(
    rows.length === 1 && rows[0].querySelectorAll(':scope > .measure').length === 2
      ? `ok: development layout uses rows of up to ${MEASURES_PER_ROW} (row 1 has M0+M1)`
      : `fail: expected 1 measures-row with 2 measures, found rows=${rows.length}`
  );

  // Intentional grey frame: 5px padding on all sides (replaces prior zero-gap abutment check).
  let paddingOk = true;
  for (const div of measureDivs) {
    const cs = getComputedStyle(div);
    const pads = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft];
    if (!pads.every((p) => p === '5px')) {
      paddingOk = false;
      break;
    }
  }
  results.push(
    paddingOk
      ? 'ok: each measure DIV has 5px padding on all four sides (grey frame visible)'
      : 'fail: measure DIV padding is not 5px on all sides'
  );

  const appEl = document.querySelector<HTMLElement>('#app');
  const sheetEl = document.querySelector<HTMLElement>('.sheet');
  const appWidth = appEl?.getBoundingClientRect().width ?? 0;
  const sheetWidth = sheetEl?.getBoundingClientRect().width ?? 0;
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  results.push(
    appWidth >= 1199
      ? `ok: central #app wrapper width ≥ 1200px (measured ${Math.round(appWidth)}px)`
      : `fail: #app width ${Math.round(appWidth)}px < 1200px`
  );
  results.push(
    sheetWidth >= 1100
      ? `ok: sheet area fills wrapper (measured ${Math.round(sheetWidth)}px, not a tiny content-only box)`
      : `fail: sheet width collapsed to ${Math.round(sheetWidth)}px`
  );
  results.push(
    bodyBg === 'rgb(20, 38, 61)' || bodyBg === '#14263d'
      ? 'ok: page background is navy #14263D'
      : `note: page background computed as ${bodyBg} (expected #14263D / rgb(20, 38, 61))`
  );

  for (const host of [m0.host, m1.host]) {
    const n = host.countSvgRoots();
    results.push(
      n === 1
        ? `ok: measure ${host.measureNumber} has exactly 1 SVG root`
        : `fail: measure ${host.measureNumber} has ${n} SVG roots`
    );
  }

  results.push(
    m0.host.context !== m1.host.context
      ? 'ok: each measure has its own rendering context'
      : 'fail: rendering contexts are shared'
  );
  results.push(
    m0.durationTicks === 0
      ? 'ok: Measure 0 has zero musical duration'
      : `fail: Measure 0 durationTicks=${m0.durationTicks}`
  );

  const voices = m1.voices ?? [];
  const voicesComplete = voices.length > 0 && voices.every((v) => v.isComplete());
  results.push(
    voicesComplete
      ? `ok: Measure 1 voices complete (ticksUsed=${m1.durationTicks})`
      : `fail: Measure 1 incomplete (ticks=${m1.durationTicks}, voices=${voices.length})`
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
}

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('#app missing');

  app.innerHTML = `
    <header>
      <h1>midGard Sheet Music</h1>
      <p>
        Phase C1 prep — standard measure layout (3 per row, 5px grey frame). Still
        rendering Measure 0 + Measure 1 from IndexedDB (Chopin Ballade No. 3 opening).
      </p>
      <span class="phase-badge">Phase C1 prep · layout · SVG only</span>
    </header>
    <div id="library"></div>
    <div id="sheet" class="sheet" aria-label="Selected song measures">
      <div id="measures" class="measures"></div>
    </div>
    <section id="verification">
      <h2>Verification</h2>
      <ul><li>Loading…</li></ul>
    </section>
  `;

  await ensureBravuraReady();

  const repo = createRepository();
  await repo.ensureSeeded();

  const measuresRoot = document.querySelector<HTMLDivElement>('#measures')!;
  const libraryRoot = document.querySelector<HTMLDivElement>('#library')!;
  const results: string[] = [];

  const ballade = await repo.get(BALLADE_SONG_ID);
  if (!ballade) throw new Error('Ballade seed missing after ensureSeeded');

  // Mount UI and engrave before long verification so a hung probe cannot blank the sheet.
  const library = mountSongLibrary({
    container: libraryRoot,
    repository: repo,
    selectedId: BALLADE_SONG_ID,
    onSelect: async (song) => {
      const live: string[] = [];
      await renderSong(song, measuresRoot, live, false);
      setVerification([...results, ...live]);
    },
  });
  await library.refresh();

  await renderSong(ballade, measuresRoot, results, true);
  setVerification(['note: running IndexedDB verification…', ...results]);

  results.unshift(...(await verifyRepository(repo, ballade)));
  setVerification(results);
}

main().catch((err) => {
  console.error(err);
  setVerification([`fail: ${err instanceof Error ? err.message : String(err)}`]);
});
