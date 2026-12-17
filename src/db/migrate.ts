/**
 * Migration runner (spec 5, M0-04). Migrations are numbered SQL files in `migrations/`,
 * named `NNN-name.sql`, applied in order, each in its own transaction. The runner records
 * each applied migration with a checksum, so an edited or renamed migration is caught.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import { MigrationFailedError } from "../core/index.ts";

export const MIGRATIONS_DIR = fileURLToPath(new URL("./migrations/", import.meta.url));

const FILE_NAME = /^(\d{3})-[a-z0-9-]+\.sql$/;

export interface Migration {
  version: number;
  /** The file name, e.g. "001-initial.sql". */
  name: string;
  sql: string;
}

interface AppliedRow {
  version: number;
  name: string;
  checksum: string;
}

function checksum(sql: string): string {
  return createHash("sha256").update(sql).digest("hex");
}

function invalid(name: string, reason: string): MigrationFailedError {
  return new MigrationFailedError(name, { cause: new Error(reason) });
}

/** Reads and orders the migration files. Versions must run 1, 2, 3… with no gaps. */
export function readMigrations(dir: string = MIGRATIONS_DIR): Migration[] {
  const migrations = readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .map((name) => {
      const match = FILE_NAME.exec(name);
      if (!match?.[1]) throw invalid(name, "file name must look like 001-name.sql");
      return { version: Number(match[1]), name, sql: readFileSync(`${dir}/${name}`, "utf8") };
    })
    .sort((a, b) => a.version - b.version);

  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw invalid(migration.name, `expected version ${index + 1}; versions must have no gaps`);
    }
  });
  return migrations;
}

/**
 * Applies every migration not yet recorded in `schema_migrations`. Safe to run on every
 * start: a migrated database is left unchanged. A failing migration is rolled back and
 * raises `MigrationFailedError`; migrations before it stay applied.
 *
 * @returns the names of the migrations applied by this call.
 */
export function migrate(db: Database, migrations: Migration[] = readMigrations()): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT    NOT NULL,
    checksum   TEXT    NOT NULL,
    applied_at INTEGER NOT NULL
  ) STRICT`);

  const selectApplied = db.prepare<[number], AppliedRow>(
    "SELECT version, name, checksum FROM schema_migrations WHERE version = ?",
  );
  const record = db.prepare(
    "INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)",
  );

  const applied: string[] = [];
  for (const migration of migrations) {
    const sum = checksum(migration.sql);
    // IMMEDIATE takes the write lock first, so two processes cannot both apply a migration.
    const run = db.transaction(() => {
      const row = selectApplied.get(migration.version);
      if (row) {
        if (row.name !== migration.name || row.checksum !== sum) {
          throw invalid(
            migration.name,
            `already applied as ${row.name} with different contents; add a new migration instead of editing one`,
          );
        }
        return false;
      }
      db.exec(migration.sql);
      record.run(migration.version, migration.name, sum, Date.now());
      return true;
    });

    let ran: boolean;
    try {
      ran = run.immediate();
    } catch (error) {
      if (error instanceof MigrationFailedError) throw error;
      throw new MigrationFailedError(migration.name, { cause: error });
    }
    if (ran) applied.push(migration.name);
  }
  return applied;
}
