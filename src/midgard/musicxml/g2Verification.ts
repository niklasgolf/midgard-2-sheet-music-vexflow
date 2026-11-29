/**
 * Phase G2 automated verification (no extra test-runner dependency).
 * Invoked by `runG2Cli.ts` / `npm run verify:g2`.
 */

import { extractMusicXmlFromMxl, isZipBuffer, loadMusicXmlText } from './mxl';
import {
  findMeasureByNumber,
  interpretMusicXml,
  isTypeBAnacrusisCandidate,
} from './interpret';
import { R, durationFromMusicXml, rAdd, rEq, rToString, type Rational } from './rational';
import type { MusicXmlMeasureIR, MusicXmlNoteEventIR, MusicXmlScoreIR } from './types';
import { unzip } from './zip';
import { parseMusicXmlDocument } from './xmlDom';

export interface CheckResult {
  ok: boolean;
  message: string;
}

function pass(message: string): CheckResult {
  return { ok: true, message: `ok: ${message}` };
}

function fail(message: string): CheckResult {
  return { ok: false, message: `fail: ${message}` };
}

function pitchKey(e: MusicXmlNoteEventIR): string {
  if (e.kind === 'rest') return 'rest';
  const p = e.pitch!;
  let acc = '';
  if (p.alter === 1) acc = '#';
  else if (p.alter === -1) acc = 'b';
  else if (p.alter === 2) acc = '##';
  else if (p.alter === -2) acc = 'bb';
  else if (p.alter !== 0) acc = (p.alter > 0 ? '+' : '') + String(p.alter);
  return `${p.step}${acc}${p.octave}`;
}

function eventSummary(e: MusicXmlNoteEventIR): string {
  return (
    `staff=${e.staff} voice=${e.voice} ${pitchKey(e)} ` +
    `onset=${rToString(e.onset)} dur=${rToString(e.duration)}` +
    (e.chord ? ' chord' : '') +
    (e.grace ? ' grace' : '') +
    (e.tieStart ? ' tieStart' : '') +
    (e.tieStop ? ' tieStop' : '') +
    (e.type ? ` type=${e.type}` : '')
  );
}

function expectRational(label: string, actual: Rational, expected: Rational): CheckResult {
  return rEq(actual, expected)
    ? pass(`${label} = ${rToString(expected)}`)
    : fail(`${label} = ${rToString(actual)}, expected ${rToString(expected)}`);
}

/** Synthetic MusicXML snippets for unit-style checks. */
export function syntheticFixtures(): Record<string, string> {
  return {
    simple: `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note>
      <note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note>
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>eighth</type></note>
      <note><rest/><duration>1</duration><voice>1</voice><type>eighth</type></note>
      <backup><duration>4</duration></backup>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>half</type><staff>1</staff></note>
    </measure>
  </part>
</score-partwise>`,

    divisionsChange: `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions>
        <time><beats>2</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>
    </measure>
    <measure number="2">
      <attributes><divisions>4</divisions></attributes>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`,

    grace: `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions>
        <time><beats>1</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note><grace slash="yes"/><pitch><step>A</step><alter>1</alter><octave>4</octave></pitch><voice>1</voice><type>eighth</type></note>
      <note><pitch><step>B</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`,

    tuplet: `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>12</divisions>
        <time><beats>1</beats><beat-type>8</beat-type></time>
        <clef><sign>F</sign><line>4</line></clef>
      </attributes>
      <note><pitch><step>E</step><octave>3</octave></pitch><duration>2</duration><voice>1</voice><type>16th</type>
        <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>
      <note><pitch><step>F</step><alter>1</alter><octave>3</octave></pitch><duration>2</duration><voice>1</voice><type>16th</type>
        <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>
      <note><pitch><step>E</step><octave>3</octave></pitch><duration>2</duration><voice>1</voice><type>16th</type>
        <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>
    </measure>
  </part>
</score-partwise>`,

    forward: `<?xml version="1.0"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions>
        <time><beats>2</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <forward><duration>2</duration></forward>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`,

    invalid: `<?xml version="1.0"?><not-music></not-music>`,
  };
}

