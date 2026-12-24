/**
 * Made-up examples of the second set (M2-04): beginner positions for the ideas the fixture games
 * have few of. The last move of `line` is the slip. Each was worked out by hand and checked with
 * Stockfish 19 (1.5 million nodes, 4 lines): `best` is its first choice, and the win chance (6.1)
 * falls as noted. A test checks the ideas and the material.
 */

import type { Color, Fen, Habit, San } from "../src/core/index.ts";

export interface MadeUp {
  name: string;
  habit: Habit;
  myColor: Color;
  /** Where `line` starts; left out for the starting position. */
  from?: Fen;
  line: San[];
  best: San;
  reply: San;
}

export const MADE_UP: readonly MadeUp[] = [
  {
    // The pawn on b4 attacks the bishop on c5. 6...O-O 7.bxc5 dxc5 loses it for a pawn. 49 to 9.
    name: "made-up-move-away",
    habit: "look_at_reply",
    myColor: "black",
    line: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "b4", "O-O"],
    best: "Bb6",
    reply: "bxc5",
  },
  {
    // The knight on d4 is attacked twice and protected once. Be3 protects it again. 52 to 10.
    name: "made-up-protect",
    habit: "look_at_reply",
    myColor: "white",
    line: ["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4", "Bc5", "Nc3"],
    best: "Be3",
    reply: "Bxd4",
  },
  {
    // Nothing protects the knight on g5. 4...Nf6 allows the fork on f7. 92 to 10.
    name: "made-up-win-piece",
    habit: "look_at_reply",
    myColor: "black",
    line: ["e4", "e5", "Nf3", "d6", "Bc4", "Nc6", "Ng5", "Nf6"],
    best: "Qxg5",
    reply: "Nxf7",
  },
  {
    // A bishop up. It can't move, because the king is behind it. Only f3 keeps it. 92 to 49.
    name: "made-up-ahead-protect",
    habit: "careful_when_winning",
    myColor: "white",
    from: "4r1k1/ppp3pp/8/8/4B3/8/PP3PPP/R3K3 w Q - 0 22",
    line: ["O-O-O"],
    best: "f3",
    reply: "Rxe4",
  },
  {
    // A bishop up and in check. Kh2 Qf4+ wins the bishop on b4. 87 to 49.
    name: "made-up-ahead-trade",
    habit: "careful_when_winning",
    myColor: "white",
    from: "6k1/p4pp1/7p/8/1B6/3Q3P/P4PP1/2q3K1 w - - 0 32",
    line: ["Kh2"],
    best: "Qf1",
    reply: "Qf4+",
  },
  {
    // Ahead and in check. The bishop on a6 can take the knight that attacks king and rook. 95 to 9.
    name: "made-up-ahead-win-piece",
    habit: "careful_when_winning",
    myColor: "white",
    from: "3r2k1/p1p2ppp/Bp6/8/7N/1PR3P1/P3nP1P/6K1 w - - 0 27",
    line: ["Kf1"],
    best: "Bxe2",
    reply: "Nxc3",
  },
  {
    // A knight up. The pawn on g4 attacks the knight on h5, and f6 is its only safe square. 91 to 51.
    name: "made-up-ahead-move-away",
    habit: "careful_when_winning",
    myColor: "black",
    from: "5rk1/1pp2ppp/2n5/7n/6P1/5P1P/PP4K1/2BR4 b - - 0 26",
    line: ["Re8"],
    best: "Nf6",
    reply: "gxh5",
  },
];
