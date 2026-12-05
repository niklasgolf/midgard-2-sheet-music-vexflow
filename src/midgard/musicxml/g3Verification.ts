/**
 * Phase G3 verification — MusicXML IR → validated Song (opening preview).
 * Synthetic checks run without the Étude MXL; Étude checks are optional when the file is present.
 */

import { maxOrdinaryMeasureInSong, validateMeasureRows } from '../song/measureRows';
import type { SerializableMeasureSpec, SerializableVoiceSpec, Song } from '../song/types';
import { SONG_SCHEMA_VERSION } from '../song/types';
import { validateSong } from '../song/validate';
import {
  ConversionError,
  convertMusicXmlScoreToSong,
  type ConversionDiagnostic,
} from './convert/toSong';
import { interpretMusicXml } from './interpret';
import { loadMusicXmlText } from './mxl';

export interface CheckResult {
  ok: boolean;
  message: string;
}

function pass(message: string): CheckResult {
  return { ok: true, message: `PASS ${message}` };
}

function fail(message: string): CheckResult {
  return { ok: false, message: `FAIL ${message}` };
}

/** Parsed EasyScore timed event from a converted voice string. */
export interface SongEvent {
  keys: string[];
  duration: string;
  rest: boolean;
  id: string;
}

function splitEasyScoreEvents(line: string): string[] {
  const events: string[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen--;
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket--;
    else if (ch === ',' && depthParen === 0 && depthBracket === 0) {
      events.push(line.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = line.slice(start).trim();
  if (last) events.push(last);
  return events;
}

export function parseEasyScoreVoice(notes: string): SongEvent[] {
  return splitEasyScoreEvents(notes).map((token) => {
    const idMatch = /id\s*=\s*"([^"]+)"/.exec(token);
    const id = idMatch?.[1] ?? '';
    const body = token.replace(/\[[^\]]*\]\s*$/, '').trim();
    const rest = /\/r$/.test(body) || /\/r\./.test(body);
    const chord = /^\(([^)]+)\)\/([^/]+)/.exec(body);
    if (chord) {
      return {
        keys: chord[1]!.trim().split(/\s+/),
        duration: chord[2]!.replace(/\/r$/, ''),
        rest: false,
        id,
      };
    }
    const single = /^([^/]+)\/([^/]+)(?:\/r)?/.exec(body);
    if (!single) throw new Error(`Cannot parse EasyScore token: ${token}`);
    return {
      keys: rest ? [] : [single[1]!],
      duration: single[2]!,
      rest,
      id,
    };
  });
}

function voiceEvents(measure: SerializableMeasureSpec, voiceIndex: number): SongEvent[] {
  const voice = measure.voices[voiceIndex] as SerializableVoiceSpec | undefined;
  if (!voice || typeof voice.notes !== 'string') return [];
  return parseEasyScoreVoice(voice.notes);
}

function expectSongEvent(
  e: SongEvent | undefined,
  spec: { keys?: string[]; rest?: boolean; duration: string; id?: string }
): CheckResult {
  if (!e) return fail(`missing Song event (expected ${JSON.stringify(spec)})`);
  const bits: string[] = [];
  if (spec.rest) {
    if (!e.rest) bits.push('not rest');
  } else if (spec.keys) {
    if (e.keys.join(' ') !== spec.keys.join(' ')) bits.push(`keys ${e.keys.join(' ')}`);
  }
  if (e.duration !== spec.duration) bits.push(`dur ${e.duration}`);
  if (spec.id && e.id !== spec.id) bits.push(`id ${e.id}`);
  return bits.length === 0
    ? pass(`Song event ${e.id || '(no id)'} ${spec.rest ? 'rest' : spec.keys?.join(' ')}/${spec.duration}`)
    : fail(`Song event mismatch (${bits.join(', ')}): ${JSON.stringify(e)}`);
}

