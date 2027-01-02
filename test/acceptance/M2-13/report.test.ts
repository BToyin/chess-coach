/**
 * M2-13 AC4 to AC7: what the three reports print about opening ideas. Line breaks are not checked,
 * and the layout of `--details` isn't fixed.
 */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LINE_WIDTH, lastFocusLines } from "../../../src/cli/commands/report.ts";
import { HABITS } from "../../../src/core/index.ts";
import { gameHabits, updateFocus } from "../../../src/patterns/index.ts";
import { lastFocusReport } from "../../../src/report/index.ts";
import { emptyDb, type GameSpec } from "../M2-02/helpers.ts";
import { play, times } from "../M2-03/helpers.ts";
import { pick } from "../M2-05/helpers.ts";
import { addOpening, type OpeningGame } from "../M2-07/helpers.ts";
import { playLast, printedLast, RULE_REPLY, takeaway } from "../M2-11/helpers.ts";
import {
  BC4,
  caseOf,
  detailsLines,
  type IdeaId,
  missing,
  moveNumber,
  NAMED,
  oneLine,
  playing,
  plyOfCase,
  reportLines,
  TRUE,
  tipsIn,
  underTable,
} from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
  addOpening(db, OTHER);
  pick(db, "look_at_reply", "evidence");
});
afterEach(() => {
  db.close();
});

/** Another opening, so that there can be a focus before the games of a test. */
const OTHER: OpeningGame = { color: "white", moves: "d4 d5" };
const add = (...games: OpeningGame[]) => {
  for (const game of games) addOpening(db, game);
};
const again = (n: number, game: OpeningGame) => Array.from({ length: n }, () => game);
const NAME = { white: "Italian", black: "Pirc" };
const dots = (color: OpeningGame["color"], move: string) =>
  color === "black" ? `...${move}` : move;
const BEFORE_CASTLING = "You can do this before you castle.";
/** The sentence about castling is there exactly when this case has it. */
const checkCastling = (printed: string, { says }: { says: string }) =>
  expect(printed.includes("before you castle")).toBe(says.includes(BEFORE_CASTLING));
const D4_CASES = TRUE.filter((c) => c.id === "d4");
const OPENING_WORDS = /italian|pirc|typical/i;
/** Nothing went wrong and the goal was met: the rule again. */
const KEEP =
  "In your next game, keep doing this: before you move, look at every check and capture they would have, even from across the board.";

