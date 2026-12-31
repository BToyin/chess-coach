/**
 * M2-11 AC5 to AC7: when `develop_first` and the Italian mistake count, and how many checked games
 * "better or worse" needs (spec 6.5).
 */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { focusLines } from "../../../src/cli/commands/report.ts";
import type { Color, Habit } from "../../../src/core/index.ts";
import { gameHabits, gameOpening } from "../../../src/patterns/index.ts";
import { clockMeasures, focusReport, openingNotes } from "../../../src/report/index.ts";
import { addGame, emptyDb, plyOf } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { detailLines, lines, pick, text } from "../M2-05/helpers.ts";
import { addOpening } from "../M2-07/helpers.ts";
import { playLast, RULE_DEVELOP, takeaway } from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

describe("M2-11 AC5: develop_first", () => {
  describe.each<Color>(["white", "black"])("the owner plays %s", (color) => {
    /** A last move that cost 9: slip or not, by what was better. */
    const slips = (moves: string, best: string) => {
      const last = Math.ceil(moves.split(" ").length / 2);
      const id = `test:${best}`;
      addGame(db, color, { moves, notes: { [last]: { drop: 9, best } } }, id);
      const found = gameHabits(db, id)?.results.develop_first.slips.map((s) => s.ply);
      expect(found === undefined || found.every((ply) => ply === plyOf(color, last))).toBe(true);
      return found?.length;
    };

    // 1.e4 e5 2.Nf3 Nc6 3.Ng5; 1.e4 e5 2.Bc4 Nc6 3.Bb3; 1.e4 e5 2.Qh5 Nc6 3.Qf3;
    // 1.h4 e5 2.Rh3 Nc6 3.Rg3
    it.each([
      { piece: "knight", moves: "e2e4 e7e5 g1f3 b8c6 f3g5", develops: "f1c4", other: "d1e2" },
      { piece: "bishop", moves: "e2e4 e7e5 f1c4 b8c6 c4b3", develops: "g1f3", other: "d1f3" },
      { piece: "queen", moves: "e2e4 e7e5 d1h5 b8c6 h5f3", develops: "b1c3", other: "e1e2" },
      { piece: "rook", moves: "h2h4 e7e5 h1h3 b8c6 h3g3", develops: "g1f3", other: "h3f3" },
    ])("a $piece that moves again: only when the better move develops", (c) => {
      expect(slips(c.moves, c.develops)).toBe(1);
      expect(slips(c.moves, "d2d3")).toBe(0); // a pawn move
      expect(slips(c.moves, c.other)).toBe(0); // a piece that isn't a knight or bishop at home
    });

    it("castling as the better move counts, for a repeated move too", () => {
      // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.Bb3
      expect(slips("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c4b3", "e1g1")).toBe(1);
    });

    it("the other knight, already out, as the better move doesn't", () => {
      // 1.Nf3 e5 2.Nc3 Nc6 3.Ng5; better was Nd5.
      expect(slips("g1f3 e7e5 b1c3 b8c6 f3g5", "c3d5")).toBe(0);
    });
  });

  it("the rule says what to do", () => {
    play(db, times(5, "+"));
    pick(db, "develop_first", "evidence", [3, 3, 5]);
    expect(text(lines(db))).toContain(`In your next game: ${RULE_DEVELOP}`);
    playLast(db, "white", "develop_first", {
      moves: "e2e4 e7e5 g1f3 b8c6 f3g5",
      notes: { 3: { drop: 9, best: "f1c4" } },
    });
    expect(takeaway(db)).toContain(`In your next game: ${RULE_DEVELOP}`);
  });
});

describe("M2-11 AC6: the Italian bishop", () => {
  const ITALIAN = "e4 e5 Nf3 Nc6 Bc4 Bc5";
  /** Whether the last move, with the bishop on c4, is the mistake. It cost 8. */
  const mistake = (moves: string, best = "h3") => {
    const last = Math.ceil(moves.split(" ").length / 2);
    const game = { color: "white" as const, moves, costs: { [last]: 8 }, best: { [last]: best } };
    return gameOpening(db, addOpening(db, game))?.mistake;
  };

  it.each([
    ["nothing attacks it", `${ITALIAN} c3 Nf6 Bb5`],
    ["a knight attacks it, but d3 protects it: 3 for 3", `${ITALIAN} d3 Na5 Bb5`],
    ["a pawn on d6 looks at another square", `${ITALIAN} c3 d6 Bb5`],
  ])("counts: %s", (_, moves) => {
    expect(mistake(moves)).toBe(true);
  });

  it.each([
    ["a knight attacks it, and nothing protects it", `${ITALIAN} c3 Na5 Bb5`],
    ["a pawn attacks it, and d3 protects it: 3 for 1", `${ITALIAN} d3 b5 Bb3`],
  ])("doesn't count: %s", (_, moves) => {
    expect(mistake(moves)).toBe(false);
  });

  it("the new tip, in --details", () => {
    const game = {
      color: "white" as const,
      moves: `${ITALIAN} c3 Nf6 Bb5`,
      costs: { 5: 8 },
      best: { 5: "h3" },
    };
    addOpening(db, game);
    addOpening(db, game);
    pick(db, "look_at_reply", "evidence");
    const clock = clockMeasures(db, () => "comfortable");
    const printed = text(focusLines(focusReport(db), clock, openingNotes(db)));
    expect(printed).toContain(
      "Tip for the Italian: if nothing attacks your bishop on c4, leave it there and castle.",
    );
    expect(printed).not.toContain("well placed");
  });
});

describe("M2-11 AC7: better or worse", () => {
  const TREND = /games before: |Before and now|That's (better|worse)|About the same/;
  /** The focus's 20 games before and last 20, with this many where it could be checked. */
  function groups(habit: Habit, before: number, now: number) {
    const [yes, no] = habit === "keep_time" ? ["T-", "n+"] : ["W-", "+"];
    const group = (n: number) => [...times(n, yes), ...times(20 - n, no)];
    play(db, [...group(before), ...group(now)]);
    pick(db, habit, "evidence", [now, now, 20]);
  }
  /** What --details adds about it, up to the table of habits. */
  const why = () =>
    /Better or worse: .*?(?= {2}| ALL YOUR HABITS)/.exec(text(detailLines(db)))?.[0];

  // keep_time can't be checked without clocks, careful_when_winning when never ahead.
  describe.each<Habit>(["keep_time", "careful_when_winning"])("%s", (habit) => {
    it.each([
      [10, 10],
      [20, 10],
      [10, 20],
    ])("%d and %d checked games: said", (before, now) => {
      groups(habit, before, now);
      expect(text(lines(db))).toMatch(TREND);
      expect(why()).toBeUndefined();
    });

    it.each([
      ["the 20 games before", 9, 20, 9],
      ["the last 20", 20, 9, 9],
      ["both", 9, 9, 9],
      ["the last 20, with one game", 20, 1, 1],
    ])("too few in %s (%d and %d): nothing, and --details says why", (_, before, now, count) => {
      groups(habit, before, now);
      expect(text(lines(db))).not.toMatch(TREND);
      expect(text(lines(db))).not.toContain("Better or worse");
      expect(text(detailLines(db))).not.toMatch(TREND);
      // The words aren't fixed, but the number of checked games must be there.
      expect(why()).toMatch(new RegExp(`\\b${count}\\b`));
    });
  });
});
