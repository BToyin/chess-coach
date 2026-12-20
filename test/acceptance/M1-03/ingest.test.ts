/** M1-03 acceptance tests AC1 to AC5: PGN → `plies` rows, through the database. */

import { describe, expect, it } from "vitest";
import { fenKey, standardUci } from "../../../src/chess/notation.ts";
import type { Ply } from "../../../src/core/index.ts";
import { pgnTag } from "../../../src/data/chesscom/games.ts";
import { fixture, fixtureFiles, gameRow, ingestOne, pgnOf } from "./helpers.ts";

const AC1_COLUMNS = [
  "fenBefore",
  "fenAfter",
  "fenKeyBefore",
  "san",
  "uci",
  "side",
  "clockMsAfter",
  "clockKnown",
] as const;

function ingestFixture(name: string) {
  const f = fixture(name);
  return ingestOne(
    gameRow(f.name, f.pgn, f.myColor, { timeControl: pgnTag(f.pgn, "TimeControl") ?? "" }),
  );
}

const pick = (ply: Pick<Ply, (typeof AC1_COLUMNS)[number]>) =>
  Object.fromEntries(AC1_COLUMNS.map((column) => [column, ply[column]]));

describe("AC1 matches the fixtures", () => {
  it.each(fixtureFiles.map((f) => [f.fixture.name]))(
    "ingesting %s stores plies equal to its M0-05 fixture plies",
    (name) => {
      const { plies, result } = ingestFixture(name);
      const expected = fixture(name).plies;
      expect(result.unreadable).toEqual([]);
      expect(plies.map((p) => p.ply)).toEqual(expected.map((_, i) => i + 1));
      expect(plies.map(pick)).toEqual(expected.map(pick));
    },
  );
});

describe("AC2 standard UCI", () => {
  it("writes all four castling moves king-to-destination (e1g1, e1c1, e8g8, e8c8), as standardUci does", () => {
    const kingside = ingestOne(
      gameRow(
        "castle-a",
        pgnOf("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O d6 5. d3 Be6 6. Nc3 Qd7 7. Be3 O-O-O"),
        "white",
      ),
    ).plies;
    const queenside = ingestOne(
      gameRow("castle-b", pgnOf("1. d4 d5 2. Nc3 Nf6 3. Bf4 e6 4. Qd2 Be7 5. O-O-O O-O"), "white"),
    ).plies;
    const castles = [...kingside, ...queenside].filter((p) => p.san.startsWith("O-O"));
    expect(castles.map((p) => [p.san, p.uci])).toEqual([
      ["O-O", "e1g1"],
      ["O-O-O", "e8c8"],
      ["O-O-O", "e1c1"],
      ["O-O", "e8g8"],
    ]);
    // chessops writes castling king-takes-rook; the stored move is M1-00's standardUci of it.
    const kingTakesRook = { e1g1: "e1h1", e1c1: "e1a1", e8g8: "e8h8", e8c8: "e8a8" } as const;
    for (const p of castles) {
      const raw = kingTakesRook[p.uci as keyof typeof kingTakesRook];
      expect(standardUci(raw, p.fenBefore)).toBe(p.uci);
    }
  });

  it("gives promotions the piece letter, for queen and under-promotions", () => {
    const queen = ingestOne(
      gameRow("promo-q", pgnOf("1. e4 d5 2. exd5 c6 3. dxc6 Nf6 4. cxb7 Nbd7 5. bxa8=Q"), "white"),
    ).plies;
    const knight = ingestOne(
      gameRow("promo-n", pgnOf("1. e4 d5 2. exd5 c6 3. dxc6 Nf6 4. cxb7 Nbd7 5. bxc8=N"), "white"),
    ).plies;
    expect(queen.at(-1)).toMatchObject({ san: "bxa8=Q", uci: "b7a8q" });
    expect(knight.at(-1)).toMatchObject({ san: "bxc8=N", uci: "b7c8n" });
    const fixturePromotions = ingestFixture("rapid-10").plies.filter((p) => p.san.includes("="));
    expect(fixturePromotions.map((p) => p.uci)).toEqual(["a7b8q", "d7d8q"]);
  });

  it("sets fen_key_before with M1-00's fenKey, keeping the en-passant square only when the capture is legal", () => {
    for (const { fixture: f } of fixtureFiles) {
      for (const p of ingestFixture(f.name).plies) expect(p.fenKeyBefore).toBe(fenKey(p.fenBefore));
    }
    const plies = ingestOne(
      gameRow("ep", pgnOf("1. e4 a6 2. e5 d5 3. Nf3 h5 4. Nc3 h4 5. g4 Rh5"), "white"),
    ).plies;
    // After 2... d5 White can take en passant on d6, and after 5. g4 Black can take on g3.
    expect(plies[4]?.fenKeyBefore).toBe(
      "rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6",
    );
    expect(plies[9]?.fenKeyBefore).toBe(
      "rnbqkbnr/1pp1ppp1/p7/3pP3/6Pp/2N2N2/PPPP1P1P/R1BQKB1R b KQkq g3",
    );
    // After 1. e4 no black pawn can take on e3, so the key has no en-passant square, as
    // fenKey gives for the FEN written with e3.
    const afterE4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq";
    expect(plies[1]?.fenKeyBefore).toBe(`${afterE4} -`);
    expect(fenKey(`${afterE4} e3 0 1`)).toBe(`${afterE4} -`);
  });
});