describe("M2-13 AC4: coach report --last", () => {
  it.each([...TRUE, ...NAMED])("missed: $name", (c) => {
    add(missing(c));
    const want = `You played the ${NAME[c.color]}. At move ${moveNumber(c)} the typical idea was ${c.says}`;
    // After the takeaway, which is another habit's rule when the better move brought out a piece.
    expect(takeaway(db).startsWith("In your next game")).toBe(true);
    expect(takeaway(db).slice(-want.length - 1)).toBe(` ${want}`);
    expect(printedLast(db).match(/You played the/g)).toHaveLength(1);
    for (const line of lastFocusLines(lastFocusReport(db), "UTC"))
      expect(line.length).toBeLessThanOrEqual(LINE_WIDTH);
  });

  it.each([...TRUE, ...NAMED])("played: $name", (c) => {
    add(playing(c));
    const move = dots(c.color, c.named ?? c.move);
    expect(takeaway(db)).toBe(
      `${KEEP} You played the ${NAME[c.color]}, with a typical idea at move ${moveNumber(c)}: ${move}.`,
    );
  });

  /** 4.a3 (best d4), 5.Nc3, 6.h3 (best Nd5), then 7.d3. */
  const two = (first: number, second: number): OpeningGame => ({
    color: "white",
    moves: `${BC4} Nf6 a3 Bc5 Nc3 d6 h3 O-O d3`,
    costs: { 4: first, 6: second },
    best: { 4: "d4", 6: "Nd5" },
  });
  const MISSED_D4 =
    "At move 4 the typical idea was d4: open the centre. You can do this before you castle.";
  const MISSED_ND5 =
    "At move 6 the typical idea was Nd5: jump into the centre and attack their knight.";

  it("several missed: only the costliest", () => {
    add(two(9, 30));
    expect(takeaway(db)).toBe(`${KEEP} You played the Italian. ${MISSED_ND5}`);
    add(two(30, 9));
    expect(takeaway(db)).toBe(`${KEEP} You played the Italian. ${MISSED_D4}`);
  });

  it("several that cost the same: the first", () => {
    add(two(9, 9));
    expect(takeaway(db)).toBe(`${KEEP} You played the Italian. ${MISSED_D4}`);
  });

  describe("the takeaway has said that the better move attacked their queen", () => {
    /** 5.a3 Qxf3 would lose their queen for a knight, so no reply is named. Best was 5.Nd5. */
    const notes = { 5: { drop: 20, best: "c3d5", blunder: { reply: "f6f3 d1f3" } } };
    const moves = "e2e4 e7e5 g1f3 b8c6 f1c4 d8f6 b1c3 f8c5 a2a3 a7a6 h2h3";
    const SAID = `${RULE_REPLY} It went wrong at move 5. The better move attacked their queen. You played the Italian.`;
    const last = (spec: GameSpec) => {
      playLast(db, "white", "look_at_reply", spec);
      return takeaway(db);
    };

    it("at the same move: the queen isn't named again", () => {
      expect(last({ moves, notes })).toBe(
        `${SAID} At move 5 the typical idea was Nd5: jump into the centre.`,
      );
    });

    it("at another move: the whole sentence", () => {
      expect(last({ moves, notes: { ...notes, 6: { drop: 30, best: "c3d5" } } })).toBe(
        `${SAID} At move 6 the typical idea was Nd5: jump into the centre and attack their queen.`,
      );
    });
  });

  it("one missed and one played later: only the missed one", () => {
    add({
      color: "white",
      moves: `${BC4} Nf6 a3 Bc5 c3 d6 d4`,
      costs: { 4: 5 },
      best: { 4: "d4" },
    });
    expect(takeaway(db)).toBe(`${KEEP} You played the Italian. ${MISSED_D4}`);
  });

  it("several played, none missed: only the last", () => {
    add({ color: "white", moves: `${BC4} Bc5 c3 d6 d4 exd4 cxd4` });
    expect(takeaway(db)).toBe(`${KEEP} You played the Italian, with a typical idea at move 5: d4.`);
  });

  it.each<[string, OpeningGame]>([
    ["an Italian with neither", { color: "white", moves: `${BC4} Bc5 d3 d6` }],
    ["a Pirc with neither", { color: "black", moves: "e4 d6 d4 Nf6 Nc3 g6" }],
    ["an idea at a cost of 5 or more", playing(caseOf("nfd7"), 5)],
    [
      "another opening",
      { color: "white", moves: "e4 e5 Nf3 Nc6 Bb5 Nf6 a3", costs: { 4: 20 }, best: { 4: "d4" } },
    ],
  ])("%s: nothing, also when the game before it had one", (_, game) => {
    add(missing(caseOf("d4")), game);
    expect(takeaway(db)).toBe(KEEP);
    expect(printedLast(db)).not.toMatch(OPENING_WORDS);
  });
});

