/** M2-00 AC3: migration 002 adds `focuses` to a database with data and touches nothing else. */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { migrate, openDatabase, readMigrations } from "../../../src/db/index.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";

const GAMES = fileURLToPath(new URL("../../fixtures/games/", import.meta.url));
const fixtureFiles = readdirSync(GAMES)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => join(GAMES, f));

/** The definition and every row of every table. */
function contents(db: Database): Record<string, { sql: string; rows: unknown[] }> {
  const tables = db
    .prepare<[], { name: string; sql: string }>(
      "SELECT name, sql FROM sqlite_schema WHERE type = 'table' ORDER BY name",
    )
    .all();
  return Object.fromEntries(
    tables.map(({ name, sql }) => [name, { sql, rows: db.prepare(`SELECT * FROM ${name}`).all() }]),
  );
}

/** A database at migration 001 with the fixture games and one analysed, blundered move. */
function databaseAt001(): { db: Database; gameId: string } {
  const db = openDatabase(":memory:");
  expect(migrate(db, readMigrations().slice(0, 1))).toEqual(["001-initial.sql"]);
  const [gameId = ""] = loadFixtures(db, fixtureFiles);
  db.prepare(`INSERT INTO move_evals VALUES (?, 1, 52.5, 30.25, 22.25, 'e2e4', 'e4', 2)`).run(
    gameId,
  );
  db.prepare(`INSERT INTO blunders
    (game_id, ply, "drop", pattern, secondary_patterns, phase, piece_moved, material_lost,
     time_bucket, facts, classifier_version)
    VALUES (?, 1, 22.25, 'unclassified', '[]', 'opening', 'pawn', 0, 'unknown', '{}', 1)`).run(
    gameId,
  );
  return { db, gameId };
}

describe("AC3 focuses table", () => {
  it("is added to a database with data; every other table and row is unchanged", () => {
    const { db } = databaseAt001();
    const { schema_migrations: _before, ...before } = contents(db);
    expect(before.games?.rows).toHaveLength(fixtureFiles.length);
    expect(before.plies?.rows.length).toBeGreaterThan(0);
    expect(before.blunders?.rows).toHaveLength(1);

    expect(migrate(db)).toEqual(["002-focuses.sql"]);

    const { schema_migrations: _after, focuses, ...after } = contents(db);
    expect(after).toEqual(before);
    expect(focuses?.rows).toEqual([]);
  });

  it("running migrations again changes nothing, and a stored focus stays", () => {
    const { db, gameId } = databaseAt001();
    migrate(db);
    db.prepare(`INSERT INTO focuses
      (habit, reason, after_game_id, after_end_time, slip_games, slip_not_won, window_games, created_at)
      VALUES ('keep_time', 'first', ?, 1, 6, 5, 20, 2)`).run(gameId);
    const before = contents(db);
    expect(migrate(db)).toEqual([]);
    expect(contents(db)).toEqual(before);
    expect(before.focuses?.rows).toEqual([
      {
        id: 1,
        habit: "keep_time",
        reason: "first",
        after_game_id: gameId,
        after_end_time: 1,
        slip_games: 6,
        slip_not_won: 5,
        window_games: 20,
        created_at: 2,
      },
    ]);
  });
});
