/**
 * M2-06 AC1 to AC3, AC6 and AC9: what `coach report --last` prints, on small constructed games
 * (the codes of `../M2-03/helpers.ts`: "RD-" is a lost game with a `look_at_reply` slip at move 4
 * and a `develop_first` slip at move 7).
 */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LINE_WIDTH, lastFocusLines } from "../../../src/cli/commands/report.ts";
import { HABITS, type Habit } from "../../../src/core/index.ts";
import { habitRule } from "../../../src/report/habit-words.ts";
import { lastFocusReport } from "../../../src/report/index.ts";
import { emptyDb, type GameSpec, shuffle } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { pick, playGame, text } from "../M2-05/helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

const lines = () => lastFocusLines(lastFocusReport(db), "UTC");
const HINT = 'To see your worst moves on a board, run "coach report --last --board".';
const BEFORE = "You played this game before you got this focus.";

/** The focus is picked first, then the last game is played. */
function reportAfter(habit: Habit, last: string | GameSpec): string[] {
  play(db, times(3, "+"));
  pick(db, habit, "evidence");
  if (typeof last === "string") play(db, [last]);
  else playGame(db, last);
  return lines();
}

/** The paragraph with the rule, on one line. */
const takeaway = (output: string[]) => text(output.slice(output.indexOf("") + 1, -2));

describe("M2-06 AC1: focus first", () => {
  const clockAt20 = (clock: number, base?: number): GameSpec => ({
    moves: shuffle(20),
    notes: { 20: { clock } },
    ...(base === undefined ? {} : { base }),
  });

  it.each<[string, Habit, string | GameSpec, string]>([
    [
      "clock, exactly the goal",
      "keep_time",
      clockAt20(300_000),
      "You kept to your focus: 5:00 left at move 20. The goal is 5:00.",
    ],
    [
      "clock, a tenth of a second less",
      "keep_time",
      clockAt20(299_900),
      "Not this time: 4:59 left at move 20. The goal is 5:00.",
    ],
    [
      "clock, a 15-minute game",
      "keep_time",
      clockAt20(190_000, 900_000),
      "Not this time: 3:10 left at move 20. The goal is 7:30.",
    ],
    [
      "clock, 19 moves",
      "keep_time",
      { moves: shuffle(19) },
      "This game was too short to tell: it ended before your move 20.",
    ],
    [
      "no clocks",
      "keep_time",
      { moves: shuffle(20), clocks: false },
      "The coach can't tell: this game's clock times are missing.",
    ],
    [
      "only the clock at move 20 missing",
      "keep_time",
      { moves: shuffle(21), notes: { 20: { clock: null }, 21: { clock: 400_000 } } },
      "The coach can't tell: your clock time at move 20 is missing.",
    ],
    [
      "clocks, but the starting time unknown",
      "keep_time",
      { moves: shuffle(20), base: null },
      "The coach can't tell: this game's starting time is unknown.",
    ],
    [
      "checks and captures, kept",
      "look_at_reply",
      "D-",
      "You kept to your focus: no missed check or capture found.",
    ],
    [
      "checks and captures, one slip",
      "look_at_reply",
      "R-",
      "Not this time: you overlooked their check or capture once.",
    ],
    [
      "ahead, kept",
      "careful_when_winning",
      "w-",
      "You kept to your focus: no careless move found when you were ahead in pieces.",
    ],
    [
      "ahead, one slip",
      "careful_when_winning",
      "W-",
      "Not this time: you blundered once when you were ahead in pieces.",
    ],
    [
      "never ahead",
      "careful_when_winning",
      "-",
      "Nothing to check this time: you were never clearly ahead in pieces.",
    ],
    [
      "pieces out, kept",
      "develop_first",
      "R-",
      "You kept to your focus: no wasted early move found.",
    ],
    [
      "pieces out, one slip",
      "develop_first",
      "D-",
      "Not this time: 1 early move cost you while a knight or bishop was still at home.",
    ],
  ])("%s", (_, habit, last, sentence) => {
    const output = reportAfter(habit, last);
    expect(output[0]).toMatch(/^Your last game: 20\d\d-.*, rapid (1[05] min|-), you played .*\.$/);
    expect(text(output.slice(1, output.indexOf("")))).toBe(sentence);
  });

  it("says so when the game was played before the focus was picked", () => {
    const { length } = reportAfter("look_at_reply", "R-");
    expect(lines()).not.toContain(BEFORE);
    pick(db, "look_at_reply", "evidence"); // just after the last game
    expect(lines()).toHaveLength(length + 1);
    expect(lines()[2]).toBe(BEFORE);
  });
});

