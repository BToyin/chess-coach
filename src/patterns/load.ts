/** Reads what the habit checks need (spec 6.5): stored rows only, never the engine. */

import type { Database } from "better-sqlite3";
import {
  type Blunder,
  type Color,
  type EpochMs,
  type Game,
  type GameResult,
  type MoveEval,
  type Ply,
  type Thresholds,
  WINDOW_GAMES,
} from "../core/index.ts";
import { getBlunders } from "../db/repos/blunders.ts";
import { getMoveEvals } from "../db/repos/move-evals.ts";
import { getPlies } from "../db/repos/plies.ts";

/** One of the owner's moves with everything stored about it. */
export interface OwnerMove {
  ply: Ply;
  numbers: MoveEval;
  /** Null when the move isn't a blunder. */
  blunder: Blunder | null;
}

/** One analysed game, ready for the habit checks. */
export interface AnalysedGame {
  id: string;
  endTime: EpochMs;
  baseMs: number | null;
  /** A draw is not a win. */
  won: boolean;
  /** The owner's moves in the order played: the owner's move N is at index N - 1. */
  moves: OwnerMove[];
}

/** How many of the last analysed games the reports look at. */
export const windowSize = (overrides: Partial<Thresholds>) =>
  overrides.WINDOW_GAMES ?? WINDOW_GAMES;

/** Which game it is, without its moves. */
export interface AnalysedGameRef {
  id: string;
  endTime: EpochMs;
  /** Whether any owner move has a known clock. */
  hasClock: boolean;
}

/**
 * Every fully analysed game, newest first (ties by id, as `gamesToAnalyse` orders them): the
 * games `loadAnalysedGame` loads. It reads no positions or blunders, so it is quick with many games.
 */
export function analysedGames(db: Database): AnalysedGameRef[] {
  return db
    .prepare<[], { id: string; endTime: EpochMs; hasClock: number }>(
      `SELECT g.id, g.end_time AS endTime, EXISTS (
         SELECT 1 FROM plies p
         WHERE p.game_id = g.id AND p.is_mine = 1 AND p.clock_ms_after IS NOT NULL) AS hasClock
       FROM games g
       WHERE EXISTS (SELECT 1 FROM plies p WHERE p.game_id = g.id AND p.is_mine = 1)
         AND NOT EXISTS (
           SELECT 1 FROM plies p
           LEFT JOIN move_evals m ON m.game_id = p.game_id AND m.ply = p.ply
           WHERE p.game_id = g.id AND p.is_mine = 1 AND m.ply IS NULL)
       ORDER BY g.end_time DESC, g.id DESC`,
    )
    .all()
    .map((row) => ({ ...row, hasClock: row.hasClock === 1 }));
}

const WIN_OF: Record<Color, GameResult> = { white: "1-0", black: "0-1" };

/** Null for an unknown game, one without owner moves, or one that isn't fully analysed. */
export function loadAnalysedGame(db: Database, gameId: string): AnalysedGame | null {
  const game = db
    .prepare<[string], Pick<Game, "endTime" | "baseMs" | "myColor" | "result">>(
      `SELECT end_time AS endTime, base_ms AS baseMs, my_color AS myColor, result
       FROM games WHERE id = ?`,
    )
    .get(gameId);
  const plies = getPlies(db, gameId).filter((ply) => ply.isMine);
  if (!game || plies.length === 0) return null;

  const numbers = new Map(getMoveEvals(db, gameId).map((row) => [row.ply, row]));
  const blunders = new Map(getBlunders(db, gameId).map((row) => [row.ply, row]));
  const moves: OwnerMove[] = [];
  for (const ply of plies) {
    const row = numbers.get(ply.ply);
    if (!row) return null;
    moves.push({ ply, numbers: row, blunder: blunders.get(ply.ply) ?? null });
  }
  return {
    id: gameId,
    endTime: game.endTime,
    baseMs: game.baseMs,
    won: game.result === WIN_OF[game.myColor],
    moves,
  };
}
