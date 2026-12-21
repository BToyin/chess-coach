/**
 * Win percentage and drop (spec 6.1), and the pass-2 selection rule (spec 6.1, M1-05 AC2).
 * Pure functions over engine scores, so they are tested without an engine.
 */

import { WIN_PERCENT_K, WIN_PERCENT_MATE, WIN_PERCENT_MATED } from "../core/index.ts";

/** An engine score from the side to move, as `eval_cache` stores it. */
export interface Score {
  /** Centipawns; null when `mate` is set. */
  cp: number | null;
  /** Moves to mate: positive if the side to move mates, negative or 0 if it is mated. */
  mate: number | null;
}

/**
 * Win % for the side to move (the Lichess model): `50 + 50·(2/(1+e^(−k·cp)) − 1)`. A mate for
 * the side to move is 100; being mated is 0, including `mate 0` (already checkmated).
 */
export function winPercent(score: Score): number {
  if (score.mate !== null) return score.mate > 0 ? WIN_PERCENT_MATE : WIN_PERCENT_MATED;
  if (score.cp === null) throw new Error("A score needs cp or mate");
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_K * score.cp)) - 1);
}

/** One move's numbers, from the mover's view (spec 6.1). */
export interface MoveNumbers {
  winBefore: number;
  winAfter: number;
  /** `max(0, winBefore − winAfter)`. */
  drop: number;
}

/**
 * `before` is the best line of the position before the move (the mover to move); `after` is
 * the position after it (the opponent to move), so the mover's win % there is its complement.
 */
export function moveNumbers(before: Score, after: Score): MoveNumbers {
  const winBefore = winPercent(before);
  // The scale runs from mated to mate, so the mover's share is the rest of it.
  const winAfter = WIN_PERCENT_MATE + WIN_PERCENT_MATED - winPercent(after);
  return { winBefore, winAfter, drop: Math.max(0, winBefore - winAfter) };
}

/**
 * Pass-2 selection (spec 6.1): a pass-1 drop of at least `blunderDrop − pass2Margin`, or a mate
 * score in the before or after position.
 */
export function needsPass2(
  before: Score,
  after: Score,
  numbers: MoveNumbers,
  thresholds: { blunderDrop: number; pass2Margin: number },
): boolean {
  return (
    numbers.drop >= thresholds.blunderDrop - thresholds.pass2Margin ||
    before.mate !== null ||
    after.mate !== null
  );
}