/** The other clock rule, after move 20 (M2-11). */
const LATER = "left at move 30.";

/** The idea at move 7, with or without the move number: spec 6.5 leaves that open for this habit. */
const KNIGHT_OUT = "(At move 7 the|The) better move brought out a knight\\.";
const escaped = (sentence: string) => sentence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("M2-06 AC2: one thing to take away", () => {
  const next = (habit: Habit) => {
    const rule = habitRule(habit, 300_000);
    return `In your next game: ${rule.charAt(0).toLowerCase()}${rule.slice(1)}`;
  };

  it("the focus's rule when the goal was missed, whatever else went wrong", () => {
    expect(takeaway(reportAfter("develop_first", "TRD-"))).toMatch(
      new RegExp(`^${escaped(`${next("develop_first")} It went wrong at move 7.`)} ${KNIGHT_OUT}$`),
    );
  });

  it("goal kept: the first other habit in list order, and what went wrong", () => {
    expect(takeaway(reportAfter("careful_when_winning", "wRD-"))).toBe(
      `${next("look_at_reply")} At move 4 you missed that their pawn could take your pawn.`,
    );
    pick(db, "look_at_reply", "evidence");
    play(db, ["D-"]);
    const cost = "At move 7 an early move cost you while a knight or bishop was still at home.";
    expect(takeaway(lines())).toMatch(
      new RegExp(`^${escaped(`${next("develop_first")} ${cost}`)} ${KNIGHT_OUT}$`),
    );
  });

  it("the clock as the other habit, its goal missed: the usual rule, and when it ran low", () => {
    const missed = { moves: shuffle(30), notes: { 20: { clock: 200_000 }, 28: { clock: 50_000 } } };
    expect(takeaway(reportAfter("look_at_reply", missed))).toBe(
      `${next("keep_time")} At move 28 you ran very low on time.`,
    );
  });

  it("goal not judged: the first other habit too", () => {
    expect(takeaway(reportAfter("keep_time", "R-"))).toBe(
      `${next("look_at_reply")} At move 4 you missed that their pawn could take your pawn.`,
    );
  });

  it.each<[string, Habit, string | GameSpec]>([
    ["never ahead", "careful_when_winning", "-"],
    ["no clocks", "keep_time", { moves: shuffle(20), clocks: false }],
    ["starting time unknown", "keep_time", { moves: shuffle(20), base: null }],
    ["too short", "keep_time", { moves: shuffle(19) }],
    ["no clock at move 20", "keep_time", { moves: shuffle(20), notes: { 20: { clock: null } } }],
  ])("goal not judged (%s) and nothing went wrong: the plain rule", (_, habit, last) => {
    expect(takeaway(reportAfter(habit, last))).toBe(next(habit));
  });

  it("goal met and nothing went wrong: keep doing this", () => {
    expect(takeaway(reportAfter("develop_first", "+"))).toBe(
      "In your next game, keep doing this: before you push a pawn or move the same piece again, ask if a knight or bishop is still at home. If so, bring it out or castle.",
    );
  });

  it("the clock's goal missed: move 20 is in the rule, and where it ran low comes after", () => {
    const missed = { moves: shuffle(30), notes: { 20: { clock: 200_000 }, 28: { clock: 50_000 } } };
    expect(takeaway(reportAfter("keep_time", missed))).toBe(
      `${next("keep_time")} At move 28 you ran very low on time.`,
    );
    playGame(db, { moves: shuffle(20), notes: { 20: { clock: 200_000 } } });
    expect(takeaway(lines())).toBe(next("keep_time"));
  });

  /** A square or a move in chess notation, castling, or a line of moves. */
  const MOVE_CODES = /\b[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]\b|O-O|\d+\.\.\.|\d\. ?[KQRBNa-h]/;

  it("exactly one rule, no move codes or percentages, short lines, for every focus and slip", () => {
    play(db, times(3, "+"));
    for (const code of ["TRWD-", "RD+", "wT=", "nR-", "+"]) {
      play(db, [code]);
      for (const habit of HABITS) {
        pick(db, habit, "evidence");
        const output = lines();
        const joined = text(output).toLowerCase();
        const rules = [...HABITS.map((h) => habitRule(h, 300_000)), LATER].filter((rule) =>
          joined.includes(rule.toLowerCase()),
        );
        expect(rules).toHaveLength(1);
        for (const line of output.slice(1)) {
          expect(line).not.toMatch(MOVE_CODES);
          expect(line).not.toMatch(/%|_|engine|refutation/i);
          expect(line.length).toBeLessThanOrEqual(LINE_WIDTH);
        }
        expect(output.length).toBeLessThanOrEqual(14);
        expect(output.at(-1)).toBe(HINT);
      }
    }
  });
});