/** Type A row-count regression: signatures-only + one ordinary measure → [[0,1]]. */
export function verifyTypeAMeasureRows(): CheckResult[] {
  const out: CheckResult[] = [];
  const song: Song = {
    header: {
      schemaVersion: SONG_SCHEMA_VERSION,
      id: 'type-a-row-fixture',
      title: 'Type A fixture',
      composer: 'midGard',
      instrument: 'piano',
      createdAt: '2026-01-01T00:00:00.000Z',
      modifiedAt: '2026-01-01T00:00:00.000Z',
      measureRows: [[0, 1]],
    },
    music: {
      measure0: { kind: 'signatures-only' },
      composition: {
        staves: [
          {
            id: 'treble',
            clef: 'treble',
            key: 'C',
            time: '4/4',
            measures: [{ voices: [{ notes: 'C5/w[id="r1-0-0"]' }] }],
          },
          {
            id: 'bass',
            clef: 'bass',
            key: 'C',
            time: '4/4',
            measures: [{ voices: [{ notes: 'C3/w[id="l1-0-0"]' }] }],
          },
        ],
      },
    },
  };
  out.push(
    maxOrdinaryMeasureInSong(song) === 1
      ? pass('Type A maxOrdinaryMeasureInSong === 1')
      : fail(`Type A maxOrdinary=${maxOrdinaryMeasureInSong(song)}`)
  );
  const rowIssues = validateMeasureRows(song.header.measureRows, maxOrdinaryMeasureInSong(song));
  out.push(
    rowIssues.length === 0
      ? pass('Type A measureRows [[0,1]] validates')
      : fail(`Type A rows: ${rowIssues.map((i) => i.message).join('; ')}`)
  );
  const v = validateSong(song);
  out.push(v.ok ? pass('Type A fixture validateSong ok') : fail(`Type A validateSong: ${v.issues.map((i) => i.message).join('; ')}`));
  return out;
}

/** Synthetic score: 3/4, quarter pickup, non-Étude voice numbers 10 / 20. */
export const SYNTHETIC_TYPE_B_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>Synthetic Type B Preview</work-title></work>
  <identification><creator type="composer">Verification</creator></identification>
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="0" implicit="yes">
      <attributes>
        <divisions>4</divisions>
        <key><fifths>1</fifths></key>
        <time><beats>3</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <note>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>10</voice>
        <type>quarter</type>
        <staff>1</staff>
      </note>
      <backup><duration>4</duration></backup>
      <note>
        <rest/>
        <duration>4</duration>
        <voice>20</voice>
        <type>quarter</type>
        <staff>2</staff>
      </note>
    </measure>
    <measure number="1">
      <note>
        <pitch><step>A</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>10</voice>
        <type>quarter</type>
        <staff>1</staff>
      </note>
      <note>
        <pitch><step>B</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>10</voice>
        <type>quarter</type>
        <staff>1</staff>
      </note>
      <note>
        <pitch><step>C</step><alter>1</alter><octave>5</octave></pitch>
        <duration>4</duration>
        <tie type="start"/>
        <voice>10</voice>
        <type>quarter</type>
        <staff>1</staff>
        <notations><tied type="start"/></notations>
      </note>
      <backup><duration>12</duration></backup>
      <note>
        <pitch><step>G</step><octave>2</octave></pitch>
        <duration>12</duration>
        <voice>20</voice>
        <type>half</type>
        <dot/>
        <staff>2</staff>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>C</step><alter>1</alter><octave>5</octave></pitch>
        <duration>4</duration>
        <tie type="stop"/>
        <voice>10</voice>
        <type>quarter</type>
        <staff>1</staff>
        <notations><tied type="stop"/></notations>
      </note>
      <note>
        <pitch><step>D</step><octave>5</octave></pitch>
        <duration>8</duration>
        <voice>10</voice>
        <type>half</type>
        <staff>1</staff>
      </note>
      <backup><duration>12</duration></backup>
      <note>
        <rest/>
        <duration>12</duration>
        <voice>20</voice>
        <type>half</type>
        <dot/>
        <staff>2</staff>
      </note>
    </measure>
  </part>
