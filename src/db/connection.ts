/** Opening the SQLite database (spec 5, M0-04). */

import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import BetterSqlite3, { type Database } from "better-sqlite3";
import { migrate } from "./migrate.ts";

/** Where the database lives unless config `dbPath` says otherwise. M1-01 uses it as the default. */
export const DEFAULT_DB_PATH = "~/.chess-coach/coach.db";

/** Expands a leading `~` to the home directory. `:memory:` is returned unchanged. */
export function resolveDbPath(dbPath: string = DEFAULT_DB_PATH, home: string = homedir()): string {
  if (dbPath === "~") return home;
  if (dbPath.startsWith("~/")) return join(home, dbPath.slice(2));
  return dbPath;
}

/**
 * Opens the database, creating its folder if needed, with foreign keys on. Pass `:memory:`
 * for a throwaway database in tests.
 */
export function openDatabase(dbPath: string = DEFAULT_DB_PATH): Database {
  const path = resolveDbPath(dbPath);
  const inMemory = path === ":memory:";
  if (!inMemory) mkdirSync(dirname(path), { recursive: true });

  const db = new BetterSqlite3(path);
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  if (!inMemory) db.pragma("journal_mode = WAL");
  return db;
}

/** Opens the database at the configured path and applies any pending migrations. */
export function openMigratedDatabase(config: { dbPath?: string }): Database {
  const db = openDatabase(config.dbPath);
  try {
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}
