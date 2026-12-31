/**
 * M2-07 AC1 to AC5: which games are an Italian or a Pirc, the mistake counted in each, and what
 * `coach report --details` says about them. Constructed games, then the 12 fixture games, whose
 * openings were read from their moves by hand (the PR lists them).
 */

import { rmSync } from "node:fs";
import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { runAnalyze } from "../../../src/cli/commands/analyze.ts";
import { focusLines, LINE_WIDTH, lastFocusLines } from "../../../src/cli/commands/report.ts";
import { HABITS } from "../../../src/core/index.ts";
import { gameHabits, gameOpening, updateFocus } from "../../../src/patterns/index.ts";
import {
  clockMeasures,
  focusReport,
  lastFocusReport,
  openingNotes,
} from "../../../src/report/index.ts";
import { openHomeDb } from "../M1-06/helpers.ts";
import { emptyDb } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { lines, pick, text } from "../M2-05/helpers.ts";
import { addOpening, type OpeningGame } from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

const openingOf = (color: OpeningGame["color"], moves: string) =>
  gameOpening(db, addOpening(db, { color, moves }))?.opening ?? null;

/** Whether the opening's mistake counts when the owner's move `move` cost `cost`. */
const mistake = (color: OpeningGame["color"], moves: string, move: number, cost = 5) =>
  gameOpening(db, addOpening(db, { color, moves, costs: { [move]: cost } }))?.mistake;

/** `n` times, both sides move a piece out and back. */
const wait = (n: number, there: string, back: string) =>
  Array.from({ length: n }, (_, i) => (i % 2 === 0 ? there : back)).join(" ");

const ITALIAN = "e4 e5 Nf3 Nc6 Bc4 Bc5";
const PIRC = "e4 d6 d4 Nf6 Nc3 g6";
const ITALIAN_TIP =
  "Tip for the Italian: if nothing attacks your bishop on c4, leave it there and castle.";
const PIRC_TIP = "Tip for the Pirc: put your bishop on g7 and castle before you play Bg4.";

describe("M2-07 AC1: recognised", () => {
  it.each([
    ["Nf3 first", ITALIAN],
    ["Bc4 first", "e4 e5 Bc4 Nc6 Nf3"],
    ["the second one on move 5", "e4 e5 a3 a6 h3 h6 Nf3 Nc6 Bc4"],
    ["Bc4 with check", "e4 e5 Nf3 f6 a3 Kf7 Bc4+"],
    ["Nc3 before both", "e4 e5 Nc3 Nf6 Bc4 Nc6 Nf3"],
  ])("Italian as White: %s", (_, moves) => {
    expect(openingOf("white", moves)).toBe("italian");
  });

  it.each([
    ["Bc4 only on move 6", "e4 e5 a3 a6 h3 h6 Nf3 Nc6 Nc3 d6 Bc4"],
    ["Nf3 only on move 6", "e4 e5 Bc4 Nc6 a3 a6 h3 h6 Nc3 d6 Nf3"],
    ["no Nf3", "e4 e5 Bc4 Nc6 d3 d6"],
    ["the bishop goes to b5", "e4 e5 Nf3 Nc6 Bb5 a6"],
    ["the bishop takes on c4", "e4 e5 Nf3 d5 c4 dxc4 Bxc4"],
    ["1...e6", "e4 e6 Nf3 d6 Bc4"],
    ["1...d6: a Pirc, but the owner is White", "e4 d6 Nf3 Nf6 Bc4 Bg4"],
    ["e5 only on move 2", "e4 Nc6 Nf3 e5 Bc4"],
    ["e4 only on move 2", "Nf3 Nc6 e4 e5 Bc4"],
    ["one move", "e4"],
  ])("White, but not an Italian: %s", (_, moves) => {
    expect(openingOf("white", moves)).toBeNull();
  });

  it.each([
    ["the usual moves", PIRC],
    ["only 1.e4 d6", "e4 d6"],
  ])("Pirc as Black: %s", (_, moves) => {
    expect(openingOf("black", moves)).toBe("pirc");
  });

  it.each([
    ["the same position by 1.d4", "d4 d6 e4 Nf6 Nc3 g6"],
    ["the same position by 1...Nf6", "e4 Nf6 Nc3 d6 d4 g6"],
    ["the same position by 1...g6", "e4 g6 d4 d6 Nc3 Nf6"],
    ["an Italian, but the owner is Black", ITALIAN],
  ])("Black, but not a Pirc: %s", (_, moves) => {
    expect(openingOf("black", moves)).toBeNull();
  });

  it("a game that isn't analysed has no opening yet", () => {
    const id = addOpening(db, { color: "white", moves: ITALIAN, analysed: false });
    expect(gameOpening(db, id)).toBeNull();
    expect(gameOpening(db, "test:unknown")).toBeNull();
  });
});