</score-partwise>
`;

export function verifySyntheticConversion(): CheckResult[] {
  const out: CheckResult[] = [];
  const score = interpretMusicXml(SYNTHETIC_TYPE_B_MUSICXML);
  let song: Song;
  let diagnostics: ConversionDiagnostic[];
  try {
    const result = convertMusicXmlScoreToSong(score, {
      openingMeasureCount: 2,
      preview: true,
      now: '2026-01-01T00:00:00.000Z',
      songId: 'synthetic-type-b-preview',
    });
    song = result.song;
    diagnostics = result.diagnostics;
  } catch (err) {
    return [fail(`synthetic conversion threw: ${err instanceof Error ? err.message : String(err)}`)];
  }

  out.push(song.music.measure0.kind === 'anacrusis' ? pass('synthetic Type B measure0') : fail('synthetic measure0'));
  out.push(
    song.header.title.includes('(preview)')
      ? pass('synthetic Song labeled preview')
      : fail(`title=${song.header.title}`)
  );
  out.push(
    maxOrdinaryMeasureInSong(song) === 1
      ? pass('synthetic Type B maxOrdinary === 1')
      : fail(`synthetic maxOrdinary=${maxOrdinaryMeasureInSong(song)}`)
  );
  out.push(
    validateSong(song).ok ? pass('synthetic validateSong ok') : fail('synthetic validateSong failed')
  );

  const treble = song.music.composition.staves.find((s) => s.id === 'treble')!;
  const bass = song.music.composition.staves.find((s) => s.id === 'bass')!;
  out.push(treble.key === 'G' && treble.time === '3/4' ? pass('synthetic key G / 3/4') : fail(`key/time ${treble.key} ${treble.time}`));

  const m0t = treble.measures[0]!;
  const m0b = bass.measures[0]!;
  out.push(m0t.span === '1/4' ? pass('synthetic pickup span 1/4 (VF voice time)') : fail(`span=${m0t.span}`));
  out.push(m0t.time === '3/4' && m0b.time === '3/4' ? pass('synthetic pickup keeps 3/4 meter') : fail('pickup meter changed'));

  const m0rh = voiceEvents(m0t, 0);
  const m0lh = voiceEvents(m0b, 0);
  out.push(expectSongEvent(m0rh[0], { keys: ['G4'], duration: 'q', id: 'r0-0-0' }));
  out.push(expectSongEvent(m0lh[0], { rest: true, duration: 'q', id: 'l0-0-0' }));

  const m1rh = voiceEvents(treble.measures[1]!, 0);
  out.push(m1rh.length === 3 ? pass('synthetic M1 RH has 3 events') : fail(`M1 RH n=${m1rh.length}`));
  out.push(expectSongEvent(m1rh[0], { keys: ['A4'], duration: 'q' }));
  out.push(expectSongEvent(m1rh[1], { keys: ['B4'], duration: 'q' }));
  out.push(expectSongEvent(m1rh[2], { keys: ['C#5'], duration: 'q', id: 'r1-0-2' }));

  const m1lh = voiceEvents(bass.measures[1]!, 0);
  out.push(expectSongEvent(m1lh[0], { keys: ['G2'], duration: 'h.' }));

  const openTies = diagnostics.filter((d) => d.code === 'open-tie');
  out.push(
    openTies.length === 1 && openTies[0]!.pitch === 'C#5' && openTies[0]!.endpointOutsideSelection === true
      ? pass('synthetic open-tie diagnostic for C#5 with endpoint outside selection')
      : fail(`open-tie diagnostics: ${JSON.stringify(openTies)}`)
  );
  out.push(
    !song.music.composition.continuous?.spans?.length
      ? pass('synthetic has no dangling Song tie spans')
      : fail('unexpected continuous tie spans in synthetic preview')
  );

  // Voice numbers 10/20 preserved as independent single voices per staff (index 0).
  out.push(
    treble.measures[1]!.voices.length === 1 && bass.measures[1]!.voices.length === 1
      ? pass('synthetic voice numbering maps to one voice per staff')
      : fail('synthetic voice mapping')
  );

  return out;
}

/**
 * Chord members share onset but have unequal durations.
 * Song EasyScore chords use one duration per event — conversion must reject, not collapse.
 */
export const SYNTHETIC_UNEQUAL_CHORD_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>Synthetic Unequal Chord</work-title></work>
  <identification><creator type="composer">Verification</creator></identification>
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>4</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <note>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>8</duration>
        <voice>1</voice>
        <type>half</type>
        <staff>1</staff>
      </note>
      <note>
        <chord/>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>1</voice>
        <type>quarter</type>
        <staff>1</staff>
      </note>
      <note>
        <pitch><step>A</step><octave>4</octave></pitch>
        <duration>8</duration>
        <voice>1</voice>
        <type>half</type>
        <staff>1</staff>
      </note>
      <backup><duration>16</duration></backup>
      <note>
        <rest/>
        <duration>16</duration>
        <voice>2</voice>
        <type>whole</type>
        <staff>2</staff>
      </note>
    </measure>
  </part>
</score-partwise>
`;

