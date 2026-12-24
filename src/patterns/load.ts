/** Reads what the habit checks need for one game (spec 6.5): stored rows only, never the engine. */

import type { Database } from "better-sqlite3";
import type { Blunder, Color, EpochMs, Game, GameResult, MoveEval, Ply } from "../core/index.ts";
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
