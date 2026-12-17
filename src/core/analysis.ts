/** Engine evaluation and blunder records: spec sections 5, 6.1–6.4. */

import type { EpochMs, FenKey, PieceRole, San, Square, Uci } from "./chess.ts";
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
