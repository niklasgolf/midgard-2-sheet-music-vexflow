/**
 * Synthetic MusicXML + IndexedDB fingering verification helpers (dev / main checks).
 */

import { interpretMusicXml } from '../musicxml/interpret';
import {
  clearUserFinger,
  resolveDisplayFinger,
  resolveOriginalFinger,
  writeOriginalFinger,
  writeUserFinger,
  type SongRepository,
} from '../song';
import { SONG_SCHEMA_VERSION, type Song } from '../song/types';
import { validateSong } from '../song/validate';

/**
 * Synthetic MusicXML: chord C4+E4 with fingering 3 and 5; bare G4 with no fingering.
 * (Conversion of this tiny score into a dual-stave Song is awkward for empty bass;
 *  import capture is verified on the IR; Song/IDB uses a minimal hand-built Song.)
 */
export const SYNTHETIC_FINGERING_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN"
  "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>Fingering Fixture</work-title></work>
  <identification><creator type="composer">midGard</creator></identification>
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>4</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note>
        <pitch><step>C</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>1</voice>
        <type>quarter</type>
        <notations><technical><fingering>3</fingering></technical></notations>
      </note>
      <note>
        <chord/>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>1</voice>
        <type>quarter</type>
        <notations><technical><fingering>5</fingering></technical></notations>
      </note>
      <note>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>4</duration>
        <voice>1</voice>
        <type>quarter</type>
      </note>
      <note>
        <rest/>
        <duration>8</duration>
        <voice>1</voice>
        <type>half</type>
      </note>
    </measure>
  </part>