export function verifyUnequalChordRejection(): CheckResult[] {
  const out: CheckResult[] = [];
  const score = interpretMusicXml(SYNTHETIC_UNEQUAL_CHORD_MUSICXML);
  try {
    convertMusicXmlScoreToSong(score, {
      openingMeasureCount: 1,
      preview: true,
      now: '2026-01-01T00:00:00.000Z',
      songId: 'synthetic-unequal-chord',
    });
    out.push(fail('unequal-chord conversion should have been rejected'));
  } catch (err) {
    if (!(err instanceof ConversionError)) {
      out.push(fail(`unequal-chord threw non-ConversionError: ${err}`));
      return out;
    }
    const d = err.diagnostics.find((x) => x.code === 'unequal-chord-durations');
    out.push(
      d
        ? pass('unequal-chord rejected with unequal-chord-durations diagnostic')
        : fail(`missing unequal-chord-durations: ${JSON.stringify(err.diagnostics)}`)
    );
    out.push(
      d?.measureNumber === '1' && d.staff === 1 && d.voice === '1'
        ? pass('unequal-chord diagnostic locates measure 1 staff 1 voice 1')
        : fail(`unequal-chord location: ${JSON.stringify(d)}`)
    );
    out.push(
      d?.message.includes('1/2') && d.message.includes('1/4')
        ? pass('unequal-chord diagnostic lists conflicting durations 1/2 and 1/4')
        : fail(`unequal-chord durations in message: ${d?.message}`)
    );
  }
  return out;
}

/**
 * Three-note tie chain A → B → C on one pitch; B carries stop+start.
 * Bass filled with rests so the converter stays on the piano two-stave path.
 */
export const SYNTHETIC_TIE_CHAIN_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>Synthetic Tie Chain</work-title></work>
  <identification><creator type="composer">Verification</creator></identification>
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>4</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>16</duration>
        <tie type="start"/>
        <voice>1</voice>
        <type>whole</type>
        <staff>1</staff>
        <notations><tied type="start"/></notations>
      </note>
      <backup><duration>16</duration></backup>
      <note>
        <rest/>
        <duration>16</duration>
        <voice>2</voice>
        <type>whole</type>
        <staff>2</staff>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>16</duration>
        <tie type="stop"/>
        <tie type="start"/>
        <voice>1</voice>
        <type>whole</type>
        <staff>1</staff>
        <notations>
          <tied type="stop"/>
          <tied type="start"/>
        </notations>
      </note>
      <backup><duration>16</duration></backup>
      <note>
        <rest/>
        <duration>16</duration>
        <voice>2</voice>
        <type>whole</type>
        <staff>2</staff>
      </note>
    </measure>
    <measure number="3">
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>16</duration>
        <tie type="stop"/>
        <voice>1</voice>
        <type>whole</type>
        <staff>1</staff>
        <notations><tied type="stop"/></notations>
      </note>
      <backup><duration>16</duration></backup>
      <note>
        <rest/>
        <duration>16</duration>
        <voice>2</voice>
        <type>whole</type>
        <staff>2</staff>
      </note>
    </measure>
  </part>