export function verifyRationalHelpers(): CheckResult[] {
  const out: CheckResult[] = [];
  out.push(
    rEq(durationFromMusicXml(12, 12), R(1, 4))
      ? pass('durationFromMusicXml(12,12) = 1/4')
      : fail('durationFromMusicXml(12,12)')
  );
  out.push(
    rEq(durationFromMusicXml(6, 12), R(1, 8))
      ? pass('durationFromMusicXml(6,12) = 1/8')
      : fail('durationFromMusicXml(6,12)')
  );
  out.push(
    rEq(durationFromMusicXml(3, 12), R(1, 16))
      ? pass('durationFromMusicXml(3,12) = 1/16')
      : fail('durationFromMusicXml(3,12)')
  );
  out.push(
    rEq(durationFromMusicXml(2, 12), R(1, 24))
      ? pass('durationFromMusicXml(2,12) = 1/24 (triplet 16th under divisions=12)')
      : fail('durationFromMusicXml(2,12)')
  );
  out.push(
    rEq(durationFromMusicXml(1, 1), R(1, 4))
      ? pass('divisions change: duration 1 with divisions 1 = quarter')
      : fail('divisions=1 mapping')
  );
  out.push(
    rEq(durationFromMusicXml(4, 4), R(1, 4))
      ? pass('divisions=4: duration 4 = quarter')
      : fail('divisions=4 mapping')
  );
  return out;
}

export function verifySyntheticScores(): CheckResult[] {
  const out: CheckResult[] = [];
  const fixtures = syntheticFixtures();

  // Chord + backup + multi-voice
  {
    const score = interpretMusicXml(fixtures.simple!);
    const m = score.parts[0]!.measures[0]!;
    out.push(expectRational('simple timelineEnd', m.timelineEnd, R(1, 2)));
    const chordMembers = m.events.filter((e) => e.chord);
    out.push(
      chordMembers.length === 1 && rEq(chordMembers[0]!.onset, R(0, 1))
        ? pass('chord member shares onset 0/1')
        : fail('chord onset')
    );
    const voice2 = m.events.filter((e) => e.voice === '2');
    out.push(
      voice2.length === 1 && rEq(voice2[0]!.onset, R(0, 1)) && rEq(voice2[0]!.duration, R(1, 2))
        ? pass('backup realigns voice 2 to measure start with half note')
        : fail(`backup/voice2 ${voice2.map(eventSummary).join(' | ')}`)
    );
  }

  // Divisions change between measures
  {
    const score = interpretMusicXml(fixtures.divisionsChange!);
    const m1 = score.parts[0]!.measures[0]!;
    const m2 = score.parts[0]!.measures[1]!;
    out.push(expectRational('m1 quarter with divisions=1', m1.events[0]!.duration, R(1, 4)));
    out.push(expectRational('m2 quarter with divisions=4', m2.events[0]!.duration, R(1, 4)));
    out.push(
      m1.events[0]!.divisions === 1 && m2.events[0]!.divisions === 4
        ? pass('per-note divisions reflect attributes changes')
        : fail('divisions field on events')
    );
  }

  // Grace does not advance timeline
  {
    const score = interpretMusicXml(fixtures.grace!);
    const m = score.parts[0]!.measures[0]!;
    out.push(
      m.events[0]!.grace && rEq(m.events[0]!.onset, R(0, 1))
        ? pass('grace note at onset 0')
        : fail('grace onset')
    );
    out.push(
      rEq(m.events[1]!.onset, R(0, 1))
        ? pass('principal note still at onset 0 after grace')
        : fail(`principal onset ${rToString(m.events[1]!.onset)}`)
    );
    out.push(expectRational('grace measure timelineEnd', m.timelineEnd, R(1, 4)));
  }

  // Tuplet absolute durations sum to eighth
  {
    const score = interpretMusicXml(fixtures.tuplet!);
    const m = score.parts[0]!.measures[0]!;
    out.push(expectRational('tuplet measure = 1/8', m.timelineEnd, R(1, 8)));
    out.push(
      m.events.every((e) => e.timeModification?.actualNotes === 3 && e.timeModification.normalNotes === 2)
        ? pass('tuplet time-modification preserved on events')
        : fail('tuplet time-modification missing')
    );
  }

  // Forward
  {
    const score = interpretMusicXml(fixtures.forward!);
    const m = score.parts[0]!.measures[0]!;
    out.push(
      rEq(m.events[0]!.onset, R(1, 4))
        ? pass('forward advances cursor by quarter before note')
        : fail(`forward onset ${rToString(m.events[0]!.onset)}`)
    );
    out.push(expectRational('forward measure timelineEnd', m.timelineEnd, R(1, 2)));
  }

  // Invalid root
  {
    try {
      interpretMusicXml(fixtures.invalid!);
      out.push(fail('invalid root should throw'));
    } catch {
      out.push(pass('invalid / unsupported root rejected'));
    }
  }

  // Malformed XML
  {
    const doc = parseMusicXmlDocument('<score-partwise><part>');
    out.push(doc.parseError || !doc.documentElement ? pass('malformed XML reported') : fail('malformed XML accepted'));
  }

  return out;
}

