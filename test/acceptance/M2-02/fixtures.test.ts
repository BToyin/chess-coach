/**
 * M2-02 on the 12 fixture games, analysed once with the recorded engine output (AC1 to AC5, AC9),
 * with the two rule changes of M2-09 (its AC3), those of M2-10 (its AC6 and AC7) and those of M2-11
 * (its AC1 and AC5).
 *
 * The expected values were worked out by hand from the stored rows. All games have 10 minutes
 * and no increment: the goal is 300 000 ms after move 20, time trouble is below 60 000 ms.
 */

import type { Database } from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type {
  GameHabits,
  Habit,
  HabitSlip,
  MissedReply,
  PieceRole,
} from "../../../src/core/index.ts";
import { gameHabits } from "../../../src/patterns/index.ts";
import { analyzedHome, cleanHomes, gameId, openHomeDb } from "../M1-06/helpers.ts";

interface Expected {
  won: boolean;
  /** The clock after the owner's move 20. */
  goalClock: number | null;
  lowest: number | null;
  /** keep_time: the goal, and the ply of the slip if there is one. Null: doesn't apply. */
  time: { goalMet: boolean | null; slip?: number } | null;
  /** look_at_reply: plies, with the overlooked reply. None of them wins a piece. */
  reply: [number, MissedReply | null][];
  /** careful_when_winning: null when no move had both a win chance of 80 and a lead of 2. */
  winning: number[] | null;
  develop: number[];
}

const takes = (piece: PieceRole, taken: PieceRole): MissedReply => ({
  kind: "capture",
  piece,
  takes: taken,
  gives: null,
  costs: null,
});
const gives = (
  kind: "check" | "checkmate",
  piece: PieceRole,
  costs: MissedReply["costs"] = null,
): MissedReply => ({
  kind,
  piece,
  takes: null,
  gives: null,
  costs,
});

