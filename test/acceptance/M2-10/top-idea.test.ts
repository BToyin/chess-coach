/** M2-10 AC5 and AC7 on constructed games: `slipIdea` and `topIdea` (spec 6.5). */

import type { Database } from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Color } from "../../../src/core/index.ts";
import { HABITS } from "../../../src/core/index.ts";
import { gameHabits, habitSummaries, slipIdea, topIdea } from "../../../src/patterns/index.ts";
import { addGame, emptyDb, type GameSpec, type Note, plyOf } from "../M2-02/helpers.ts";

let db: Database;
let games = 0;
beforeEach(() => {
  db = emptyDb();
  games = 0;
});
afterEach(() => {
  db.close();
});

/**
 * 1.e4 Nf6 attacks the pawn on e4, and 2.h3 leaves it. The better move decides the idea:
 * 2.Nc3 protects the pawn, 2.e5 moves it away, 2.Bc4 only brings out a bishop, 2.a3 has none.
 */
const BEST = { protect: "b1c3", move_away: "e4e5", develop: "f1c4", none: "a2a3" } as const;
type Kind = keyof typeof BEST;

/** A blunder answered by a capture: a `look_at_reply` slip. */
const hit = (kind: Kind): Note => ({ best: BEST[kind], blunder: { reply: "f6e4" } });
/** The same with a quiet reply: a `develop_first` slip if the better move developed a piece. */
const quiet = (kind: Kind): Note => ({ best: BEST[kind], blunder: { reply: "b7b6" } });

const GAME = "e2e4 g8f6 h2h3 b7b6";

/** 1.f4 e6 2.g4 Qh4#. Better was 2.Nf3, which guards h4 and brings out a knight. */
const FOOLS_MATE = "f2f4 e7e6 g2g4";
const matedAt2 = (reply: string): GameSpec => ({
  moves: FOOLS_MATE,
  notes: { 2: { best: "g1f3", blunder: { reply } } },
});

/** Stores games, oldest first, each an hour after the one before. The colours alternate. */
function play(...specs: (Note | GameSpec)[]): void {
  for (const spec of specs) {
    games += 1;
    const id = `test:${games}`;
    const game = "moves" in spec ? spec : { moves: GAME, notes: { 2: spec as Note } };
    addGame(db, games % 2 === 0 ? "white" : "black", game, id);
    db.prepare("UPDATE games SET end_time = end_time + ? WHERE id = ?").run(games * 3_600_000, id);
  }
}

const times = <T>(n: number, x: T): T[] => Array.from({ length: n }, () => x);
const clean: Note = {};

describe.each<Color>(["white", "black"])("M2-10: slipIdea, the owner plays %s", (color) => {
  it("uses the stored position, the move played and the engine's best move", () => {
    addGame(db, color, { moves: GAME, notes: { 2: hit("protect") } });
    expect(slipIdea(db, "test:game", plyOf(color, 2))).toEqual({ idea: "protect", piece: "pawn" });
  });

  it("uses the first move of the stored refutation as the reply", () => {
    const ply = plyOf(color, 2);
    addGame(db, color, matedAt2("d8h4"), "test:check");
    expect(slipIdea(db, "test:check", ply)).toEqual({ idea: "stop_check", piece: null });
    // Another reply, or a move that is no blunder and so has none stored: the next idea.
    const develop = { idea: "develop", piece: "knight" };
    addGame(db, color, matedAt2("b7b6 a2a3 d8h4"), "test:quiet");
    expect(slipIdea(db, "test:quiet", ply)).toEqual(develop);
    addGame(db, color, { moves: FOOLS_MATE, notes: { 2: { best: "g1f3" } } }, "test:no-blunder");
    expect(slipIdea(db, "test:no-blunder", ply)).toEqual(develop);
  });

  it("null when no idea fits, or the best move was played", () => {
    addGame(db, color, { moves: GAME, notes: { 2: hit("none") } });
    expect(slipIdea(db, "test:game", plyOf(color, 1))).toBeNull();
    expect(slipIdea(db, "test:game", plyOf(color, 2))).toBeNull();
  });

  it("null for an unknown game or ply, an opponent's move, and a move not analysed", () => {
    addGame(db, color, { moves: GAME, notes: { 2: { ...hit("protect"), notAnalysed: true } } });
    const ply = plyOf(color, 2);
    expect(slipIdea(db, "test:unknown", ply)).toBeNull();
    expect(slipIdea(db, "test:game", 99)).toBeNull();
    expect(slipIdea(db, "test:game", ply - 1)).toBeNull();
    expect(slipIdea(db, "test:game", ply)).toBeNull();
  });
});

