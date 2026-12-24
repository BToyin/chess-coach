/**
 * The five habit checks for one analysed game (spec 6.5). The rules are pure functions over the
 * stored rows, so the same game always gives the same result.
 */

import type { Database } from "better-sqlite3";
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { isDrop } from "chessops/types";
import { makeUci, parseSquare } from "chessops/util";
import { contextSettings, timeBucketOf } from "../analysis/context.ts";
import { see } from "../analysis/see.ts";
import {
  CLOCK_GOAL_MOVE,
  CLOCK_GOAL_SHARE,
  type GameHabits,
  type Habit,
  type HabitResult,
  type HabitSlip,
  PIECE_VALUES,
  type PieceRole,
  type Ply,
  type San,
  type Thresholds,
  WINNING_MIN,
  WINS_MATERIAL_SEE,
} from "../core/index.ts";
import { developSlips } from "./develop.ts";
import { type AnalysedGame, loadAnalysedGame, type OwnerMove } from "./load.ts";

/**
 * One game checked against the five habits, from stored rows only. Null when the game is unknown,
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
      slow_down: slowDown(game.moves),
    },
  };
}

const slip = (move: OwnerMove): HabitSlip => ({ ply: move.ply.ply, freePiece: null });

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
    const reply = blunder?.facts.refutationSan[0];
    if (reply === undefined || !/[x+#]/.test(reply)) continue;
    slips.push({ ply: ply.ply, freePiece: freePiece(ply, reply) });
  }
  return noSlipGoal("look_at_reply", true, slips);
}

/**
 * The piece the reply takes, if that capture wins at least `WINS_MATERIAL_SEE`; else null. When it
 * takes back the piece that just moved, what that piece had captured is taken off first.
 */
function freePiece(blunder: Ply, reply: San): PieceRole | null {
  if (!reply.includes("x")) return null;
  const fen = blunder.fenAfter;
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const move = parseSan(pos, reply);
  if (!move || isDrop(move)) throw new Error(`Illegal stored reply ${reply} in ${fen}`);
  const takesBack = move.to === parseSquare(blunder.uci.slice(2, 4));
  const won = see(fen, makeUci(move)) - (takesBack ? capturedValue(blunder) : 0);
  if (won < WINS_MATERIAL_SEE) return null;
  return pos.board.getRole(move.to) ?? null;
}

/** The value of the piece a move captured, or 0. A promotion's gain isn't counted. */
function capturedValue({ uci, san, fenBefore }: Ply): number {
  if (!san.includes("x")) return 0;
  const target = parseSquare(uci.slice(2, 4));
  const { board } = parseFen(fenBefore).unwrap();
  // En passant lands on an empty square: the captured piece is a pawn.
  const role = (target === undefined ? undefined : board.getRole(target)) ?? "pawn";
  return PIECE_VALUES[role];
}

function carefulWhenWinning(moves: readonly OwnerMove[]): HabitResult {
  const winning = moves.filter((m) => m.numbers.winBefore >= WINNING_MIN);
  const slips = winning.filter((m) => m.blunder).map(slip);
  return noSlipGoal("careful_when_winning", winning.length > 0, slips);
}

/** Uses the `fast_move` and `time_bucket` stored with the blunder (spec 6.4). */
function slowDown(moves: readonly OwnerMove[]): HabitResult {
  const applies = moves.some((m) => m.ply.timeSpentMs !== null && !m.ply.timeSpentApprox);
  const slips = moves
    .filter(({ blunder }) => blunder?.fastMove && blunder.timeBucket !== "time_trouble")
    .map(slip);
  return noSlipGoal("slow_down", applies, slips);
}