describe("AC3 both colours", () => {
  it.each([
    ["rapid-01", "white"],
    ["rapid-02", "black"],
  ] as const)("in %s (Me as %s), is_mine is true on exactly the owner's moves", (name, color) => {
    const { plies } = ingestFixture(name);
    expect(fixture(name).myColor).toBe(color);
    for (const p of plies) expect(p.isMine).toBe(p.side === color);
    const firstMine = color === "white" ? 1 : 2;
    expect(plies.filter((p) => p.isMine).map((p) => p.ply)).toEqual(
      plies.map((p) => p.ply).filter((n) => n % 2 === firstMine % 2),
    );
  });

  it("is_mine follows my_color for every fixture game", () => {
    for (const { fixture: f } of fixtureFiles) {
      const mine = ingestFixture(f.name).plies.filter((p) => p.isMine);
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((p) => p.side === f.myColor)).toBe(true);
    }
  });
});

describe("AC4 time spent", () => {
  it("as White: the first move uses the base time, then previous own clock − clock after this move", () => {
    const plies = ingestFixture("rapid-01").plies;
    // 10+0. Clocks after 1. e4 9:58.5, 2. Nf3 9:56.8, 3. Bc4 9:55.0.
    expect(plies.slice(0, 6).map((p) => [p.timeSpentMs, p.timeSpentApprox])).toEqual([
      [1_500, false],
      [null, false],
      [1_700, false],
      [null, false],
      [1_800, false],
      [null, false],
    ]);
  });

  it("as Black: the same rule on Black's moves only", () => {
    const plies = ingestFixture("rapid-02").plies;
    // 10+0. Black's clocks after 1... d6 9:59.5, 2... Nf6 9:58.9, 3... g6 9:56.8.
    expect(plies.slice(0, 6).map((p) => p.timeSpentMs)).toEqual([
      null,
      500,
      null,
      600,
      null,
      2_100,
    ]);
  });

  it("adds the increment", () => {
    const pgn = pgnOf(
      "1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:10:03]} 2. Nf3 {[%clk 0:10:00]} 2... Nc6 {[%clk 0:10:01]}",
      "600+5",
    );
    const base = { timeControl: "600+5", incrementMs: 5_000 };
    const white = ingestOne(gameRow("inc-w", pgn, "white", base)).plies;
    const black = ingestOne(gameRow("inc-b", pgn, "black", base)).plies;
    // White: 600 − 598 + 5 = 7 s, then 598 − 600 + 5 = 3 s. Black: 600 − 603 + 5 = 2 s, then 603 − 601 + 5 = 7 s.
    expect(white.map((p) => p.timeSpentMs)).toEqual([7_000, null, 3_000, null]);
    expect(black.map((p) => p.timeSpentMs)).toEqual([null, 2_000, null, 7_000]);
    expect([...white, ...black].some((p) => p.timeSpentApprox)).toBe(false);
  });
});

