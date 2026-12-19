import { describe, expect, it } from "vitest";
import type { Game, Ply } from "../../../src/core/index.ts";
import { timeSpent } from "../../../src/data/ingest/clock.ts";
import { toPlies } from "../../../src/data/ingest/ingest.ts";
import { type PgnPly, readPgn } from "../../../src/data/ingest/pgn.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { insertNewGames } from "../../../src/db/repos/games.ts";
import { gamesWithoutPlies, getPlies, insertPlies } from "../../../src/db/repos/plies.ts";

function plies(pgn: string): PgnPly[] {
  const outcome = readPgn(pgn);
  if (outcome.kind !== "plies") throw new Error(outcome.reason);
  return outcome.plies;
}

describe("readPgn", () => {
  it("reports text with no game, an invalid FEN tag and an illegal move", () => {
    expect(readPgn("")).toEqual({ kind: "unreadable", reason: "no game in the PGN" });
    expect(readPgn('[FEN "not a fen"]\n\n1. e4 *')).toEqual({
      kind: "unreadable",
      reason: "invalid starting position",
    });
    expect(readPgn("1. e4 e5 2. Ke3 *")).toEqual({
      kind: "unreadable",
      reason: "illegal move Ke3 at ply 3",
    });
  });

  it("reads a game with no moves as no plies", () => {
    expect(readPgn('[Result "1-0"]\n\n1-0')).toEqual({ kind: "plies", plies: [] });
  });

  it("reads the main line only, and rounds clocks to the millisecond", () => {
    const read = plies("1. e4 {[%clk 0:09:58.5]} (1. d4 d5) 1... e5 {[%clk 0:00:00.1]} *");
    expect(read.map((p) => [p.san, p.clockMsAfter])).toEqual([
      ["e4", 598_500],
      ["e5", 100],
    ]);
  });

  it("writes normalised SAN, whatever the PGN's spelling", () => {
    expect(plies("1. Ng1f3 d7d5 *").map((p) => p.san)).toEqual(["Nf3", "d5"]);
  });

  it("starts from a FEN tag", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const read = plies(`[SetUp "1"]\n[FEN "${fen}"]\n\n1. e4 *`);
    expect(read[0]).toMatchObject({ fenBefore: fen, uci: "e2e4", side: "white" });
  });
});

const ply = (side: "white" | "black", clockMsAfter: number | null, clockKnown = true): PgnPly => ({
  fenBefore: "",
  fenAfter: "",
  fenKeyBefore: "",
  san: "",
  uci: "",
  side,
  clockMsAfter,
  clockKnown,
});

describe("timeSpent", () => {
  const game = { myColor: "white" as const, baseMs: 60_000, incrementMs: 1_000 };

  it("gives values on the owner's moves only", () => {
    const spent = timeSpent(
      [ply("white", 58_000), ply("black", 59_000), ply("white", 55_000)],
      game,
    );
    expect(spent.map((s) => s.timeSpentMs)).toEqual([3_000, null, 4_000]);
  });

  it("is null for the first own move when its clock is missing, and for the next own move", () => {
    const spent = timeSpent(
      [
        ply("white", null),
        ply("black", 59_000),
        ply("white", 55_000),
        ply("black", 58_000),
        ply("white", 54_000),
      ],
      game,
    );
    expect(spent.map((s) => s.timeSpentMs)).toEqual([null, null, null, null, 2_000]);
  });

  it("is null for the first own move when the base time is unknown", () => {
    const spent = timeSpent([ply("white", 58_000), ply("white", 57_000)], {
      ...game,
      baseMs: null,
    });
    expect(spent).toEqual([
      { timeSpentMs: null, timeSpentApprox: false },
      { timeSpentMs: 2_000, timeSpentApprox: false },
    ]);
  });

  it("is null without clock data, even when a clock value is present", () => {
    expect(timeSpent([ply("white", 58_000, false)], game)).toEqual([
      { timeSpentMs: null, timeSpentApprox: false },
    ]);
  });

  it("clamps to 0 and marks approximate; an unknown increment is approximate too", () => {
    expect(timeSpent([ply("white", 62_000)], game)).toEqual([
      { timeSpentMs: 0, timeSpentApprox: true },
    ]);
    expect(timeSpent([ply("white", 58_000)], { ...game, incrementMs: null })).toEqual([
      { timeSpentMs: 2_000, timeSpentApprox: true },
    ]);
  });
});

describe("toPlies", () => {
  it("numbers plies from 1 and sets is_mine from my_color", () => {
    const outcome = toPlies({
      id: "g",
      pgn: "1. e4 e5 *",
      myColor: "black",
      baseMs: null,
      incrementMs: null,
    });
    expect(
      outcome.kind === "plies" && outcome.plies.map((p) => [p.gameId, p.ply, p.isMine]),
    ).toEqual([
      ["g", 1, false],
      ["g", 2, true],
    ]);
  });
});

describe("plies repository", () => {
  const game = (id: string, endTime: number): Game => ({
    id,
    url: id,
    endTime,
    timeClass: "rapid",
    timeControl: "600+2",
    baseMs: 600_000,
    incrementMs: 2_000,
    rules: "chess",
    myColor: "white",
    myRating: null,
    oppRating: null,
    result: "1-0",
    termination: "",
    pgn: "1. e4 1-0",
    fetchedAt: 0,
  });
  const row: Ply = {
    gameId: "b",
    ply: 1,
    fenBefore: "f0",
    fenAfter: "f1",
    fenKeyBefore: "k0",
    san: "e4",
    uci: "e2e4",
    side: "white",
    clockMsAfter: 599_000,
    clockKnown: true,
    timeSpentMs: 3_000,
    timeSpentApprox: true,
    isMine: true,
  };

  it("lists games without plies oldest first, and round-trips a ply", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    insertNewGames(db, [game("a", 30), game("b", 10), game("c", 20)]);
    expect(gamesWithoutPlies(db).map((g) => g.id)).toEqual(["b", "c", "a"]);
    expect(gamesWithoutPlies(db)[0]).toEqual({
      id: "b",
      pgn: "1. e4 1-0",
      myColor: "white",
      baseMs: 600_000,
      incrementMs: 2_000,
    });

    expect(insertPlies(db, [row])).toBe(1);
    expect(getPlies(db, "b")).toEqual([row]);
    expect(gamesWithoutPlies(db).map((g) => g.id)).toEqual(["c", "a"]);
  });

  it("leaves a stored ply unchanged and counts only new ones", () => {
    const db = openDatabase(":memory:");
    migrate(db);
    insertNewGames(db, [game("b", 10)]);
    insertPlies(db, [row]);
    expect(
      insertPlies(db, [
        { ...row, san: "changed" },
        { ...row, ply: 2, isMine: false },
      ]),
    ).toBe(1);
    expect(getPlies(db, "b").map((p) => [p.ply, p.san, p.isMine])).toEqual([
      [1, "e4", true],
      [2, "e4", false],
    ]);
  });
});
