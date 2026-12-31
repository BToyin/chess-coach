/**
 * M2-10 on the 12 fixture games: the idea behind the better move for every slip of look_at_reply,
 * careful_when_winning and develop_first, each worked out by hand on the board (spec 6.5).
 *
 * null means that none of the nine ideas is true. "The reply" is the stored best reply to the move
 * played, which decides `stop_mate` and `stop_check`.
 */

import type { Database } from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Idea, PieceRole } from "../../../src/core/index.ts";
import { gameHabits, slipIdea, topIdea } from "../../../src/patterns/index.ts";
import { analyzedHome, cleanHomes, gameId, openHomeDb } from "../M1-06/helpers.ts";

type Want = [Idea, PieceRole | null] | null;

/** rapid-01 is stored twice, once without clocks. */
const RAPID_01: Record<number, Want> = {
  // 8.d5, best O-O. Nothing was attacked: Bxc3 and Bxf3 are even trades.
  15: ["develop", null],
};

const SLIPS: Record<string, Record<number, Want>> = {
  "missed-rook-skewer": {
    // 4.Bc4, best d5. Nxe4 is still on after d5, so it protects nothing. d5 hits Nc6 (3 - 1);
    // Bc4 looks at a pawn only.
    7: ["attack", "knight"],
    // 5.Ne5, best d5. The same knight; Ne5 looks at it too, but Nxc6 dxc6 is even.
    9: ["attack", "knight"],
    // 28.Red1 Ba4+ won the rook on d1. The check was there before: nothing guarded a4. After the
    // best move, a4, Bxa4+ Rxa4 loses 2. Nothing was attacked yet.
    55: ["stop_check", null],
  },
  "rapid-01": RAPID_01,
  "rapid-01-no-clocks": RAPID_01,
  "rapid-02": {},
  "rapid-03": {}, // the blunder at ply 52 is below
  // 11.Bf4 allowed Nf3#. Best Qa4+ is a check, so stopping the mate isn't said.
  "rapid-04": { 21: null },
  // 22.fxe5 allowed Qxg2#, which was already threatened. After the best move, Rxe3, the knight that
  // guarded g2 is gone and the king can take back. It also protects the pawn on g2, but the mate
  // comes first.
  "rapid-05": { 43: ["stop_mate", null] },
  // 9.a3, best Nd5. It hits the queen on f6 (Nxf6 Nxf6: 9 - 3); a3 hits only a bishop.
  "rapid-06": { 17: ["attack", "queen"] },
  "rapid-07": {
    24: ["develop", "knight"], // 12...c5, best Nd7. Nothing was attacked yet; e5 comes next.
    26: ["develop", "knight"], // 13...a5, best Nc6. cxb4 cxb4 is even, so b4 wasn't attacked.
    // 56...f4 allowed Re8+, which won the rook, and it was there before. Best Rf4+ leaves the file,
    // but it is a check, so stopping theirs isn't said.
    112: null,
  },
  "rapid-08": {
    // 17.Bc4 allowed Nf3+, best Kh1. Before it, gxf3 exf3 Bxf3 won 3 (3 - 1 + 1), so
    // the check wasn't safe. Nothing was attacked, and a king move is no trade.
    33: null,
    // 18.Bd2, best Ne2. It hits the loose bishop on f4; Bd2 is blocked by Ne3. The reply, Nf3+,
    // loses 3 to gxf3 exf3 Qxf3, so it isn't a safe check.
    35: ["attack", "bishop"],
    // 19.f3, best Be2. It guards f3, but the reply, exf3, is no check. No black piece can take on
    // e2, so it offers no trade.
    37: null,
  },
  "rapid-09": {
    // 17...Bxa1, best bxc4. Both win 2: rook for bishop, and bishop for pawn.
    34: null,
    // 18...bxc4, best Nd7. White's check, Nf6+, was safe, and it still is: Nxf6 Qxf6 is even.
    // It takes nothing, so nothing was attacked.
    36: ["develop", "knight"],
    38: null, // 19...Kg7, best Kh8. Black was in check: both are king moves.
  },
  "rapid-10": {},
};

