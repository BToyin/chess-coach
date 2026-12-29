/**
 * M2-11 AC1 and AC2: the overlooked reply of a `look_at_reply` slip (spec 6.5), on small games
 * worked out by hand. Each is also played mirrored, with the owner as Black.
 */

import { describe, expect, it } from "vitest";
import type { Color } from "../../../src/core/index.ts";
import { gameHabits } from "../../../src/patterns/index.ts";
import { addGame, emptyDb, type GameSpec, plyOf } from "../M2-02/helpers.ts";
import { COSTS, gameOf, moveOf, REPLIES, TAKE_BACKS, THREATS, WON } from "./helpers.ts";

function resultsOf(color: Color, spec: GameSpec) {
  const db = emptyDb();
  try {
    const habits = gameHabits(db, addGame(db, color, spec));
    if (!habits) throw new Error("The game counts as not analysed");
    return habits.results;
  } finally {
    db.close();
  }
}

describe.each<Color>(["white", "black"])("M2-11: the owner plays %s", (color) => {
  describe.each([
    ["AC1: the reply", REPLIES],
    ["AC1: only taking back", TAKE_BACKS],
    ["AC1: what a check costs", COSTS],
    ["AC2: for free or not", WON],
    ["AC1: replies they already threatened", THREATS],
  ])("%s", (_, cases) => {
    it.each(cases)("$name", (c) => {
      const { slips } = resultsOf(color, gameOf(c)).look_at_reply;
      expect(slips).toEqual([
        { ply: plyOf(color, moveOf(c)), freePiece: c.freePiece ?? null, reply: c.want },
      ]);
    });
  });

  it("AC1: slips of the other habits have no reply", () => {
    // 1.e4 d5 2.exd5 c6 3.dxc6 g6 4.h3 bxc6: two pawns ahead, very low on time, and Nc3 was better.
    const results = resultsOf(color, {
      moves: "e2e4 d7d5 e4d5 c7c6 d5c6 g7g6 h2h3",
      notes: { 4: { win: 85, clock: 20_000, best: "b1c3", blunder: { reply: "b7c6" } } },
    });
    const plain = [{ ply: plyOf(color, 4), freePiece: null, reply: null }];
    expect(results.keep_time.slips).toEqual(plain);
    expect(results.careful_when_winning.slips).toEqual(plain);
    expect(results.develop_first.slips).toEqual(plain);
    expect(results.look_at_reply.slips[0]?.reply).toEqual({
      kind: "capture",
      piece: "pawn",
      takes: "pawn",
      gives: null,
      costs: null,
    });
  });
});
