/** M2-00: the habit contracts, constants and error texts the M2 tasks share. */

import { describe, expect, expectTypeOf, it } from "vitest";
import {
  AHEAD_MIN,
  CHESSCOM_RETRY_AFTER_MAX_MS,
  ChessComNotFoundError,
  CLOCK_GOAL_MOVE,
  CLOCK_GOAL_SHARE,
  CLOCK_LATE_MOVE,
  CLOCK_LATE_SHARE,
  ConfigInvalidError,
  DEVELOP_MAX_MOVE,
  EngineNotFoundError,
  type EpochMs,
  FOCUS_GAMES,
  type Focus,
  type FocusReason,
  type GameHabits,
  GOING_WELL_MAX_SHARE,
  GOING_WELL_MIN_GAMES,
  HABIT_COST_MIN,
  HABIT_MIN_SLIP_GAMES,
  HABITS,
  type Habit,
  type HabitResult,
  type HabitSlip,
  type HabitSummary,
  IDEA_MIN_COUNT,
  IDEAS,
  type Idea,
  MIN_ANALYSED_GAMES,
  type MissedIdea,
  type MissedReply,
  MONTH_END_MARGIN_MS,
  OPENING_TIP_MIN_GAMES,
  type PieceRole,
  TREND_MIN_CHANGE,
  TREND_MIN_CHECKED,
  WINDOW_GAMES,
  WINNING_MIN,
} from "../../../src/core/index.ts";
import { MONTH_END_MARGIN_MS as SYNC_MARGIN_MS } from "../../../src/data/chesscom/archives.ts";

describe("AC1 types", () => {
  it("HABITS lists the four habits in the order of spec 6.5", () => {
    expect(HABITS).toEqual(["keep_time", "look_at_reply", "careful_when_winning", "develop_first"]);
    expectTypeOf<Habit>().toEqualTypeOf<
      "keep_time" | "look_at_reply" | "careful_when_winning" | "develop_first"
    >();
  });

  it("results, summaries and the focus have the task file's fields", () => {
    expectTypeOf<HabitSlip>().toEqualTypeOf<{
      ply: number;
      freePiece: PieceRole | null;
      reply: MissedReply | null;
    }>();
    expectTypeOf<MissedReply>().toEqualTypeOf<{
      kind: "checkmate" | "capture" | "check";
      piece: PieceRole;
      takes: PieceRole | null;
      gives: PieceRole | "nothing" | null;
      costs: PieceRole | null;
    }>();
    expectTypeOf<HabitResult>().toEqualTypeOf<{
      habit: Habit;
      applies: boolean;
      slips: HabitSlip[];
      goalMet: boolean | null;
    }>();
    expectTypeOf<GameHabits>().toEqualTypeOf<{
      gameId: string;
      endTime: EpochMs;
      won: boolean;
      goalClockMs: number | null;
      lowestClockMs: number | null;
      results: Record<Habit, HabitResult>;
    }>();
    expectTypeOf<HabitSummary>().toEqualTypeOf<{
      habit: Habit;
      games: number;
      slipGames: number;
      slipNotWon: number;
      eligible: boolean;
    }>();
    expectTypeOf<FocusReason>().toEqualTypeOf<
      "first" | "evidence" | "too_few_games" | "nothing_stands_out"
    >();
    expectTypeOf<Focus>().toEqualTypeOf<{
      id: number;
      habit: Habit;
      reason: FocusReason;
      afterGameId: string;
      afterEndTime: EpochMs;
      slipGames: number;
      slipNotWon: number;
      windowGames: number;
      createdAt: EpochMs;
    }>();
  });
});

describe("M2-10 AC1 ideas", () => {
  it("IDEAS lists the nine ideas in the order of spec 6.5", () => {
    expect(IDEAS).toEqual([
      "mate",
      "stop_mate",
      "win_piece",
      "move_away",
      "protect",
      "stop_check",
      "trade",
      "attack",
      "develop",
    ]);
    expectTypeOf<MissedIdea>().toEqualTypeOf<{ idea: Idea; piece: PieceRole | null }>();
  });

  it("the limits for being ahead and for naming an idea are both 2", () => {
    expect([AHEAD_MIN, IDEA_MIN_COUNT]).toEqual([2, 2]);
  });
});

