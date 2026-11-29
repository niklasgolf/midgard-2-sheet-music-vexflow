/**
 * Minimal ZIP reader for MusicXML `.mxl` containers.
 * Uses the End of Central Directory + central-directory records as authority
 * (local headers alone are insufficient when the data-descriptor bit is set).
 *
 * No JSZip dependency. Deflate via {@link inflateRaw}.
 */

import { inflateRaw } from './inflate';

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;
const GP_DATA_DESCRIPTOR = 0x0008;

export interface ZipEntry {
  path: string;
  data: Uint8Array;
  compressionMethod: number;
}

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipError';
  }
}

function readU16(view: DataView, o: number): number {
  return view.getUint16(o, true);
}

function readU32(view: DataView, o: number): number {
  return view.getUint32(o, true);
}

function findEocdOffset(bytes: Uint8Array): number {
  // EOCD is at least 22 bytes; comment may extend it. Search backwards for signature.
  const min = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= min; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      return i;
    }
  }
  throw new ZipError('ZIP End of Central Directory not found (not a ZIP / truncated archive)');
}

interface CentralRecord {
  path: string;
  compressionMethod: number;
  generalPurpose: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function decodePath(bytes: Uint8Array, utf8: boolean): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder(utf8 ? 'utf-8' : 'latin1').decode(bytes);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return s;
}

function readCentralDirectory(bytes: Uint8Array): CentralRecord[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocdOffset(bytes);
  const totalEntries = readU16(view, eocd + 10);
  const centralSize = readU32(view, eocd + 12);
  const centralOffset = readU32(view, eocd + 16);
  if (centralOffset + centralSize > bytes.length) {
    throw new ZipError('ZIP central directory extends past end of file');
  }

  const records: CentralRecord[] = [];
  let o = centralOffset;
  const end = centralOffset + centralSize;
  while (o + 46 <= end && records.length < totalEntries) {
    if (readU32(view, o) !== SIG_CENTRAL) {
      throw new ZipError(`Invalid central-directory signature at offset ${o}`);
    }
    const generalPurpose = readU16(view, o + 8);
    const compressionMethod = readU16(view, o + 10);
    const compressedSize = readU32(view, o + 20);
    const uncompressedSize = readU32(view, o + 24);
    const nameLen = readU16(view, o + 28);
    const extraLen = readU16(view, o + 30);
    const commentLen = readU16(view, o + 32);
    const localHeaderOffset = readU32(view, o + 42);
    const nameBytes = bytes.subarray(o + 46, o + 46 + nameLen);
    const path = decodePath(nameBytes, (generalPurpose & 0x0800) !== 0);
    records.push({
      path,
      compressionMethod,
      generalPurpose,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    o += 46 + nameLen + extraLen + commentLen;
  }
  if (records.length !== totalEntries) {
    throw new ZipError(`ZIP central directory entry count mismatch (${records.length} vs ${totalEntries})`);
  }
  return records;
}

async function readLocalPayload(
  bytes: Uint8Array,
  record: CentralRecord
): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const o = record.localHeaderOffset;
  if (o + 30 > bytes.length || readU32(view, o) !== SIG_LOCAL) {
    throw new ZipError(`Invalid local file header for "${record.path}"`);
  }
  const localGp = readU16(view, o + 6);
  const localMethod = readU16(view, o + 8);
  const nameLen = readU16(view, o + 26);
  const extraLen = readU16(view, o + 28);
  const dataStart = o + 30 + nameLen + extraLen;

  let compressedSize = record.compressedSize;
  let uncompressedSize = record.uncompressedSize;
  // Prefer central-directory sizes; if data descriptor was used, local sizes may be zero.
  if ((localGp & GP_DATA_DESCRIPTOR) !== 0 && compressedSize === 0) {
    throw new ZipError(
      `ZIP entry "${record.path}" uses a data descriptor but central directory has zero compressed size`
    );
  }
  if (localMethod !== record.compressionMethod) {
    // Trust central directory method, but warn via throw only on unknown methods below.
  }

  if (dataStart + compressedSize > bytes.length) {
    throw new ZipError(`ZIP entry "${record.path}" data extends past end of file`);
  }
  const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
  const method = record.compressionMethod;

  if (method === METHOD_STORE) {
    if (compressed.length !== uncompressedSize && uncompressedSize !== 0) {
      // Some archives leave uncompressedSize authoritative.
    }
    return compressed.slice();
  }
  if (method === METHOD_DEFLATE) {
    const out = await inflateRaw(compressed);
    if (uncompressedSize > 0 && out.length !== uncompressedSize) {
      throw new ZipError(
        `ZIP entry "${record.path}" inflated size ${out.length} ≠ declared ${uncompressedSize}`
      );
    }
    return out;
  }
  throw new ZipError(`Unsupported ZIP compression method ${method} for "${record.path}"`);
}

/**
 * Extract all file entries from a ZIP archive (directories skipped).
 */
export async function unzip(bytes: Uint8Array): Promise<Map<string, ZipEntry>> {
  if (bytes.length < 22) throw new ZipError('Buffer too small to be a ZIP archive');
  const records = readCentralDirectory(bytes);
  const map = new Map<string, ZipEntry>();
  for (const rec of records) {
    if (rec.path.endsWith('/')) continue;
    const data = await readLocalPayload(bytes, rec);
    map.set(rec.path, {
      path: rec.path,
      data,
      compressionMethod: rec.compressionMethod,
    });
  }
  return map;
}

export function listZipPaths(bytes: Uint8Array): string[] {
  return readCentralDirectory(bytes).map((r) => r.path).filter((p) => !p.endsWith('/'));
}
