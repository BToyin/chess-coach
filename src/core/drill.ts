/** Drill items, sessions, attempts, spaced repetition and puzzles: spec 5, 6.6–6.8. */

import type { Feedback } from "./analysis.ts";
import type { EpochMs, Fen, IsoDate, Uci } from "./chess.ts";
import type { Theme } from "./patterns.ts";

/** `puzzles`: one row of the filtered Lichess puzzle subset. */
export interface Puzzle {
  id: string;
  /** The position before the opponent's move (the Lichess convention). */
  fen: Fen;
  /** The puzzle moves in UCI; the first is the opponent's (blundering) move. */
  moves: Uci[];
  rating: number;
  themes: string[];
  popularity: number;
  nbPlays: number;
}

export type DrillSource = "own" | "puzzle";

export type PromptKind = "safe_move" | "punish" | "mate";

/** A candidate move scored when the item was built or graded. */
export interface CandidateEval {
  uci: Uci;
  /** Win % for the side to move in the item's position. */
  win: number;
  nodes: number;
}

/** Checks a defensive puzzle item passed (spec 6.6). */
export interface PuzzleValidation {
  firstMoveIsBlunder: boolean;
  classifierMatchesTheme: boolean;
  passesQualityFilter: boolean;
}

/** `drill_items`. Exactly one of `blunderId` and `puzzleId` is set, matching `source`. */
export interface DrillItem {
  id: number;
  source: DrillSource;
  blunderId: number | null;
  puzzleId: string | null;
  fen: Fen;
  theme: Theme;
  promptKind: PromptKind;
  acceptableUci: Uci[];
  candidatesEvaluated: CandidateEval[];
  bestUci: Uci;
  /** The line that punishes a wrong answer, in UCI. */
  refutation: Uci[];
  /** Puzzle items only. */
  validation: PuzzleValidation | null;
  createdAt: EpochMs;
}

/** Leitner box, 1 to 5 (spec 6.7). */
export type LeitnerBox = 1 | 2 | 3 | 4 | 5;

/** How an attempt ended, for SRS. `ungraded` is used when no engine could grade it. */
export type AttemptResult = "correct" | "correct_after_hint" | "wrong" | "timed_out" | "ungraded";

/** `srs_state`: one item's place in the Leitner boxes. */
export interface SrsState {
  itemId: number;
  box: LeitnerBox;
  dueDate: IsoDate;
  lastResult: AttemptResult | null;
  timesSeen: number;
  timesCorrect: number;
}

/** Timing mode of a session (spec 6.8). */
export type TimingMode = "none" | "countdown" | "min_look";

/** `drill_sessions`: one per day. */
export interface DrillSession {
  id: number;
  date: IsoDate;
  theme: Theme;
  timingMode: TimingMode;
  /** The reminder line shown at the end. */
  reminder: string;
  completedAt: EpochMs | null;
}

/** `drill_attempts`: one answer to one item. */
export interface DrillAttempt {
  id: number;
  sessionId: number;
  itemId: number;
  /** Null when the item was skipped. */
  answerUci: Uci | null;
  /** Null when ungraded (no engine available). */
  correct: boolean | null;
  firstTry: boolean;
  /** False on the item's first ever showing. */
  seenBefore: boolean;
  timedOut: boolean;
  msTaken: number;
  usedHint: boolean;
  feedback: Feedback;
}
