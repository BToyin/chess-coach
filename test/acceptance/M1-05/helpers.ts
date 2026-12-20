/**
 * Shared set-up for the M1-05 acceptance tests: an in-memory database holding fixture games,
 * and the replay engine over M1-08's recordings, wrapped so a test sees every search.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "better-sqlite3";
import type { Evaluator } from "../../../src/analysis/index.ts";
import { fenKey } from "../../../src/chess/notation.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { EnginePool, type SearchRequest, type SearchResult } from "../../../src/engine/index.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const GAMES_DIR = join(ROOT, "test/fixtures/games");
export const ENGINE_DIR = join(ROOT, "test/fixtures/engine");
const REPLAY_ENGINE = join(ROOT, "test/tools/replay-engine.ts");

/** Every fixture game name, sorted. */
export const ALL_GAMES = readdirSync(GAMES_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();

/** A migrated in-memory database holding the named fixture games. */
export function fixtureDb(games: readonly string[] = ALL_GAMES): Database {
  const db = openDatabase(":memory:");
  migrate(db);
  loadFixtures(
    db,
    games.map((g) => join(GAMES_DIR, `${g}.json`)),
  );
  return db;
}

export const gameId = (name: string) => `fixture:${name}`;

/** The replay engine over M1-08's recordings (a miss makes it exit with code 3). */
export function replayPool(size = 2): Promise<EnginePool> {
  return EnginePool.open({ path: process.execPath, args: [REPLAY_ENGINE, ENGINE_DIR], size });
}

export interface LoggedSearch extends SearchRequest {
  fenKey: string;
}

/**
 * An evaluator that forwards to `inner` and logs each search in `log`. With `failAfter`, the
 * search after that many succeeds fails instead (an interrupted run).
 */
export function recordingEvaluator(
  inner: Evaluator,
  options: { size?: number; failAfter?: number; log?: string[] } = {},
): Evaluator & { searches: LoggedSearch[] } {
  const searches: LoggedSearch[] = [];
  return {
    idName: inner.idName,
    size: options.size ?? inner.size,
    searches,
    search(request: SearchRequest): Promise<SearchResult> {
      if (options.failAfter !== undefined && searches.length >= options.failAfter) {
        return Promise.reject(new Error("interrupted"));
      }
      const key = fenKey(request.fen);
      searches.push({ ...request, fenKey: key });
      options.log?.push(`search ${key}`);
      return inner.search(request);
    },
  };
}

/** Every row of a table, in key order, as JSON: for byte-for-byte comparisons. */
export function dump(db: Database, table: string, orderBy: string): string {
  return JSON.stringify(db.prepare(`SELECT * FROM ${table} ORDER BY ${orderBy}`).all());
}

export function dumpAll(db: Database): Record<string, string> {
  return {
    engine_configs: dump(db, "engine_configs", "id"),
    eval_cache: dump(db, "eval_cache", "fen_key, engine_config_id"),
    move_evals: dump(db, "move_evals", "game_id, ply"),
  };
}

interface CandidatesFile {
  games: { game: string; candidates: { ply: number; fenBefore: string; fenAfter: string }[] }[];
}

/** M1-08's pass-2 candidates: `game -> plies`. */
export function candidates(): Map<string, { ply: number; fenBefore: string; fenAfter: string }[]> {
  const file = JSON.parse(
    readFileSync(join(ENGINE_DIR, "candidates.json"), "utf8"),
  ) as CandidatesFile;
  return new Map(file.games.map((g) => [g.game, g.candidates]));
}

export interface ConfirmedBlunder {
  ply: number;
  winBefore: number;
  winAfter: number;
  drop: number;
  bestUci: string;
}

/** M1-08's candidate blunders (spec 6.2 on the pass-2 numbers): `game -> blunders`. */
export function candidateBlunders(): Map<string, ConfirmedBlunder[]> {
  const file = JSON.parse(readFileSync(join(ENGINE_DIR, "candidate-blunders.json"), "utf8")) as {
    games: { game: string; blunders: ConfirmedBlunder[] }[];
  };
  return new Map(file.games.map((g) => [g.game, g.blunders]));
}
