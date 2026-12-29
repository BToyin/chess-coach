/** M2-13: how the opening ideas of several games are counted and laid out. */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastFocusLines } from "../../../src/cli/commands/report.ts";
import { lastFocusReport } from "../../../src/report/index.ts";
import { emptyDb } from "../../acceptance/M2-02/helpers.ts";
import { pick } from "../../acceptance/M2-05/helpers.ts";
import { addOpening, type OpeningGame } from "../../acceptance/M2-07/helpers.ts";
import {
  BC4,
  caseOf,
  detailsLines,
  missing,
  playing,
  reportLines,
} from "../../acceptance/M2-13/helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
  addOpening(db, { color: "white", moves: "d4 d5" });
  pick(db, "look_at_reply", "evidence");
});
afterEach(() => {
  db.close();
});
const add = (...games: OpeningGame[]) => {
  for (const game of games) addOpening(db, game);
};
/** The lines from the title of the ideas. */
const ideas = () => {
  const lines = detailsLines(db);
  const at = lines.findIndex((line) => line.startsWith("Typical ideas"));
  return at === -1 ? [] : lines.slice(at);
};

describe("coach report --details", () => {
  it("one line for each idea, and a longer one is indented further", () => {
    const pin = caseOf("pin");
    add(missing(pin), missing(pin), playing(pin), missing(caseOf("nfd7")));
    expect(ideas()).toEqual([
      "Typical ideas in your Pirc games:",
      "  ...Nfd7: missed in 1 game. Step back and attack the pawn on e5.",
      "  ...Bg4: missed in 2 games, played in 1. Pin the knight, which guards their",
      "    centre.",
    ]);
  });

  it("a line of its own when the move played isn't the one missed", () => {
    // Behind the bishop, Qb3 aims at f7 as Ng5 does. The c3 before it was played too.
    add(missing(caseOf("f7")), playing(caseOf("f7", "Qb3 behind")));
    expect(ideas()).toEqual([
      "Typical ideas in your Italian games:",
      "  c3: played in 1 game.",
      "  Ng5: missed in 1 game. Aim at f7 together with your bishop.",
      "  Qb3: played in 1 game.",
    ]);
  });

  it("no part about ideas when there are none", () => {
    add({ color: "white", moves: `${BC4} Bc5 d3 d6` });
    expect(ideas()).toEqual([]);
  });
});

describe("two versions of an idea missed in one game", () => {
  /** 5.a3 (best Nd5, the knight on f6), then 7.h3 (best Nd5, the bishop on e7 as well). */
  const both = (first: number, second: number): OpeningGame => ({
    color: "white",
    moves: `${BC4} Nf6 Nc3 h6 a3 Be7 b3 a6 h3`,
    costs: { 5: first, 7: second },
    best: { 5: "Nd5", 7: "Nd5" },
  });
  it.each([
    [30, 9, "knight"],
    [9, 30, "bishop"],
    [9, 9, "knight"],
  ])("costs of %d and %d: their %s", (first, second, piece) => {
    add(both(first, second), both(first, second));
    expect(reportLines(db).join(" ")).toContain(
      `In your Italian games, look for Nd5: jump into the centre and attack their ${piece}.`,
    );
  });
});

it("--last: the opening is a paragraph of its own, before the hint about boards", () => {
  add(playing(caseOf("d4")));
  expect(lastFocusLines(lastFocusReport(db), "UTC").slice(-4)).toEqual([
    "",
    "You played the Italian, with a typical idea at move 4: d4.",
    "",
    'To see your worst moves on a board, run "coach report --last --board".',
  ]);
});