describe("M2-07 AC2: the Italian mistake", () => {
  const moved = `${ITALIAN} c3 Nf6 Bb5`;

  it("the bishop leaves c4 at a cost of 5 or more", () => {
    expect(mistake("white", moved, 5, 5)).toBe(true);
    expect(mistake("white", moved, 5, 4.99)).toBe(false);
  });

  it.each([
    ["to another square", "Bd3"],
    ["by capturing", "Bxf7+"],
  ])("it doesn't count when the best move was with that same bishop, %s", (_, best) => {
    const game: OpeningGame = { color: "white", moves: moved, costs: { 5: 20 } };
    expect(gameOpening(db, addOpening(db, { ...game, best: { 5: best } }))?.mistake).toBe(false);
  });

  it.each([
    ["castling", "O-O"],
    ["a pawn move", "d3"],
  ])("it counts when the best move left the bishop on c4: %s", (_, best) => {
    const game: OpeningGame = { color: "white", moves: moved, costs: { 5: 20 } };
    expect(gameOpening(db, addOpening(db, { ...game, best: { 5: best } }))?.mistake).toBe(true);
  });

  it("a game still counts for another move where the bishop could have stayed", () => {
    const game: OpeningGame = {
      color: "white",
      moves: `${ITALIAN} c3 Nf6 Bb3 d6 Bc4 a6 Bd3`,
      costs: { 5: 8, 7: 8 },
    };
    const mistakeWith = (best: Record<number, string>) =>
      gameOpening(db, addOpening(db, { ...game, best }))?.mistake;
    expect(mistakeWith({ 5: "Bd3", 7: "O-O" })).toBe(true);
    expect(mistakeWith({ 5: "Bd3", 7: "Bb3" })).toBe(false);
  });

  it("a costly move of another piece doesn't count, nor a bishop that was elsewhere", () => {
    expect(mistake("white", moved, 4, 20)).toBe(false); // c3
    expect(mistake("white", moved, 3, 20)).toBe(false); // Bc4 itself
    expect(mistake("white", `${moved} a6 Ba4`, 6, 20)).toBe(false); // from b5
    expect(mistake("white", `${ITALIAN} d3 d6 Bg5`, 5, 20)).toBe(false); // the other bishop
  });

  it("a capture doesn't count, whatever it cost", () => {
    expect(mistake("white", `${ITALIAN} Bxf7+`, 4, 30)).toBe(false);
  });

  it("a rook that leaves c4 later isn't the bishop", () => {
    const moves = "e4 e5 Nf3 Nc6 Bc4 Bc5 a4 a6 Bxf7+ Kxf7 Ra3 Kf8 Rc3 Kf7 Rc4 Kf8 Rb4 Kf7";
    expect(mistake("white", moves, 9, 20)).toBe(false);
  });

  it("move 15 counts and move 16 doesn't", () => {
    const castled = `${ITALIAN} O-O Nf6 d3 O-O`; // 5 moves
    const game = (n: number) => `${castled} ${wait(n, "Kh1 Kh8", "Kg1 Kg8")} Bb3`;
    expect(mistake("white", game(9), 15)).toBe(true);
    expect(mistake("white", game(10), 16)).toBe(false);
  });
});

