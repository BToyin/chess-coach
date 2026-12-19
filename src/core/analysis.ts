/** Engine evaluation and blunder records: spec sections 5, 6.1–6.4. */

import type { EpochMs, FenKey, PieceRole, San, Square, Uci } from "./chess.ts";
import type { Ply } from "./game.ts";
import type { Pattern, PatternMatch, SubPattern } from "./patterns.ts";
import type { TimeBucket } from "./time.ts";

/** The two engine passes of spec 6.1. */
export type EnginePass = 1 | 2;

/** `engine_configs`: part of the eval cache key. */
export interface EngineConfig {
  id: number;
  binaryVersion: string;
  nodes: number;
  threads: number;
  hashMb: number;
  pass: EnginePass;
}

/** `eval_cache`: one engine result. Scores are from the side to move. */
export interface Eval {
  fenKey: FenKey;
  engineConfigId: number;
  /** Centipawns; null when `mate` is set. */
  cp: number | null;
  /** Moves to mate: positive if the side to move mates, negative if it is mated; else null. */
  mate: number | null;
  bestUci: Uci | null;
  pvUci: Uci[];
  depth: number;
  nodes: number;
}

/** `move_evals`: one of the owner's moves, from the mover's perspective. */
export interface MoveEval {
  gameId: string;
  ply: number;
  winBefore: number;
  winAfter: number;
  /** `max(0, winBefore - winAfter)`. */
  drop: number;
  bestUci: Uci;
  bestSan: San;
  /** The pass that produced these numbers; only pass 2 confirms a blunder. */
  pass: EnginePass;
}

/** Game phase tag (spec 6.4). */
export type Phase = "opening" | "middlegame" | "endgame";

/** A piece on a square, as the facts bundle names it. */
export interface PlacedPiece {
  piece: PieceRole;
  square: Square;
}

/**
 * The explanation inputs for one blunder (spec 6.4). It is the only input the LLM sees,
 * so it never holds usernames, opponent names or game URLs.
 */
export interface Facts {
  pattern: Pattern;
  subPattern: SubPattern | null;
  phase: Phase;
  move: { san: San; from: Square; to: Square; piece: PieceRole };
  bestSan: San;
  /** The refutation in SAN, at most `REFUTATION_MAX_PLIES` plies. */
  refutationSan: San[];
  /** In pawns (P1 N3 B3 R5 Q9). */
  materialLost: number;
  attacked: PlacedPiece | null;
  attacker: PlacedPiece | null;
  winBefore: number;
  winAfter: number;
  clockMs: number | null;
  timeBucket: TimeBucket;
  timeSpentMs: number | null;
  fastMove: boolean | null;
  themeReminder: string;
}

/** `blunders`: one confirmed blunder. */
export interface Blunder {
  id: number;
  gameId: string;
  ply: number;
  drop: number;
  pattern: Pattern;
  subPattern: SubPattern | null;
  /** Every other rule that matched, so a priority change can re-label without re-analysis. */
  secondaryPatterns: PatternMatch[];
  phase: Phase;
  pieceMoved: PieceRole;
  pieceLost: PieceRole | null;
  materialLost: number;
  clockMs: number | null;
  timeSpentMs: number | null;
  timeBucket: TimeBucket;
  /** Null when time spent is unknown or approximate. */
  fastMove: boolean | null;
  facts: Facts;
  classifierVersion: number;
}

/** `explanations`: cached prose for one blunder. */
export interface Explanation {
  id: number;
  blunderId: number;
  factsHash: string;
  promptVersion: number;
  source: "llm" | "template";
  /** The configured model ID; null for templates. */
  model: string | null;
  text: string;
  createdAt: EpochMs;
  feedback: Feedback;
}

/** Thumbs down, none, thumbs up. */
export type Feedback = -1 | 0 | 1;

// ── Blunder detection and context tags (spec 6.2, 6.4; M1-06's interface, M1-00 AC8) ─────────

/** One owner move with the engine evidence the detector needs. */
export interface MoveEvidence {
  /** The move played, in standard UCI. */
  uci: Uci;
  /** The pass the evals come from. Only pass 2 can confirm a blunder (spec 6.1). */
  pass: EnginePass;
  /** The position before the move, side to move = the owner. MultiPV line 1 is `before`. */
  before: Eval;
  /** The position after the move, side to move = the opponent. */
  after: Eval;
}

/** The detection settings: constants by default, overridable in config (spec 6). */
export interface DetectOptions {
  /** `BLUNDER_DROP`. */
  blunderDrop: number;
  /** `ALLOWED_MATE_MAX`. */
  allowedMateMax: number;
  /** `MISSED_MATE_MAX`. */
  missedMateMax: number;
  /** `COUNT_MISSED_MATE`. */
  countMissedMate: boolean;
}

/** Which rule of spec 6.2 made a move a blunder. When several hold, the first in this order. */
export type BlunderRule = "drop" | "allowed_mate" | "missed_mate";

/** What the context tagger needs for one owner move (spec 6.4). */
export interface ContextInput {
  /** The owner's ply, as stored (clock, time spent, FENs, move). */
  ply: Ply;
  /** The game's base time; null when `time_control` can't be parsed. */
  baseMs: number | null;
  /** The game's increment; null when unknown. */
  incrementMs: number | null;
  /** The refutation: the engine's PV from the position after the move, in standard UCI. */
  refutationUci: Uci[];
}

/** The spec 6.4 tags stored on each blunder. */
export interface ContextTags {
  phase: Phase;
  pieceMoved: PieceRole;
  /** The first owner piece captured in the refutation; null if none. */
  pieceLost: PieceRole | null;
  /** Its value in pawns; 0 if none. */
  materialLost: number;
  clockMs: number | null;
  timeSpentMs: number | null;
  timeBucket: TimeBucket;
  /** Null when time spent is unknown or approximate. */
  fastMove: boolean | null;
  /** The refutation in SAN, at most `REFUTATION_MAX_PLIES` plies. */
  refutationSan: San[];
}
