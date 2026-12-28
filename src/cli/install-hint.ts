/**
 * The fix to print for an error on the owner's system. The engine code doesn't know the
 * platform, so a missing engine's fix is asked for again with it: on macOS the fix itself
 * then says how to install Stockfish (`EngineNotFoundError` in `src/core/errors.ts`; spec 15,
 * question 25). Any engine command can use this where it prints the error.
 */

import { type CoachError, EngineNotFoundError } from "../core/index.ts";

/** `error.fix`, with the install steps for `platform` (default this computer's). */
export function fixFor(error: CoachError, platform: NodeJS.Platform = process.platform): string {
  return error instanceof EngineNotFoundError
    ? new EngineNotFoundError(error.path, { platform }).fix
    : error.fix;
}
