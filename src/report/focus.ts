/**
 * The data behind `coach report` (spec 6.5, M2-05): the current focus, the counts behind it, and
 * how its games are going. It only reads: `coach analyze` picks the focus.
 */

import type { Database } from "better-sqlite3";
import {
  CLOCK_GOAL_SHARE,
  FOCUS_GAMES,
  type Focus,
  GOING_WELL_MAX_SHARE,
  GOING_WELL_MIN_GAMES,
  type Habit,
  type HabitSummary,
  type Idea,
  MIN_ANALYSED_GAMES,
  type Thresholds,
  TREND_MIN_CHANGE,
  TREND_MIN_CHECKED,
} from "../core/index.ts";
import { pickByEvidence, rankHabits, storedFocus } from "../patterns/focus.ts";
import { gameHabits, habitSummaries, topIdea } from "../patterns/index.ts";
import { type AnalysedGameRef, analysedGames, windowSize } from "../patterns/load.ts";
import { ideaToLookFor, type OpeningIdeaNote, openingNotes } from "./openings.ts";

/** The focus's slip games in the last window against the window before it. */
export type Trend =
  | { kind: "compared"; before: number; change: "better" | "worse" | "same" }
  /** Two full windows are needed. */
  | { kind: "too_few_games"; missing: number }
  /** The habit applied to fewer than `TREND_MIN_CHECKED` games of that window: this many. */
  | { kind: "too_few_checked"; group: "last" | "before"; games: number };

/** The analysed games since the focus was picked. */
export interface Progress {
  /** At most `FOCUS_GAMES`. */
  played: number;
  /** Games whose goal was met. */
  kept: number;
  /** Games whose goal couldn't be judged. */
  unchecked: number;
  /** True: the next `coach analyze` picks a new focus. */
  over: boolean;
}

/** Everything `coach report` says, as data. */
export interface FocusView {
  kind: "focus";
  focus: Focus;
  /** The focus before this one was the same habit. */
  again: boolean;
  /** Its reason is still true of today's games; if not, the report says it was when picked. */
  reasonHolds: boolean;
  /** The base time of the most recent game with a clock; null if there is none. */
  goalBaseMs: number | null;
  /** The clock `keep_time` asks for at move `CLOCK_GOAL_MOVE`; null like `goalBaseMs`. */
  goalMs: number | null;
  /** The focus's habit over the last `windowGames` analysed games. */
  summary: HabitSummary;
  /** Every habit over the same games, in `HABITS` order. */
  summaries: HabitSummary[];
  /** At most `WINDOW_GAMES`. */
  windowGames: number;
  /** All analysed games. */
  analysedGames: number;
  /** The fewest analysed games for a focus that isn't `too_few_games`. */
  minGames: number;
  idea: { idea: Idea; count: number } | null;
  trend: Trend;
  progress: Progress;
  /** Neither is ever the focus itself: the report would contradict itself. */
  alsoWatch: Habit | null;
  goingWell: Habit | null;
  /** The typical idea of an opening that was missed in most of these games. Not about habits. */
  openingIdea: OpeningIdeaNote | null;
}

export type FocusReport =
  /** Run `coach sync`, then `coach analyze`. */
  | { kind: "no_games" }
  /** Run `coach analyze`. */
  | { kind: "not_analysed" }
  /** None was picked, or its habit was dropped (M2-05 AC9). Run `coach analyze`. */
  | { kind: "no_focus" }
  | FocusView;

/** The report for the current focus, or why there is none. `overrides` are the config's thresholds. */
export function focusReport(db: Database, overrides: Partial<Thresholds> = {}): FocusReport {
  const games = analysedGames(db);
  if (games.length === 0) return { kind: hasGames(db) ? "not_analysed" : "no_games" };
  const focus = storedFocus(db);
  if (!focus) return { kind: "no_focus" };

  const summaries = habitSummaries(db, { overrides });
  const summary = summaryOf(summaries, focus.habit);
  const goalBaseMs = baseOfNewestClockGame(db);
  const minGames = overrides.MIN_ANALYSED_GAMES ?? MIN_ANALYSED_GAMES;
  const progress = progressOf(db, focus, games, minGames, overrides);
  return {
    kind: "focus",
    focus,
    again: habitBefore(db, focus) === focus.habit,
    reasonHolds: reasonHolds(focus, progress, summaries),
    goalBaseMs,
    goalMs: ruleGoalMs(db),
    summary,
    summaries,
    windowGames: Math.min(games.length, windowSize(overrides)),
    analysedGames: games.length,
    minGames,
    idea: topIdea(db, focus.habit, { overrides }),
    trend: trendOf(db, summary, games.length, overrides),
    progress,
    alsoWatch: rankHabits(summaries).find((s) => s.habit !== focus.habit)?.habit ?? null,
    goingWell: goingWell(summaries.filter((s) => s.habit !== focus.habit)),
    openingIdea: ideaToLookFor(openingNotes(db, overrides)),
  };
}

