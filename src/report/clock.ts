/**
 * The clock measures of `coach report --details` (spec 6.4, M2-05 AC5): how often the owner
 * blunders with little time or on fast moves, and the clock left early in the game. Only moves
 * whose clock is known count. Reads stored rows only.
 */

import type { Database } from "better-sqlite3";
import {
  CLOCK_MEASURE_MOVE,
  FAST_MOVE_MS,
  type Thresholds,
  type TimeBucket,
  WINDOW_GAMES,
} from "../core/index.ts";
import { analysedGames } from "../patterns/load.ts";

/** Blunders among some of the owner's moves. */
export interface Rate {
  moves: number;
  blunders: number;
}

export interface ClockMeasures {
  buckets: Record<Exclude<TimeBucket, "unknown">, Rate>;
  /** Moves played in less than `FAST_MOVE_MS`, and all others whose thinking time is known. */
  fast: Rate;
  slower: Rate;
  /** The middle share of the base time left after move `CLOCK_MEASURE_MOVE`; null if no game has it. */
  medianShareLeft: number | null;
}

/** The time bucket of spec 6.4 for a clock and a base time. */
export type BucketOf = (clockMs: number, baseMs: number | null) => TimeBucket;

interface MoveRow {
  /** The owner's move number. */
  number: number;
  clockMs: number;
  /** Null when unknown or only estimated. */
  spentMs: number | null;
  baseMs: number | null;
  blunder: 0 | 1;
}

/**
 * The measures over the last `WINDOW_GAMES` analysed games. The caller passes the bucket rule,
 * because this folder doesn't use `src/analysis/` (M1-07 AC5).
 */
export function clockMeasures(
  db: Database,
  bucketOf: BucketOf,
  overrides: Partial<Thresholds> = {},
): ClockMeasures {
  const movesOf = db.prepare<[string], MoveRow>(
    `SELECT * FROM (
       SELECT ROW_NUMBER() OVER (ORDER BY p.ply) AS number, p.clock_ms_after AS clockMs,
         CASE WHEN p.time_spent_approx = 0 THEN p.time_spent_ms END AS spentMs,
         g.base_ms AS baseMs, b.ply IS NOT NULL AS blunder
       FROM plies p
       JOIN games g ON g.id = p.game_id
       LEFT JOIN blunders b ON b.game_id = p.game_id AND b.ply = p.ply
       WHERE p.game_id = ? AND p.is_mine = 1)
     WHERE clockMs IS NOT NULL`,
  );
  const moves = analysedGames(db)
    .slice(0, overrides.WINDOW_GAMES ?? WINDOW_GAMES)
    .flatMap((game) => movesOf.all(game.id));
  const inBucket = (bucket: TimeBucket) =>
    rate(moves.filter((m) => bucketOf(m.clockMs, m.baseMs) === bucket));
  const timed = moves.filter((m) => m.spentMs !== null);
  const isFast = (m: MoveRow) => Number(m.spentMs) < (overrides.FAST_MOVE_MS ?? FAST_MOVE_MS);
  return {
    buckets: {
      time_trouble: inBucket("time_trouble"),
      low: inBucket("low"),
      comfortable: inBucket("comfortable"),
    },
    fast: rate(timed.filter(isFast)),
    slower: rate(timed.filter((m) => !isFast(m))),
    medianShareLeft: median(
      moves
        .filter((m) => m.number === CLOCK_MEASURE_MOVE)
        .flatMap((m) => (m.baseMs === null ? [] : [m.clockMs / m.baseMs])),
    ),
  };
}

const rate = (moves: readonly MoveRow[]): Rate => ({
  moves: moves.length,
  blunders: moves.filter((m) => m.blunder).length,
});

/** The middle value, or halfway between the two middle ones. */
function median(values: readonly number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.slice(Math.ceil(sorted.length / 2) - 1, Math.floor(sorted.length / 2) + 1);
  return middle.length === 0 ? null : middle.reduce((sum, v) => sum + v, 0) / middle.length;
}
