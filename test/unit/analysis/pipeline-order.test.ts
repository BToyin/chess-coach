/**
 * Games are stored in queue order, whichever finishes first, so blunder row ids do not depend on
 * engine timing (spec 10.1).
 */

import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AnalysisEvent, analyzeGames, type Evaluator } from "../../../src/analysis/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { gamesToAnalyse } from "../../../src/db/repos/move-evals.ts";
import { getPlies } from "../../../src/db/repos/plies.ts";
import { EnginePool } from "../../../src/engine/index.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const GAMES = ["rapid-02", "rapid-05", "rapid-08"].map((g) =>
  join(ROOT, "test/fixtures/games", `${g}.json`),
);

let pool: EnginePool;
beforeAll(async () => {
  pool = await EnginePool.open({
    path: process.execPath,
    args: [join(ROOT, "test/tools/replay-engine.ts"), join(ROOT, "test/fixtures/engine")],
    size: 3,
  });
});
afterAll(async () => {
  await pool.close();
});

function fixtureDb() {
  const db = openDatabase(":memory:");
  migrate(db);
  loadFixtures(db, GAMES);
  return db;
}

/**
 * Holds the searches of the first game's own positions back, so the later games finish first,
 * and logs, in order, which positions' searches have answered.
 */
function slowFirstGame(fens: Set<string>, answered: string[]): Evaluator {
  return {
    idName: pool.idName,
    size: 3,
    search: async (request) => {
      if (fens.has(request.fen)) await new Promise((r) => setTimeout(r, 200));
      const result = await pool.search(request);
      answered.push(request.fen);
      return result;
    },
  };
}

describe("analyzeGames storage order", () => {
  it("stores games and blunder ids in queue order when a later game finishes first", async () => {
    const reference = fixtureDb();
    await analyzeGames({
      db: reference,
      engine: { ...pool, idName: pool.idName, size: 1, search: (r) => pool.search(r) },
    });

    const db = fixtureDb();
    const queue = gamesToAnalyse(db);
    const fensOf = (id: string) => getPlies(db, id).flatMap((p) => [p.fenBefore, p.fenAfter]);
    const [first = "", ...later] = queue;
    const others = new Set(later.flatMap(fensOf));
    const own = new Set(fensOf(first).filter((fen) => !others.has(fen)));
    const answered: string[] = [];
    const events: AnalysisEvent[] = [];
    await analyzeGames({
      db,
      engine: slowFirstGame(own, answered),
      onEvent: (e) => events.push(e),
    });

    // The first game's last search answered after every search of the later games.
    const lastOwn = answered.findLastIndex((fen) => own.has(fen));
    const lastOther = answered.findLastIndex((fen) => others.has(fen));
    expect(lastOwn).toBeGreaterThan(lastOther);

    const stored = events.flatMap((e) => (e.type === "game" ? [e.gameId] : []));
    expect(stored).toEqual(queue);
    const dump = (d: typeof db) =>
      JSON.stringify(d.prepare("SELECT * FROM blunders ORDER BY id").all());
    expect(JSON.parse(dump(db)).length).toBeGreaterThan(0);
    expect(dump(db)).toBe(dump(reference));
    const firstIds = db
      .prepare<[string], number>("SELECT id FROM blunders WHERE game_id = ?")
      .pluck()
      .all(first);
    expect(Math.min(...firstIds)).toBe(1);
  });
});
