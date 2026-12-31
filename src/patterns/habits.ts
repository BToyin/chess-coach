/**
 * The four habit checks for one analysed game (spec 6.5). The rules are pure functions over the
 * stored rows, so the same game always gives the same result.
 */

import type { Database } from "better-sqlite3";
import { contextSettings, timeBucketOf } from "../analysis/context.ts";
import {
  CLOCK_GOAL_MOVE,
  CLOCK_GOAL_SHARE,
  type GameHabits,
  type Habit,
  type HabitResult,
  type HabitSlip,
  type Thresholds,
  WINNING_MIN,
} from "../core/index.ts";
import { developSlips } from "./develop.ts";
import { ideaBehind } from "./ideas.ts";
import { type AnalysedGame, loadAnalysedGame, type OwnerMove } from "./load.ts";
import { isAhead } from "./position.ts";
import { overlookedReply } from "./reply.ts";

/**
 * One game checked against the four habits, from stored rows only. Null when the game is unknown,
 * has no owner moves, or isn't fully analysed. `overrides` are the config's thresholds.
 */
export function gameHabits(
  db: Database,
  gameId: string,
  overrides: Partial<Thresholds> = {},
): GameHabits | null {
  const game = loadAnalysedGame(db, gameId);
  if (!game) return null;
  const clocks = game.moves.map((m) => m.ply.clockMsAfter).filter((clock) => clock !== null);
  const goalClockMs = game.moves[CLOCK_GOAL_MOVE - 1]?.ply.clockMsAfter ?? null;
  return {
    gameId: game.id,
    endTime: game.endTime,
    won: game.won,
    goalClockMs,
    lowestClockMs: clocks.length === 0 ? null : Math.min(...clocks),
    results: {
      keep_time: keepTime(game, goalClockMs, overrides),
      look_at_reply: lookAtReply(game.moves),
      careful_when_winning: carefulWhenWinning(game.moves),
      develop_first: noSlipGoal("develop_first", true, developSlips(game.moves).map(slip)),
    },
  };
}

const slip = (move: OwnerMove): HabitSlip => ({
  ply: move.ply.ply,
  freePiece: null,
  reply: null,
});

/** A habit whose goal is a game without a slip: every habit but `keep_time`. */
function noSlipGoal(habit: Habit, applies: boolean, slips: HabitSlip[]): HabitResult {
  if (!applies) return { habit, applies, slips: [], goalMet: null };
  return { habit, applies, slips, goalMet: slips.length === 0 };
}

/** One slip at most: the first move that left the owner in time trouble (spec 6.4). */
function keepTime(
  { moves, baseMs }: AnalysedGame,
  goalClockMs: number | null,
  overrides: Partial<Thresholds>,
): HabitResult {
  const settings = contextSettings(overrides);
  const first = moves.find(
    (m) => timeBucketOf(m.ply.clockMsAfter, baseMs, settings) === "time_trouble",
  );
  return {
    habit: "keep_time",
    applies: moves.some((m) => m.ply.clockMsAfter !== null),
    slips: first ? [slip(first)] : [],
    goalMet:
      goalClockMs === null || baseMs === null ? null : goalClockMs >= CLOCK_GOAL_SHARE * baseMs,
  };
}

/** Blunders whose best reply is a check or a capture. SAN marks those with `+`, `#` and `x`. */
function lookAtReply(moves: readonly OwnerMove[]): HabitResult {
  const slips: HabitSlip[] = [];
  for (const { ply, blunder } of moves) {
    const [reply, ...next] = blunder?.facts.refutationSan ?? [];
    if (reply === undefined || !/[x+#]/.test(reply)) continue;
    slips.push({ ply: ply.ply, ...overlookedReply(ply, reply, next) });
  }
  return noSlipGoal("look_at_reply", true, slips);
}

/**
 * Won moves with level pieces don't count: the advice is about using extra pieces. Nor do blunders
 * without an idea: the coach couldn't say what to do instead.
 */
function carefulWhenWinning(moves: readonly OwnerMove[]): HabitResult {
  const winning = moves.filter(
    ({ ply, numbers }) => numbers.winBefore >= WINNING_MIN && isAhead(ply.fenBefore, ply.side),
  );
  const slips = winning.filter((m) => m.blunder && ideaBehind(m)).map(slip);
  return noSlipGoal("careful_when_winning", winning.length > 0, slips);
}
