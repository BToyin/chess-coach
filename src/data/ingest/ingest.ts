/**
 * PGN ingest (spec 4, 5, 6.4; M1-03): every stored game becomes `plies` rows, which the engine
 * lane analyses. Run by `coach sync` after it stores new games.
 */

import type { Database } from "better-sqlite3";
import type { Ply } from "../../core/index.ts";
import { gamesWithoutPlies, type IngestGame, insertPlies } from "../../db/repos/plies.ts";
import { timeSpent } from "./clock.ts";
import { readPgn } from "./pgn.ts";

/** A game whose PGN couldn't be read: nothing was stored for it. */
export interface UnreadableGame {
  gameId: string;
  reason: string;
}

export type GameIngest =
  { kind: "stored"; plies: number } | ({ kind: "unreadable" } & UnreadableGame);

/** The `plies` rows for a game, or why its PGN can't be read. Writes nothing. */
export function toPlies(
  game: IngestGame,
): { kind: "plies"; plies: Ply[] } | { kind: "unreadable"; reason: string } {
  const read = readPgn(game.pgn);
  if (read.kind === "unreadable") return read;
  const spent = timeSpent(read.plies, game);
  const plies = read.plies.map((ply, index) => ({
    gameId: game.id,
    ply: index + 1,
    ...ply,
    timeSpentMs: spent[index]?.timeSpentMs ?? null,
    timeSpentApprox: spent[index]?.timeSpentApprox ?? false,
    isMine: ply.side === game.myColor,
  }));
  return { kind: "plies", plies };
}

/**
 * Stores a game's plies in one transaction. `plies` counts the rows that were new, so
 * ingesting a game again stores nothing and changes nothing.
 */
export function ingestGame(db: Database, game: IngestGame): GameIngest {
  const outcome = toPlies(game);
  if (outcome.kind === "unreadable") {
    return { kind: "unreadable", gameId: game.id, reason: outcome.reason };
  }
  return { kind: "stored", plies: insertPlies(db, outcome.plies) };
}

export interface IngestResult {
  /** Games whose plies were stored. */
  games: number;
  plies: number;
  /** Skipped games, in the order they were tried. They are tried again on the next run. */
  unreadable: UnreadableGame[];
}

/**
 * Ingests every stored game that has no plies yet: new games, and games synced before ingest
 * existed. A game whose PGN can't be read is skipped and reported; the rest are stored.
 */
export function ingestPending(db: Database): IngestResult {
  const result: IngestResult = { games: 0, plies: 0, unreadable: [] };
  for (const game of gamesWithoutPlies(db)) {
    const outcome = ingestGame(db, game);
    if (outcome.kind === "unreadable") {
      result.unreadable.push({ gameId: outcome.gameId, reason: outcome.reason });
    } else if (outcome.plies > 0) {
      result.games++;
      result.plies += outcome.plies;
    }
  }
  return result;
}
