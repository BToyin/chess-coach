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
    // A bishop up. Rc2 leaves the d-file, and Rd1+ Ne1 Rxe1 is mate. 89 to 0.
    name: "made-up-trade-rooks",
    habit: "careful_when_winning",
    myColor: "white",
    from: "3rk3/pp3pp1/2n1p2p/8/8/P3BN2/1P1R1PPP/6K1 w - - 0 24",
    line: ["Rc2"],
    best: "Rxd8+",
    reply: "Rd1+",
  },
  {
    // A bishop up and in check. Kh2 Qf4+ wins the bishop on b4. 90 to 50.
    name: "made-up-trade-queens",
    habit: "careful_when_winning",
    myColor: "white",
    from: "6k1/p4pp1/7p/8/1B6/3Q3P/P4PP1/2q3K1 w - - 0 32",
    line: ["Kh2"],
    best: "Qf1",
    reply: "Qf4+",
  },
  {
    // A bishop up. Rc8 was mate already, because the king has no way out. g6 makes one. 92 to 0.
    name: "made-up-stop-check",
    habit: "careful_when_winning",
    myColor: "black",
    from: "6k1/p4ppp/1p6/3b4/8/P3P3/1r3PPP/2R3K1 b - - 0 27",
    line: ["Ra2"],
    best: "g6",
    reply: "Rc8#",
  },
];
