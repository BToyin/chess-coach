/** M2-02: what the acceptance tests don't cover: determinism, config overrides and rare moves. */

import { afterAll, describe, expect, it } from "vitest";
import type { GameHabits, HabitSlip } from "../../../src/core/index.ts";
import { gameHabits, slipIdea } from "../../../src/patterns/index.ts";
import { analyzedHome, cleanHomes, openHomeDb } from "../../acceptance/M1-06/helpers.ts";
import { addGame, emptyDb, type GameSpec } from "../../acceptance/M2-02/helpers.ts";

afterAll(cleanHomes);

function check(spec: GameSpec, overrides?: Parameters<typeof gameHabits>[2]): GameHabits {
  const db = emptyDb();
  try {
    const result = gameHabits(db, addGame(db, "white", spec), overrides);
    if (!result) throw new Error("the game counts as not analysed");
    return result;
  } finally {
    db.close();
  }
}

const plies = (slips: HabitSlip[]) => slips.map((s) => s.ply);

describe("determinism (spec 10.1)", () => {
  it("analysing the 12 fixture games twice gives byte-identical habit results and ideas", async () => {
    const analyse = async () => {
      const db = openHomeDb((await analyzedHome()).home);
      try {
        const ids = db.prepare<[], string>("SELECT id FROM games ORDER BY id").pluck().all();
        return ids.map((id) => {
          const habits = gameHabits(db, id);
          const slips = Object.values(habits?.results ?? {}).flatMap((r) => r.slips);
          return habits && { habits, ideas: slips.map((s) => slipIdea(db, id, s.ply)) };
        });
      } finally {
        db.close();
      }
    };
    const first = await analyse();
    expect(first).toHaveLength(12);
    expect(first).not.toContain(null);
    expect(JSON.stringify(await analyse())).toBe(JSON.stringify(first));
  }, 240_000);
});

describe("keep_time", () => {
  it("uses the time-trouble limits from the config", () => {
    const spec: GameSpec = { moves: "e2e4 e7e5 g1f3 b8c6", notes: { 2: { clock: 100_000 } } };
    expect(plies(check(spec).results.keep_time.slips)).toEqual([]);
    const strict = check(spec, { TIME_TROUBLE_MS: 120_000 });
    expect(plies(strict.results.keep_time.slips)).toEqual([3]);
  });
});

describe("look_at_reply", () => {
  it("names the piece taken by a pawn that promotes on the same move", () => {
    // 1.a3 h5 2.a4 h4 3.a5 h3 4.a6 hxg2 5.d3, and gxh1=Q takes the rook.
    const moves = "a2a3 h7h5 a3a4 h5h4 a4a5 h4h3 a5a6 h3g2 d2d3";
    const r = check({ moves, notes: { 5: { blunder: { reply: "g2h1q" } } } });
    expect(r.results.look_at_reply.slips).toEqual([
      {
        ply: 9,
        freePiece: "rook",
        reply: { kind: "capture", piece: "pawn", takes: "rook", gives: "nothing", costs: null },
      },
    ]);
  });

  it("takes nothing off when the piece that is taken back had captured nothing (M2-09)", () => {
    // 1.Nf3 e5 2.d4 exd4 3.Ne5 Nc6 4.Nd3 b6 5.Nb4 Nxb4: the knight moved to an empty square.
    const moves = "g1f3 e7e5 d2d4 e5d4 f3e5 b8c6 e5d3 b7b6 d3b4";
    const r = check({ moves, notes: { 5: { blunder: { reply: "c6b4" } } } });
    expect(r.results.look_at_reply.slips).toEqual([
      {
        ply: 9,
        freePiece: "knight",
        reply: { kind: "capture", piece: "knight", takes: "knight", gives: "nothing", costs: null },
      },
    ]);
  });
});

describe("develop_first", () => {
  const slips = (moves: string, at: number, best: string) =>
    plies(check({ moves, notes: { [at]: { drop: 9, best } } }).results.develop_first.slips);

  it("after castling queenside, a rook move counts when the better move develops (M2-11)", () => {
    // 1.d4 d5 2.Nc3 Nf6 3.Bf4 e6 4.Qd3 Be7 5.O-O-O O-O 6.Re1, with Bf1 and Ng1 at home. Better was
    // 6.Nf3, or 6.h3.
    const moves = "d2d4 d7d5 b1c3 g8f6 c1f4 e7e6 d1d3 f8e7 e1c1 e8g8 d1e1";
    expect(slips(moves, 6, "g1f3")).toEqual([11]);
    expect(slips(moves, 6, "h2h3")).toEqual([]);
  });

  it("no slip when the best move was with the rook that castling moved (M2-09)", () => {
    // The same game, but better was Rd2.
    const moves = "d2d4 d7d5 b1c3 g8f6 c1f4 e7e6 d1d3 f8e7 e1c1 e8g8 d1e1";
    expect(slips(moves, 6, "d1d2")).toEqual([]);
  });

  it("a knight that went back to its starting square is at home again", () => {
    // 1.Nf3 Nf6 2.Ng1 Ng8 3.h3 when Nf3 was best
    expect(slips("g1f3 g8f6 f3g1 f6g8 h2h3", 3, "g1f3")).toEqual([5]);
  });

  it("a knight on a bishop's starting square doesn't develop by leaving it", () => {
    // 1.e4 e5 2.Bc4 Nc6 3.d3 Nf6 4.Nd2 Be7 5.h3 O-O 6.Nf1 d6 7.a3, with Bc1 and Ng1 at home
    const moves = "e2e4 e7e5 f1c4 b8c6 d2d3 g8f6 b1d2 f8e7 h2h3 e8g8 d2f1 d7d6 a2a3";
    expect(slips(moves, 7, "f1g3")).toEqual([]);
    expect(slips(moves, 7, "g1f3")).toEqual([13]);
  });
});
