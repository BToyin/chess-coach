/**
 * Blunder detection (spec 6.2, M1-06 AC1 to AC4): rules 1 to 3 on one owner move's pass-2
 * engine numbers. Pure, so it is tested without an engine.
 */

import {
  ALLOWED_MATE_MAX,
  BLUNDER_DROP,
  type BlunderRule,
  COUNT_MISSED_MATE,
  type DetectOptions,
  type Eval,
  MISSED_MATE_MAX,
  type MoveEvidence,
  type Thresholds,
} from "../core/index.ts";
import { moveNumbers } from "./win.ts";

/** The detection settings: the spec 6.2 constants with the config's overrides applied. */
export function detectOptions(
  overrides: Partial<Thresholds> = {},
  countMissedMate: boolean = COUNT_MISSED_MATE,
): DetectOptions {
  return {
    blunderDrop: overrides.BLUNDER_DROP ?? BLUNDER_DROP,
    allowedMateMax: overrides.ALLOWED_MATE_MAX ?? ALLOWED_MATE_MAX,
    missedMateMax: overrides.MISSED_MATE_MAX ?? MISSED_MATE_MAX,
    countMissedMate,
  };
}

/** The side to move mates in `1..max` moves. */
function matesWithin(score: Eval, max: number): boolean {
  return score.mate !== null && score.mate > 0 && score.mate <= max;
}

/** The side to move is getting mated (or already is: `mate 0`), however long it takes. */
function isMated(score: Eval): boolean {
  return score.mate !== null && score.mate <= 0;
}

/**
 * Which spec 6.2 rule makes the move a blunder, or null if none does. `before` is from the
 * owner's view (owner to move), `after` from the opponent's. When several rules hold, the
 * first in the order drop, allowed mate, missed mate is returned. Pass-1 evidence is never a
 * blunder (spec 6.1).
 */
export function detectBlunder(evidence: MoveEvidence, options: DetectOptions): BlunderRule | null {
  if (evidence.pass !== 2) return null;
  const { before, after } = evidence;

  // Rule 1: the win-percentage drop.
  if (moveNumbers(before, after).drop >= options.blunderDrop) return "drop";

  // Rule 2: the opponent now mates in at most `allowedMateMax`, and before the move they had
  // no forced mate of any length (spec D20).
  if (matesWithin(after, options.allowedMateMax) && !isMated(before)) return "allowed_mate";

  // Rule 3: the owner had mate in at most `missedMateMax`, and after the move the opponent is
  // no longer getting mated (a slower forced mate still counts as keeping it).
  if (options.countMissedMate && matesWithin(before, options.missedMateMax) && !isMated(after)) {
    return "missed_mate";
  }
  return null;
}
