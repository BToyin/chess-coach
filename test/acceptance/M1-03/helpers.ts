/** Shared set-up for the M1-03 acceptance tests: a migrated in-memory database and game rows. */

import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import type { Color, Game } from "../../../src/core/index.ts";
import { ingestPending } from "../../../src/data/ingest/ingest.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { insertNewGames } from "../../../src/db/repos/games.ts";
import { getPlies } from "../../../src/db/repos/plies.ts";
import { readFixture } from "../../helpers/load-fixtures.ts";

const GAMES = fileURLToPath(new URL("../../fixtures/games/", import.meta.url));

/** Every M0-05 fixture game, by file name. */
export const fixtureFiles = readdirSync(GAMES)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => ({ file: f, fixture: readFixture(`${GAMES}${f}`) }));

export function fixture(name: string) {
  const found = fixtureFiles.find((f) => f.fixture.name === name);
  if (!found) throw new Error(`No fixture ${name}`);
  return found.fixture;
}

export function memoryDb(): Database {
  const db = openDatabase(":memory:");
  migrate(db);
  return db;
}

/** A `games` row as M1-02 stores it, for a PGN. */
export function gameRow(
  id: string,
  pgn: string,
  myColor: Color,
  overrides: Partial<Game> = {},
): Game {
  return {
    id,
    url: `fixture:${id}`,
    endTime: 0,
    timeClass: "rapid",
    timeControl: "600",
    baseMs: 600_000,
    incrementMs: 0,
    rules: "chess",
    myColor,
    myRating: null,
    oppRating: null,
    result: "1-0",
    termination: "",
    pgn,
    fetchedAt: 0,
    ...overrides,
  };
}

/** Stores the game, ingests it, and returns its plies. */
export function ingestOne(game: Game, db: Database = memoryDb()) {
  insertNewGames(db, [game]);
  const result = ingestPending(db);
  return { db, result, plies: getPlies(db, game.id) };
}

/** A PGN with the fixture headers around this movetext. */
export function pgnOf(movetext: string, timeControl = "600"): string {
  return `[White "Me"]\n[Black "Opponent"]\n[Result "1-0"]\n[TimeControl "${timeControl}"]\n\n${movetext} 1-0\n`;
}
