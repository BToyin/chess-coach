/** Data from chess.com: spec section 5, tables `archives`, `games` and `plies`. */

import type { Color, EpochMs, Fen, FenKey, San, TimeClass, Uci } from "./chess.ts";

/** `archives`: one chess.com monthly archive. */
export interface Archive {
  /** Primary key: the archive URL from `/pub/player/{username}/games/archives`. */
  url: string;
  etag: string | null;
  lastModified: string | null;
  fetchedAt: EpochMs;
  /** True once the month is in the past and was fetched after it ended. */
  isComplete: boolean;
}

/** The PGN `Result` tag. */
export type GameResult = "1-0" | "0-1" | "1/2-1/2";

/** `games`: one finished standard game the owner played. */
export interface Game {
  /** Primary key: the chess.com game uuid. */
  id: string;
  url: string;
  /** chess.com sends Unix seconds; ingest converts to milliseconds. */
  endTime: EpochMs;
  timeClass: TimeClass;
  /** As chess.com sends it, e.g. "600+5". */
  timeControl: string;
  /** Parsed from `timeControl`; null when it can't be parsed. */
  baseMs: number | null;
  /** Parsed from `timeControl`; null when it can't be parsed. */
  incrementMs: number | null;
  /** Only "chess" is stored (standard games). */
  rules: string;
  myColor: Color;
  myRating: number | null;
  oppRating: number | null;
  result: GameResult;
  /** The PGN `Termination` tag text. */
  termination: string;
  pgn: string;
  fetchedAt: EpochMs;
}

/** `plies`: one half-move of a game. Clock rules are in spec section 6.4. */
export interface Ply {
  gameId: string;
  /** 1-based: ply 1 is White's first move. */
  ply: number;
  fenBefore: Fen;
  fenAfter: Fen;
  fenKeyBefore: FenKey;
  san: San;
  uci: Uci;
  side: Color;
  /** The mover's clock after the move, from `[%clk]`; null when that comment is missing. */
  clockMsAfter: number | null;
  /** False for every ply of a game with no `[%clk]` comments. */
  clockKnown: boolean;
  /** Null when unknown (spec 6.4). */
  timeSpentMs: number | null;
  /** True when the increment was unknown or the value was clamped. */
  timeSpentApprox: boolean;
  isMine: boolean;
}
