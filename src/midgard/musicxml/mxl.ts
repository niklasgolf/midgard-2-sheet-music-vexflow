/**
 * MXL (compressed MusicXML) extraction — independent of musical interpretation.
 *
 * Strategy studied from OSMD `Common/FileIO/Mxl.ts` (BSD-3-Clause, NOTICE-OSMD.md):
 * read META-INF/container.xml → rootfile full-path → load that entry.
 * Fallback: first *.musicxml, else first *.xml outside META-INF.
 */

import { unzip, ZipError, listZipPaths } from './zip';
import type { MxlExtractionResult } from './types';
import { parseMusicXmlDocument, textOf } from './xmlDom';

function decodeUtf8(data: Uint8Array): string {
  if (typeof TextDecoder === 'undefined') {
    throw new Error('No UTF-8 decoder available');
  }
  let s = new TextDecoder('utf-8').decode(data);
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return s;
}

function looksLikeXml(text: string): boolean {
  const t = text.trimStart();
  return t.startsWith('<');
}

/**
 * Resolve the score document path inside an already-unzipped MXL map.
 */
export function resolveMxlRootfilePath(
  paths: string[],
  containerXmlText: string | null
): { path: string; warnings: string[] } {
  const warnings: string[] = [];
  const normalized = new Map(paths.map((p) => [p.replace(/^\/+/, ''), p]));

  if (containerXmlText) {
    const doc = parseMusicXmlDocument(containerXmlText);
    if (doc.parseError) {
      warnings.push(`container.xml parse warning: ${doc.parseError}`);
    } else {
      const rootfile = doc.documentElement
        ?.element('rootfiles')
        ?.element('rootfile');
      // Also accept rootfile directly under container/rootfiles via elementsNamed
      const rootfiles = doc.documentElement?.element('rootfiles');
      const rf =
        rootfile ??
        rootfiles?.elementsNamed('rootfile')[0] ??
        doc.documentElement?.elementsNamed('rootfile')[0];
      const fullPath = rf?.getAttribute('full-path')?.replace(/^\/+/, '') ?? null;
      if (fullPath && normalized.has(fullPath)) {
        return { path: normalized.get(fullPath)!, warnings };
      }
      if (fullPath) {
        warnings.push(
          `container.xml names rootfile "${fullPath}" which is not in the archive`
        );
      } else {
        warnings.push('container.xml names no rootfile full-path');
      }
    }
  } else {
    warnings.push('META-INF/container.xml is missing');
  }

  const scoreFiles = paths.filter(
    (p) => !p.startsWith('META-INF/') && !p.startsWith('__MACOSX/')
  );
  const musicxml = scoreFiles.find((p) => p.toLowerCase().endsWith('.musicxml'));
  if (musicxml) {
    warnings.push(`Using fallback score file "${musicxml}"`);
    return { path: musicxml, warnings };
  }
  const xml = scoreFiles.find((p) => p.toLowerCase().endsWith('.xml'));
  if (xml) {
    warnings.push(`Using fallback score file "${xml}"`);
    return { path: xml, warnings };
  }
  throw new ZipError('MXL archive has no MusicXML score document');
}

/** Extract MusicXML text from an MXL (ZIP) byte buffer. */
export async function extractMusicXmlFromMxl(bytes: Uint8Array): Promise<MxlExtractionResult> {
  const entries = await unzip(bytes);
  const entryPaths = [...entries.keys()].sort();
  const container = entries.get('META-INF/container.xml');
  const containerText = container ? decodeUtf8(container.data) : null;
  const { path, warnings } = resolveMxlRootfilePath(entryPaths, containerText);
  const entry = entries.get(path);
  if (!entry) throw new ZipError(`Resolved rootfile "${path}" missing after unzip`);
  const xmlText = decodeUtf8(entry.data);
  if (!looksLikeXml(xmlText)) {
    throw new ZipError(`Rootfile "${path}" does not look like XML`);
  }
  return { rootfilePath: path, xmlText, entryPaths, warnings };
}

/** Peek ZIP entry names without full inflate of every file (central directory only). */
export function listMxlEntryPaths(bytes: Uint8Array): string[] {
  return listZipPaths(bytes);
}

/** True when the buffer begins with a ZIP local-file signature. */
export function isZipBuffer(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08)
  );
}

/**
 * Load MusicXML text from either an MXL ZIP buffer or a UTF-8 MusicXML buffer.
 */
export async function loadMusicXmlText(
  bytes: Uint8Array
): Promise<{ xmlText: string; fromMxl: boolean; rootfilePath: string | null; warnings: string[] }> {
  if (isZipBuffer(bytes)) {
    const extracted = await extractMusicXmlFromMxl(bytes);
    return {
      xmlText: extracted.xmlText,
      fromMxl: true,
      rootfilePath: extracted.rootfilePath,
      warnings: extracted.warnings,
    };
  }
  const xmlText = decodeUtf8(bytes);
  if (!looksLikeXml(xmlText)) {
    throw new Error('Buffer is neither a ZIP/MXL archive nor MusicXML text');
  }
  return { xmlText, fromMxl: false, rootfilePath: null, warnings: [] };
}

export { textOf };
