/**
 * `coach init` (spec 2.1 S1, M1-01): checks the chess.com username, writes
 * `~/.chess-coach/config.json` and creates and migrates the database.
 */

import { homedir } from "node:os";
import { confirm, input } from "@inquirer/prompts";
import type { Command } from "commander";
import {
  configPath,
  defaultEnginePath,
  parseConfig,
  readRawConfig,
  writeConfig,
} from "../../config/index.ts";
import { CoachError, ConfigInvalidError } from "../../core/index.ts";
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
  const engineDefault = existingEnginePath(existing) ?? defaultEnginePath(deps.pathEnv);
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
  parseConfig(draft);
  const player = await fetchPlayer(client, draft.username);
  const config = parseConfig(draft);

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
    .option("-e, --engine <path>", "path to the Stockfish binary (default: stockfish on PATH)")
    .option("-f, --force", "overwrite an existing config without asking")
    .addHelpText(
      "after",
      `
Writes ~/.chess-coach/config.json and creates the database. Run without flags in a
terminal to be asked for the username and engine path. Time classes default to rapid;
add others by editing "timeClasses" in the config. Fields you added to an existing
config are kept when it is overwritten.`,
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
