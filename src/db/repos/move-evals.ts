/** The `move_evals` table (spec 5): the owner's moves, from the mover's view. */

import type { Database } from "better-sqlite3";
import type { EnginePass, MoveEval } from "../../core/index.ts";

/**
 * Games still to analyse, newest first: those with an owner move that has no `move_evals` row.
 * With `recent`, only the `recent` most recent games (with owner moves) are considered, so the
 * result is the ones among them not analysed yet (M1-14); without it, every game. A game is
 * written in one transaction, so a game is either fully analysed or not at all.
 */
export function gamesToAnalyse(db: Database, recent?: number): string[] {
  return db
    .prepare<{ recent: number }, { id: string }>(
      `WITH window AS (
         SELECT g.id, g.end_time FROM games g
         WHERE EXISTS (SELECT 1 FROM plies p WHERE p.game_id = g.id AND p.is_mine = 1)
         ORDER BY g.end_time DESC, g.id DESC
         LIMIT @recent)
       SELECT w.id FROM window w
       WHERE EXISTS (
         SELECT 1 FROM plies p
         LEFT JOIN move_evals m ON m.game_id = p.game_id AND m.ply = p.ply
         WHERE p.game_id = w.id AND p.is_mine = 1 AND m.ply IS NULL)
       ORDER BY w.end_time DESC, w.id DESC`,
    )
    .all({ recent: recent ?? -1 })
    .map((row) => row.id);
}

/**
 * Inserts one game's rows in one transaction and returns how many were new. A row already
 * stored is left exactly as it is.
 */
export function insertMoveEvals(db: Database, rows: readonly MoveEval[]): number {
  const insert = db.prepare(`INSERT INTO move_evals
      (game_id, ply, win_before, win_after, "drop", best_uci, best_san, pass)
    VALUES (@gameId, @ply, @winBefore, @winAfter, @drop, @bestUci, @bestSan, @pass)
    ON CONFLICT (game_id, ply) DO NOTHING`);
  return db.transaction(() => rows.reduce((n, row) => n + insert.run(row).changes, 0))();
}

/** A game's rows, or every game's when `gameId` is omitted; by game, then ply. */
export function getMoveEvals(db: Database, gameId?: string): MoveEval[] {
  const where = gameId === undefined ? "" : "WHERE game_id = @gameId";
  return db
    .prepare<{ gameId?: string }, MoveEval & { pass: EnginePass }>(
      `SELECT game_id AS gameId, ply, win_before AS winBefore, win_after AS winAfter,
         "drop", best_uci AS bestUci, best_san AS bestSan, pass
       FROM move_evals ${where} ORDER BY game_id, ply`,
    )
    .all(gameId === undefined ? {} : { gameId });
}
