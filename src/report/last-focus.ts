/**
 * The data behind `coach report --last` (spec 6.5, M2-06): whether the owner's last game kept to
 * the focus, and the one thing to take into the next game. Reads stored rows only.
 */

import type { Database } from "better-sqlite3";
import {
  CLOCK_GOAL_MOVE,
  CLOCK_GOAL_SHARE,
  CLOCK_LATE_MOVE,
  CLOCK_LATE_SHARE,
  type Focus,
  HABITS,
  type Habit,
  type HabitResult,
  type HabitSlip,
  type MissedIdea,
  type Thresholds,
} from "../core/index.ts";
import { storedFocus } from "../patterns/focus.ts";
import { ideaBehind } from "../patterns/ideas.ts";
import { gameHabits } from "../patterns/index.ts";
import { type AnalysedGame, loadAnalysedGame, type OwnerMove } from "../patterns/load.ts";
import { ruleGoalMs } from "./focus.ts";
import { type LastGameReport, lastGameReport, type ReportGame } from "./last.ts";
import { type LastOpening, lastOpening } from "./openings.ts";

/** Whether the game met the focus's goal, with the one number behind it. */
export type Goal =
  | { kind: "clock"; met: boolean; clockMs: number; goalMs: number }
  /** How often the habit slipped; 0 means the goal was met. */
  | { kind: "slips"; slips: number }
  /** It ended before the owner's move `CLOCK_GOAL_MOVE`. */
  | { kind: "too_short" }
  /** The game has no clock times at all. */
  | { kind: "no_clock" }
  /** Only the clock at the owner's move `CLOCK_GOAL_MOVE` is missing. */
  | { kind: "no_goal_clock" }
  /** The clock is known, but not the time the game started with. */
  | { kind: "no_base" }
  /** `careful_when_winning` only: the owner was never ahead. */
  | { kind: "never_ahead" };

/** One slip, as the reports speak about it. */
export interface SlipNote extends Pick<HabitSlip, "freePiece" | "reply"> {
  move: number;
  /** The idea behind the better move; null when there is none to say. */
  idea: MissedIdea | null;
}

/** The one rule to take into the next game. */
export interface Takeaway {
  habit: Habit;
  /** Where that habit slipped, in the order played; empty when there is nothing to change. */
  slips: SlipNote[];
  /** `look_at_reply`: the costliest slip whose reply can be named. */
  named: SlipNote | null;
  /** The slips that lost a piece. Not those that allowed checkmate: that comes first. */
  won: SlipNote[];
  /** The slip whose idea is said: `named`, or else the costliest other one that has an idea. */
  ideaFrom: SlipNote | null;
  /** Said instead of the usual rule of `keep_time`. */
  late: LateClock | null;
}

/** The goal of `keep_time` was met, but the clock first ran very low after `CLOCK_GOAL_MOVE`. */
export interface LateClock {
  /** The lowest clock of the game. */
  lowestClockMs: number;
  /** The clock to have left at move `CLOCK_LATE_MOVE`. */
  goalMs: number;
  /** The owner had that clock left, and first ran very low after that move. */
  goalMet: boolean;
}

export interface LastFocusView {
  kind: "focus";
  game: ReportGame;
  focus: Focus;
  goal: Goal;
  /** The game was over before this focus was picked. */
  beforeFocus: boolean;
  /** The goal was met and no habit slipped: the focus's rule is said as "keep doing this". */
  keepGoing: boolean;
  takeaway: Takeaway;
  /** The clock that the rule of `keep_time` asks for, as in `coach report`. */
  goalMs: number | null;
  /** The opening and one typical idea; null when there is nothing to say about it. */
  opening: LastOpening | null;
}

export type LastFocusReport =
  | Exclude<LastGameReport, { kind: "analysed" }>
  /** Run `coach analyze`. */
  | { kind: "no_focus"; game: ReportGame }
  | LastFocusView;

