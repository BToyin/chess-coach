/** Time spent on the owner's moves (spec 6.4 "Clock handling"; M1-03 AC4, AC5). */

import type { Game, Ply } from "../../core/index.ts";
import type { PgnPly } from "./pgn.ts";

export type TimeSpent = Pick<Ply, "timeSpentMs" | "timeSpentApprox">;

const UNKNOWN: TimeSpent = { timeSpentMs: null, timeSpentApprox: false };

/**
 * Time spent per ply, in ply order. Only the owner's moves get a value:
 * the owner's previous clock (the base time before their first move) − the clock after this
 * move + the increment. It is null when the game has no clock comments, when this move's or
 * the previous own move's clock is missing, when any comment since the owner's previous move
 * is missing (spec 6.4: "time spent is null for that ply and for the user's next move"), and
 * on the first own move when the base time is unknown. An unknown increment counts as 0 and
 * marks the value approximate; a negative value is clamped to 0 and marked approximate.
 */
export function timeSpent(
  plies: readonly PgnPly[],
  game: Pick<Game, "myColor" | "baseMs" | "incrementMs">,
): TimeSpent[] {
  const increment = game.incrementMs ?? 0;
  let previousOwnClock = game.baseMs;
  let commentMissing = false;
  return plies.map((ply) => {
    if (!ply.clockKnown) return UNKNOWN;
    if (ply.side !== game.myColor) {
      if (ply.clockMsAfter === null) commentMissing = true;
      return UNKNOWN;
    }
    const clock = ply.clockMsAfter;
    const previous = commentMissing ? null : previousOwnClock;
    previousOwnClock = clock;
    commentMissing = false;
    if (clock === null || previous === null) return UNKNOWN;
    const spent = previous - clock + increment;
    return {
      timeSpentMs: Math.max(0, spent),
      timeSpentApprox: game.incrementMs === null || spent < 0,
    };
  });
}
