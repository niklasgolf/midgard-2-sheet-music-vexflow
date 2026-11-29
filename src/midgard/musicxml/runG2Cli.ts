/**
 * CLI entry for Phase G2 verification.
 * Built with `tsc -p tsconfig.musicxml.json` then run via `node dist-musicxml/runG2Cli.js`.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { runG2Verification } from './g2Verification';

async function main(): Promise<void> {
  const root = process.cwd();
  const mxlPath = path.join(
    root,
    'mxl-files',
    'f-chopin-etude-in-e-major-op10-no3-tristesse.mxl'
  );
  if (!fs.existsSync(mxlPath)) {
    console.error(`MXL not found: ${mxlPath}`);
    process.exit(2);
  }
  const bytes = new Uint8Array(fs.readFileSync(mxlPath));
  const { results, score, measure0Dump, measure1Dump } = await runG2Verification(bytes);

  console.log('=== Phase G2 MusicXML verification ===\n');
  console.log(`Title: ${score.title}`);
  console.log(`Composer: ${score.composer}`);
  console.log(`Parts: ${score.parts.length}; measures: ${score.parts[0]?.measures.length}`);
  console.log(`Unsupported (recorded): ${score.unsupportedSummary.join(', ') || '(none)'}\n`);

  console.log('--- Measure 0 ---');
  console.log(measure0Dump);
  console.log('\n--- Measure 1 ---');
  console.log(measure1Dump);
  console.log('\n--- Checks ---');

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