/** The report on the owner's most recent game. `overrides` are the config's thresholds. */
export function lastFocusReport(
  db: Database,
  overrides: Partial<Thresholds> = {},
): LastFocusReport {
  const last = lastGameReport(db);
  if (last.kind !== "analysed") return last;
  const { game } = last;
  const focus = storedFocus(db);
  if (!focus) return { kind: "no_focus", game };
  const played = loadAnalysedGame(db, game.id);
  const habits = gameHabits(db, game.id, overrides);
  if (!played || !habits) throw new Error("The last game is analysed but can't be loaded");

  const { results } = habits;
  const slipped = (h: Habit) => results[h].slips.length > 0;
  const { goalMet } = results[focus.habit];
  // The clock can run low in a game that met its goal, or ended too soon to judge it.
  const other = goalMet === false || slipped(focus.habit) ? undefined : HABITS.find(slipped);
  const habit = other ?? focus.habit;
  return {
    kind: "focus",
    game,
    focus,
    goal: goalOf(results[focus.habit], played, habits.goalClockMs),
    beforeFocus: game.endTime <= focus.afterEndTime,
    keepGoing: goalMet === true && !slipped(habit),
    takeaway: {
      ...takeawayOf(results[habit], played),
      late: lateClock(db, results[habit], played, habits.lowestClockMs),
    },
    goalMs: ruleGoalMs(db),
    opening: lastOpening(db, game.id),
  };
}

function goalOf(
  { habit, applies, slips, goalMet }: HabitResult,
  { moves, baseMs }: AnalysedGame,
  clockMs: number | null,
): Goal {
  if (habit !== "keep_time")
    return applies ? { kind: "slips", slips: slips.length } : { kind: "never_ahead" };
  if (goalMet !== null && clockMs !== null && baseMs !== null)
    return { kind: "clock", met: goalMet, clockMs, goalMs: baseMs * CLOCK_GOAL_SHARE };
  if (applies && moves.length < CLOCK_GOAL_MOVE) return { kind: "too_short" };
  if (!applies) return { kind: "no_clock" };
  return { kind: clockMs === null ? "no_goal_clock" : "no_base" };
}

function takeawayOf({ habit, slips }: HabitResult, game: AnalysedGame): Omit<Takeaway, "late"> {
  const slipped = game.moves.flatMap((move) => {
    const slip = slips.find(({ ply }) => ply === move.ply.ply);
    if (!slip) return [];
    const note = slipNote(move, slip);
    // The slips of keep_time are about the clock, so they have no better move.
    return [{ move, note: habit === "keep_time" ? { ...note, idea: null } : note }];
  });
  const notes = slipped.map(({ note }) => note);
  const costliest = slipped.sort((a, b) => costliestFirst(a.move, b.move)).map(({ note }) => note);
  const named = costliest.find(({ reply }) => reply) ?? null;
  const other = costliest.find((note) => note !== named && note.idea) ?? null;
  return {
    habit,
    slips: notes,
    named,
    won: notes.filter(({ freePiece, reply }) => freePiece && reply?.kind !== "checkmate"),
    ideaFrom: named && ideaAfterReply(named) ? named : other,
  };
}

function lateClock(
  db: Database,
  { habit, slips, goalMet }: HabitResult,
  { moves }: AnalysedGame,
  lowestClockMs: number | null,
): LateClock | null {
  const lowAfter = (move: number) => slips.some(({ ply }) => moveNumber(ply) > move);
  if (habit !== "keep_time" || goalMet !== true || !lowAfter(CLOCK_GOAL_MOVE)) return null;
  const goalMs = ruleGoalMs(db, CLOCK_LATE_SHARE);
  if (lowestClockMs === null || goalMs === null) return null;
  const lateMs = moves[CLOCK_LATE_MOVE - 1]?.ply.clockMsAfter ?? null;
  // With an increment, the clock can be very low before that move and meet the goal at it.
  const lateMet = lateMs !== null && lateMs >= goalMs && lowAfter(CLOCK_LATE_MOVE);
  return { lowestClockMs, goalMs, goalMet: lateMet };
}

/** Of two moves of one game, the one that cost more first; ties: the later one. */
export const costliestFirst = (a: OwnerMove, b: OwnerMove): number =>
  b.numbers.drop - a.numbers.drop || b.ply.ply - a.ply.ply;

export const slipNote = (move: OwnerMove, { freePiece, reply }: HabitSlip): SlipNote => ({
  move: moveNumber(move.ply.ply),
  freePiece,
  reply,
  idea: ideaBehind(move),
});

/**
 * The idea to say after a slip's own reply. Not that a check was coming when the reply was
 * checkmate: they hadn't threatened that.
 */
export const ideaAfterReply = ({ reply, idea }: Omit<SlipNote, "move">): MissedIdea | null =>
  idea?.idea === "stop_check" && reply?.kind === "checkmate" ? null : idea;

/** The move number in the game score: plies 55 and 56 are move 28. */
export const moveNumber = (ply: number): number => Math.ceil(ply / 2);
