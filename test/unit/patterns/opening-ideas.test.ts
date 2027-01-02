/** M2-13: cases of the opening ideas that the acceptance tests don't cover. */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, expect, it } from "vitest";
import { gameOpening, OPENING_IDEAS } from "../../../src/patterns/index.ts";
import { emptyDb } from "../../acceptance/M2-02/helpers.ts";
import { addOpening } from "../../acceptance/M2-07/helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

const missedIn = (color: "white" | "black", before: string, played: string, best: string) => {
  const n = Math.floor(before.split(" ").length / 2) + 1;
  const moves = `${before} ${played}`;
  const game = { color, moves, costs: { [n]: 20 }, best: { [n]: best } };
  return gameOpening(db, addOpening(db, game))?.missedIdeas.map(({ id }) => id);
};

it("the ideas keep the order of the spec's table", () => {
  expect(OPENING_IDEAS).toEqual({
    italian: ["d4", "c3", "nd5", "e5", "f7"],
    pirc: ["break", "ng4", "nfd7", "b5", "pin"],
  });
});

it("e5: a pawn that can't take the knight doesn't chase it", () => {
  // The queen on e7 looks through the pawn on e5 at the king on e1.
  const before = "e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 Nxd4 Qe7 Nxc6 dxc6";
  expect(missedIn("white", before, "a3", "e5")).toEqual([]);
  expect(missedIn("white", before.replace("Qe7", "h6"), "a3", "e5")).toEqual(["e5"]);
});

it("nfd7: a pawn on e5 that can't take the knight doesn't attack it", () => {
  // The queen on e7 looks through the pawn on e5 at the king on e1.
  const before = "e4 d6 f4 e5 fxe5 dxe5 a3 Nf6 d4 exd4 h3 Qe7 e5";
  expect(missedIn("black", before, "a5", "Nfd7")).toEqual([]);
  expect(missedIn("black", before.replace("Qe7", "h6"), "a5", "Nfd7")).toEqual(["nfd7"]);
});

it("nd5: attacking only the king is no idea", () => {
  const before = "e4 e5 Nf3 Nc6 Bc4 h6 Nc3 Nce7 a3 Ng6 b3 Ke7";
  expect(missedIn("white", before, "h3", "Nd5+")).toEqual([]);
});