describe("AC2 constants", () => {
  it("habit and focus limits match spec 6.5", () => {
    expect({
      CLOCK_GOAL_MOVE,
      CLOCK_GOAL_SHARE,
      CLOCK_LATE_MOVE,
      CLOCK_LATE_SHARE,
      WINNING_MIN,
      DEVELOP_MAX_MOVE,
      HABIT_COST_MIN,
      FOCUS_GAMES,
      HABIT_MIN_SLIP_GAMES,
      OPENING_TIP_MIN_GAMES,
      GOING_WELL_MIN_GAMES,
      GOING_WELL_MAX_SHARE,
      TREND_MIN_CHANGE,
      TREND_MIN_CHECKED,
      WINDOW_GAMES,
      MIN_ANALYSED_GAMES,
    }).toEqual({
      CLOCK_GOAL_MOVE: 20,
      CLOCK_GOAL_SHARE: 0.5,
      CLOCK_LATE_MOVE: 30,
      CLOCK_LATE_SHARE: 0.2,
      WINNING_MIN: 80,
      DEVELOP_MAX_MOVE: 15,
      HABIT_COST_MIN: 5,
      FOCUS_GAMES: 10,
      HABIT_MIN_SLIP_GAMES: 3,
      OPENING_TIP_MIN_GAMES: 2,
      GOING_WELL_MIN_GAMES: 5,
      GOING_WELL_MAX_SHARE: 0.1,
      TREND_MIN_CHANGE: 5,
      TREND_MIN_CHECKED: 10,
      WINDOW_GAMES: 20,
      MIN_ANALYSED_GAMES: 5,
    });
  });
});

describe("AC4 question 10", () => {
  it("the month-end margin is 12 hours, the value sync uses today", () => {
    expect(MONTH_END_MARGIN_MS).toBe(43_200_000);
    expect(MONTH_END_MARGIN_MS).toBe(SYNC_MARGIN_MS);
  });
});

describe("AC5 question 12", () => {
  it("the longest chess.com wait is 10 minutes", () => {
    expect(CHESSCOM_RETRY_AFTER_MAX_MS).toBe(600_000);
  });

  it("an invalid config field can say to edit that field, without coach init", () => {
    expect(new ConfigInvalidError("engine.path", "bad", { editField: true }).fix).toBe(
      'Edit "engine.path" in ~/.chess-coach/config.json.',
    );
    expect(new ConfigInvalidError("engine.path", "bad").fix).toBe(
      'Fix "engine.path" in ~/.chess-coach/config.json, or run "coach init".',
    );
  });

  it("an unknown player during init says to check the username, not the config file", () => {
    expect(new ChessComNotFoundError("player", "x", { duringInit: true }).fix).toBe(
      "Check the username and run coach init again.",
    );
    expect(new ChessComNotFoundError("player", "x").fix).toBe(
      "Check the username in ~/.chess-coach/config.json, or run coach init.",
    );
  });
});

describe("AC6 question 25", () => {
  const plain = "Install Stockfish and set engine.path in ~/.chess-coach/config.json.";

  it("carries the Homebrew hint only when the caller passes macOS", () => {
    expect(new EngineNotFoundError("/x", { platform: "darwin" }).fix).toBe(
      `${plain} On macOS: run "brew install stockfish", then "coach init --force".`,
    );
    expect(new EngineNotFoundError("/x", { platform: "linux" }).fix).toBe(plain);
    expect(new EngineNotFoundError("/x").fix).toBe(plain);
  });

  it("keeps the cause next to the platform", () => {
    const cause = new Error("ENOENT");
    expect(new EngineNotFoundError("/x", { platform: "darwin", cause }).cause).toBe(cause);
  });
});
