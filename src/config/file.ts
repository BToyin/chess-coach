/** Reading and writing `~/.chess-coach/config.json` (spec 5, 12). */

import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { type Config, ConfigInvalidError, ConfigMissingError } from "../core/index.ts";
import { parseConfig } from "./schema.ts";

/** Where the config lives for a given home directory. */
export function configPath(home: string = homedir()): string {
  return join(home, ".chess-coach", "config.json");
}

/** Used when no `stockfish` is on PATH: the path in the spec's example error (spec 12). */
export const FALLBACK_ENGINE_PATH = "/usr/bin/stockfish";

/**
 * Where Homebrew installs Stockfish on macOS (`brew install stockfish`), in the order checked:
 * Apple Silicon (`/opt/homebrew`), then Intel (`/usr/local`).
 */
export const HOMEBREW_ENGINE_PATHS = [
  "/opt/homebrew/bin/stockfish",
  "/usr/local/bin/stockfish",
] as const;

/** Where to look for Stockfish. Every field is passed in by tests (M1-17 AC9). */
export interface EngineSearch {
  /** The operating system; default `process.platform`. */
  platform?: NodeJS.Platform;
  /** True when `path` is an executable file; default a real file check. */
  isExecutable?: (path: string) => boolean;
}

/** True when `path` is a file this process may run. */
export function isExecutableFile(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/**
 * Stockfish on this computer: the first executable `stockfish` on PATH, else on macOS the
 * Homebrew one (`HOMEBREW_ENGINE_PATHS`); undefined if none is found.
 */
export function findEngine(
  pathEnv: string | undefined = process.env.PATH,
  search: EngineSearch = {},
): string | undefined {
  const isExecutable = search.isExecutable ?? isExecutableFile;
  for (const dir of (pathEnv ?? "").split(delimiter)) {
    if (dir && isExecutable(join(dir, "stockfish"))) return join(dir, "stockfish");
  }
  if ((search.platform ?? process.platform) !== "darwin") return undefined;
  return HOMEBREW_ENGINE_PATHS.find((path) => isExecutable(path));
}

/**
 * The default engine path offered by `coach init`: the Stockfish `findEngine` finds (on PATH,
 * then Homebrew on macOS), otherwise `FALLBACK_ENGINE_PATH`.
 */
export function defaultEnginePath(
  pathEnv: string | undefined = process.env.PATH,
  search: EngineSearch = {},
): string {
  return findEngine(pathEnv, search) ?? FALLBACK_ENGINE_PATH;
}

/**
 * The config file's JSON object, unvalidated, or null if there is no file.
 *
 * @throws ConfigInvalidError if the file is not a JSON object.
 */
export function readRawConfig(path: string): Record<string, unknown> | null {
  if (!existsSync(path)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new ConfigInvalidError("(whole file)", "not valid JSON", { cause: error });
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new ConfigInvalidError("(whole file)", "must be a JSON object");
  }
  return raw as Record<string, unknown>;
}

/**
 * Loads and validates the config. Every command except `init` starts here.
 *
 * @throws ConfigMissingError if there is no config file (fix: run `coach init`).
 * @throws ConfigInvalidError naming the field at fault.
 */
export function loadConfig(path: string = configPath()): Config {
  const raw = readRawConfig(path);
  if (raw === null) throw new ConfigMissingError(path);
  return parseConfig(raw);
}

/** Writes the config as pretty JSON, readable by the owner only, creating its folder. */
export function writeConfig(path: string, config: Config): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}
