/**
 * Write Étude M0–M1 preview Song JSON for the Type B engraving browser preview.
 * Reads the local (gitignored) MXL; does not copy it into public/.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { convertMusicXmlScoreToSong } from './convert/toSong';
import { interpretMusicXml } from './interpret';
import { loadMusicXmlText } from './mxl';
import { cloneSong } from '../song/serialize';

async function main(): Promise<void> {
  const root = process.cwd();
  const mxlPath = path.join(
    root,
    'mxl-files',
    'f-chopin-etude-in-e-major-op10-no3-tristesse.mxl'
  );
  if (!fs.existsSync(mxlPath)) {
    console.error(`Étude MXL not found at ${mxlPath}`);
    console.error('Place the file locally (gitignored) and re-run.');
    process.exit(2);
  }

  const bytes = new Uint8Array(fs.readFileSync(mxlPath));
  const loaded = await loadMusicXmlText(bytes);
  const score = interpretMusicXml(loaded.xmlText);
  const { song, diagnostics } = convertMusicXmlScoreToSong(score, {
    openingMeasureCount: 2,
    preview: true,
    now: new Date().toISOString(),
  });

  const outDir = path.join(root, 'verification', '.generated');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'etude-m0-m1-song.json');
  fs.writeFileSync(outPath, JSON.stringify(cloneSong(song), null, 2), 'utf8');

  const openTies = diagnostics.filter((d) => d.code === 'open-tie').length;
  console.log('Wrote Étude preview Song for Type B engraving:');
  console.log(`  ${outPath}`);
  console.log(`  id=${song.header.id}`);
  console.log(`  measure0=${song.music.measure0.kind}`);
  console.log(`  open-tie diagnostics=${openTies}`);
  console.log('');
  console.log('Inspect in the browser:');
  console.log('  npm run dev');
  console.log('  open http://localhost:5173/verification/g3-typeb.html');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