describe("AC5 clock edge cases", () => {
  it("a game with no clock comments: clock_known = 0, null clock and time spent on every ply", () => {
    const { plies } = ingestFixture("rapid-01-no-clocks");
    expect(plies).toHaveLength(40);
    for (const p of plies) {
      expect(p).toMatchObject({
        clockKnown: false,
        clockMsAfter: null,
        timeSpentMs: null,
        timeSpentApprox: false,
      });
    }
  });

  it("one missing comment on an own move: that ply's clock and time spent, and the owner's next time spent, are null", () => {
    const f = fixture("rapid-01");
    const pgn = f.pgn.replace("3. Bc4 {[%clk 0:09:55]}", "3. Bc4");
    const { plies } = ingestOne(gameRow("missing-own", pgn, "white"));
    expect(plies.every((p) => p.clockKnown)).toBe(true);
    expect(plies[4]).toMatchObject({ ply: 5, clockMsAfter: null, timeSpentMs: null });
    expect(plies[6]).toMatchObject({ ply: 7, timeSpentMs: null });
    // Back to normal on the move after: 4. c3 9:50.5 → 5. d4 9:48.2.
    expect(plies[8]).toMatchObject({ ply: 9, timeSpentMs: 2_300 });
    expect(plies[2]).toMatchObject({ ply: 3, timeSpentMs: 1_700 });
  });

  it("one missing comment on the opponent's move: that ply's clock and the owner's next time spent are null", () => {
    const f = fixture("rapid-01");
    const pgn = f.pgn.replace("3... Bc5 {[%clk 0:09:51.2]}", "3... Bc5");
    const { plies } = ingestOne(gameRow("missing-opp", pgn, "white"));
    expect(plies[5]).toMatchObject({ ply: 6, clockMsAfter: null, timeSpentMs: null });
    expect(plies[6]).toMatchObject({ ply: 7, timeSpentMs: null });
    // 4. c3 9:50.5 → 5. d4 9:48.2.
    expect(plies[8]).toMatchObject({ ply: 9, timeSpentMs: 2_300 });
  });

  it("an unknown increment: time spent uses 0 and time_spent_approx = 1", () => {
    const f = fixture("rapid-01");
    const unknown = { timeControl: "?", incrementMs: null };
    const { plies } = ingestOne(gameRow("no-inc", f.pgn, "white", unknown));
    const mine = plies.filter((p) => p.isMine);
    expect(mine.slice(0, 3).map((p) => p.timeSpentMs)).toEqual([1_500, 1_700, 1_800]);
    expect(mine.every((p) => p.timeSpentApprox)).toBe(true);
    expect(plies.filter((p) => !p.isMine).every((p) => !p.timeSpentApprox)).toBe(true);
  });

  it("a time control that can't be parsed at all: the first own move is null, later ones use increment 0 and are approximate", () => {
    const f = fixture("rapid-01");
    const unparsed = { timeControl: "-", baseMs: null, incrementMs: null };
    const mine = ingestOne(gameRow("no-tc", f.pgn, "white", unparsed)).plies.filter(
      (p) => p.isMine,
    );
    expect(mine[0]).toMatchObject({ timeSpentMs: null, timeSpentApprox: false });
    expect(mine[1]).toMatchObject({ timeSpentMs: 1_700, timeSpentApprox: true });
  });

  it("a negative time spent is clamped to 0 and marked approximate", () => {
    const pgn = pgnOf("1. e4 {[%clk 0:09:50]} 1... e5 {[%clk 0:09:59]} 2. Nf3 {[%clk 0:09:55]}");
    const { plies } = ingestOne(gameRow("negative", pgn, "white"));
    expect(plies[0]).toMatchObject({ timeSpentMs: 10_000, timeSpentApprox: false });
    expect(plies[2]).toMatchObject({ timeSpentMs: 0, timeSpentApprox: true });
  });
});
