/** Reading and writing `~/.chess-coach/config.json` (spec 5, 12). */

import { accessSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
 * The default engine path offered by `coach init`: the first executable `stockfish` on PATH
 * (where `brew` and `apt` put it), otherwise `FALLBACK_ENGINE_PATH`.
 */
export function defaultEnginePath(pathEnv: string | undefined = process.env.PATH): string {
  for (const dir of (pathEnv ?? "").split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, "stockfish");
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // not here; keep looking
    }
  }
  return FALLBACK_ENGINE_PATH;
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
