/**
 * CLI entry for Phase G3 verification (IR → Song conversion).
 * Built with `tsc -p tsconfig.musicxml.json` then run via node.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { runG3Verification, summarizeSongVoices } from './g3Verification';

async function main(): Promise<void> {
  const root = process.cwd();
  const mxlPath = path.join(
    root,
    'mxl-files',
    'f-chopin-etude-in-e-major-op10-no3-tristesse.mxl'
  );
  const mxlBytes = fs.existsSync(mxlPath)
    ? new Uint8Array(fs.readFileSync(mxlPath))
    : null;

  const { results, etudeAvailable, song, diagnostics } = await runG3Verification(mxlBytes);

  console.log('=== Phase G3 MusicXML → Song verification ===\n');
  if (!etudeAvailable) {
    console.log('Étude MXL: NOT FOUND — synthetic + Type A checks still ran.\n');
  } else {
    console.log(`Étude MXL: ${mxlPath}`);
    if (song) {
      console.log(`Song id: ${song.header.id}`);
      console.log(`Song title: ${song.header.title}`);
      console.log(`measure0: ${song.music.measure0.kind}`);
      console.log(`Open-tie diagnostics: ${diagnostics.filter((d) => d.code === 'open-tie').length}`);
      console.log('\n--- Converted Song (voices) ---');
      console.log(summarizeSongVoices(song));
    }
    console.log('');
  }

  console.log('--- Checks ---');
  let failed = 0;
  for (const r of results) {
    console.log(r.message);
    if (!r.ok) failed++;
  }
  console.log(`\n${results.length - failed} passed, ${failed} failed, ${results.length} total`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
