/**
 * The shape of `~/.chess-coach/config.json` after validation. M1-01 writes the zod schema
 * and defaults. The username and the LLM model live only here, never in the repository.
 */

import type { TimeClass } from "./chess.ts";
import type { Thresholds } from "./constants.ts";

export interface LlmPricing {
  /** US dollars per million input tokens. */
  inputPerMTok: number;
  /** US dollars per million output tokens. */
  outputPerMTok: number;
}

export interface Config {
  /** chess.com username, stored as typed (spec 5). */
  username: string;
  /** Default `["rapid"]` (spec D18). */
  timeClasses: TimeClass[];
  engine: {
    /** Path to the Stockfish binary. */
    path: string;
  };
  /** Path to the SQLite database. */
  dbPath: string;
  llm: {
    enabled: boolean;
    /** Model ID, verified in M4-01. No model ID appears in `src/` outside config defaults. */
    model: string;
    effort: string;
    pricing: LlmPricing;
  };
  /** Optional contact text for the chess.com User-Agent; only if the owner adds it. */
  userAgentContact?: string;
  /** Overrides for the defaults in `constants.ts` (spec 6). */
  thresholds?: Partial<Thresholds>;
  /** Override for `COUNT_MISSED_MATE` (spec 6.2 rule 3). */
  countMissedMate?: boolean;
}
