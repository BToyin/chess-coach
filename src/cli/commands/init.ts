/**
 * `coach init` (spec 2.1 S1, M1-01): checks the chess.com username, writes
 * `~/.chess-coach/config.json` and creates and migrates the database.
 */

import { homedir } from "node:os";
import { confirm, input } from "@inquirer/prompts";
import type { Command } from "commander";
import { findEngine, isExecutableFile } from "../../config/file.ts";
import {
  configPath,
  FALLBACK_ENGINE_PATH,
  parseConfig,
  readRawConfig,
  writeConfig,
} from "../../config/index.ts";
import { CHESSCOM_RETRY_AFTER_MAX_MS, CoachError, ConfigInvalidError } from "../../core/index.ts";
import { ChessComClient } from "../../data/chesscom/http.ts";
import { fetchPlayer } from "../../data/chesscom/player.ts";
import { openMigratedDatabase, resolveDbPath } from "../../db/index.ts";

export interface InitOptions {
  username?: string;
  engine?: string;
  force?: boolean;
}

export interface InitDeps {
  home: string;
  /** True when stdin and stdout are a terminal, so prompts can be shown. */
  interactive: boolean;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** The PATH searched for the default engine. */
  pathEnv?: string | undefined;
  /** The operating system, for the Homebrew folders; default `process.platform` (M1-17 AC9). */
  platform?: NodeJS.Platform;
  /** True when a path is an executable file; default a real file check (M1-17 AC9). */
  isExecutable?: (path: string) => boolean;
  ask: (message: string, defaultValue: string) => Promise<string>;
  confirm: (message: string) => Promise<boolean>;
  out: (line: string) => void;
  err: (line: string) => void;
}

/** Exit codes: 0 done (or overwrite declined), 1 a `CoachError`, 2 a usage problem. */
export const INIT_USAGE_EXIT_CODE = 2;

export class InitUsageError extends Error {}

function display(path: string, home: string): string {
  return path.startsWith(`${home}/`) ? `~/${path.slice(home.length + 1)}` : path;
}

function existingEnginePath(raw: Record<string, unknown> | null): string | undefined {
  const engine = raw?.engine;
  if (typeof engine !== "object" || engine === null) return undefined;
  const path = (engine as Record<string, unknown>).path;
  return typeof path === "string" && path ? path : undefined;
}

/**
 * The engine path to offer: the config's own if it is an executable file, else the Stockfish
 * found on PATH or in Homebrew's folders on macOS, else the config's own (so a path the owner
 * typed is not lost), else `FALLBACK_ENGINE_PATH` (M1-17 AC5 to AC7).
 */
export function engineToOffer(existing: string | undefined, deps: InitDeps): string {
  const isExecutable = deps.isExecutable ?? isExecutableFile;
  if (existing !== undefined && isExecutable(existing)) return existing;
  const found = findEngine(deps.pathEnv, {
    isExecutable,
    ...(deps.platform === undefined ? {} : { platform: deps.platform }),
  });
  return found ?? existing ?? FALLBACK_ENGINE_PATH;
}

/**
 * Runs `coach init`. Returns false if the owner declined to overwrite an existing config.
 *
 * @throws InitUsageError for missing flags; a `CoachError` for chess.com, config or DB errors.
 */