describe("M2-10 AC5: topIdea", () => {
  it("gives the idea found most often, with its count; slips without an idea don't count", () => {
    play(...times(3, hit("develop")), ...times(2, hit("protect")), ...times(4, hit("none")));
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "develop", count: 3 });
  });

  it("exactly 2 is enough, once isn't", () => {
    play(hit("protect"), hit("develop"), hit("none"));
    expect(topIdea(db, "look_at_reply")).toBeNull();
    play(hit("protect"));
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "protect", count: 2 });
  });

  it("a tie goes to the first in the list", () => {
    play(...times(2, hit("develop")), ...times(2, hit("protect")));
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "protect", count: 2 });
    play(...times(2, hit("move_away")));
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "move_away", count: 2 });
  });

  it("counts a check that wasn't stopped, and lists it before develop", () => {
    play(...times(2, hit("develop")), ...times(2, matedAt2("d8h4")));
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "stop_check", count: 2 });
  });

  it("counts every slip of a game", () => {
    // 1.e4 Nf6 2.h3 b6 3.a3: the pawn on e4 is left twice.
    const twice: GameSpec = {
      moves: `${GAME} a2a3 c7c6`,
      notes: { 2: hit("protect"), 3: hit("protect") },
    };
    play(twice);
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "protect", count: 2 });
  });

  it("counts only the slips of the habit asked for", () => {
    play(...times(3, quiet("develop")), ...times(2, hit("move_away")));
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "move_away", count: 2 });
    expect(topIdea(db, "develop_first")).toEqual({ idea: "develop", count: 3 });
    expect(topIdea(db, "careful_when_winning")).toBeNull();
  });

  it("careful_when_winning: a trade the owner didn't offer when a queen ahead", () => {
    // 1.e4 e5 2.Nf3 Qg5 3.Nxg5 Bc5 4.d3 Nc6 5.a3; better was 5.Be3.
    const game: GameSpec = {
      moves: "e2e4 e7e5 g1f3 d8g5 f3g5 f8c5 d2d3 b8c6 a2a3 h7h6",
      notes: { 5: { win: 95, best: "c1e3", blunder: { reply: "h7h6" } } },
    };
    play(...times(2, game));
    expect(topIdea(db, "careful_when_winning")).toEqual({ idea: "trade", count: 2 });
  });

  it("null for keep_time, even when the slow moves had an idea", () => {
    play(...times(3, { ...hit("protect"), clock: 20_000 }));
    expect(habitSummaries(db)[0]).toMatchObject({ habit: "keep_time", slipGames: 3 });
    expect(topIdea(db, "keep_time")).toBeNull();
  });

  it("null for every habit when there are no games, or no slips", () => {
    for (const habit of HABITS) expect(topIdea(db, habit)).toBeNull();
    play(...times(5, clean));
    for (const habit of HABITS) expect(topIdea(db, habit)).toBeNull();
  });

  it("looks at the last 20 analysed games, and on request at the 20 before those", () => {
    play(
      ...times(9, hit("move_away")), // older than both windows
      ...times(3, hit("develop")),
      ...times(16, clean),
      hit("protect"), // the newest of the 20 before
      hit("protect"), // the last 20 start here
      ...times(18, clean),
      hit("protect"),
    );
    // Not analysed: it takes no place in the window.
    play({ moves: GAME, notes: { 1: { notAnalysed: true }, 2: hit("develop") } });
    expect(topIdea(db, "look_at_reply")).toEqual({ idea: "protect", count: 2 });
    expect(topIdea(db, "look_at_reply", { previous: false })).toEqual({
      idea: "protect",
      count: 2,
    });
    expect(topIdea(db, "look_at_reply", { previous: true })).toEqual({ idea: "develop", count: 3 });
  });

  it("uses the threshold overrides, for the window and for the slips", () => {
    play(...times(3, hit("develop")), ...times(2, hit("protect")));
    const top = (overrides: object, previous = false) =>
      topIdea(db, "look_at_reply", { overrides, previous });
    expect(top({ WINDOW_GAMES: 2 })).toEqual({ idea: "protect", count: 2 });
    expect(top({ WINDOW_GAMES: 2 }, true)).toEqual({ idea: "develop", count: 2 });
    expect(top({ WINDOW_GAMES: 1 })).toBeNull();
  });
});

describe("M2-10 AC7: no slow_down", () => {
  it("a fast blunder with a quiet reply is no slip in any habit", () => {
    const note: Note = { spent: 1_000, blunder: { reply: "b7b6", fast: true } };
    play(...times(5, note));
    const results = gameHabits(db, "test:1")?.results;
    expect(Object.keys(results ?? {}).sort()).toEqual([...HABITS].sort());
    const summaries = habitSummaries(db);
    expect(summaries.map((s) => s.habit)).toEqual([...HABITS]);
    expect(summaries.map((s) => s.slipGames)).toEqual([0, 0, 0, 0]);
  });
});
