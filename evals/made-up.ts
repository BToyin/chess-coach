/**
 * Made-up examples of the third set (M2-11): beginner positions where they could win a piece, which
 * no fixture game has. Both were in the second set too, with other words. The last move of `line` is the slip. Each was worked out by hand and checked with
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
    // On a second look Nb3 came out 0.1 pawns ahead of Be3: both keep the knight.
    name: "made-up-protect",
    habit: "look_at_reply",
    myColor: "white",
    line: ["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4", "Bc5", "Nc3"],
    best: "Be3",
    reply: "Bxd4",
  },
];