/** Costly moves that are no slip in these habits: `slipIdea` answers for any analysed owner move. */
const OTHERS: [string, number, Want][] = [
  // 9.Bb5+, best Qa4+. Ne5 attacked the bishop on c4, but the move played also saved it. Qa4+ wins
  // the loose bishop on b4; it is a check, so no attack is named. No slip of develop_first since
  // M2-11, and nor is the next one: the best moves don't develop.
  ["rapid-01", 17, null],
  // 10...Ng4, best b5. It hits Bc4 (bxc4 dxc4: 3 - 1). Ng4 opens g7-c3, but Bxc3 bxc3 is even.
  ["rapid-09", 20, ["attack", "bishop"]],
  // 26...Be6, best Bc6. Rd1 attacked the bishop on d7, but on e6 it was safe too (Bxe6 Rxe6).
  // Bc6 looks at the pawn on f3 only. No white piece can take on c6, so it offers no trade. The
  // owner was ahead, but without an idea it is no slip of careful_when_winning.
  ["rapid-03", 52, null],
  // 16...Na5, best Nc5. Bf3 attacked the knight on e4 (its own Nc6 doesn't cover it).
  ["rapid-02", 32, ["move_away", "knight"]],
  ["rapid-06", 5, ["win_piece", "pawn"]], // 3.Bc4, best Nxe5: a free pawn
  ["rapid-10", 13, ["attack", "knight"]], // 7.Nc3, best e5: it hits Nf6
  ["rapid-10", 37, ["attack", "rook"]], // 19.Bxf6, best c4: it hits Rd5
];

let db: Database;
beforeAll(async () => {
  db = openHomeDb((await analyzedHome()).home);
}, 60_000);
afterAll(() => {
  db?.close();
  cleanHomes();
});

const expected = (want: Want) => want && { idea: want[0], piece: want[1] };

describe("M2-10: the fixture games", () => {
  it("the table covers every slip of the three habits", () => {
    const slips = Object.keys(SLIPS).map((name) => {
      const results = gameHabits(db, gameId(name))?.results;
      const plies = (["look_at_reply", "careful_when_winning", "develop_first"] as const).flatMap(
        (habit) => results?.[habit].slips.map((s) => String(s.ply)) ?? [],
      );
      return [name, [...new Set(plies)].sort()];
    });
    const table = Object.entries(SLIPS).map(([name, wants]) => [name, Object.keys(wants).sort()]);
    expect(slips).toEqual(table);
    expect(slips).toHaveLength(12);
  });

  it.each(
    Object.entries(SLIPS).flatMap(([name, wants]) =>
      Object.entries(wants).map(([ply, want]) => ({ name, ply: Number(ply), want })),
    ),
  )("$name, ply $ply: $want", ({ name, ply, want }) => {
    expect(slipIdea(db, gameId(name), ply)).toEqual(expected(want));
  });

  it.each(OTHERS)("%s, ply %d, no slip in these habits: %o", (name, ply, want) => {
    expect(slipIdea(db, gameId(name), ply)).toEqual(expected(want));
  });

  it("the idea missed most, per habit", () => {
    // Attack at plies 7 and 9 of the skewer game, 17 of rapid-06 and 35 of rapid-08.
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "attack", count: 4 });
    // Its two slips have two ideas, once each: ply 55 of the skewer game stops a check, and
    // ply 35 of rapid-08 attacks.
    expect(topIdea(db, "careful_when_winning")).toBeNull();
    // Develop at ply 15 of rapid-01, twice, and plies 24 and 26 of rapid-07.
    expect(topIdea(db, "develop_first")).toEqual({ idea: "develop", count: 4 });
    expect(topIdea(db, "keep_time")).toBeNull();
    expect(topIdea(db, "look_at_reply", { previous: true })).toBeNull(); // only 12 games
  });

  it("read only: works when the connection refuses every write", () => {
    db.pragma("query_only = ON");
    try {
      expect(slipIdea(db, gameId("rapid-08"), 35)).not.toBeNull();
      expect(topIdea(db, "develop_first")).not.toBeNull();
    } finally {
      db.pragma("query_only = OFF");
    }
  });
});