describe("M2-13 AC6: one line in coach report", () => {
  const report = () => oneLine(reportLines(db));
  const missedIn = (id: IdeaId, games: number) => add(...again(games, missing(caseOf(id), 8)));

  it.each([...TRUE, ...NAMED])("missed in 2 games: $name", (c) => {
    add(missing(c));
    expect(report()).not.toMatch(OPENING_WORDS);
    add(missing(c));
    expect(report()).toContain(`In your ${NAME[c.color]} games, look for ${c.says}`);
    checkCastling(report(), c);
    expect(tipsIn(report())).toHaveLength(1);
    for (const line of reportLines(db)) expect(line.length).toBeLessThanOrEqual(LINE_WIDTH);
  });

  /** d4 twice missed in one game. */
  const twice: OpeningGame = {
    color: "white",
    moves: `${BC4} Nf6 a3 Bc5 h3 d6`,
    costs: { 4: 8, 5: 8 },
    best: { 4: "d4", 5: "d4" },
  };
  it("twice in one game is one game", () => {
    add(twice);
    expect(tipsIn(report())).toEqual([]);
  });

  it("the most games win, not the most moves", () => {
    missedIn("nfd7", 3);
    add(twice, twice); // 4 moves
    expect(report()).toContain("In your Pirc games, look for ...Nfd7: ");
    expect(tipsIn(report())).toHaveLength(1);
  });

  it.each<[IdeaId, IdeaId]>([
    ["d4", "c3"],
    ["c3", "e5"],
    ["f7", "ng4"],
    ["d4", "break"],
    ["ng4", "nfd7"],
    ["b5", "pin"],
  ])("as many games: %s goes before %s, whichever was played last", (first, second) => {
    const want = `look for ${caseOf(first).says}`;
    missedIn(first, 2);
    missedIn(second, 2);
    expect(report()).toContain(want);
    missedIn(second, 1);
    missedIn(first, 1);
    expect(report()).toContain(want);
    expect(tipsIn(report())).toHaveLength(1);
  });

  /** Two versions of an idea: the one in most games, or else in the newest game, is named. */
  it.each<[IdeaId, string, string]>([
    ["d4", "from d2", "the king moved without castling"],
    ["nd5", "queen", "knight on f6"],
    ["f7", "Ng5 with the bishop on c4", "Qb3 behind"],
    ["break", "...e5", "...c5"],
    ["b5", "bishop on c4", "protected by c6"],
  ])("%s, in two versions: %s and %s", (id, one, other) => {
    const [a, b] = [caseOf(id, one), caseOf(id, other)];
    const says = (c: typeof a) => {
      expect(report()).toContain(`look for ${c.says}`);
      checkCastling(report(), c);
      expect(tipsIn(report())).toHaveLength(1);
    };
    add(missing(a), missing(b));
    says(b);
    add(missing(a));
    says(a);
    add(missing(b));
    says(b);
    add(missing(b), missing(a));
    says(a); // 3 each
    add(missing(a), missing(b));
    says(b); // 4 each
    add(missing(a), missing(a), missing(b));
    says(a); // 6 and 5, the newest is the other one
  });

  it("ideas that were played don't count", () => {
    add(...again(4, playing(caseOf("d4"))));
    expect(report()).not.toMatch(OPENING_WORDS);
  });

  it("only the last 20 games count", () => {
    missedIn("d4", 2);
    play(db, times(18, "+"));
    expect(tipsIn(report())).toHaveLength(1);
    play(db, ["+"]);
    expect(tipsIn(report())).toEqual([]);
  });
});

