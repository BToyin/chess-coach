/** The `plies` table (spec 5): one row per half-move of a stored game. */

import type { Database } from "better-sqlite3";
import type { Game, Ply } from "../../core/index.ts";

/** What ingest needs from a `games` row to turn its PGN into plies. */
export type IngestGame = Pick<Game, "id" | "pgn" | "myColor" | "baseMs" | "incrementMs">;

interface PlyRow {
  game_id: string;
  ply: number;
  fen_before: string;
  fen_after: string;
  fen_key_before: string;
  san: string;
  uci: string;
  side: "white" | "black";
  clock_ms_after: number | null;
  clock_known: number;
  time_spent_ms: number | null;
  time_spent_approx: number;
  is_mine: number;
}

/**
 * Stored games that have no plies yet, oldest first: games synced in this run, games synced
 * before ingest existed, and games whose PGN couldn't be read last time.
 */
export function gamesWithoutPlies(db: Database): IngestGame[] {
  return db
    .prepare<[], IngestGame>(
      `SELECT id, pgn, my_color AS myColor, base_ms AS baseMs, increment_ms AS incrementMs
       FROM games g
       WHERE NOT EXISTS (SELECT 1 FROM plies p WHERE p.game_id = g.id)
       ORDER BY end_time, id`,
    )
    .all();
}

/**
 * Inserts the plies in one transaction and returns how many were new. A ply already stored
 * (same game and ply number) is left exactly as it is.
 */
export function insertPlies(db: Database, plies: readonly Ply[]): number {
  const insert = db.prepare(`INSERT INTO plies (
      game_id, ply, fen_before, fen_after, fen_key_before, san, uci, side, clock_ms_after,
      clock_known, time_spent_ms, time_spent_approx, is_mine
    ) VALUES (
      @gameId, @ply, @fenBefore, @fenAfter, @fenKeyBefore, @san, @uci, @side, @clockMsAfter,
      @clockKnown, @timeSpentMs, @timeSpentApprox, @isMine
    ) ON CONFLICT (game_id, ply) DO NOTHING`);
  return db.transaction(() => {
    let inserted = 0;
    for (const ply of plies) {
      inserted += insert.run({
        ...ply,
        clockKnown: ply.clockKnown ? 1 : 0,
        timeSpentApprox: ply.timeSpentApprox ? 1 : 0,
        isMine: ply.isMine ? 1 : 0,
      }).changes;
    }
    return inserted;
  })();
}

/** A game's stored plies, ply 1 first. */
export function getPlies(db: Database, gameId: string): Ply[] {
  return db
    .prepare<[string], PlyRow>("SELECT * FROM plies WHERE game_id = ? ORDER BY ply")
    .all(gameId)
    .map((row) => ({
      gameId: row.game_id,
      ply: row.ply,
      fenBefore: row.fen_before,
      fenAfter: row.fen_after,
      fenKeyBefore: row.fen_key_before,
      san: row.san,
      uci: row.uci,
      side: row.side,
      clockMsAfter: row.clock_ms_after,
      clockKnown: row.clock_known === 1,
      timeSpentMs: row.time_spent_ms,
      timeSpentApprox: row.time_spent_approx === 1,
      isMine: row.is_mine === 1,
    }));
}
