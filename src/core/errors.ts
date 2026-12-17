/**
 * Typed errors. Each says what went wrong and how to fix it (spec 12), and has a stable
 * `code` the CLI maps to an exit code.
 */

export type CoachErrorCode =
  | "CONFIG_INVALID"
  | "ENGINE_NOT_FOUND"
  | "ENGINE_TIMEOUT"
  | "CHESSCOM_NOT_FOUND"
  | "CHESSCOM_RATE_LIMITED"
  | "DB_MIGRATION_FAILED";

export class CoachError extends Error {
  readonly code: CoachErrorCode;
  /** One sentence telling the owner what to do. */
  readonly fix: string;

  constructor(code: CoachErrorCode, message: string, fix: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
    this.fix = fix;
  }
}

export class ConfigInvalidError extends CoachError {
  /** The config field at fault, e.g. "engine.path". */
  readonly field: string;

  constructor(field: string, reason: string, options?: ErrorOptions) {
    super(
      "CONFIG_INVALID",
      `Config field "${field}" is invalid: ${reason}`,
      `Fix "${field}" in ~/.chess-coach/config.json, or run "coach init".`,
      options,
    );
    this.field = field;
  }
}

export class EngineNotFoundError extends CoachError {
  readonly path: string;

  constructor(path: string, options?: ErrorOptions) {
    super(
      "ENGINE_NOT_FOUND",
      `Stockfish not found at ${path}`,
      "Install Stockfish and set engine.path in ~/.chess-coach/config.json.",
      options,
    );
    this.path = path;
  }
}

export class EngineTimeoutError extends CoachError {
  readonly timeoutMs: number;

  constructor(timeoutMs: number, options?: ErrorOptions) {
    super(
      "ENGINE_TIMEOUT",
      `Stockfish did not answer within ${timeoutMs} ms`,
      "Run the command again; it resumes where it stopped. If it keeps happening, run coach doctor.",
      options,
    );
    this.timeoutMs = timeoutMs;
  }
}

export class ChessComNotFoundError extends CoachError {
  /** What was not found, e.g. "player" or "archive". */
  readonly resource: string;

  constructor(resource: string, detail: string, options?: ErrorOptions) {
    super(
      "CHESSCOM_NOT_FOUND",
      `chess.com has no ${resource}: ${detail}`,
      "Check the username in ~/.chess-coach/config.json, or run coach init.",
      options,
    );
    this.resource = resource;
  }
}

export class ChessComRateLimitedError extends CoachError {
  /** From the Retry-After header, if sent. */
  readonly retryAfterMs: number | null;

  constructor(retryAfterMs: number | null, options?: ErrorOptions) {
    super(
      "CHESSCOM_RATE_LIMITED",
      "chess.com is rate-limiting requests",
      "Wait a few minutes and run the command again.",
      options,
    );
    this.retryAfterMs = retryAfterMs;
  }
}

export class MigrationFailedError extends CoachError {
  /** The migration file that failed, e.g. "001-initial.sql". */
  readonly migration: string;

  constructor(migration: string, options?: ErrorOptions) {
    super(
      "DB_MIGRATION_FAILED",
      `Database migration ${migration} failed`,
      "Nothing was changed by the failed migration. Back up the database file and report the error.",
      options,
    );
    this.migration = migration;
  }
}
