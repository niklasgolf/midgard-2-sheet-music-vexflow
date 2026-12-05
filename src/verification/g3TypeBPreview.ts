/**
 * Temporary browser verification for Phase G3 Type B traditional engraving.
 * Not wired into production main.ts / Song Library.
 */

import { ensureBravuraReady } from '../midgard/engine';
import { engraveSong } from '../midgard/engraving';
import {
  SYNTHETIC_TYPE_B_MUSICXML,
  parseEasyScoreVoice,
} from '../midgard/musicxml/g3Verification';
import { convertMusicXmlScoreToSong } from '../midgard/musicxml/convert';
import { interpretMusicXml } from '../midgard/musicxml/interpret';
import { buildBalladeSong, songFromJson, type Song } from '../midgard/song';
import { Tables } from '../midgard/engine/tables';

interface Check {
  ok: boolean;
  message: string;
}

function pass(message: string): Check {
  return { ok: true, message: `PASS ${message}` };
}

function fail(message: string): Check {
  return { ok: false, message: `FAIL ${message}` };
}

function eighthTicks(): number {
  return Tables.RESOLUTION / 8;
}

function quarterTicks(): number {
  return Tables.RESOLUTION / 4;
}

function inspectTypeBEtude(song: Song, measures: ReturnType<typeof engraveSong>['measures']): Check[] {
  const out: Check[] = [];
  const m0 = measures.find((m) => m.measureNumber === 0);
  const m1 = measures.find((m) => m.measureNumber === 1);
  out.push(m0 ? pass('Étude engraved Measure 0') : fail('Étude missing Measure 0'));
  out.push(m1 ? pass('Étude engraved Measure 1') : fail('Étude missing Measure 1'));
  if (!m0 || !m1) return out;

  out.push(
    song.music.measure0.kind === 'anacrusis'
      ? pass('Étude Song policy is anacrusis')
      : fail(`policy=${song.music.measure0.kind}`)
  );

  const treble = song.music.composition.staves.find((s) => s.id === 'treble')!;
  const bass = song.music.composition.staves.find((s) => s.id === 'bass')!;
  out.push(treble.key === 'E' ? pass('Étude key E') : fail(`key=${treble.key}`));
  out.push(treble.time === '2/4' ? pass('Étude displayed meter 2/4') : fail(`time=${treble.time}`));
  out.push(treble.measures[0]?.span === '1/8' ? pass('Étude M0 span 1/8') : fail(`span=${treble.measures[0]?.span}`));

  const m0rh = parseEasyScoreVoice(String(treble.measures[0]!.voices[0]!.notes));
  const m0lh = parseEasyScoreVoice(String(bass.measures[0]!.voices[0]!.notes));
  out.push(
    m0rh[0]?.keys[0] === 'B3' && m0rh[0]?.duration === '8'
      ? pass('Étude M0 Song RH is B3/8')
      : fail(`M0 RH ${JSON.stringify(m0rh[0])}`)
  );
  out.push(
    m0lh[0]?.rest && m0lh[0]?.duration === '8'
      ? pass('Étude M0 Song LH is eighth rest')
      : fail(`M0 LH ${JSON.stringify(m0lh[0])}`)
  );

  out.push(
    Math.abs((m0.durationTicks ?? 0) - eighthTicks()) < 1
      ? pass(`Étude M0 voice ticks ≈ eighth (${m0.durationTicks})`)
      : fail(`Étude M0 ticks=${m0.durationTicks} expected ${eighthTicks()}`)
  );
  out.push(
    (m0.noteIds?.length ?? 0) >= 2
      ? pass(`Étude M0 note ids present (${m0.noteIds?.length})`)
      : fail('Étude M0 missing note ids')
  );
  out.push(
    m1.voices && m1.voices.length >= 4
      ? pass(`Étude M1 has ${m1.voices.length} engraved voices`)
      : fail(`Étude M1 voices=${m1.voices?.length}`)
  );

  const svg0 = m0.host.element.querySelector('svg');
  const svg1 = m1.host.element.querySelector('svg');
  out.push(svg0 ? pass('Étude M0 has one SVG') : fail('Étude M0 SVG missing'));
  out.push(svg1 ? pass('Étude M1 has one SVG') : fail('Étude M1 SVG missing'));
  return out;
}

