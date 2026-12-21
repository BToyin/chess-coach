import { describe, expect, it } from "vitest";
import type { Eval, MoveEval } from "../../../src/core/index.ts";
import { migrate, openDatabase } from "../../../src/db/index.ts";
import { engineConfigId } from "../../../src/db/repos/engine-configs.ts";
import { getEval, putEval } from "../../../src/db/repos/eval-cache.ts";
import { gamesToAnalyse, getMoveEvals, insertMoveEvals } from "../../../src/db/repos/move-evals.ts";
import { loadFixtures } from "../../helpers/load-fixtures.ts";

const SCHOLARS = new URL("../../helpers/scholars-mate.fixture.json", import.meta.url).pathname;

function db() {
  const database = openDatabase(":memory:");
  migrate(database);
  return database;
}

const key = {
  binaryVersion: "Stockfish 19",
  nodes: 300_000,
  threads: 1,
  hashMb: 64,
  pass: 1,
} as const;

describe("engine_configs repository", () => {
  it("returns the same id for the same config and a new one for another", () => {
    const database = db();
    const id = engineConfigId(database, key);
    expect(engineConfigId(database, key)).toBe(id);
    expect(engineConfigId(database, { ...key, pass: 2 })).not.toBe(id);
    expect(engineConfigId(database, { ...key, binaryVersion: "Stockfish 18" })).not.toBe(id);
  });
});

describe("eval_cache repository", () => {
  it("round-trips an eval and keeps the first one stored", () => {
    const database = db();
    const config = engineConfigId(database, key);
    const result: Eval = {
      fenKey: "8/8/8/8/8/8/8/K6k w - -",
      engineConfigId: config,
      cp: null,
      mate: -3,
      bestUci: "a1a2",
      pvUci: ["a1a2", "h1g1"],
      depth: 20,
      nodes: 300_123,
    };
    expect(getEval(database, result.fenKey, config)).toBeNull();
    putEval(database, result);
    putEval(database, { ...result, mate: 5 });
    expect(getEval(database, result.fenKey, config)).toEqual(result);
  });
});

describe("move_evals repository", () => {
  it("lists games with an owner move lacking a row, and stops once every owner move has one", () => {
    const database = db();
    const [id] = loadFixtures(database, [SCHOLARS]);
    expect(gamesToAnalyse(database)).toEqual([id]);
    const owner = database
      .prepare<[string], number>("SELECT ply FROM plies WHERE game_id = ? AND is_mine = 1")
      .pluck()
      .all(id ?? "");
    const rows: MoveEval[] = owner.map((ply) => ({
      gameId: id ?? "",
      ply,
      winBefore: 60,
      winAfter: 50,
      drop: 10,
      bestUci: "e2e4",
      bestSan: "e4",
      pass: 1,
    }));
    expect(insertMoveEvals(database, rows.slice(0, 1))).toBe(1);
    expect(gamesToAnalyse(database)).toEqual([id]);
    expect(insertMoveEvals(database, rows)).toBe(rows.length - 1);
    expect(gamesToAnalyse(database)).toEqual([]);
    expect(getMoveEvals(database, id)).toEqual(rows);
    expect(getMoveEvals(database)).toEqual(rows);
  });
});