export function verifyMeasure0(score: MusicXmlScoreIR): CheckResult[] {
  const out: CheckResult[] = [];
  const m0 = findMeasureByNumber(score, '0');
  if (!m0) return [fail('Measure 0 not found')];

  out.push(m0.implicit ? pass('Measure 0 has implicit="yes"') : fail('Measure 0 not implicit'));
  out.push(
    isTypeBAnacrusisCandidate(m0)
      ? pass('Measure 0 identified as Type B anacrusis candidate')
      : fail('Measure 0 not classified as Type B anacrusis')
  );

  const attrs = m0.attributes[0];
  if (!attrs) return [...out, fail('Measure 0 has no attributes')];
  out.push(attrs.divisions === 12 ? pass('M0 divisions=12') : fail(`M0 divisions=${attrs.divisions}`));
  out.push(attrs.keyFifths === 4 ? pass('M0 key fifths=4 (E major)') : fail(`M0 fifths=${attrs.keyFifths}`));
  out.push(
    attrs.timeBeats === 2 && attrs.timeBeatType === 4
      ? pass('M0 time signature 2/4')
      : fail(`M0 time ${attrs.timeBeats}/${attrs.timeBeatType}`)
  );
  out.push(attrs.staves === 2 ? pass('M0 staves=2') : fail(`M0 staves=${attrs.staves}`));
  const clef1 = attrs.clefs.find((c) => c.staff === 1);
  const clef2 = attrs.clefs.find((c) => c.staff === 2);
  out.push(
    clef1?.sign === 'G' && clef1.line === 2 ? pass('M0 staff1 clef G2') : fail('M0 treble clef')
  );
  out.push(
    clef2?.sign === 'F' && clef2.line === 4 ? pass('M0 staff2 clef F4') : fail('M0 bass clef')
  );

  out.push(expectRational('M0 timelineEnd (pickup)', m0.timelineEnd, R(1, 8)));

  const sounding = m0.events.filter((e) => !e.grace);
  out.push(
    sounding.length === 2 ? pass('M0 has 2 sounding events') : fail(`M0 events=${sounding.length}`)
  );
  const rh = sounding.find((e) => e.staff === 1 && e.voice === '1');
  const lh = sounding.find((e) => e.staff === 2);
  out.push(
    rh &&
      rh.kind === 'note' &&
      rh.pitch?.step === 'B' &&
      rh.pitch.alter === 0 &&
      rh.pitch.octave === 3 &&
      rEq(rh.duration, R(1, 8)) &&
      rEq(rh.onset, R(0, 1))
      ? pass('M0 RH: B3 eighth at onset 0')
      : fail(`M0 RH ${rh ? eventSummary(rh) : 'missing'}`)
  );
  out.push(
    lh &&
      lh.kind === 'rest' &&
      rEq(lh.duration, R(1, 8)) &&
      rEq(lh.onset, R(0, 1))
      ? pass('M0 LH: eighth rest at onset 0')
      : fail(`M0 LH ${lh ? eventSummary(lh) : 'missing'}`)
  );

  return out;
}

function expectEvent(
  e: MusicXmlNoteEventIR | undefined,
  spec: {
    staff: number;
    voice: string;
    pitch?: string;
    rest?: boolean;
    onset: Rational;
    duration: Rational;
    chord?: boolean;
    tieStart?: boolean;
  }
): CheckResult {
  if (!e) return fail(`missing event staff=${spec.staff} voice=${spec.voice}`);
  const bits: string[] = [];
  if (e.staff !== spec.staff) bits.push(`staff ${e.staff}`);
  if (e.voice !== spec.voice) bits.push(`voice ${e.voice}`);
  if (spec.rest) {
    if (e.kind !== 'rest') bits.push('not rest');
  } else if (spec.pitch && pitchKey(e) !== spec.pitch) bits.push(`pitch ${pitchKey(e)}`);
  if (!rEq(e.onset, spec.onset)) bits.push(`onset ${rToString(e.onset)}`);
  if (!rEq(e.duration, spec.duration)) bits.push(`dur ${rToString(e.duration)}`);
  if (!!spec.chord !== e.chord) bits.push(`chord=${e.chord}`);
  if (spec.tieStart && !e.tieStart) bits.push('missing tieStart');
  return bits.length === 0
    ? pass(eventSummary(e))
    : fail(`event mismatch (${bits.join(', ')}): ${eventSummary(e)}`);
}

