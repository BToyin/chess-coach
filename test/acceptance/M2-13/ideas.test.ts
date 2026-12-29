/** M2-13 AC1 to AC3: which opening ideas `gameOpening` finds missed and played. */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gameOpening } from "../../../src/patterns/index.ts";
import { emptyDb } from "../M2-02/helpers.ts";
import { addOpening, type OpeningGame } from "../M2-07/helpers.ts";
import {
  BC4,
  caseOf,
  type IdeaCase,
  missing,
  NAMED,
  NEAR,
  playing,
  plyOfCase,
  TRUE,
  type TrueCase,
} from "./helpers.ts";

let db: Database;
beforeEach(() => {
  db = emptyDb();
});
afterEach(() => {
  db.close();
});

/** The ideas of a game in one of the two openings. */
function ideasOf(game: OpeningGame) {
  const found = gameOpening(db, addOpening(db, game));
  if (!found) throw new Error(`Neither an Italian nor a Pirc: ${game.moves}`);
  const { missedIdeas, playedIdeas } = found;
  return { missedIdeas, playedIdeas };
}
/** The same, for the last move only: the moves before it may be ideas too. */
function onLastMove(game: OpeningGame, c: IdeaCase) {
  const { missedIdeas, playedIdeas } = ideasOf(game);
  const last = (ideas: typeof missedIdeas) => ideas.filter((i) => i.ply === plyOfCase(c));
  return { missed: last(missedIdeas), played: last(playedIdeas) };
}
const ideaAt = (c: TrueCase) => ({ ply: plyOfCase(c), id: c.id, san: c.move, target: c.target });

describe("M2-13 AC1: missed", () => {
  it.each(TRUE)("$name", (c) => {
    expect(ideasOf(missing(c, 5)).missedIdeas).toEqual([ideaAt(c)]);
  });

  it.each(NAMED)("$name", (c) => {
    const { id, target } = c;
    expect(ideasOf(missing(c)).missedIdeas).toMatchObject([{ ply: plyOfCase(c), id, target }]);
    expect(onLastMove(playing(c), c).played).toMatchObject([{ id, target }]);
  });

  it("several in one game, in the order played, each with its own move", () => {
    // 4.a3 (Nc3-d5 isn't there yet; best d4), 5.Nc3, 6.h3 (best Nd5), 7.h4 (best d4 again).
    const game: OpeningGame = {
      color: "white",
      moves: `${BC4} Nf6 a3 Bc5 Nc3 d6 h3 O-O h4`,
      costs: { 4: 5, 6: 30, 7: 12 },
      best: { 4: "d4", 6: "Nd5", 7: "d4" },
    };
    expect(ideasOf(game).missedIdeas).toEqual([
      { ply: 7, id: "d4", san: "d4", target: null },
      { ply: 11, id: "nd5", san: "Nd5", target: "knight" },
      { ply: 13, id: "d4", san: "d4", target: null },
    ]);
  });

  it("the owner played another idea instead: that one isn't played, because it cost too much", () => {
    const c = caseOf("ng4");
    const game = { ...missing(c, 11.7), moves: `${c.before} Nfd7` };
    expect(ideasOf(game)).toEqual({ missedIdeas: [ideaAt(c)], playedIdeas: [] });
  });
});

