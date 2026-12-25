/** Set-up for the M2-07 tests: a game written as in a score sheet, stored as already analysed. */

import type { Database } from "better-sqlite3";
import type { Color, GameResult } from "../../../src/core/index.ts";
import { insertNewGames } from "../../../src/db/repos/games.ts";
import { insertMoveEvals } from "../../../src/db/repos/move-evals.ts";
import { insertPlies } from "../../../src/db/repos/plies.ts";
import { pliesFromPgn } from "../../tools/plies.ts";

const START = 1_767_225_600_000;

export interface OpeningGame {
  color: Color;
  /** Both sides' moves, separated by spaces: "e4 e5 Nf3". An illegal move throws. */
  moves: string;
  /** What an owner move cost, by the owner's move number; default 0. */
  costs?: Record<number, number>;
  /** Default "1/2-1/2". */
  result?: GameResult;
  /** False: the engine never looked at it. */
  analysed?: boolean;
}

/** Stores a game an hour after the ones before it, without clock times. Returns its id. */
export function addOpening(db: Database, game: OpeningGame): string {
  const { color, moves, costs = {}, result = "1/2-1/2", analysed = true } = game;
  const count = Number(db.prepare("SELECT COUNT(*) FROM games").pluck().get());
  const id = `test:opening-${count}`;
  insertNewGames(db, [
    {
      id,
      url: id,
      endTime: START + count * 3_600_000,
      timeClass: "rapid",
      timeControl: "600",
      baseMs: 600_000,
      incrementMs: 0,
      rules: "chess",
      myColor: color,
      myRating: null,
      oppRating: null,
      result,
      termination: "",
      pgn: "",
      fetchedAt: 0,
    },
  ]);
  const plies = pliesFromPgn(`${moves} *`).map((ply, index) => ({
    ...ply,
    gameId: id,
    ply: index + 1,
    timeSpentMs: null,
    timeSpentApprox: false,
    isMine: ply.side === color,
  }));
  if (plies.length !== moves.split(" ").length) throw new Error(`Not read in full: ${moves}`);
  insertPlies(db, plies);
  if (!analysed) return id;
  insertMoveEvals(
    db,
    plies
      .filter((ply) => ply.isMine)
      .map((ply, index) => {
        const drop = costs[index + 1] ?? 0;
        return {
          gameId: id,
          ply: ply.ply,
          winBefore: 50,
          winAfter: 50 - drop,
          drop,
          bestUci: ply.uci,
          bestSan: ply.san,
          pass: 1 as const,
        };
      }),
  );
  return id;
}