export function verifyMeasure1(score: MusicXmlScoreIR): CheckResult[] {
  const out: CheckResult[] = [];
  const m1 = findMeasureByNumber(score, '1');
  if (!m1) return [fail('Measure 1 not found')];

  out.push(expectRational('M1 timelineEnd (2/4)', m1.timelineEnd, R(1, 2)));
  out.push(
    m1.implicit ? fail('M1 unexpectedly implicit') : pass('M1 is a full ordinary measure')
  );

  const byVoice = (staff: number, voice: string) =>
    m1.events.filter((e) => e.staff === staff && e.voice === voice && !e.grace);

  const v1 = byVoice(1, '1');
  const v2 = byVoice(1, '2');
  const v5 = byVoice(2, '5');
  const v6 = byVoice(2, '6');

  out.push(v1.length === 5 ? pass('M1 voice 1 has 5 events (4 notes + chord member)') : fail(`v1 n=${v1.length}`));
  out.push(v2.length === 8 ? pass('M1 voice 2 has 8 sixteenth notes') : fail(`v2 n=${v2.length}`));
  out.push(v5.length === 6 ? pass('M1 voice 5 has 6 events') : fail(`v5 n=${v5.length}`));
  out.push(v6.length === 2 ? pass('M1 voice 6 has 2 quarter notes') : fail(`v6 n=${v6.length}`));

  // Voice 1 sequence from G1 / MusicXML
  out.push(expectEvent(v1[0], { staff: 1, voice: '1', pitch: 'E4', onset: R(0, 1), duration: R(1, 8) }));
  out.push(expectEvent(v1[1], { staff: 1, voice: '1', pitch: 'D#4', onset: R(1, 8), duration: R(1, 16) }));
  out.push(expectEvent(v1[2], { staff: 1, voice: '1', pitch: 'E4', onset: R(3, 16), duration: R(1, 16) }));
  out.push(
    expectEvent(v1[3], {
      staff: 1,
      voice: '1',
      pitch: 'D#4',
      onset: R(1, 4),
      duration: R(1, 4),
      tieStart: true,
    })
  );
  out.push(
    expectEvent(v1[4], {
      staff: 1,
      voice: '1',
      pitch: 'F#4',
      onset: R(1, 4),
      duration: R(1, 4),
      chord: true,
      tieStart: true,
    })
  );

  // Voice 2: eight 16ths from 0
  const v2Pitches = ['G#3', 'B3', 'G#3', 'B3', 'A3', 'B3', 'A3', 'B3'];
  v2Pitches.forEach((p, i) => {
    out.push(
      expectEvent(v2[i], {
        staff: 1,
        voice: '2',
        pitch: p,
        onset: R(i, 16),
        duration: R(1, 16),
      })
    );
  });

  // Voice 5
  out.push(expectEvent(v5[0], { staff: 2, voice: '5', pitch: 'E2', onset: R(0, 1), duration: R(1, 16) }));
  out.push(expectEvent(v5[1], { staff: 2, voice: '5', pitch: 'B2', onset: R(1, 16), duration: R(1, 8) }));
  out.push(expectEvent(v5[2], { staff: 2, voice: '5', pitch: 'B2', onset: R(3, 16), duration: R(1, 16) }));
  out.push(expectEvent(v5[3], { staff: 2, voice: '5', pitch: 'B1', onset: R(1, 4), duration: R(1, 16) }));
  out.push(expectEvent(v5[4], { staff: 2, voice: '5', pitch: 'B2', onset: R(5, 16), duration: R(1, 8) }));
  out.push(expectEvent(v5[5], { staff: 2, voice: '5', pitch: 'B2', onset: R(7, 16), duration: R(1, 16) }));

  // Voice 6
  out.push(expectEvent(v6[0], { staff: 2, voice: '6', pitch: 'E2', onset: R(0, 1), duration: R(1, 4) }));
  out.push(expectEvent(v6[1], { staff: 2, voice: '6', pitch: 'B1', onset: R(1, 4), duration: R(1, 4) }));

  // All voices fill the measure (last event onset + duration = 1/2)
  for (const [label, events] of [
    ['v1', v1],
    ['v2', v2],
    ['v5', v5],
    ['v6', v6],
  ] as const) {
    const last = events[events.length - 1]!;
    const end = rAdd(last.onset, last.duration);
    out.push(
      rEq(end, R(1, 2))
        ? pass(`${label} ends at 1/2`)
        : fail(`${label} end ${rToString(end)}`)
    );
  }

  return out;
}