describe("M2-07 AC3: the Pirc mistake", () => {
  const early = "e4 d6 d4 Nf6 Nc3 Bg4";
  const bg7 = `${PIRC} Nf3 Bg7 Be2`; // 4 moves

  it("...Bg4 with neither done, at a cost of 5 or more", () => {
    expect(mistake("black", early, 3, 5)).toBe(true);
    expect(mistake("black", early, 3, 4.99)).toBe(false);
  });

  it("...Bg4 still counts when the best move was with that same bishop", () => {
    const game: OpeningGame = { color: "black", moves: early, costs: { 3: 8 }, best: { 3: "Bd7" } };
    expect(gameOpening(db, addOpening(db, game))?.mistake).toBe(true);
  });

  it("one of the two isn't enough: only ...Bg7, or only castling", () => {
    expect(mistake("black", `${bg7} Bg4`, 5)).toBe(true);
    const castled = "e4 d6 d4 e5 Nf3 Be7 Nc3 Nf6 Be2 O-O O-O Bg4";
    expect(mistake("black", castled, 6)).toBe(true);
  });

  it("after both, in either order, it doesn't count", () => {
    expect(mistake("black", `${bg7} O-O O-O Bg4`, 6, 20)).toBe(false);
    // Castling first (the bishop goes out by e7 and comes back to f8 and g7).
    const castledFirst = "e4 d6 d4 g6 Nf3 e5 Nc3 Be7 Be2 Nf6 O-O O-O a3 Re8 h3 Bf8 a4 Bg7 b3 Bg4";
    expect(mistake("black", castledFirst, 10, 20)).toBe(false);
  });

  it("doing both later in the game doesn't undo it", () => {
    expect(mistake("black", `${early} f3 Bd7 Be3 g6 Qd2 Bg7 O-O-O O-O`, 3)).toBe(true);
  });

  it("a capture on g4 or another costly move doesn't count", () => {
    expect(mistake("black", "e4 d6 g4 Bxg4", 2, 20)).toBe(false);
    expect(mistake("black", "e4 d6 d4 Nf6 Nc3 Ng4", 3, 20)).toBe(false);
    expect(mistake("black", early, 2, 20)).toBe(false); // ...Nf6
  });

  it("move 15 counts and move 16 doesn't", () => {
    const game = (n: number) => `e4 d6 ${wait(n, "Nf3 Nf6", "Ng1 Ng8")} a3 Bg4`;
    expect(mistake("black", game(13), 15)).toBe(true);
    expect(mistake("black", game(14), 16)).toBe(false);
  });
});

/** An Italian where the bishop leaves c4 at a cost once every knight and bishop is out. */
const LATE_BISHOP: OpeningGame = {
  color: "white",
  moves: `${ITALIAN} Nc3 Nf6 d3 d6 Bg5 h6 Bb3`,
  costs: { 7: 8 },
  result: "0-1",
};
const EARLY_BG4: OpeningGame = {
  color: "black",
  moves: "e4 d6 d4 Nf6 Nc3 Bg4",
  costs: { 3: 8 },
  result: "1-0",
};

const add = (...games: OpeningGame[]) => {
  for (const game of games) addOpening(db, game);
};

/** What `coach report --details` prints. */
const details = (from: Database = db) =>
  focusLines(
    focusReport(from),
    clockMeasures(from, () => "comfortable"),
    openingNotes(from),
  );
const openingPart = (from?: Database) => {
  const output = details(from);
  const at = output.findIndex((line) => line.startsWith("YOUR OPENINGS"));
  return at === -1 ? null : output.slice(at);
};

