/**
 * Small synthetic piano Song for verifying the general loading/engraving path.
 * Not a permanent library catalogue entry — test fixture only.
 */

import type { Song } from '../types';
import { SONG_SCHEMA_VERSION } from '../types';

export const SYNTHETIC_SONG_ID = 'test-synthetic-c-major-4-4';

export function buildSyntheticTestSong(now = new Date().toISOString()): Song {
  return {
    header: {
      schemaVersion: SONG_SCHEMA_VERSION,
      id: SYNTHETIC_SONG_ID,
      title: 'Synthetic C major test',
      composer: 'midGard',
      instrument: 'piano',
      createdAt: now,
      modifiedAt: now,
      keyHint: 'C',
      timeSignatureHint: '4/4',
      measureRows: [[0, 1]],
      extras: { fixture: true },
    },
    music: {
      measure0: { kind: 'signatures-only' },
      composition: {
        accidentals: 'key-aware',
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
                    notes: 'C5/q[id="s-r1-0"], E5/q[id="s-r1-1"], G5/q[id="s-r1-2"], C6/q[id="s-r1-3"]',
                    stem: 'up',
                    autoBeam: false,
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
            measures: [
              {
                voices: [
                  {
                    notes: 'C3/w[id="s-l1-0"]',
                    stem: 'down',
                    autoBeam: false,
                  },
                ],
              },
            ],
          },
        ],
        continuous: {
          groups: [{ first: 'treble', last: 'bass', type: 'brace', barlines: true }],
          spans: [{ kind: 'slur', id: 's-slur-1', from: 's-r1-0', to: 's-r1-3', side: 'above' }],
        },
        system: { spaceBetweenStaves: 12 },
      },
    },
  };
}
