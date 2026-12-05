/**
 * Local-development Étude opening preview — loads the ignored MXL via a Vite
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

export const ETUDE_PREVIEW_SONG_ID = 'chopin-etude-op10-no3-m0-m1-preview';

/** Song Library menu label for the in-memory Étude opening preview. */
export const ETUDE_PREVIEW_LIBRARY_LABEL = 'Chopin — Étude Op. 10 No. 3 — M0–M1 preview';

/**
 * Fetch + convert the local Étude M0–M1 preview when running under Vite dev
 * and the ignored MXL is present. Returns null otherwise (production / missing file).
 */
export async function loadLocalEtudeOpeningPreview(): Promise<Song | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const res = await fetch(DEV_ETUDE_MXL_URL);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const loaded = await loadMusicXmlText(bytes);
    const score = interpretMusicXml(loaded.xmlText);
    const { song } = convertMusicXmlScoreToSong(score, {
      openingMeasureCount: 2,
      preview: true,
      songId: ETUDE_PREVIEW_SONG_ID,
    });
    return song;
  } catch {
    return null;
  }
}