describe("M2-06 AC2b: low on time later", () => {
  const USUAL = "In your next game: have 5 minutes left at move 20.";
  const later = (lowest: string) =>
    `Good until move 20, but then you ran down to ${lowest}. In your next game: have 2 minutes left at move 30.`;
  /** 5:30 left at move 20, then 0:50 at move 28 and 0:41.9 at move 29, with the lowest clock. */
  const lowLater: GameSpec = {
    moves: shuffle(30),
    notes: {
      20: { clock: 330_000 },
      28: { clock: 50_000 },
      29: { clock: 41_900 },
      30: { clock: 45_000 },
    },
  };

  it("goal met, then low: the later goal, with the lowest clock", () => {
    const output = reportAfter("keep_time", lowLater);
    expect(output[1]).toBe("You kept to your focus: 5:30 left at move 20. The goal is 5:00.");
    expect(takeaway(output)).toBe(`${later("0:41")} At move 28 you ran very low on time.`);
    expect(text(output)).not.toContain("keep doing this");
  });

  it("too short to judge, and low: the usual rule, before any other habit", () => {
    const output = reportAfter("keep_time", "TRD-");
    expect(output[1]).toBe("This game was too short to tell: it ended before your move 20.");
    expect(takeaway(output)).toBe(`${USUAL} At move 8 you ran very low on time.`);
  });

  it("no clock at move 20, and low later: the usual rule", () => {
    const output = reportAfter("keep_time", {
      moves: shuffle(30),
      notes: {
        20: { clock: null },
        28: { clock: 50_000 },
        29: { clock: 49_000 },
        30: { clock: 48_000 },
      },
    });
    expect(output[1]).toBe("The coach can't tell: your clock time at move 20 is missing.");
    expect(takeaway(output)).toBe(`${USUAL} At move 28 you ran very low on time.`);
  });

  it("the clock as the other habit: this rule when its goal was met, the usual one when not judged", () => {
    expect(takeaway(reportAfter("look_at_reply", lowLater))).toBe(
      `${later("0:41")} At move 28 you ran very low on time.`,
    );
    play(db, ["TD-"]);
    expect(takeaway(lines())).toBe(`${USUAL} At move 8 you ran very low on time.`);
  });

  it("low before move 20 only, goal met: the usual rule, not this one", () => {
    const output = reportAfter("keep_time", {
      moves: shuffle(21),
      notes: { 10: { clock: 20_000 }, 11: { clock: 400_000 }, 20: { clock: 330_000 } },
    });
    expect(output[1]).toBe("You kept to your focus: 5:30 left at move 20. The goal is 5:00.");
    expect(takeaway(output)).toBe(`${USUAL} At move 10 you ran very low on time.`);
  });

  it("the goal missed: the usual rule, not this one", () => {
    const missed = { moves: shuffle(30), notes: { 20: { clock: 200_000 }, 28: { clock: 50_000 } } };
    const output = text(reportAfter("keep_time", missed));
    expect(output).toContain("In your next game: have 5 minutes left at move 20.");
    expect(output).not.toMatch(/Good until move 20|down to|left at move 30/);
  });

  it("the goal met and never low: keep doing this", () => {
    const fine = { moves: shuffle(30), notes: { 20: { clock: 330_000 } } };
    expect(takeaway(reportAfter("keep_time", fine))).toBe(
      "In your next game, keep doing this: have 5 minutes left at move 20.",
    );
  });
});

