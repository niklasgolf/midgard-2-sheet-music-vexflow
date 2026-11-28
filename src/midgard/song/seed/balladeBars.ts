/**
 * Original VexFlow 5.11.0 Ballade No. 3 bars table (24 measures).
 * Source: reference/vexflow-5.11.0/tests/scores/ballade.js
 * Index 0 = musical measure 1. Not the complete Ballade — opening page only.
 */
export type BalladeHand = string | string[];
export type BalladeBar = [BalladeHand, BalladeHand];

export const BALLADE_BARS: BalladeBar[] = [
  [
    "Eb4/q, F4/8, (Eb4 G4)/8, (Eb4 Ab4)/8, (Eb4 Bb4)/8",
    "D3/q/r, D4/8, Db4/8, C4/8, G3/8"
  ],
  [
    "(Eb4 C5)/q, (F4 Ab4 F5)/8, (Eb4 Ab4 Eb5)/q.",
    "Ab3/q, (Eb3 B3 D4)/8, (Eb3 C4)/q."
  ],
  [
    [
      "Eb5/h.",
      "(Eb4 G4)/q., (Eb4 G4 Db5)/q."
    ],
    "Db4/8, C4/8, Bb3/8, Bb3/8, A3/8, Bb3/8"
  ],
  [
    "(Eb4 Ab4 C5 Eb5)/h.",
    "C4/8, Ab3/8., Eb3/16, Eb3/q."
  ],
  [
    [
      "Eb4/h.",
      "G3/q, Ab3/8, Bb3/8, C4/8, G3/8",
      "Db4/q., B4/q/r.[quiet=\"yes\"]"
    ],
    "Eb2/q, F2/8, G2/8, Ab2/8, Bb2/8"
  ],
  [
    "(Ab3 Eb4)/q, (Ab3 B3 D4)/8, (Ab3 C4 Eb4)/q.",
    "C3/q, F3/8, Eb3/q."
  ],
  [
    "(Ab3 C4 Eb4)/8, (C4 Eb4 Ab4)/8, (Db4 Eb4 Bb4)/8, (Eb4 Ab4 C5)/q, (Db4 Eb4 Bb4)/8",
    "Eb3/q., Eb3/q, Eb2/8"
  ],
  [
    "(Eb4 Ab4 C5)/q, (C4 Eb4 Ab4)/8, (C4 Eb4 Ab4)/q, B4/8/r",
    "Ab2/q, Eb3/8, Ab3/q, D3/8/r"
  ],
  [
    "(Ab5 Ab6)/q., B4/q/r, B4/8/r",
    "(Ab1 Ab2)/8, D3/8/r ;treble; (Gb4 Ab4 Eb5)/8, (F4 Ab4 D5)/q, B4/8/r"
  ],
  [
    "(Ab4 Ab5)/q., B4/8/r., (C4 C5)/16, (F4 F5)/8",
    "(Ab1 Ab2)/8, D3/8/r, (Fb3 Ab3 Db4)/8, (Eb3 Ab3 C4)/q, D3/8/r"
  ],
  [
    "B4/8/r., (Eb4 Eb5)/16, (Eb4 Eb5)/8, B4/8/r., (Eb4 Eb5)/16, (Eb4 Eb5)/8",
    "(Eb1 Eb2)/8, D3/8/r, (Eb3 C4)/8, (D3 F3 B3)/q, D3/8/r"
  ],
  [
    "B4/8/r., (Eb4 Eb5)/16, (Eb4 Eb5)/8, B4/8/r., (Eb4 Eb5)/16, (Eb4 Eb5)/8",
    "Eb2/8, D3/8/r, (D3 F3 B3)/8, (Db3 G3 Bb3)/q, D3/8/r"
  ],
  [
    "(Ab5 Ab6)/q., B4/q/r, B4/8/r",
    "(Ab1 Ab2)/8, D3/16/r ;treble; (Gb4 Ab4 Eb5)/16, (Gb4 Ab4 Eb5)/8, (F4 Ab4 D5)/q, B4/8/r"
  ],
  [
    "(Ab4 Ab5)/q., B4/16/r, (C4 C5)/16, (Db4 Db5)/16, (D4 D5)/16, (Eb4 Eb5)/16, (E4 E5)/16, (G4 G5)/16, B4/32/r, (F4 F5)/32",
    "(Ab1 Ab2)/8, D3/16/r, (Fb3 Ab3 Db4)/16, (Fb3 Ab3 Db4)/8, (Eb3 Ab3 C4)/8, D3/q/r"
  ],
  [
    "(F4 F5)/8., (Eb4 Eb5)/16, (Eb4 Eb5)/8, B4/8/r., (Eb4 Eb5)/16, (Eb4 Eb5)/8",
    "(Eb1 Eb2)/8, D3/8/r, (Eb3 C4)/8, (D3 F3 B3)/q, D3/8/r"
  ],
  [
    "(Eb4 Eb5)/8., (Eb4 Eb5)/16, (Eb4 Eb5)/8, B4/8/r., (Eb4 Eb5)/16, (Eb4 Eb5)/8",
    "Eb2/8, D3/8/r, (D3 F3 B3)/8, (Db3 G3 Bb3)/q, D3/8/r"
  ],
  [
    "(Eb4 Eb5)/8., Ab4/16, (F4 F5)/8, (F4 F5)/8., (Eb4 Eb5)/16, (D4 D5)/8",
    "(Ab1 Ab2)/8, D3/8/r, (C3 Gb3 Ab3)/8, (B2 F3 Ab3)/q."
  ],
  [
    "B4/8/r., Db5/16, (Db4 G4 Db5)/8, B4/8/r., (C4 Ab4 C5)/16, (Db4 Ab4 Db5)/8",
    "(Ab1 Ab2)/8, D3/8/r, (Ab2 Eb3 Bb3)/8, (Ab2 Eb3 Ab3)/q."
  ],
  [
    [
      "(Ab4 C5)/8., Bb4/16, Bb4/8, Bb4/q.",
      "C4/8, E4/8/r, (Bb3 D4 Ab4)/8, E4/8/r., (Bb3 D4 Ab4)/16, (Bb3 D4 Ab4)/8"
    ],
    "(F1 F2)/8, D3/8/r, (G2 G3)/8, (F2 F3)/q, D3/8/r"
  ],
  [
    [
      "Bb4/q., B4/q/r.[quiet=\"yes\"]",
      "E4/8/r., (Bb3 Db4 G4)/16, (Bb3 Db4 G4)/8, E4/8/r., (G3 Db4 Eb4)/16, (G3 Db4 Eb4)/8"
    ],
    "(Eb1 Eb2)/8, D3/8/r, (F2 F3)/8, (Eb2 Eb3)/q, D3/8/r"
  ],
  [
    "(Ab3 C4 Ab4)/8, B4/16/r, (Eb5 Ab5 Eb6)/16, (Eb5 Ab5 Eb6)/8, (Eb5 Ab5 Eb6)/8., (D5 D6)/16, (Ab5 Ab6)/8",
    "(Ab1 Ab2)/8, D3/16/r, (Gb3 Ab3 Gb4)/16, (Gb3 Ab3 Gb4)/8, (F3 Ab3 F4)/q, D3/8/r"
  ],
  [
    "B4/8/r., (Db5 Ab5 Db6)/16, (Db5 Ab5 Db6)/8, (Db5 Ab5 Db6)/8., (C5 C6)/16, (Db5 Ab5 Db6)/8",
    "(Ab1 Ab2)/8, D3/16/r, (Fb3 Ab3 Fb4)/16, (Fb3 Ab3 Fb4)/8, (Eb3 Ab3 Eb4)/q, D3/8/r"
  ],
  [
    [
      "B4/q/r[quiet=\"yes\"], Bb5/8, Bb5/q.",
      "(C5 Ab5 C6)/8., (Bb4 D5 Ab5 Bb5)/16, (Bb4 D5 Ab5)/8, E5/8/r., (Bb4 D5 Ab5)/16, (Bb4 D5 Ab5)/8"
    ],
    "(F1 F2)/8, D3/16/r, (G3 G4)/16, (G3 G4)/8, (F3 F4)/q, D3/8/r"
  ],
  [
    [
      "Bb5/q., B4/q/r.[quiet=\"yes\"]",
      "E5/8/r., (Bb4 Db5 G5)/16, (Bb4 Db5 G5)/8, E5/8/r., (G4 Db5 Eb5)/16, (G4 Db5 Eb5)/8"
    ],
    "(Eb1 Eb2)/8, D3/16/r, (F3 F4)/16, (F3 F4)/8, (Eb3 Eb4)/q, D3/8/r"
  ]
];