</score-partwise>
`;

export function verifyTieChainConversion(): CheckResult[] {
  const out: CheckResult[] = [];
  const score = interpretMusicXml(SYNTHETIC_TIE_CHAIN_MUSICXML);

  // Full chain A → B → C
  let fullSong: Song;
  let fullDiagnostics: ConversionDiagnostic[];
  try {
    const result = convertMusicXmlScoreToSong(score, {
      openingMeasureCount: 3,
      preview: true,
      now: '2026-01-01T00:00:00.000Z',
      songId: 'synthetic-tie-chain-full',
    });
    fullSong = result.song;
    fullDiagnostics = result.diagnostics;
  } catch (err) {
    return [fail(`tie-chain full conversion threw: ${err instanceof Error ? err.message : String(err)}`)];
  }

  const ties =
    fullSong.music.composition.continuous?.spans?.filter((s) => s.kind === 'tie') ?? [];
  out.push(ties.length === 2 ? pass('tie-chain full: two Song ties') : fail(`tie-chain full ties=${ties.length}`));
  out.push(
    ties[0]?.from === 'r1-0-0' && ties[0]?.to === 'r2-0-0'
      ? pass('tie-chain full: A→B endpoints r1-0-0 → r2-0-0')
      : fail(`tie-chain A→B: ${JSON.stringify(ties[0])}`)
  );
  out.push(
    ties[1]?.from === 'r2-0-0' && ties[1]?.to === 'r3-0-0'
      ? pass('tie-chain full: B→C endpoints r2-0-0 → r3-0-0')
      : fail(`tie-chain B→C: ${JSON.stringify(ties[1])}`)
  );
  out.push(
    ties.every((t) => t.from !== t.to)
      ? pass('tie-chain full: no self-ties')
      : fail(`tie-chain self-tie present: ${JSON.stringify(ties)}`)
  );
  out.push(
    !fullDiagnostics.some((d) => d.code === 'open-tie')
      ? pass('tie-chain full: no open-tie diagnostics')
      : fail('tie-chain full unexpectedly reported open ties')
  );
  out.push(
    validateSong(fullSong).ok ? pass('tie-chain full validateSong ok') : fail('tie-chain full validateSong failed')
  );

  // Preview ends after B: A→B closed, B→C open with confirmed outside endpoint
  let previewSong: Song;
  let previewDiagnostics: ConversionDiagnostic[];
  try {
    const result = convertMusicXmlScoreToSong(score, {
      openingMeasureCount: 2,
      preview: true,
      now: '2026-01-01T00:00:00.000Z',
      songId: 'synthetic-tie-chain-preview',
    });
    previewSong = result.song;
    previewDiagnostics = result.diagnostics;
  } catch (err) {
    return [...out, fail(`tie-chain preview conversion threw: ${err instanceof Error ? err.message : String(err)}`)];
  }

  const previewTies =
    previewSong.music.composition.continuous?.spans?.filter((s) => s.kind === 'tie') ?? [];
  out.push(
    previewTies.length === 1 && previewTies[0]?.from === 'r1-0-0' && previewTies[0]?.to === 'r2-0-0'
      ? pass('tie-chain preview: A→B remains a Song tie')
      : fail(`tie-chain preview ties: ${JSON.stringify(previewTies)}`)
  );
  const openTies = previewDiagnostics.filter((d) => d.code === 'open-tie');
  out.push(
    openTies.length === 1 &&
      openTies[0]?.pitch === 'C5' &&
      openTies[0]?.noteId === 'r2-0-0' &&
      openTies[0]?.endpointOutsideSelection === true &&
      openTies[0]?.endpointMeasureNumber === '3'
      ? pass('tie-chain preview: B→C open-tie with endpoint outside selection (M3)')
      : fail(`tie-chain preview open-tie: ${JSON.stringify(openTies)}`)
  );
  out.push(
    validateSong(previewSong).ok
      ? pass('tie-chain preview validateSong ok')
      : fail('tie-chain preview validateSong failed')
  );

  return out;
}

export function verifyEtudeSong(song: Song, diagnostics: ConversionDiagnostic[]): CheckResult[] {
  const out: CheckResult[] = [];

  out.push(
    song.music.measure0.kind === 'anacrusis'
      ? pass('Étude Song measure0 is anacrusis')
      : fail(`measure0=${song.music.measure0.kind}`)
  );
  out.push(
    song.header.title.includes('(preview)')
      ? pass('Étude Song labeled as preview')
      : fail(`title=${song.header.title}`)
  );
  out.push(
    maxOrdinaryMeasureInSong(song) === 1
      ? pass('Étude Type B maxOrdinaryMeasureInSong === 1')
      : fail(`maxOrdinary=${maxOrdinaryMeasureInSong(song)}`)
  );
  out.push(
    JSON.stringify(song.header.measureRows) === JSON.stringify([[0, 1]])
      ? pass('Étude measureRows [[0,1]]')
      : fail(`measureRows=${JSON.stringify(song.header.measureRows)}`)
  );
  out.push(validateSong(song).ok ? pass('Étude validateSong ok') : fail('Étude validateSong failed'));

  const treble = song.music.composition.staves.find((s) => s.id === 'treble')!;
  const bass = song.music.composition.staves.find((s) => s.id === 'bass')!;

  out.push(treble.key === 'E' && bass.key === 'E' ? pass('Étude key E major') : fail(`key ${treble.key}/${bass.key}`));
  out.push(
    treble.time === '2/4' && bass.time === '2/4' ? pass('Étude time 2/4') : fail(`time ${treble.time}/${bass.time}`)
  );
  out.push(treble.clef === 'treble' && bass.clef === 'bass' ? pass('Étude clefs') : fail('clefs'));

  // --- Measure 0 (pickup) from Song ---
  const m0t = treble.measures[0]!;
  const m0b = bass.measures[0]!;
  out.push(m0t.span === '1/8' ? pass('Étude M0 span is 1/8 (VF voice time)') : fail(`M0 span=${m0t.span}`));
  out.push(m0b.span === '1/8' ? pass('Étude M0 bass span is 1/8') : fail(`M0 bass span=${m0b.span}`));
  out.push(
    m0t.time === '2/4' && m0b.time === '2/4'
      ? pass('Étude M0 keeps active meter 2/4')
      : fail('M0 meter altered')
  );

  const m0rh = voiceEvents(m0t, 0);
  const m0lh = voiceEvents(m0b, 0);
  out.push(expectSongEvent(m0rh[0], { keys: ['B3'], duration: '8', id: 'r0-0-0' }));
  out.push(expectSongEvent(m0lh[0], { rest: true, duration: '8', id: 'l0-0-0' }));
  out.push(
    m0rh.length === 1 && m0lh.length === 1
      ? pass('Étude M0 has one RH note and one LH rest (no full-bar padding)')
      : fail(`M0 lengths rh=${m0rh.length} lh=${m0lh.length}`)
  );

  // --- Measure 1 from Song ---
  const m1t = treble.measures[1]!;
  const m1b = bass.measures[1]!;
  out.push(
    m1t.voices.length === 2 ? pass('Étude M1 treble has 2 voices') : fail(`treble voices=${m1t.voices.length}`)
  );
  out.push(
    m1b.voices.length === 2 ? pass('Étude M1 bass has 2 voices') : fail(`bass voices=${m1b.voices.length}`)
  );

  const v1 = voiceEvents(m1t, 0);
  const v2 = voiceEvents(m1t, 1);
  const v5 = voiceEvents(m1b, 0);
  const v6 = voiceEvents(m1b, 1);

  out.push(v1.length === 4 ? pass('Étude M1 voice1 has 4 EasyScore events (chord collapsed)') : fail(`v1 n=${v1.length}`));
  out.push(v2.length === 8 ? pass('Étude M1 voice2 has 8 sixteenths') : fail(`v2 n=${v2.length}`));
  out.push(v5.length === 6 ? pass('Étude M1 voice5 has 6 events') : fail(`v5 n=${v5.length}`));
  out.push(v6.length === 2 ? pass('Étude M1 voice6 has 2 quarters') : fail(`v6 n=${v6.length}`));

  out.push(expectSongEvent(v1[0], { keys: ['E4'], duration: '8' }));
  out.push(expectSongEvent(v1[1], { keys: ['D#4'], duration: '16' }));
  out.push(expectSongEvent(v1[2], { keys: ['E4'], duration: '16' }));
  out.push(expectSongEvent(v1[3], { keys: ['D#4', 'F#4'], duration: 'q', id: 'r1-0-3' }));

  const v2Pitches = ['G#3', 'B3', 'G#3', 'B3', 'A3', 'B3', 'A3', 'B3'];
  v2Pitches.forEach((p, i) => {
    out.push(expectSongEvent(v2[i], { keys: [p], duration: '16' }));
  });

  out.push(expectSongEvent(v5[0], { keys: ['E2'], duration: '16' }));
  out.push(expectSongEvent(v5[1], { keys: ['B2'], duration: '8' }));
  out.push(expectSongEvent(v5[2], { keys: ['B2'], duration: '16' }));
  out.push(expectSongEvent(v5[3], { keys: ['B1'], duration: '16' }));
  out.push(expectSongEvent(v5[4], { keys: ['B2'], duration: '8' }));
  out.push(expectSongEvent(v5[5], { keys: ['B2'], duration: '16' }));

  out.push(expectSongEvent(v6[0], { keys: ['E2'], duration: 'q' }));
  out.push(expectSongEvent(v6[1], { keys: ['B1'], duration: 'q' }));

  // Overlapping lower-staff events at onset 0 and 1/4 preserved as independent voices.
  out.push(
    v5[0]!.keys[0] === 'E2' && v6[0]!.keys[0] === 'E2' && v5[0]!.duration === '16' && v6[0]!.duration === 'q'
      ? pass('Étude both lower-staff E2 at start preserved with distinct durations')
      : fail('lower-staff E2 overlap lost')
  );
  out.push(
    v5[3]!.keys[0] === 'B1' && v6[1]!.keys[0] === 'B1' && v5[3]!.duration === '16' && v6[1]!.duration === 'q'
      ? pass('Étude both lower-staff B1 at 1/4 preserved with distinct durations')
      : fail('lower-staff B1 overlap lost')
  );

  const openTies = diagnostics.filter((d) => d.code === 'open-tie');
  out.push(
    openTies.length === 2
      ? pass('Étude reports 2 open-tie diagnostics')
      : fail(`open-tie count=${openTies.length}`)
  );
  const byPitch = new Map(openTies.map((d) => [d.pitch, d]));
  // Source M2: F#4 stop in voice 1; D#4 stop in voice 3 (cross-voice chord-member tie).
  out.push(
    byPitch.get('D#4')?.noteId === 'r1-0-3' &&
      byPitch.get('D#4')?.chordMemberIndex === 0 &&
      byPitch.get('D#4')?.endpointOutsideSelection === true &&
      byPitch.get('D#4')?.endpointMeasureNumber === '2'
      ? pass('Étude open tie D#4 chord member 0 with cross-voice endpoint outside selection (M2)')
      : fail(`D#4 open-tie: ${JSON.stringify(byPitch.get('D#4'))}`)
  );
  out.push(
    byPitch.get('F#4')?.endpointOutsideSelection === true &&
      byPitch.get('F#4')?.chordMemberIndex === 1 &&
      byPitch.get('F#4')?.endpointMeasureNumber === '2'
      ? pass('Étude open tie F#4 chord member 1 with endpoint outside selection (M2)')
      : fail(`F#4 open-tie: ${JSON.stringify(byPitch.get('F#4'))}`)
  );
  out.push(
    !song.music.composition.continuous?.spans?.some((s) => s.kind === 'tie')
      ? pass('Étude preview has no dangling tie spans')
      : fail('unexpected tie spans in Étude preview')
  );

  return out;
}

