/**
 * How often each habit slipped over a window of games, and the focus: the one habit to work on
 * for the next `FOCUS_GAMES` games (spec 6.5). Works from stored rows only.
 */

import type { Database } from "better-sqlite3";
import {
  type EpochMs,
  FOCUS_GAMES,
  type Focus,
  type FocusReason,
  type GameHabits,
  HABIT_MIN_SLIP_GAMES,
  HABITS,
  type Habit,
  type HabitSummary,
  IDEA_MIN_COUNT,
  IDEAS,
  type Idea,
  MIN_ANALYSED_GAMES,
  type Thresholds,
  WINDOW_GAMES,
} from "../core/index.ts";
import { currentFocus, insertFocus } from "../db/repos/focuses.ts";
import { gameHabits } from "./habits.ts";
import { slipIdea } from "./ideas.ts";
import { type AnalysedGameRef, analysedGames } from "./load.ts";

export interface SummaryOptions {
  /** True: the `WINDOW_GAMES` analysed games before the last `WINDOW_GAMES`. */
  previous?: boolean;
  /** The config's thresholds. */
  overrides?: Partial<Thresholds>;
}

export interface FocusOptions {
  /** Stored as the focus's `createdAt`; default the current time. */
  now?: EpochMs;
  /** The config's thresholds. */
  overrides?: Partial<Thresholds>;
}

/**
 * Every habit over the last `WINDOW_GAMES` analysed games, in `HABITS` order. With `previous`,
 * over the analysed games before those.
 */
export function habitSummaries(db: Database, options: SummaryOptions = {}): HabitSummary[] {
  return summarise(db, windowOf(db, options), options.overrides);
}

/**
 * The idea behind the better move found most often among a habit's slips, over the same games as
 * `habitSummaries`. Ties go to the order of `IDEAS`. Null when none was found at least
 * `IDEA_MIN_COUNT` times, and for `keep_time`, whose slips are about the clock.
 */
export function topIdea(
  db: Database,
  habit: Habit,
  options: SummaryOptions = {},
): { idea: Idea; count: number } | null {
  if (habit === "keep_time") return null;
  const found = habitsOf(db, windowOf(db, options), options.overrides).flatMap((game) =>
    game.results[habit].slips.map((slip) => slipIdea(db, game.gameId, slip.ply)?.idea),
  );
  const [top] = IDEAS.map((idea) => ({ idea, count: found.filter((f) => f === idea).length })).sort(
    (a, b) => b.count - a.count,
  );
  return top && top.count >= IDEA_MIN_COUNT ? top : null;
}

function windowOf(db: Database, { previous = false, overrides = {} }: SummaryOptions) {
  const size = overrides.WINDOW_GAMES ?? WINDOW_GAMES;
  const start = previous ? size : 0;
  return analysedGames(db).slice(start, start + size);
}

/**
 * Picks and stores a new focus when one is due, and returns the current focus: null when no game
 * is analysed. The check and the insert are one transaction, so two runs can't both pick.
 */
export function updateFocus(db: Database, options: FocusOptions = {}): Focus | null {
  const { now = Date.now(), overrides = {} } = options;
  return db
    .transaction((): Focus | null => {
      const games = analysedGames(db);
      const newest = games[0];
      if (!newest) return null;

      const enough = games.length >= (overrides.MIN_ANALYSED_GAMES ?? MIN_ANALYSED_GAMES);
      const current = currentFocus(db);
      if (current && !isOver(current, games, enough)) return current;

      const window = games.slice(0, overrides.WINDOW_GAMES ?? WINDOW_GAMES);
      const summaries = summarise(db, window, overrides);
      const isFirst = current === null || current.reason === "too_few_games";
      const { habit, reason } = !enough
        ? { habit: "look_at_reply" as const, reason: "too_few_games" as const }
        : isFirst && games.some((game) => game.hasClock)
          ? { habit: "keep_time" as const, reason: "first" as const }
          : pickByEvidence(summaries);
      const counts = summaries.find((s) => s.habit === habit);
      return insertFocus(db, {
        habit,
        reason,
        afterGameId: newest.id,
        afterEndTime: newest.endTime,
        slipGames: counts?.slipGames ?? 0,
        slipNotWon: counts?.slipNotWon ?? 0,
        windowGames: window.length,
        createdAt: now,
      });
    })
    .immediate();
}

/** Whether the coach still has this habit: a stored focus can be one that was dropped later. */
const inUse = ({ habit }: Focus) => HABITS.includes(habit);

/** The current focus. Null when none was picked, or its habit was dropped since. */
export function storedFocus(db: Database): Focus | null {
  const focus = currentFocus(db);
  return focus && inUse(focus) ? focus : null;
}

/**
 * A dropped habit ends at once. `too_few_games` ends once there are enough games; any other focus
 * after its own 10 games.
 */
function isOver(focus: Focus, games: readonly AnalysedGameRef[], enough: boolean): boolean {
  if (!inUse(focus)) return true;
  if (focus.reason === "too_few_games") return enough;
  return games.filter((game) => game.endTime > focus.afterEndTime).length >= FOCUS_GAMES;
}

/**
 * The eligible habits, the one with the most slip games that weren't won first. Ties go to the one
 * with more slip games, then to the order of `summaries`, which is `HABITS` order.
 */
export function rankHabits(summaries: readonly HabitSummary[]): HabitSummary[] {
  return summaries
    .filter((s) => s.eligible)
    .sort((a, b) => b.slipNotWon - a.slipNotWon || b.slipGames - a.slipGames);
}

/** The first eligible habit with a slip in a game that wasn't won. */
export function pickByEvidence(summaries: readonly HabitSummary[]): {
  habit: Habit;
  reason: FocusReason;
} {
  const [best] = rankHabits(summaries);
  return best && best.slipNotWon > 0
    ? { habit: best.habit, reason: "evidence" }
    : { habit: "look_at_reply", reason: "nothing_stands_out" };
}

function habitsOf(
  db: Database,
  window: readonly AnalysedGameRef[],
  overrides?: Partial<Thresholds>,
): GameHabits[] {
  return window
    .map(({ id }) => gameHabits(db, id, overrides))
    .filter((game): game is GameHabits => game !== null);
}

function summarise(
  db: Database,
  window: readonly AnalysedGameRef[],
  overrides?: Partial<Thresholds>,
): HabitSummary[] {
  const games = habitsOf(db, window, overrides);
  return HABITS.map((habit) => {
    const slipped = games.filter((game) => game.results[habit].slips.length > 0);
    return {
      habit,
      games: games.filter((game) => game.results[habit].applies).length,
      slipGames: slipped.length,
      slipNotWon: slipped.filter((game) => !game.won).length,
      eligible: slipped.length >= HABIT_MIN_SLIP_GAMES,
    };
  });
}
