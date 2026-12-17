/** Blunder patterns and themes: spec sections 6.3 and 6.5. */

import type { TimeTheme } from "./time.ts";

/** Primary patterns, listed in classifier priority order (spec 6.3). */
export type Pattern =
  | "allowed_mate"
  | "missed_mate"
  | "missed_threat"
  | "hanging_piece"
  | "allowed_tactic"
  | "missed_material"
  | "unclassified";

export type AllowedMateSubPattern = "mate_in_1" | "mate_in_2" | "mate_in_3";
export type MissedMateSubPattern = "mate_in_1" | "mate_in_2";
export type MissedThreatSubPattern = "piece_attacked" | "mate_threat";
export type HangingPieceSubPattern = "moved_piece" | "removed_defender" | "left_behind";
export type AllowedTacticSubPattern = "fork" | "pin" | "skewer" | "discovered_attack" | "other";
export type MissedMaterialSubPattern = "free_piece" | "winning_exchange";

/** The sub-patterns allowed for each pattern. */
export interface SubPatternsByPattern {
  allowed_mate: AllowedMateSubPattern;
  missed_mate: MissedMateSubPattern;
  missed_threat: MissedThreatSubPattern;
  hanging_piece: HangingPieceSubPattern;
  allowed_tactic: AllowedTacticSubPattern;
  missed_material: MissedMaterialSubPattern;
  unclassified: never;
}

export type SubPattern = SubPatternsByPattern[Pattern];

/** One classifier rule that matched, with its sub-pattern if it has one. */
export type PatternMatch = {
  [P in Pattern]: { pattern: P; subPattern: SubPatternsByPattern[P] | null };
}[Pattern];

/** Patterns that can be a theme of the day (`unclassified` never is). */
export type PatternTheme = Exclude<Pattern, "unclassified">;

/** The theme of a drill day: a pattern, a time theme, or the board-safety fallback. */
export type Theme = PatternTheme | TimeTheme | "board_safety";