export async function runG3Verification(mxlBytes: Uint8Array | null): Promise<{
  results: CheckResult[];
  etudeAvailable: boolean;
  song: Song | null;
  diagnostics: ConversionDiagnostic[];
}> {
  const results: CheckResult[] = [];
  results.push(...verifyTypeAMeasureRows());
  results.push(...verifySyntheticConversion());
  results.push(...verifyUnequalChordRejection());
  results.push(...verifyTieChainConversion());

  if (!mxlBytes) {
    results.push(fail('Étude MXL not available — skipped real-file conversion checks'));
    return { results, etudeAvailable: false, song: null, diagnostics: [] };
  }

  results.push(pass('Étude MXL present for local verification'));
  const loaded = await loadMusicXmlText(mxlBytes);
  const score = interpretMusicXml(loaded.xmlText);
  let song: Song;
  let diagnostics: ConversionDiagnostic[];
  try {
    const result = convertMusicXmlScoreToSong(score, {
      openingMeasureCount: 2,
      preview: true,
      now: '2026-01-01T00:00:00.000Z',
    });
    song = result.song;
    diagnostics = result.diagnostics;
  } catch (err) {
    results.push(fail(`Étude conversion threw: ${err instanceof Error ? err.message : String(err)}`));
    return { results, etudeAvailable: true, song: null, diagnostics: [] };
  }

  results.push(...verifyEtudeSong(song, diagnostics));
  return { results, etudeAvailable: true, song, diagnostics };
}

/** Exported for CLI dumps / debugging. */
export function summarizeSongVoices(song: Song): string {
  const lines: string[] = [];
  for (const stave of song.music.composition.staves) {
    lines.push(`stave ${stave.id} key=${stave.key} time=${stave.time} clef=${stave.clef}`);
    stave.measures.forEach((m, i) => {
      lines.push(`  measure[${i}] span=${m.span ?? '(none)'} voices=${m.voices.length}`);
      m.voices.forEach((v, vi) => {
        lines.push(`    voice[${vi}] ${typeof v.notes === 'string' ? v.notes : '[typed]'}`);
      });
    });
  }
  return lines.join('\n');
}
