/** Habits and the focus: spec section 6.5, and table `focuses` in section 5. */

import type { EpochMs, PieceRole } from "./chess.ts";

/** The four habits, in the list order of spec 6.5, which breaks ties between them. */
export const HABITS = [
  "keep_time",
  "look_at_reply",
  "careful_when_winning",
  "develop_first",
] as const;

export type Habit = (typeof HABITS)[number];

/** The opponent's best reply to a `look_at_reply` slip (spec 6.5, M2-11). */
export interface MissedReply {
  /** `capture` also when it gives check, if it wins at least a pawn. */
  kind: "checkmate" | "capture" | "check";
  /** The piece that gives the check or checkmate, or that takes. */
  piece: PieceRole;
  /** What it takes; null unless `kind` is `capture`. */
  takes: PieceRole | null;
  /**
   * What it costs them, for a slip with a `freePiece`: the piece they give up, or "nothing".
   * Null when that can't be said in one piece, or `freePiece` is null.
   */
  gives: PieceRole | "nothing" | null;
  /** The piece a check wins with their next move in the stored line; null if none, or no check. */
  costs: PieceRole | null;
}

/** One move of the owner's that broke a habit. */
export interface HabitSlip {
  ply: number;
  /** `look_at_reply` only: the piece the reply wins; null otherwise. */
  freePiece: PieceRole | null;
  /**
   * `look_at_reply` only: the reply that was overlooked. Null for other habits, and for a capture
   * without check that wins less than a pawn, such as an even trade.
   */
  reply: MissedReply | null;
}

/** One habit checked against one game. */
export interface HabitResult {
  habit: Habit;
  /** Whether the habit can be checked in this game. */
  applies: boolean;
  /** Empty when the habit doesn't apply. */
  slips: HabitSlip[];
  /** Null when the habit doesn't apply, or the goal can't be judged. */
  goalMet: boolean | null;
}

/** One analysed game checked against every habit. Worked out on demand, never stored. */
export interface GameHabits {
  gameId: string;
  endTime: EpochMs;
  /** A draw is not a win. */
  won: boolean;
  /** The owner's clock after their move `CLOCK_GOAL_MOVE`; null if unknown or not reached. */
  goalClockMs: number | null;
  /** The owner's lowest clock in the game; null if unknown. */
  lowestClockMs: number | null;
  results: Record<Habit, HabitResult>;
}

/** What a better move was for, in the order they are tried (spec 6.5, M2-10). */
export const IDEAS = [
  "mate",
  "stop_mate",
  "win_piece",
  "move_away",
  "protect",
  "stop_check",
  "trade",
  "attack",
  "develop",
] as const;

export type Idea = (typeof IDEAS)[number];

/** The idea behind a better move that the move played didn't have. */
export interface MissedIdea {
  idea: Idea;
  /** The piece the idea is about; null for `mate`, `stop_mate`, `stop_check`, `trade` and castling. */
  piece: PieceRole | null;
}

/** One habit over a window of analysed games. */
export interface HabitSummary {
  habit: Habit;
  /** Games the habit applies to. */
  games: number;
  /** Games with at least one slip. */
  slipGames: number;
  /** Games with a slip that the owner didn't win. Ranks the habits. */
  slipNotWon: number;
  /** Slips in at least `HABIT_MIN_SLIP_GAMES` games. */
  eligible: boolean;
}

/** Why a habit was picked as the focus. */
export type FocusReason = "first" | "evidence" | "too_few_games" | "nothing_stands_out";

/** `focuses`: one habit to work on. The current focus is the newest row. */
export interface Focus {
  id: number;
  habit: Habit;
  reason: FocusReason;
  /** The newest analysed game when the focus was picked. */
  afterGameId: string;
  /** The focus's games are the analysed games that ended after this. */
  afterEndTime: EpochMs;
  /** The counts behind the pick, over the `windowGames` games it looked at. */
  slipGames: number;
  slipNotWon: number;
  windowGames: number;
  createdAt: EpochMs;
}