describe("M2-06 AC3, M2-11 AC3: a piece they win", () => {
  /** 3. Qxe5+ leaves the queen to the knight, 4. Ba6 the bishop to a pawn. */
  const game = (...slips: number[]): GameSpec => ({
    moves: "e2e4 e7e5 d1h5 b8c6 h5e5 c6e5 f1a6 b7a6",
    notes: Object.fromEntries(
      slips.map((n) => [n, { blunder: { reply: n === 3 ? "c6e5" : "b7a6" } }]),
    ),
  });

  it("names the piece and the move", () => {
    expect(takeaway(reportAfter("look_at_reply", game(3)))).toMatch(
      /across the board\. At move 3 you left a queen that could be taken for free\.$/,
    );
  });

  it("names every such piece when there are more", () => {
    const output = reportAfter("look_at_reply", game(3, 4));
    expect(output[1]).toBe("Not this time: you overlooked their check or capture 2 times.");
    expect(takeaway(output)).toMatch(
      / It went wrong at moves 3 and 4\. You left pieces they could win: a queen at move 3 and a bishop at move 4\.$/,
    );
  });

  it("says nothing about free pieces when none was", () => {
    expect(text(reportAfter("look_at_reply", "R-"))).not.toMatch(/free|could win/);
  });
});

describe("M2-06 AC9: the idea", () => {
  it("follows the rule and the moves", () => {
    expect(takeaway(reportAfter("careful_when_winning", "W-"))).toMatch(
      /offer a trade\. It went wrong at move 5\. At move 5 the better move attacked their rook\.$/,
    );
  });

  it("only of the habit whose rule is said", () => {
    // The slip at move 5 has an idea, but it isn't one of look_at_reply.
    expect(text(reportAfter("look_at_reply", "RW-"))).not.toContain("better move");
  });
});

describe("M2-06 AC6: nothing yet", () => {
  it("no games: coach sync, then coach analyze", () => {
    expect(lines()).toEqual([
      'No games yet. Run "coach sync" to download your games from chess.com, then "coach analyze".',
    ]);
  });

  it("the last game isn't analysed: coach analyze", () => {
    play(db, ["+", "u-"]);
    pick(db, "look_at_reply", "too_few_games");
    expect(lines().slice(1)).toEqual([
      'It is not analysed yet. Run "coach analyze", then this report again.',
    ]);
  });

  it("no focus, or one whose habit was dropped: coach analyze, and the boards are still there", () => {
    const message = ['You have no focus right now. Run "coach analyze" to get one.', "", HINT];
    play(db, ["R-"]);
    expect(lines().slice(1)).toEqual(message);
    pick(db, "slow_down", "evidence");
    expect(lines().slice(1)).toEqual(message);
  });
});