function inspectSynthetic(song: Song, measures: ReturnType<typeof engraveSong>['measures']): Check[] {
  const out: Check[] = [];
  const m0 = measures.find((m) => m.measureNumber === 0);
  out.push(m0 ? pass('synthetic engraved Measure 0') : fail('synthetic missing Measure 0'));
  if (!m0) return out;
  const treble = song.music.composition.staves.find((s) => s.id === 'treble')!;
  out.push(treble.time === '3/4' ? pass('synthetic displayed meter 3/4') : fail(`time=${treble.time}`));
  out.push(treble.measures[0]?.span === '1/4' ? pass('synthetic span 1/4') : fail(`span=${treble.measures[0]?.span}`));
  out.push(
    Math.abs((m0.durationTicks ?? 0) - quarterTicks()) < 1
      ? pass(`synthetic M0 ticks ≈ quarter (${m0.durationTicks})`)
      : fail(`synthetic M0 ticks=${m0.durationTicks}`)
  );
  return out;
}

function inspectBallade(measures: ReturnType<typeof engraveSong>['measures']): Check[] {
  const out: Check[] = [];
  const m0 = measures.find((m) => m.measureNumber === 0);
  const m1 = measures.find((m) => m.measureNumber === 1);
  out.push(m0 && m1 ? pass('Ballade Type A engraved M0+M1') : fail('Ballade engraving incomplete'));
  out.push(
    (m0?.durationTicks ?? -1) === 0
      ? pass('Ballade M0 has no voice ticks (signatures-only)')
      : fail(`Ballade M0 ticks=${m0?.durationTicks}`)
  );
  return out;
}

async function loadEtudeSong(): Promise<Song | null> {
  try {
    const res = await fetch('/verification/.generated/etude-m0-m1-song.json');
    if (!res.ok) return null;
    const text = await res.text();
    return songFromJson(text);
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const reportEl = document.getElementById('report')!;
  const checks: Check[] = [];

  await ensureBravuraReady();

  // Ballade Type A regression
  const balladeHost = document.getElementById('ballade')!;
  const balladeSong = buildBalladeSong();
  const ballade = engraveSong(balladeSong, { parent: balladeHost, maxOrdinaryMeasure: 1 });
  checks.push(...inspectBallade(ballade.measures));

  // Synthetic Type B from inline MusicXML (no MXL file)
  const syntheticHost = document.getElementById('synthetic')!;
  const synthScore = interpretMusicXml(SYNTHETIC_TYPE_B_MUSICXML);
  const { song: synthSong } = convertMusicXmlScoreToSong(synthScore, {
    openingMeasureCount: 2,
    preview: true,
    now: '2026-01-01T00:00:00.000Z',
    songId: 'synthetic-type-b-preview',
  });
  const synth = engraveSong(synthSong, { parent: syntheticHost, maxOrdinaryMeasure: 1 });
  checks.push(...inspectSynthetic(synthSong, synth.measures));

  // Étude from generated Song JSON (MXL never in public/)
  const etudeHost = document.getElementById('etude')!;
  const etudeSong = await loadEtudeSong();
  if (!etudeSong) {
    checks.push(
      fail(
        'Étude Song JSON missing — run `npm run verify:g3:typeb-data` then reload (MXL stays outside public/)'
      )
    );
    etudeHost.textContent = 'Étude preview data not generated yet.';
  } else {
    const etude = engraveSong(etudeSong, { parent: etudeHost, maxOrdinaryMeasure: 1 });
    checks.push(...inspectTypeBEtude(etudeSong, etude.measures));
  }

  const failed = checks.filter((c) => !c.ok).length;
  const lines = [
    '=== G3 Type B traditional engraving checks ===',
    ...checks.map((c) => c.message),
    '',
    `${checks.length - failed} passed, ${failed} failed, ${checks.length} total`,
  ];
  reportEl.innerHTML = lines
    .map((l) => {
      const cls = l.startsWith('PASS') ? 'ok' : l.startsWith('FAIL') ? 'fail' : '';
      return cls ? `<span class="${cls}">${l}</span>` : l;
    })
    .join('\n');

  (window as unknown as { __midgardG3TypeBVerification?: { checks: Check[]; failed: number } }).__midgardG3TypeBVerification =
    { checks, failed };

  console.log(lines.join('\n'));
}

main().catch((err) => {
  console.error(err);
  const reportEl = document.getElementById('report');
  if (reportEl) reportEl.textContent = String(err);
});