</score-partwise>
`;

/** Minimal Song with the same chord/bare-head fingering shape the converter would emit. */
export function buildSyntheticFingeringSong(songId = 'fingering-chord-fixture'): Song {
  const song: Song = {
    header: {
      schemaVersion: SONG_SCHEMA_VERSION,
      id: songId,
      title: 'Fingering Fixture',
      composer: 'midGard',
      instrument: 'piano',
      createdAt: '2026-01-01T00:00:00.000Z',
      modifiedAt: '2026-01-01T00:00:00.000Z',
      measureRows: [[0, 1]],
    },
    music: {
      measure0: { kind: 'signatures-only' },
      composition: {
        accidentals: 'literal',
        staves: [
          {
            id: 'treble',
            clef: 'treble',
            key: 'C',
            time: '4/4',
            measures: [
              {
                voices: [
                  {
                    notes: [
                      { note: { keys: ['c/4', 'e/4'], duration: 'q' }, id: 'r1-0-0' },
                      { note: { keys: ['g/4'], duration: 'q' }, id: 'r1-0-1' },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: 'bass',
            clef: 'bass',
            key: 'C',
            time: '4/4',
            measures: [{ voices: [{ notes: 'C4/1/r[id="l1-0-0"]' }] }],
          },
        ],
        fingerings: [
          { noteId: 'r1-0-0', headIndex: 0, originalFinger: 3, originalProvenance: 'musicxml' },
          { noteId: 'r1-0-0', headIndex: 1, originalFinger: 5, originalProvenance: 'musicxml' },
        ],
      },
    },
  };
  const v = validateSong(song);
  if (!v.ok) {
    throw new Error(`synthetic Song invalid: ${v.issues.map((i) => i.message).join('; ')}`);
  }
  return song;
}

export function verifySyntheticFingeringImport(): string[] {
  const out: string[] = [];
  const score = interpretMusicXml(SYNTHETIC_FINGERING_MUSICXML);
  const notes = score.parts[0]?.measures[0]?.events.filter((e) => e.kind === 'note') ?? [];
  const c = notes.find((e) => e.pitch?.step === 'C' && !e.chord);
  const e = notes.find((e) => e.pitch?.step === 'E' && e.chord);
  const g = notes.find((e) => e.pitch?.step === 'G' && !e.chord);
  out.push(
    c?.fingering === 3 && e?.fingering === 5
      ? 'ok: synthetic MXL IR captures chord fingerings 3 and 5 on separate heads'
      : `fail: IR fingerings C=${c?.fingering} E=${e?.fingering}, expected 3/5`
  );
  out.push(
    g?.fingering == null && g?.fingeringUnsupported === false
      ? 'ok: pitched head without source fingering has fingering null on IR'
      : `fail: bare G fingering=${g?.fingering} unsupported=${g?.fingeringUnsupported}`
  );

  // Song-level originalFinger shape (what convert emits for supported digits).
  const song = buildSyntheticFingeringSong();
  const o0 = resolveOriginalFinger(song, 'r1-0-0', 0);
  const o1 = resolveOriginalFinger(song, 'r1-0-0', 1);
  const oBare = resolveOriginalFinger(song, 'r1-0-1', 0);
  out.push(
    o0 === 3 && o1 === 5
      ? 'ok: Song originalFinger heads 3 and 5 on chord r1-0-0'
      : `fail: Song originals ${o0}/${o1}`
  );
  out.push(
    oBare === 0
      ? 'ok: pitched head without source fingering resolves original 0 (r1-0-1)'
      : `fail: bare head original=${oBare}`
  );

  // Also confirm writeOriginalFinger musicxml provenance path used by convert.
  let stamped = buildSyntheticFingeringSong('fingering-stamp');
  stamped = writeOriginalFinger(stamped, 'r1-0-1', 0, 0, 'musicxml').song;
  out.push(
    resolveOriginalFinger(stamped, 'r1-0-1', 0) === 0
      ? 'ok: writeOriginalFinger accepts explicit 0 with musicxml provenance'
      : 'fail: writeOriginalFinger 0'
  );
  return out;
}

/**
 * Real IndexedDB round-trip: user 4 → 0 → clear; original stays 3; neighbor intact.
 */
export async function verifyFingeringIdbRoundTrip(repo: SongRepository): Promise<string[]> {
  const out: string[] = [];
  const id = 'fingering-idb-roundtrip';
  try {
    await repo.delete(id);
  } catch {
    /* absent */
  }

  let song = buildSyntheticFingeringSong(id);
  try {
    song = await repo.create(song);
  } catch (err) {
    out.push(`fail: IDB create fixture: ${err instanceof Error ? err.message : String(err)}`);
    return out;
  }

  const chordId = 'r1-0-0';

  const step = async (label: string, mutate: (s: Song) => Song) => {
    song = mutate(song);
    song = await repo.update(song);
    const reloaded = await repo.get(id);
    if (!reloaded) {
      out.push(`fail: ${label} — missing after reload`);
      return undefined;
    }
    song = reloaded;
    const orig0 = resolveOriginalFinger(song, chordId, 0);
    const orig1 = resolveOriginalFinger(song, chordId, 1);
    const userDisp = resolveDisplayFinger(song, chordId, 0, { source: 'user' });
    const origDisp = resolveDisplayFinger(song, chordId, 0, { source: 'original' });
    out.push(
      orig0 === 3 && orig1 === 5 && origDisp === 3
        ? `ok: ${label} — Original score still 3; neighbor head 5`
        : `fail: ${label} — orig0=${orig0} orig1=${orig1} origDisp=${origDisp}`
    );
    return userDisp;
  };

  const after4 = await step('save user 4', (s) => {
    const r = writeUserFinger(s, chordId, 0, 4);
    return r.ok ? r.song : s;
  });
  out.push(after4 === 4 ? 'ok: after reload user display is 4' : `fail: user display ${after4} after 4`);

  const after0 = await step('save user 0', (s) => {
    const r = writeUserFinger(s, chordId, 0, 0);
    return r.ok ? r.song : s;
  });
  out.push(after0 === 0 ? 'ok: after reload explicit user 0' : `fail: user display ${after0} after 0`);

  const afterClear = await step('clear user choice', (s) => {
    const r = clearUserFinger(s, chordId, 0);
    return r.ok ? r.song : s;
  });
  out.push(
    afterClear === 3
      ? 'ok: after clear+reload My choices falls back to original 3'
      : `fail: after clear display=${afterClear}, expected 3`
  );

  try {
    await repo.delete(id);
  } catch {
    /* keep store tidy */
  }
  return out;
}