describe("M2-07 AC4: shown in --details", () => {
  it("games, wins, draws and losses from the owner's side, below everything else", () => {
    add(
      { color: "white", moves: ITALIAN, result: "1-0" },
      { color: "white", moves: ITALIAN, result: "1-0" },
      { color: "white", moves: ITALIAN, result: "0-1" },
      { color: "white", moves: "e4 c5", result: "1-0" },
      { color: "black", moves: PIRC, result: "0-1" },
      { color: "black", moves: PIRC, result: "1/2-1/2" },
      { color: "black", moves: PIRC, result: "1-0" },
      { color: "black", moves: PIRC, result: "1-0" },
    );
    pick(db, "look_at_reply", "evidence");
    expect(openingPart()).toEqual([
      "YOUR OPENINGS, LAST 8 GAMES",
      "                   games  won  drawn  lost",
      "Italian, as White      3    2      0     1",
      "Pirc, as Black         4    1      1     2",
    ]);
  });

  it("the tip appears from the second game with the mistake, for each opening on its own", () => {
    pick0();
    add(LATE_BISHOP, EARLY_BG4);
    expect(text(details())).not.toContain("Tip");
    add(LATE_BISHOP);
    expect(text(details())).toContain(ITALIAN_TIP);
    expect(text(details())).not.toContain("Tip for the Pirc");
    add(EARLY_BG4);
    expect(text(details())).toMatch(new RegExp(`${ITALIAN_TIP} ${PIRC_TIP}$`));
    for (const line of details()) expect(line.length).toBeLessThanOrEqual(LINE_WIDTH);
  });

  it("the mistake twice in one game is one game", () => {
    pick0();
    add({
      color: "white",
      moves: `${ITALIAN} c3 Nf6 Bb3 d6 Bc4 a6 Bd3`,
      costs: { 5: 8, 7: 8 },
    });
    expect(openingNotes(db)).toMatchObject([{ opening: "italian", games: 1, showTip: false }]);
  });

  it("only an opening that was played is shown, and no part at all without one", () => {
    pick0();
    expect(openingPart()).toBeNull();
    add({ color: "black", moves: PIRC });
    expect(openingPart()).toEqual([
      "YOUR OPENINGS, LAST 2 GAMES",
      "                games  won  drawn  lost",
      "Pirc, as Black      1    0      1     0",
    ]);
  });

  it("only the last 20 analysed games count", () => {
    add(LATE_BISHOP, LATE_BISHOP, LATE_BISHOP);
    play(db, times(18, "+"));
    add({ ...LATE_BISHOP, analysed: false });
    // The last 20 are 18 other games and 2 Italians; the third Italian is older.
    expect(openingNotes(db)).toMatchObject([{ games: 2, showTip: true }]);
    play(db, ["+"]);
    expect(openingNotes(db)).toMatchObject([{ games: 1, showTip: false }]);
    expect(openingNotes(db, { WINDOW_GAMES: 22 })).toMatchObject([{ games: 3 }]);
  });

  /** One other game with a focus, so the report has something to print. */
  function pick0() {
    add({ color: "white", moves: "d4 d5" });
    pick(db, "look_at_reply", "evidence");
  }
});

describe("M2-07 AC5: only there", () => {
  const OPENING_WORDS = /italian|pirc|opening|c4|g7/i;

  it("an opening mistake in every game is never the focus and changes no other report", () => {
    add(...times(6, "").map(() => LATE_BISHOP));
    // The mistake is a slip in no habit here, so nothing but the opening notes knows about it.
    for (const id of db.prepare<[], string>("SELECT id FROM games").pluck().all())
      for (const habit of HABITS) expect(gameHabits(db, id)?.results[habit].slips).toEqual([]);
    expect(updateFocus(db)).toMatchObject({ habit: "look_at_reply", reason: "nothing_stands_out" });
    expect(text(lines(db))).not.toMatch(OPENING_WORDS);
    expect(text(lastFocusLines(lastFocusReport(db)))).not.toMatch(OPENING_WORDS);
    expect(text(details())).toContain(ITALIAN_TIP);
  });

  it("the 12 fixture games: the openings read by hand, and the rest of --details as it was", async () => {
    const home = makeFixtureHome();
    try {
      await runAnalyze({ home, out: () => {}, err: () => {} });
      const homeDb = openHomeDb(home);
      try {
        const found = homeDb
          .prepare<[], string>("SELECT id FROM games ORDER BY id")
          .pluck()
          .all()
          .flatMap((id) => {
            const game = gameOpening(homeDb, id);
            return game ? [[id.replace("fixture:", ""), game.opening, game.mistake]] : [];
          });
        expect(found).toEqual([
          ["rapid-01", "italian", false], // 9.Bb5+: the knight on e5 attacked the bishop (M2-11)
          ["rapid-01-no-clocks", "italian", false], // the same game
          ["rapid-03", "pirc", false],
          ["rapid-06", "italian", false],
          ["rapid-07", "pirc", false], // 10...Bg4 after ...Bg7 and castling
          ["rapid-08", "italian", false], // 6.Bb5; better was 6.Bd3, the same bishop
          ["rapid-09", "pirc", false],
        ]);
        const all = details(homeDb);
        const added = ["", ...(openingPart(homeDb) ?? [])];
        const clock = clockMeasures(homeDb, () => "comfortable");
        expect(all.slice(0, -added.length)).toEqual(focusLines(focusReport(homeDb), clock));
      } finally {
        homeDb.close();
      }
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }, 60_000);
});
