/**
 * Local-development Étude loader — loads the ignored MXL via a Vite
 * dev-only URL, then uses the generic MusicXML → Song pipeline.
 *
 * Never imported into the production asset graph as a static file.
 */

import { convertMusicXmlScoreToSong } from '../musicxml/convert';
import { interpretMusicXml } from '../musicxml/interpret';
import { loadMusicXmlText } from '../musicxml/mxl';
import type { Song } from '../song/types';

/** Served only by the Vite `midgard-dev-mxl` middleware (see vite.config.ts). */
export const DEV_ETUDE_MXL_URL = '/__midgard_dev__/etude-op10-no3.mxl';

export const ETUDE_COMPLETE_SONG_ID = 'chopin-etude-op10-no3-complete';

/** @deprecated Alias kept for older G3 call sites; prefer ETUDE_COMPLETE_SONG_ID. */
export const ETUDE_PREVIEW_SONG_ID = ETUDE_COMPLETE_SONG_ID;

/** Song Library menu label for the complete Étude. */
export const ETUDE_COMPLETE_LIBRARY_LABEL = 'Chopin — Étude Op. 10 No. 3 (complete)';

/** @deprecated Alias kept for older G3 call sites. */
export const ETUDE_PREVIEW_LIBRARY_LABEL = ETUDE_COMPLETE_LIBRARY_LABEL;

/**
 * Fetch + convert the local complete Étude when running under Vite dev
 * and the ignored MXL is present. Returns null otherwise (production / missing file).
 *
 * Does not inject the M0–M5 playing-copy sample — that seeds userFinger once via
 * etudePersistence / IndexedDB so reloads preserve clears and explicit 0s.
 * MusicXML digits land on originalFinger during convert.
 */
export async function loadLocalEtudeComplete(): Promise<Song | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const res = await fetch(DEV_ETUDE_MXL_URL);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const loaded = await loadMusicXmlText(bytes);
    const score = interpretMusicXml(loaded.xmlText);
    const { song } = convertMusicXmlScoreToSong(score, {
      preview: false,
      songId: ETUDE_COMPLETE_SONG_ID,
      pageLayout: 'a4-portrait',
    });
    return song;
  } catch {
    return null;
  }
}

/** @deprecated Prefer loadLocalEtudeComplete — G4 opens the full score by default. */
export async function loadLocalEtudeOpeningPreview(): Promise<Song | null> {
  return loadLocalEtudeComplete();
}
