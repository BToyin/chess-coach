/** The `blunders` table (spec 5): one row per confirmed blunder. */

import type { Database } from "better-sqlite3";
import type { Blunder } from "../../core/index.ts";

/** A blunder before it is stored: the row id is assigned on insert. */
export type NewBlunder = Omit<Blunder, "id">;

interface BlunderRow {
  id: number;
  game_id: string;
  ply: number;
  drop: number;
  pattern: Blunder["pattern"];
  sub_pattern: Blunder["subPattern"];
  secondary_patterns: string;
  phase: Blunder["phase"];
  piece_moved: Blunder["pieceMoved"];
  piece_lost: Blunder["pieceLost"];
  material_lost: number;
  clock_ms: number | null;
  time_spent_ms: number | null;
  time_bucket: Blunder["timeBucket"];
  fast_move: number | null;
  facts: string;
  classifier_version: number;
}

/**
 * Inserts rows in the order given and returns how many were new, so row ids follow that order.
 * A blunder already stored for the same game and ply is left exactly as it is.
 */
export function insertBlunders(db: Database, rows: readonly NewBlunder[]): number {
  const insert = db.prepare(`INSERT INTO blunders (
      game_id, ply, "drop", pattern, sub_pattern, secondary_patterns, phase, piece_moved,
      piece_lost, material_lost, clock_ms, time_spent_ms, time_bucket, fast_move, facts,
      classifier_version
    ) VALUES (
      @gameId, @ply, @drop, @pattern, @subPattern, @secondaryPatterns, @phase, @pieceMoved,
      @pieceLost, @materialLost, @clockMs, @timeSpentMs, @timeBucket, @fastMove, @facts,
      @classifierVersion
    ) ON CONFLICT (game_id, ply) DO NOTHING`);
  return db.transaction(() =>
    rows.reduce(
      (n, row) =>
        n +
        insert.run({
          ...row,
          secondaryPatterns: JSON.stringify(row.secondaryPatterns),
          fastMove: row.fastMove === null ? null : row.fastMove ? 1 : 0,
          facts: JSON.stringify(row.facts),
        }).changes,
      0,
    ),
  )();
}

/** A game's blunders, or every game's when `gameId` is omitted; by game, then ply. */
export function getBlunders(db: Database, gameId?: string): Blunder[] {
  const where = gameId === undefined ? "" : "WHERE game_id = @gameId";
  return db
    .prepare<{ gameId?: string }, BlunderRow>(
      `SELECT * FROM blunders ${where} ORDER BY game_id, ply`,
    )
    .all(gameId === undefined ? {} : { gameId })
    .map((row) => ({
      id: row.id,
      gameId: row.game_id,
      ply: row.ply,
      drop: row.drop,
      pattern: row.pattern,
      subPattern: row.sub_pattern,
      secondaryPatterns: JSON.parse(row.secondary_patterns) as Blunder["secondaryPatterns"],
      phase: row.phase,
      pieceMoved: row.piece_moved,
      pieceLost: row.piece_lost,
      materialLost: row.material_lost,
      clockMs: row.clock_ms,
      timeSpentMs: row.time_spent_ms,
      timeBucket: row.time_bucket,
      fastMove: row.fast_move === null ? null : row.fast_move === 1,
      facts: JSON.parse(row.facts) as Blunder["facts"],
      classifierVersion: row.classifier_version,
    }));
}

/**
 * The game's base time and increment, for the clock tags (spec 6.4). A query on `games`, which
 * this task does not own, so it lives here (M1 plan, "Repository files").
 */
export function gameTimeControl(
  db: Database,
  gameId: string,
): { baseMs: number | null; incrementMs: number | null } {
  const row = db
    .prepare<[string], { baseMs: number | null; incrementMs: number | null }>(
      "SELECT base_ms AS baseMs, increment_ms AS incrementMs FROM games WHERE id = ?",
    )
    .get(gameId);
  if (!row) throw new Error(`No game ${gameId}`);
  return row;
}