const GAMES: Record<string, Expected> = {
  "missed-rook-skewer": {
    won: false,
    goalClock: 302_900,
    lowest: 1_000,
    time: { goalMet: true, slip: 69 }, // 71 800 after ply 67, 50 300 after ply 69
    // 4.Bc4 Nxe4 takes a pawn (SEE 1); 5.Ne5 Nxe5 dxe5 is an even trade, so it isn't
    // named; 28.Red1 Ba4+ is a check, and Kc3 Bxd1 wins the rook (Rd8 guards d1).
    // 34.h4 Ke6 is quiet.
    reply: [
      [7, takes("knight", "pawn")],
      [9, null],
      [55, gives("check", "bishop", "rook")],
    ],
    winning: [55], // from 93.1, 3 ahead, and a4 stops the check; ply 7 from 81.0 but level, ply 9 from 59.6, 67 from 50.7
    // 5.Ne5 (17.0) moves the knight again, but the best move, d5, develops nothing (M2-11).
    // 4.Bc4 (21.5) develops.
    develop: [],
  },
  "rapid-01": {
    won: true,
    goalClock: 462_600,
    lowest: 462_600,
    time: { goalMet: true },
    reply: [], // 9.Bb5+ c6 is quiet
    winning: [], // ahead from ply 27; the blunder at ply 17 was from 90.6 but level
    // Bc1 at home until move 15. 8.d5 (10.8) when castling was best. 9.Bb5+ (38.9): best was Qa4+,
    // which develops nothing (M2-11). 11.Ba4 (8.8): best was Be2, the same bishop.
    develop: [15],
  },
  "rapid-01-no-clocks": {
    won: true,
    goalClock: null,
    lowest: null,
    time: null,
    reply: [],
    winning: [],
    develop: [15],
  },
  "rapid-02": {
    won: true,
    goalClock: 265_800,
    lowest: 96_100,
    time: { goalMet: false },
    reply: [], // 16...Na5 Qc2 is quiet
    winning: [], // ahead from ply 46; the blunder at ply 32 was from 88.1 but level
    develop: [], // the two dearest early moves cost 4.78 and 4.76
  },
  "rapid-03": {
    won: true,
    goalClock: 361_200,
    lowest: 179_900,
    time: { goalMet: true },
    reply: [], // 26...Be6 Rd6 is quiet
    winning: [], // the blunder at ply 52 was from 89.0, exactly 2 ahead, but Bc6 has no idea
    // 5...Nfd7 (11.7): best was Ng4, the same knight. 7...e6 (6.2): best was a pawn move, g5.
    develop: [],
  },
  "rapid-04": {
    won: true,
    goalClock: null, // 17 owner moves
    lowest: 410_200,
    time: { goalMet: null },
    reply: [[21, gives("checkmate", "knight")]], // 11.Bf4 Nf3#
    winning: null, // 97.4 at move 16, but never 2 ahead; the blunder at ply 21 was from 61.2
    // 6.cxd4 (7.5) and 11.Bf4 (61.2) miss no developing move. 15.Qb4+ (6.4) moves the queen
    // again, but no knight or bishop is at home any more.
    develop: [],
  },
  "rapid-05": {
    won: false,
    goalClock: 267_300,
    lowest: 247_600,
    time: { goalMet: false },
    // 22.fxe5 Qxg2# takes a pawn. 10.Bd2 g4 and 15.Ba5 Qg5 are quiet.
    reply: [[43, gives("checkmate", "queen")]],
    winning: null, // at most 77.7
    // 5.Nc3 (7.8) and 10.Bd2 (38.5) develop. 13.Nf4 (13.1) and 15.Ba5 (25.2) move a piece again,
    // but after 10.Bd2 none is at home.
    develop: [],
  },
  "rapid-06": {
    won: true,
    goalClock: null, // 13 owner moves
    lowest: 451_300,
    time: { goalMet: null },
    reply: [[17, null]], // 9.a3 Bxc3 bxc3 trades bishop for knight (SEE 0); 3.Bc4 Nc6 is quiet
    winning: null, // never 2 ahead; the blunder at ply 17 was from 92.0 but level
    // 3.Bc4 (15.3) develops. 9.a3 (28.5): the best move, Nd5, was with a knight already out.
    develop: [],
  },
  "rapid-07": {
    won: false,
    goalClock: 412_900,
    lowest: 21_900,
    time: { goalMet: true, slip: 100 }, // 68 600 after ply 98, 58 200 after ply 100
    reply: [[112, gives("check", "rook", "rook")]], // 56...f4 Re8+ Kd5 Rxe4 wins the rook; the replies e5 (twice) and Rh8 are quiet
    winning: [], // ahead from ply 36; the blunder at ply 100 was from 82.0 but only a pawn ahead
    develop: [24, 26], // 12...c5 (43.2) and 13...a5 (45.8) when Nd7 and Nc6 were best
  },
  "rapid-08": {
    won: false,
    goalClock: 230_000,
    lowest: 300,
    time: { goalMet: false, slip: 55 }, // 67 400 after ply 53, 37 800 after ply 55
    reply: [
      [33, gives("check", "knight", "queen")],
      [35, gives("check", "knight", "queen")],
      [37, null],
    ], // Nf3+ Qxf3 exf3 twice, queen for knight and pawn; then exf3 gxf3, pawn for pawn
    // From 86.7, 86.8 and 90.0, exactly 2 ahead. Only Ne2 at ply 35 has an idea: it attacks a
    // bishop. Kh1 and Be2 have none.
    winning: [35],
    // 6.Bb5 (8.7): best was Bd3, the same bishop. 5.d5 (6.6): best was dxe5. 9.Bd2 (6.8) develops.
    // 15.Nf5 (6.3): no knight or bishop at home any more.
    develop: [],
  },
  "rapid-09": {
    won: false,
    goalClock: 204_500,
    lowest: 8_700,
    time: { goalMet: false, slip: 54 }, // 63 400 after ply 52, 48 600 after ply 54
    // 17...Bxa1 Qxa1: the bishop is lost (SEE 3) but it had just taken a rook, so it wasn't free and
    // the reply isn't named. Then Nf6+ and Ne8+. 11...e6 Ne4 is quiet.
    reply: [
      [34, null],
      [36, gives("check", "knight")],
      [38, gives("check", "knight")], // a double check: the piece that moved
    ],
    winning: null, // the blunder at ply 34 was from 89.5 but level; at ply 36, 2 ahead, from 33.4
    // 10...Ng4 (9.2) moves the knight again, but the best move, b5, develops nothing. 12...Qb4 (6.1):
    // best was Qc7, the same queen. 8...Qd4 (13.6) is the queen's first move; for 8...Qd4 and 11...e6 (19.2) best was a knight already out.
    develop: [],
  },
  "rapid-10": {
    won: true,
    goalClock: 287_100,
    lowest: 49_400,
    time: { goalMet: false, slip: 93 }, // 62 700 after ply 91, 59 500 after ply 93
    reply: [], // 7.Nc3 Nc6 and 19.Bxf6 Rf5 are quiet
    winning: [], // ahead from ply 53; the blunder at ply 13 was from 90.2 but level, ply 37 from 65.8
    develop: [], // 3.Bc4 (10.9) and 7.Nc3 (36.7) develop
  },
};

