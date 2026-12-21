/** M1-05 AC5 (cache), AC6 (resume) and the medium-risk determinism test (spec 8.7, 10.1). */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AnalysisEvent, analyzeGames } from "../../../src/analysis/index.ts";
import { gamesToAnalyse } from "../../../src/db/repos/move-evals.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import { ALL_GAMES, dump, dumpAll, fixtureDb, recordingEvaluator, replayPool } from "./helpers.ts";

/** The recordings hold exactly the requests a full analysis of the fixture games makes. */
const ALL_ENGINE_CALLS = 826;

let pool: EnginePool;
beforeAll(async () => {
  pool = await replayPool(2);
});
afterAll(async () => {
  await pool.close();
});

describe("M1-05 AC5: cache", () => {
  it("a second analysis of the same games makes 0 engine calls and changes no rows", async () => {
    const db = fixtureDb();
    const first = recordingEvaluator(pool);
    await analyzeGames({ db, engine: first });
    expect(first.searches).toHaveLength(ALL_ENGINE_CALLS);
    const before = dumpAll(db);

    const second = recordingEvaluator(pool);
    const counts = await analyzeGames({ db, engine: second });
    expect(second.searches).toHaveLength(0);
    expect(counts).toMatchObject({ games: 0, engineCalls: 0 });
    expect(dumpAll(db)).toEqual(before);
  });

  it("with move_evals gone, every position comes from eval_cache (by fen_key and engine config): 0 engine calls, the same rows", async () => {
    const db = fixtureDb();
    await analyzeGames({ db, engine: recordingEvaluator(pool) });
    const before = dumpAll(db);
    db.prepare("DELETE FROM move_evals").run();

    const again = recordingEvaluator(pool);
    const counts = await analyzeGames({ db, engine: again });
    expect(counts.games).toBe(ALL_GAMES.length);
    expect(again.searches).toHaveLength(0);
    expect(counts.engineCalls).toBe(0);
    expect(counts.cacheHits).toBe(counts.positions);
    expect(dumpAll(db)).toEqual(before);
  });

  it("keys the cache by engine binary version: another version misses the cache", async () => {
    const db = fixtureDb(["rapid-04"]);
    await analyzeGames({ db, engine: recordingEvaluator(pool) });
    db.prepare("DELETE FROM move_evals").run();
    const other = recordingEvaluator({
      idName: "Stockfish 0",
      size: 1,
      search: (request) => pool.search(request),
    });
    const counts = await analyzeGames({ db, engine: other });
    expect(counts.engineCalls).toBeGreaterThan(0);
    const versions = db
      .prepare("SELECT DISTINCT binary_version FROM engine_configs ORDER BY 1")
      .pluck()
      .all();
    expect(versions).toEqual(["Stockfish 0", "Stockfish 19"]);
  });
});

describe("M1-05 AC6: resume", () => {
  it("after a run interrupted part-way, a re-run analyses only the remaining work", async () => {
    const db = fixtureDb();
    const interruptedPool = await replayPool(2);
    const doneInRun1: string[] = [];
    const run1 = recordingEvaluator(interruptedPool, { failAfter: 300 });
    await expect(
      analyzeGames({
        db,
        engine: run1,
        onEvent: (e) => e.type === "game" && doneInRun1.push(e.gameId),
      }),
    ).rejects.toThrow("interrupted");
    await interruptedPool.close(); // the process ends: queued searches are dropped
    expect(doneInRun1.length).toBeGreaterThan(0);
    expect(doneInRun1.length).toBeLessThan(ALL_GAMES.length);
    expect(gamesToAnalyse(db)).toHaveLength(ALL_GAMES.length - doneInRun1.length);

    const cachedAfterRun1 = new Set(
      db
        .prepare<[], string>("SELECT fen_key || '|' || engine_config_id FROM eval_cache")
        .pluck()
        .all(),
    );
    const doneRows = dump(db, "move_evals", "game_id, ply");

    const run2 = recordingEvaluator(pool);
    const events: AnalysisEvent[] = [];
    const counts = await analyzeGames({ db, engine: run2, onEvent: (e) => events.push(e) });

    // Only the games left, and only searches not already cached.
    const done2 = events.flatMap((e) => (e.type === "game" ? [e.gameId] : []));
    expect(done2.some((id) => doneInRun1.includes(id))).toBe(false);
    expect(done2).toHaveLength(ALL_GAMES.length - doneInRun1.length);
    expect(run2.searches).toHaveLength(ALL_ENGINE_CALLS - cachedAfterRun1.size);
    expect(counts.engineCalls).toBe(run2.searches.length);
    expect(gamesToAnalyse(db)).toHaveLength(0);
    // The rows of games finished in run 1 are untouched.
    const finished = JSON.parse(doneRows) as unknown[];
    const now = JSON.parse(dump(db, "move_evals", "game_id, ply")) as unknown[];
    expect(now).toEqual(expect.arrayContaining(finished));

    // The result equals an uninterrupted run.
    const clean = fixtureDb();
    await analyzeGames({ db: clean, engine: recordingEvaluator(pool) });
    expect(dumpAll(db).move_evals).toEqual(dumpAll(clean).move_evals);
  });
});

describe("M1-05 determinism (spec 8.7 medium-risk evidence)", () => {
  it("analysing the fixture games twice, with 1 and with 3 engine processes, gives byte-identical move_evals", async () => {
    const one = await replayPool(1);
    const three = await replayPool(3);
    try {
      const a = fixtureDb();
      const b = fixtureDb();
      await analyzeGames({ db: a, engine: one });
      await analyzeGames({ db: b, engine: three });
      const rowsA = dump(a, "move_evals", "game_id, ply");
      expect(rowsA.length).toBeGreaterThan(1000);
      expect(Buffer.from(dump(b, "move_evals", "game_id, ply"))).toEqual(Buffer.from(rowsA));
      expect(dump(b, "eval_cache", "fen_key, engine_config_id")).toEqual(
        dump(a, "eval_cache", "fen_key, engine_config_id"),
      );
    } finally {
      await Promise.all([one.close(), three.close()]);
    }
  });
});
