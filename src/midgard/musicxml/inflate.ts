/**
 * Raw DEFLATE inflate without JSZip.
 * Uses the Compression Streams API (`DecompressionStream('deflate-raw')`),
 * available in modern browsers and Node.js 18+.
 */

export async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'DecompressionStream is not available. Cannot inflate ZIP deflate entries without JSZip.'
    );
  }
  // Copy into a plain ArrayBuffer-backed view: some runtimes reject SharedArrayBuffer views.
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}