describe("M2-13 AC5: coach report --details", () => {
  const details = () => underTable(detailsLines(db)) ?? "";
  /** The text around an idea's name, where its numbers of games must be. */
  const near = (name: string) => {
    const at = details().indexOf(name);
    return at === -1 ? "" : details().slice(Math.max(0, at - 50), at + 60);
  };

  it("missed: the opening, the idea and the number of games", () => {
    add(...again(3, missing(caseOf("ng4"))));
    expect(details()).toMatch(/Pirc/);
    expect(near("...Ng4")).toMatch(/missed/i);
    expect(near("...Ng4")).toMatch(/\b3\b/);
    expect(details()).not.toMatch(/Italian/);
  });

  it("played: the opening, the idea and the number of games", () => {
    add(...again(3, playing(caseOf("d4"))));
    expect(details()).toMatch(/Italian/);
    expect(near("d4")).toMatch(/played/i);
    expect(near("d4")).toMatch(/\b3\b/);
    expect(details()).not.toMatch(/Pirc/);
  });

  it("the same idea missed in some games and played in others: both numbers", () => {
    add(...again(3, missing(caseOf("nfd7"))), ...again(6, playing(caseOf("nfd7"))));
    expect(details()).toMatch(/\b3\b/);
    expect(details()).toMatch(/\b6\b/);
    expect(details()).toMatch(/missed/i);
    expect(details()).toMatch(/played/i);
  });

  it.each(D4_CASES)("before you castle, only while that is possible: $name", (c) => {
    add(missing(c));
    expect(near("d4")).toMatch(/missed.*Open the centre\./i);
    checkCastling(details(), c);
    add(missing(c)); // now the line of coach report is printed above it too
    checkCastling(details(), c);
    expect(oneLine(detailsLines(db)).split(BEFORE_CASTLING)).toHaveLength(
      c.says.includes(BEFORE_CASTLING) ? 3 : 1,
    );
  });

  it("two versions of an idea: one name, and the number of all the games", () => {
    const [ng5, qb3] = [missing(caseOf("f7")), missing(caseOf("f7", "Qb3 behind"))];
    add(ng5, ng5, ng5, qb3);
    expect(near("Ng5")).toMatch(/\b4\b/);
    expect(details()).not.toContain("Qb3");
  });

  it("one game is enough, and twice in one game is one game", () => {
    const moves = `${BC4} Nf6 a3 Bc5 h3 d6`;
    add({ color: "white", moves, costs: { 4: 8, 5: 8 }, best: { 4: "d4", 5: "d4" } });
    expect(near("d4")).toMatch(/\b(1|one)\b/i);
    expect(near("d4")).not.toMatch(/\b2\b/);
  });

  it("both openings: the Italian's ideas first, then the Pirc's", () => {
    add(missing(caseOf("nfd7")), missing(caseOf("nd5")));
    const all = details();
    expect(all).toContain("Nd5");
    expect(all.indexOf("Nd5")).toBeLessThan(all.indexOf("...Nfd7"));
    for (const line of detailsLines(db)) expect(line.length).toBeLessThanOrEqual(LINE_WIDTH);
  });

  it("only the last 20 games count", () => {
    add(missing(caseOf("nd5", "knight on f6")), missing(caseOf("d4")));
    play(db, times(19, "+"));
    expect(details()).toContain("d4");
    expect(details()).not.toContain("Nd5");
  });

  it("no idea missed or played: nothing under the table", () => {
    add({ color: "white", moves: `${BC4} Bc5 d3 d6` });
    expect(details()).toBe("");
  });
});

describe("M2-13 AC7: nothing else changes", () => {
  const c = caseOf("nfd7");
  /** The same games, but the engine wanted a move that is no idea. */
  const plain: OpeningGame = { ...missing(c, 20), best: { [moveNumber(c)]: "h6" } };

  it("an idea missed in 6 games is no slip and never the focus", () => {
    db.close();
    db = emptyDb();
    add(...again(6, missing(c, 20)));
    for (const id of db.prepare<[], string>("SELECT id FROM games").pluck().all())
      for (const habit of HABITS) expect(gameHabits(db, id)?.results[habit].slips).toEqual([]);
    expect(updateFocus(db)).toMatchObject({ habit: "look_at_reply", reason: "nothing_stands_out" });
  });

  it("the reports are the same but for the new sentences", () => {
    const printed = (game: OpeningGame) => {
      db.close();
      db = emptyDb();
      add(OTHER);
      pick(db, "look_at_reply", "evidence");
      add(...again(3, game));
      const table = detailsLines(db);
      const last = table.findLastIndex((line) => line.startsWith("Pirc, as Black"));
      return {
        report: oneLine(reportLines(db)),
        last: printedLast(db),
        details: oneLine(table.slice(0, last + 1)),
      };
    };
    const tip = `In your Pirc games, look for ${c.says}`;
    const missed = `You played the Pirc. At move ${plyOfCase(c) / 2} the typical idea was ${c.says}`;
    const without = (text: string, sentence: string) => {
      expect(text.split(sentence)).toHaveLength(2);
      return oneLine([text.replace(sentence, "")]);
    };
    const now = printed(missing(c, 20));
    expect({
      report: without(now.report, tip),
      last: without(now.last, missed),
      details: without(now.details, tip),
    }).toEqual(printed(plain));
  });
});
