/**
 * How to install Stockfish on the owner's system, printed after an engine-not-found error's
 * `Error:` and `Fix:` lines (M1-17 AC8). The error's own fix is a contract in
 * `src/core/errors.ts` and is left alone (spec 15, question 25); any engine command can add
 * this line where it prints the error.
 */

import { EngineNotFoundError } from "../core/index.ts";

/** The extra line on macOS, where Stockfish comes from Homebrew. */
export const MACOS_INSTALL_HINT =
  'On macOS: run "brew install stockfish", then "coach init --force".';

/**
 * The install hint for `error` on `platform` (default this computer's), or null when there is
 * none: only an engine-not-found error on macOS has one.
 */
export function installHint(
  error: unknown,
  platform: NodeJS.Platform = process.platform,
): string | null {
  return error instanceof EngineNotFoundError && platform === "darwin" ? MACOS_INSTALL_HINT : null;
}
