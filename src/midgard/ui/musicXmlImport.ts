/**
 * In-app MusicXML / MXL opening-preview import (in-memory Song for the traditional engraver).
 */

import { convertMusicXmlScoreToSong, ConversionError } from '../musicxml/convert';
import { interpretMusicXml } from '../musicxml/interpret';
import { loadMusicXmlText } from '../musicxml/mxl';
import type { Song } from '../song/types';

export interface MusicXmlImportOptions {
  /** Song Library toolbar row — import control is mounted beside the picker. */
  libraryRow: HTMLElement;
  /** Successful conversion — caller renders the Song (in memory only). */
  onImported: (song: Song) => void | Promise<void>;
  /** Conversion / file errors — caller keeps the current score visible. */
  onError: (message: string) => void;
}

export interface MusicXmlImportController {
  button: HTMLButtonElement;
  input: HTMLInputElement;
}

const OPENING_PREVIEW_MEASURES = 2;

async function fileToUint8Array(file: File): Promise<Uint8Array> {
  const buffer = await file.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Mount “Import MusicXML preview” next to the Song Library picker.
 */
export function mountMusicXmlImport(options: MusicXmlImportOptions): MusicXmlImportController {
  const wrap = document.createElement('div');
  wrap.className = 'musicxml-import';

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.mxl,.musicxml,.xml,application/vnd.recordare.musicxml,application/xml,text/xml';
  input.className = 'musicxml-import-input';
  input.setAttribute('aria-label', 'Choose MusicXML or MXL file for opening preview');
  input.hidden = true;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'musicxml-import-button';
  button.textContent = 'Import MusicXML preview';
  button.title = 'Load a local .mxl or .musicxml file as an in-memory opening preview (first two measures)';

  const status = document.createElement('span');
  status.className = 'musicxml-import-status';
  status.setAttribute('aria-live', 'polite');

  button.addEventListener('click', () => {
    input.value = '';
    input.click();
  });

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    status.textContent = 'Importing…';
    status.dataset.state = 'busy';
    button.disabled = true;
    try {
      const bytes = await fileToUint8Array(file);
      const loaded = await loadMusicXmlText(bytes);
      const score = interpretMusicXml(loaded.xmlText);
      const { song } = convertMusicXmlScoreToSong(score, {
        openingMeasureCount: OPENING_PREVIEW_MEASURES,
        preview: true,
      });
      status.textContent = 'Preview loaded (in memory)';
      status.dataset.state = 'ok';
      await options.onImported(song);
    } catch (err) {
      const message =
        err instanceof ConversionError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);
      status.textContent = 'Import failed';
      status.dataset.state = 'error';
      options.onError(message);
    } finally {
      button.disabled = false;
    }
  });

  wrap.append(button, input, status);
  // Place immediately after the Song Library picker (before toolbar toggles).
  const picker = options.libraryRow.querySelector('.song-library-picker');
  if (picker?.nextSibling) {
    options.libraryRow.insertBefore(wrap, picker.nextSibling);
  } else {
    options.libraryRow.appendChild(wrap);
  }

  return { button, input };
}
