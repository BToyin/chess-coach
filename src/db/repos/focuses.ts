/** The `focuses` table (spec 5): one row per focus. The current focus is the newest row. */

import type { Database } from "better-sqlite3";
import type { Focus } from "../../core/index.ts";

/** A focus before it is stored: the row id is assigned on insert. */
export type NewFocus = Omit<Focus, "id">;

/** The newest focus, or null when none was ever picked. */
export function currentFocus(db: Database): Focus | null {
  const row = db
    .prepare<[], Focus>(
      `SELECT id, habit, reason, after_game_id AS afterGameId, after_end_time AS afterEndTime,
         slip_games AS slipGames, slip_not_won AS slipNotWon, window_games AS windowGames,
         created_at AS createdAt
       FROM focuses ORDER BY id DESC LIMIT 1`,
    )
    .get();
  return row ?? null;
}

/** Stores a focus, which makes it the current one, and returns it with its id. */
export function insertFocus(db: Database, focus: NewFocus): Focus {
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO focuses (
         habit, reason, after_game_id, after_end_time, slip_games, slip_not_won, window_games,
         created_at
       ) VALUES (
         @habit, @reason, @afterGameId, @afterEndTime, @slipGames, @slipNotWon, @windowGames,
         @createdAt
       )`,
    )
    .run(focus);
  return { ...focus, id: Number(lastInsertRowid) };
}
