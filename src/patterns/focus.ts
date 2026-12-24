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
  MIN_ANALYSED_GAMES,
  type Thresholds,
  WINDOW_GAMES,
} from "../core/index.ts";
import { currentFocus, insertFocus } from "../db/repos/focuses.ts";
import { gameHabits } from "./habits.ts";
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
  const { previous = false, overrides = {} } = options;
  const size = overrides.WINDOW_GAMES ?? WINDOW_GAMES;
  const start = previous ? size : 0;
  return summarise(db, analysedGames(db).slice(start, start + size), overrides);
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

/** `too_few_games` ends once there are enough games; any other focus after its own 10 games. */
function isOver(focus: Focus, games: readonly AnalysedGameRef[], enough: boolean): boolean {
  if (focus.reason === "too_few_games") return enough;
  return games.filter((game) => game.endTime > focus.afterEndTime).length >= FOCUS_GAMES;
}

/**
 * The eligible habit with the most slip games that weren't won, above 0. Ties go to the one with
 * more slip games, then to the order of `summaries`, which is `HABITS` order.
 */
export function pickByEvidence(summaries: readonly HabitSummary[]): {
  habit: Habit;
  reason: FocusReason;
} {
  const [best] = summaries
    .filter((s) => s.eligible && s.slipNotWon > 0)
    .sort((a, b) => b.slipNotWon - a.slipNotWon || b.slipGames - a.slipGames);
  return best
    ? { habit: best.habit, reason: "evidence" }
    : { habit: "look_at_reply", reason: "nothing_stands_out" };
}

function summarise(
  db: Database,
  window: readonly AnalysedGameRef[],
  overrides: Partial<Thresholds>,
): HabitSummary[] {
  const games = window
    .map(({ id }) => gameHabits(db, id, overrides))
    .filter((game): game is GameHabits => game !== null);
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