/** The full `GameHabits` a table entry stands for. */
function toGameHabits(name: string, endTime: number, want: Expected): GameHabits {
  const result = (habit: Habit, slips: HabitSlip[]) => ({
    habit,
    applies: true,
    slips,
    goalMet: slips.length === 0,
  });
  const off = (habit: Habit) => ({ habit, applies: false, slips: [], goalMet: null });
  const plain = (ply: number): HabitSlip => ({ ply, freePiece: null, reply: null });
  const { time, winning } = want;
  return {
    gameId: gameId(name),
    endTime,
    won: want.won,
    goalClockMs: want.goalClock,
    lowestClockMs: want.lowest,
    results: {
      keep_time:
        time === null
          ? off("keep_time")
          : {
              habit: "keep_time",
              applies: true,
              slips: time.slip === undefined ? [] : [plain(time.slip)],
              goalMet: time.goalMet,
            },
      look_at_reply: result(
        "look_at_reply",
        want.reply.map(([ply, reply]) => ({ ply, freePiece: null, reply })),
      ),
      careful_when_winning:
        winning === null
          ? off("careful_when_winning")
          : result("careful_when_winning", winning.map(plain)),
      develop_first: result("develop_first", want.develop.map(plain)),
    },
  };
}

let db: Database;

beforeAll(async () => {
  db = openHomeDb((await analyzedHome()).home);
}, 60_000);

afterAll(() => {
  db?.close();
  cleanHomes();
});

describe("M2-02 AC1 to AC5: the fixture games, worked out by hand", () => {
  it("the table covers every fixture game", () => {
    const ids = db.prepare<[], string>("SELECT id FROM games ORDER BY id").pluck().all();
    expect(ids).toEqual(Object.keys(GAMES).map(gameId).sort());
  });

  it.each(Object.entries(GAMES))("%s", (name, want) => {
    const endTime = db
      .prepare<[string], number>("SELECT end_time FROM games WHERE id = ?")
      .pluck()
      .get(gameId(name));
    expect(gameHabits(db, gameId(name))).toEqual(toGameHabits(name, endTime ?? Number.NaN, want));
  });
});

// It is given no engine either: only the open database.
describe("M2-02 AC9: read only", () => {
  const runAll = () => Object.keys(GAMES).map((name) => gameHabits(db, gameId(name)));

  it("two runs give equal results", () => {
    expect(runAll()).toEqual(runAll());
  });

  it("works when the connection refuses every write, and leaves the database the same", () => {
    const before = db.serialize();
    db.pragma("query_only = ON"); // from here SQLite answers any write with an error
    try {
      const results = runAll();
      expect(results).toHaveLength(12);
      expect(results).not.toContain(null);
    } finally {
      db.pragma("query_only = OFF");
    }
    expect(db.serialize().equals(before)).toBe(true);
  });
});
