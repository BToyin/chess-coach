/**
 * The data behind `coach report --last --board` (spec S7, M1-07): the owner's most recent game and its
 * worst blunders. It reads the database with its own queries and returns plain data; the CLI
 * prints it (spec 4, 14).
 */

import type { Database } from "better-sqlite3";
import type {
  Color,
  EpochMs,
  Facts,
  Fen,
  GameResult,
  San,
  TimeBucket,
  TimeClass,
} from "../core/index.ts";

/** The report shows this many blunders: the worst ones (spec S7, M1-07 AC1). */
export const WORST_BLUNDERS = 3;

export type Outcome = "won" | "lost" | "drawn";

/** What a person recognises a game by. The id is for code only and is never printed. */
export interface ReportGame {
  id: string;
  endTime: EpochMs;
  timeClass: TimeClass;
  /** As chess.com sends it, e.g. "600+5". */
  timeControl: string;
  baseMs: number | null;
  incrementMs: number | null;
  myColor: Color;
  /** From the owner's side. */
  outcome: Outcome;
  /**
   * How the game ended, e.g. "on time", "by checkmate" or "game abandoned", taken from the
   * end of the PGN `Termination` tag so the player names are left out; null if not recognised.
   */
  ending: string | null;
}

/** One blunder as the report shows it. */
export interface ReportBlunder {
  /** 1-based: ply 1 is White's first move. */
  ply: number;
  /** The move played. */
  san: San;
  /** The position before the move: the owner is to move. */
  fenBefore: Fen;
  bestSan: San;
  /** Win % from the owner's view, before and after the move (spec 6.1). */
  winBefore: number;
  winAfter: number;
  drop: number;
  /** The opponent's best reply line after the move, at most `REFUTATION_MAX_PLIES` plies. */
  refutationSan: San[];
  /** The owner's clock after the move; null when unknown. */
  clockMs: number | null;
  timeBucket: TimeBucket;
}

export type LastGameReport =
  /** No game with moves of the owner's is stored: run `coach sync`. */
  | { kind: "no_games" }
  /** The most recent game has owner moves without engine numbers: run `coach analyze`. */
  | { kind: "not_analysed"; game: ReportGame }
  | {
      kind: "analysed";
      game: ReportGame;
      /** The worst blunders, largest drop first (ties: earlier move first). */
      blunders: ReportBlunder[];
      /** Every blunder in the game, shown or not. */
      totalBlunders: number;
    };

interface GameRow {
  id: string;
  endTime: number;
  timeClass: TimeClass;
  timeControl: string;
  baseMs: number | null;
  incrementMs: number | null;
  myColor: Color;
  result: GameResult;
  termination: string;
}

interface BlunderRow {
  ply: number;
  drop: number;
  clockMs: number | null;
  timeBucket: TimeBucket;
  facts: string;
  fenBefore: string;
  san: string;
}

/** The game's result from the owner's side. */
export function outcomeOf(result: GameResult, myColor: Color): Outcome {
  if (result === "1/2-1/2") return "drawn";
  return (result === "1-0") === (myColor === "white") ? "won" : "lost";
}

/**
 * How a game ended, from chess.com's `Termination` tag ("<player> won on time", "Game drawn by
 * agreement", "<player> won - game abandoned"). Only the words after "won" or "drawn" are kept,
 * so a username can never come through; anything else gives null.
 */
export function endingOf(termination: string): string | null {
  const match = / (?:won|drawn) (on time|by [a-z0-9 -]+|- game abandoned)$/.exec(termination);
  if (!match?.[1]) return null;
  return match[1] === "- game abandoned" ? "game abandoned" : match[1];
}

const GAME_COLUMNS = `g.id, g.end_time AS endTime, g.time_class AS timeClass,
  g.time_control AS timeControl, g.base_ms AS baseMs, g.increment_ms AS incrementMs,
  g.my_color AS myColor, g.result, g.termination`;

/** The most recent game (by `end_time`) with at least one of the owner's moves stored. */
function lastGame(db: Database): GameRow | undefined {
  return db
    .prepare<[], GameRow>(
      `SELECT ${GAME_COLUMNS}
       FROM games g
       WHERE EXISTS (SELECT 1 FROM plies p WHERE p.game_id = g.id AND p.is_mine = 1)
       ORDER BY g.end_time DESC, g.id DESC
       LIMIT 1`,
    )
    .get();
}

/** True when every one of the owner's moves in the game has its engine numbers. */
function isAnalysed(db: Database, gameId: string): boolean {
  const row = db
    .prepare<[string], { missing: number }>(
      `SELECT EXISTS (
         SELECT 1 FROM plies p
         LEFT JOIN move_evals m ON m.game_id = p.game_id AND m.ply = p.ply
         WHERE p.game_id = ? AND p.is_mine = 1 AND m.ply IS NULL) AS missing`,
    )
    .get(gameId);
  return row?.missing === 0;
}

/** Every blunder of the game, largest drop first, then by move. */
function blundersOf(db: Database, gameId: string): ReportBlunder[] {
  return db
    .prepare<[string], BlunderRow>(
      `SELECT b.ply, b."drop" AS "drop", b.clock_ms AS clockMs, b.time_bucket AS timeBucket,
         b.facts, p.fen_before AS fenBefore, p.san
       FROM blunders b
       JOIN plies p ON p.game_id = b.game_id AND p.ply = b.ply
       WHERE b.game_id = ?
       ORDER BY b."drop" DESC, b.ply ASC`,
    )
    .all(gameId)
    .map((row) => {
      const facts = JSON.parse(row.facts) as Facts;
      return {
        ply: row.ply,
        san: row.san,
        fenBefore: row.fenBefore,
        bestSan: facts.bestSan,
        winBefore: facts.winBefore,
        winAfter: facts.winAfter,
        drop: row.drop,
        refutationSan: facts.refutationSan,
        clockMs: row.clockMs,
        timeBucket: row.timeBucket,
      };
    });
}

function reportGame(row: GameRow): ReportGame {
  return {
    id: row.id,
    endTime: row.endTime,
    timeClass: row.timeClass,
    timeControl: row.timeControl,
    baseMs: row.baseMs,
    incrementMs: row.incrementMs,
    myColor: row.myColor,
    outcome: outcomeOf(row.result, row.myColor),
    ending: endingOf(row.termination),
  };
}

/**
 * A game as a person recognises it, by its id, so `coach analyze` can name the games it
 * analysed the way the report does (M1-17); undefined if there is no such game.
 */
export function reportGameById(db: Database, id: string): ReportGame | undefined {
  const row = db
    .prepare<[string], GameRow>(`SELECT ${GAME_COLUMNS} FROM games g WHERE g.id = ?`)
    .get(id);
  return row ? reportGame(row) : undefined;
}

/**
 * The report for the owner's most recent game: its `limit` worst blunders (default
 * `WORST_BLUNDERS`), or why there is nothing to show yet.
 */
export function lastGameReport(db: Database, limit = WORST_BLUNDERS): LastGameReport {
  const row = lastGame(db);
  if (!row) return { kind: "no_games" };
  const game = reportGame(row);
  if (!isAnalysed(db, row.id)) return { kind: "not_analysed", game };
  const all = blundersOf(db, row.id);
  return { kind: "analysed", game, blunders: all.slice(0, limit), totalBlunders: all.length };
}
