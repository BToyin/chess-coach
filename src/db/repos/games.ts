/** The `games` table (spec 5): finished standard games the owner played. */

import type { Database } from "better-sqlite3";
import type { Game } from "../../core/index.ts";

/**
 * Inserts the games that are not stored yet and returns how many were new. A game already
 * stored (same chess.com uuid) is left exactly as it is.
 */
export function insertNewGames(db: Database, games: readonly Game[]): number {
  const insert = db.prepare(`INSERT INTO games (
      id, url, end_time, time_class, time_control, base_ms, increment_ms, rules, my_color,
      my_rating, opp_rating, result, termination, pgn, fetched_at
    ) VALUES (
      @id, @url, @endTime, @timeClass, @timeControl, @baseMs, @incrementMs, @rules, @myColor,
      @myRating, @oppRating, @result, @termination, @pgn, @fetchedAt
    ) ON CONFLICT (id) DO NOTHING`);
  let inserted = 0;
  for (const game of games) inserted += insert.run(game).changes;
  return inserted;
}