function summaryOf(summaries: readonly HabitSummary[], habit: Habit): HabitSummary {
  const found = summaries.find((s) => s.habit === habit);
  if (!found) throw new Error(`No summary for ${habit}`);
  return found;
}

/**
 * `nothing_stands_out` holds until a new game is analysed, or an older one analysed later makes a
 * habit stand out. `first` and `evidence` always hold: their sentences give today's counts.
 */
function reasonHolds(focus: Focus, progress: Progress, summaries: readonly HabitSummary[]) {
  if (focus.reason === "too_few_games") return !progress.over;
  if (focus.reason !== "nothing_stands_out") return true;
  return progress.played === 0 && pickByEvidence(summaries).reason === focus.reason;
}

function trendOf(
  db: Database,
  now: HabitSummary,
  analysed: number,
  overrides: Partial<Thresholds>,
): Trend {
  const missing = 2 * windowSize(overrides) - analysed;
  if (missing > 0) return { kind: "too_few_games", missing };
  if (now.games < TREND_MIN_CHECKED)
    return { kind: "too_few_checked", group: "last", games: now.games };
  const before = summaryOf(habitSummaries(db, { previous: true, overrides }), now.habit);
  if (before.games < TREND_MIN_CHECKED)
    return { kind: "too_few_checked", group: "before", games: before.games };
  const change = now.slipGames - before.slipGames;
  return {
    kind: "compared",
    before: before.slipGames,
    change: Math.abs(change) < TREND_MIN_CHANGE ? "same" : change < 0 ? "better" : "worse",
  };
}

function progressOf(
  db: Database,
  focus: Focus,
  games: readonly AnalysedGameRef[],
  minGames: number,
  overrides: Partial<Thresholds>,
): Progress {
  // Newest first, so the focus's own games are the last ones of the list.
  const own = games.filter((game) => game.endTime > focus.afterEndTime).slice(-FOCUS_GAMES);
  const goals = own.map(({ id }) => gameHabits(db, id, overrides)?.results[focus.habit].goalMet);
  return {
    played: own.length,
    kept: goals.filter((met) => met === true).length,
    unchecked: goals.filter((met) => met === null).length,
    over: focus.reason === "too_few_games" ? games.length >= minGames : own.length === FOCUS_GAMES,
  };
}

/** Of the habits with enough games and hardly any slips, the one with the fewest slip games. */
function goingWell(summaries: readonly HabitSummary[]): Habit | null {
  const [best] = summaries
    .filter((s) => s.games >= GOING_WELL_MIN_GAMES && s.slipGames <= GOING_WELL_MAX_SHARE * s.games)
    .sort((a, b) => a.slipGames - b.slipGames);
  return best?.habit ?? null;
}

function hasGames(db: Database): boolean {
  return db.prepare("SELECT 1 FROM plies WHERE is_mine = 1 LIMIT 1").get() !== undefined;
}

/** The clock that a rule of `keep_time` asks for; null when no game has a clock. */
export function ruleGoalMs(db: Database, share: number = CLOCK_GOAL_SHARE): number | null {
  const base = baseOfNewestClockGame(db);
  return base === null ? null : base * share;
}

/** Of all stored games, analysed or not. */
function baseOfNewestClockGame(db: Database): number | null {
  const base = db
    .prepare<[], number>(
      `SELECT g.base_ms FROM games g
       WHERE g.base_ms IS NOT NULL AND EXISTS (
         SELECT 1 FROM plies p
         WHERE p.game_id = g.id AND p.is_mine = 1 AND p.clock_ms_after IS NOT NULL)
       ORDER BY g.end_time DESC, g.id DESC LIMIT 1`,
    )
    .pluck()
    .get();
  return base ?? null;
}

/** The habit of the focus before this one. */
function habitBefore(db: Database, focus: Focus): string | undefined {
  return db
    .prepare<[number], string>("SELECT habit FROM focuses WHERE id < ? ORDER BY id DESC LIMIT 1")
    .pluck()
    .get(focus.id);
}