export function formatMeasureDump(measure: MusicXmlMeasureIR): string {
  const lines: string[] = [
    `measure number=${measure.number} implicit=${measure.implicit} timelineEnd=${rToString(measure.timelineEnd)}`,
  ];
  for (const a of measure.attributes) {
    lines.push(
      `  attributes@${rToString(a.at)} divisions=${a.divisions} keyFifths=${a.keyFifths} time=${a.timeBeats}/${a.timeBeatType} staves=${a.staves}`
    );
    for (const c of a.clefs) {
      lines.push(`    clef staff=${c.staff} ${c.sign}/${c.line}`);
    }
  }
  for (const e of measure.events) {
    lines.push(`  ${eventSummary(e)}`);
  }
  return lines.join('\n');
}

export async function verifyMxlExtraction(mxlBytes: Uint8Array): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  out.push(isZipBuffer(mxlBytes) ? pass('MXL buffer recognized as ZIP') : fail('MXL not ZIP'));
  const extracted = await extractMusicXmlFromMxl(mxlBytes);
  out.push(
    extracted.rootfilePath === 'score.xml'
      ? pass(`MXL rootfile resolved to ${extracted.rootfilePath}`)
      : fail(`unexpected rootfile ${extracted.rootfilePath}`)
  );
  out.push(
    extracted.xmlText.includes('score-partwise')
      ? pass('extracted XML contains score-partwise')
      : fail('extracted XML missing score-partwise')
  );
  out.push(
    extracted.entryPaths.includes('META-INF/container.xml')
      ? pass('archive lists META-INF/container.xml')
      : fail('container.xml missing from entry list')
  );

  // Round-trip unzip entry count
  const map = await unzip(mxlBytes);
  out.push(map.size === 2 ? pass('unzip yields 2 files') : fail(`unzip size=${map.size}`));

  // loadMusicXmlText path
  const loaded = await loadMusicXmlText(mxlBytes);
  out.push(loaded.fromMxl ? pass('loadMusicXmlText detects MXL') : fail('loadMusicXmlText fromMxl'));

  // Uncompressed MusicXML path
  const encoder = new TextEncoder();
  const plain = await loadMusicXmlText(encoder.encode(extracted.xmlText));
  out.push(!plain.fromMxl ? pass('plain MusicXML bytes parse without ZIP') : fail('plain treated as MXL'));

  return out;
}

export async function runG2Verification(mxlBytes: Uint8Array): Promise<{
  results: CheckResult[];
  score: MusicXmlScoreIR;
  measure0Dump: string;
  measure1Dump: string;
}> {
  const results: CheckResult[] = [];
  results.push(...verifyRationalHelpers());
  results.push(...verifySyntheticScores());
  results.push(...(await verifyMxlExtraction(mxlBytes)));

  const extracted = await extractMusicXmlFromMxl(mxlBytes);
  const score = interpretMusicXml(extracted.xmlText);
  results.push(
    score.parts[0] && score.parts[0].measures.length === 78
      ? pass(`Étude part has ${score.parts[0].measures.length} measures`)
      : fail(`measure count ${score.parts[0]?.measures.length}`)
  );
  results.push(
    score.version === '3.1' ? pass('MusicXML version 3.1') : fail(`version ${score.version}`)
  );
  results.push(
    (score.title ?? '').includes('Étude') || (score.title ?? '').includes('Etude')
      ? pass(`title: ${score.title}`)
      : fail(`title ${score.title}`)
  );
  results.push(
    (score.composer ?? '').includes('Chopin')
      ? pass(`composer: ${score.composer}`)
      : fail(`composer ${score.composer}`)
  );

  results.push(...verifyMeasure0(score));
  results.push(...verifyMeasure1(score));

  const m0 = findMeasureByNumber(score, '0')!;
  const m1 = findMeasureByNumber(score, '1')!;
  return {
    results,
    score,
    measure0Dump: formatMeasureDump(m0),
    measure1Dump: formatMeasureDump(m1),
  };
}