export async function runInit(options: InitOptions, deps: InitDeps): Promise<boolean> {
  const path = configPath(deps.home);
  const shown = display(path, deps.home);

  let existing: Record<string, unknown> | null;
  try {
    existing = readRawConfig(path);
  } catch (error) {
    // An unreadable file can only be replaced, never merged.
    if (!(options.force && error instanceof ConfigInvalidError)) throw error;
    existing = {};
  }

  if (existing && !options.force) {
    if (!deps.interactive) {
      throw new InitUsageError(
        `A config already exists at ${shown}. Run "coach init --force" to overwrite it.`,
      );
    }
    if (!(await deps.confirm(`A config already exists at ${shown}. Overwrite it?`))) {
      deps.out(`Kept the existing config at ${shown}.`);
      return false;
    }
  }

  const previousUsername = typeof existing?.username === "string" ? existing.username : "";
  const engineDefault = engineToOffer(existingEnginePath(existing), deps);
  let username = options.username;
  let enginePath = options.engine;
  if (username === undefined) {
    if (!deps.interactive) {
      throw new InitUsageError(
        'No username given. Run "coach init --username <name>", or run "coach init" in a terminal.',
      );
    }
    username = await deps.ask("chess.com username", previousUsername);
    enginePath ??= await deps.ask("Path to Stockfish", engineDefault);
  }
  enginePath ??= engineDefault;

  const contact = existing?.userAgentContact;
  const client = new ChessComClient({
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
    ...(deps.sleep ? { sleep: deps.sleep } : {}),
    userAgentContact: typeof contact === "string" ? contact : undefined,
  });

  // Validate first, so an empty username fails before any request.
  const oldEngine = existing?.engine;
  const engine = typeof oldEngine === "object" && oldEngine !== null ? oldEngine : {};
  const draft = { ...existing, username: username.trim(), engine: { ...engine, path: enginePath } };
  const config = parseConfig(draft, { fromInit: ["username", "engine.path"] });
  const player = await fetchPlayer(client, draft.username, { duringInit: true });

  writeConfig(path, config);
  deps.out(`Found chess.com player ${player.username}.`);
  deps.out(`Wrote ${shown} (time classes: ${config.timeClasses.join(", ")}).`);

  const dbPath = resolveDbPath(config.dbPath, deps.home);
  openMigratedDatabase({ dbPath }).close();
  deps.out(`Database ready at ${display(dbPath, deps.home)}.`);
  return true;
}

/** Runs `coach init` and prints any error with its fix. Returns the exit code. */
export async function initCommand(options: InitOptions, deps: InitDeps): Promise<number> {
  try {
    await runInit(options, deps);
    return 0;
  } catch (error) {
    if (error instanceof InitUsageError) {
      deps.err(error.message);
      return INIT_USAGE_EXIT_CODE;
    }
    if (error instanceof CoachError) {
      deps.err(`Error: ${error.message}`);
      deps.err(`Fix: ${error.fix}`);
      return 1;
    }
    throw error;
  }
}

export function configure(command: Command): void {
  command
    .option("-u, --username <name>", "your chess.com username (asked for when not given)")
    .option("-e, --engine <path>", "path to the Stockfish binary (default: found for you, below)")
    .option("-f, --force", "overwrite an existing config without asking")
    .addHelpText(
      "after",
      `
Writes ~/.chess-coach/config.json and creates the database. Run without flags in a
terminal to be asked for the username and engine path. Time classes default to rapid;
add others by editing "timeClasses" in the config. Fields you added to an existing
config are kept when it is overwritten.

If chess.com asks for a wait of more than ${CHESSCOM_RETRY_AFTER_MAX_MS / 60_000} minutes, the command stops instead of
waiting, and so does "coach sync" ("coach analyze" warns and uses the games already saved).

Without --engine it looks for Stockfish: first a "stockfish" on your PATH, then on macOS
where Homebrew puts it ("brew install stockfish"): /opt/homebrew/bin/stockfish (Apple
Silicon), then /usr/local/bin/stockfish (Intel). If none is found it offers
${FALLBACK_ENGINE_PATH}. When the config already has an engine path that works, that one
is kept; if it doesn't work, "coach init --force" replaces it with the one found.`,
    )
    .action(async (options: InitOptions) => {
      process.exitCode = await initCommand(options, {
        home: homedir(),
        interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
        pathEnv: process.env.PATH,
        ask: (message, defaultValue) =>
          input({ message, ...(defaultValue ? { default: defaultValue } : {}), required: true }),
        confirm: (message) => confirm({ message, default: false }),
        out: (line) => process.stdout.write(`${line}\n`),
        err: (line) => process.stderr.write(`${line}\n`),
      });
    });
}
