/**
 * Made-up examples (M2-04 AC1), for a habit with fewer than 5 slips in the fixture games. Each is
 * a beginner's opening from the starting position. The last move of `line` is the slip; `best` and
 * `reply` were checked by hand.
 */

import type { Color, Habit, San } from "../src/core/index.ts";

export interface MadeUp {
  /** Unique, and only used to keep the order of the examples stable. */
  name: string;
  habit: Habit;
  myColor: Color;
  line: San[];
  best: San;
  reply: San;
  timeSpentMs: number;
  /** The owner's clock after the move, in a 10-minute game. */
  clockMs: number;
}

export const MADE_UP: readonly MadeUp[] = [
  {
    // 3...g6 stops the mate on f7; 3...Nf6 attacks the queen and overlooks it.
    name: "made-up-mate",
    habit: "slow_down",
    myColor: "black",
    line: ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6"],
    best: "g6",
    reply: "Qxf7#",
    timeSpentMs: 1_400,
    clockMs: 588_000,
  },
  {
    // The pawn on b5 attacks the bishop on a4, and nothing defends it. Bb3 saves it.
    name: "made-up-bishop",
    habit: "slow_down",
    myColor: "white",
    line: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "b5", "O-O"],
    best: "Bb3",
    reply: "bxa4",
    timeSpentMs: 800,
    clockMs: 585_000,
  },
  {
    // The bishop on f3 attacks the queen on d1. Qxf3 takes it; exd6 takes a pawn instead.
    name: "made-up-queen",
    habit: "slow_down",
    myColor: "white",
    line: ["e4", "e5", "Nf3", "d6", "d4", "Bg4", "dxe5", "Bxf3", "exd6"],
    best: "Qxf3",
    reply: "Bxd1",
    timeSpentMs: 1_900,
    clockMs: 571_000,
  },
];