describe("M2-13 AC2: nothing missed", () => {
  it.each(TRUE)("a cost of 4.99: $name", (c) => {
    expect(onLastMove(missing(c, 4.99), c)).toEqual({ missed: [], played: [] });
  });

  it.each(NEAR)("$name", (c) => {
    expect(onLastMove(missing(c, 20), c)).toEqual({ missed: [], played: [] });
  });

  const f7 = `${BC4} Nf6 c3 a6`;
  const castled = "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O";
  it.each<[string, OpeningGame["color"], string, string, string]>([
    ["Qb3 instead of Ng5", "white", f7, "Qb3", "Ng5"],
    ["Ng5 instead of Qb3", "white", f7, "Ng5", "Qb3"],
    ["...c5 instead of ...e5", "black", castled, "c5", "e5"],
    ["...e5 instead of ...c5", "black", castled, "e5", "c5"],
    ["the best move itself, at a cost", "white", `${BC4} Nf6`, "d4", "d4"],
  ])("the same idea played: %s", (_, color, before, move, best) => {
    const n = Math.floor(before.split(" ").length / 2) + 1;
    const played = (cost: number) =>
      onLastMove(
        { color, moves: `${before} ${move}`, costs: { [n]: cost }, best: { [n]: best } },
        { name: "", color, before, move },
      );
    // Too costly to praise, and not missed either.
    expect(played(20)).toEqual({ missed: [], played: [] });
    expect(played(4.99)).toMatchObject({ missed: [], played: [{ san: move }] });
  });

  it.each<[string, OpeningGame["color"], string, string]>([
    ["d4 in a Ruy Lopez", "white", "e4 e5 Nf3 Nc6 Bb5 Nf6 a3", "d4"],
    ["d4 in a Pirc, as White", "white", "e4 d6 Nf3 Nf6 a3", "d4"],
    ["...Ng4 after 1.d4", "black", "d4 d6 e4 Nf6 e5 dxe5 dxe5 Qxd1+ Kxd1 a6", "Ng4"],
    ["...c5 in an Italian, as Black", "black", "e4 e5 Nf3 d6 Bc4 a6", "c5"],
  ])("another opening: %s", (_, color, moves, best) => {
    const n = Math.ceil(moves.split(" ").length / 2);
    const id = addOpening(db, { color, moves, costs: { [n]: 20 }, best: { [n]: best } });
    expect(gameOpening(db, id)).toBeNull();
  });
});

describe("M2-13 AC2 and AC3: move 15 counts and move 16 doesn't", () => {
  /** `n` times, both sides move a rook or king out and back. */
  const wait = (n: number, there: string, back: string) =>
    Array.from({ length: n }, (_, i) => (i % 2 === 0 ? there : back)).join(" ");
  const late = (color: OpeningGame["color"], number: number): IdeaCase =>
    color === "white"
      ? {
          name: "",
          color,
          before: `${BC4} Bc5 ${wait(number - 4, "Rg1 Rb8", "Rh1 Ra8")}`,
          move: "d4",
        }
      : {
          name: "",
          color,
          before: `e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O ${wait(number - 6, "Rg1 Kh8", "Rh1 Kg8")} h3`,
          move: "e5",
        };

  it.each<[OpeningGame["color"], string]>([
    ["white", "d4"],
    ["black", "break"],
  ])("%s, %s", (color, id) => {
    for (const number of [15, 16]) {
      const c = late(color, number);
      const ply = color === "white" ? 2 * number - 1 : 2 * number;
      const want = number === 15 ? [{ ply, id, san: c.move, target: null }] : [];
      expect(ideasOf(missing(c, 20))).toEqual({ missedIdeas: want, playedIdeas: [] });
      expect(ideasOf(playing(c))).toEqual({ missedIdeas: [], playedIdeas: want });
    }
  });
});

describe("M2-13 AC3: played", () => {
  it.each(TRUE)("$name", (c) => {
    for (const cost of [0, 4.99])
      expect(onLastMove(playing(c, cost), c)).toEqual({ missed: [], played: [ideaAt(c)] });
  });

  it.each(TRUE)("a cost of 5: $name", (c) => {
    expect(onLastMove(playing(c, 5), c)).toEqual({ missed: [], played: [] });
  });

  it.each(NEAR)("$name", (c) => {
    expect(onLastMove(playing(c), c)).toEqual({ missed: [], played: [] });
  });

  it("several in one game, in the order played", () => {
    // 4.c3, 5.d4 and 6.e5; then 7.a3 with a better idea.
    const game: OpeningGame = {
      color: "white",
      moves: `${BC4} Nf6 c3 d6 d4 exd4 e5 dxe5 a3`,
      costs: { 7: 9 },
      best: { 7: "Ng5" },
    };
    expect(ideasOf(game)).toEqual({
      missedIdeas: [{ ply: 13, id: "f7", san: "Ng5", target: null }],
      playedIdeas: [
        { ply: 7, id: "c3", san: "c3", target: null },
        { ply: 9, id: "d4", san: "d4", target: null },
        { ply: 11, id: "e5", san: "e5", target: null },
      ],
    });
  });
});
