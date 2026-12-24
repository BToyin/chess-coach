/**
 * Typed errors. Each says what went wrong and how to fix it (spec 12), and has a stable
 * `code` the CLI maps to an exit code.
 */

export type CoachErrorCode =
  | "CONFIG_INVALID"
  | "CONFIG_MISSING"
  | "ENGINE_NOT_FOUND"
  | "ENGINE_TIMEOUT"
  | "ENGINE_CRASHED"
  | "CHESSCOM_NOT_FOUND"
  | "CHESSCOM_RATE_LIMITED"
  | "CHESSCOM_UNAVAILABLE"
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

export interface ConfigInvalidErrorOptions extends ErrorOptions {
  /** Say only to edit the field: `coach init` can't repair it (spec 15, question 12). */
  editField?: boolean;
}

export class ConfigInvalidError extends CoachError {
  /** The config field at fault, e.g. "engine.path". */
  readonly field: string;

  constructor(field: string, reason: string, options?: ConfigInvalidErrorOptions) {
    super(
      "CONFIG_INVALID",
      `Config field "${field}" is invalid: ${reason}`,
      options?.editField
        ? `Edit "${field}" in ~/.chess-coach/config.json.`
        : `Fix "${field}" in ~/.chess-coach/config.json, or run "coach init".`,
      options,
    );
    this.field = field;
  }
}

export interface EngineNotFoundErrorOptions extends ErrorOptions {
  /** The owner's platform, passed in by the caller; "darwin" adds how to install on macOS. */
  platform?: NodeJS.Platform;
}

export class EngineNotFoundError extends CoachError {
  readonly path: string;

  constructor(path: string, options?: EngineNotFoundErrorOptions) {
    super(
      "ENGINE_NOT_FOUND",
      `Stockfish not found at ${path}`,
      options?.platform === "darwin"
        ? 'Install Stockfish and set engine.path in ~/.chess-coach/config.json. On macOS: run "brew install stockfish", then "coach init --force".'
        : "Install Stockfish and set engine.path in ~/.chess-coach/config.json.",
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

export interface ChessComNotFoundErrorOptions extends ErrorOptions {
  /** True during `coach init`, when there is no config file to check (spec 15, question 12). */
  duringInit?: boolean;
}

export class ChessComNotFoundError extends CoachError {
  /** What was not found, e.g. "player" or "archive". */
  readonly resource: string;

  constructor(resource: string, detail: string, options?: ChessComNotFoundErrorOptions) {
    super(
      "CHESSCOM_NOT_FOUND",
      `chess.com has no ${resource}: ${detail}`,
      options?.duringInit
        ? "Check the username and run coach init again."
        : "Check the username in ~/.chess-coach/config.json, or run coach init.",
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

export class ConfigMissingError extends CoachError {
  /** Where the config was looked for. */
  readonly path: string;

  constructor(path: string, options?: ErrorOptions) {
    super("CONFIG_MISSING", `No config file at ${path}`, 'Run "coach init" to create it.', options);
    this.path = path;
  }
}

export class EngineCrashedError extends CoachError {
  /** The engine's exit code, or null if it was killed by a signal. */
  readonly exitCode: number | null;

  constructor(exitCode: number | null, options?: ErrorOptions) {
    super(
      "ENGINE_CRASHED",
      `Stockfish exited unexpectedly${exitCode === null ? "" : ` with code ${exitCode}`}`,
      "Run the command again; it resumes where it stopped. If it keeps happening, check engine.path in ~/.chess-coach/config.json points at a working Stockfish.",
      options,
    );
    this.exitCode = exitCode;
  }
}

export class ChessComUnavailableError extends CoachError {
  /** The HTTP status, or null for a network error. */
  readonly status: number | null;

  constructor(status: number | null, options?: ErrorOptions) {
    super(
      "CHESSCOM_UNAVAILABLE",
      status === null ? "Could not reach chess.com" : `chess.com answered with HTTP ${status}`,
      "Check your internet connection and run the command again later; games already downloaded are kept.",
      options,
    );
    this.status = status;
  }
}
