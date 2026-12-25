/** M1-05 AC7 (any number of games) and AC8 (progress events; the CLI draws the bar). */

import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { type AnalysisEvent, analyzeGames } from "../../../src/analysis/index.ts";
import {
  type AnalyzeDeps,
  NOTHING_TO_ANALYSE,
  runAnalyze,
} from "../../../src/cli/commands/analyze.ts";
import { openDatabase } from "../../../src/db/index.ts";
import { gamesToAnalyse, getMoveEvals } from "../../../src/db/repos/move-evals.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import { ALL_GAMES, fixtureDb, gameId, recordingEvaluator, replayPool } from "./helpers.ts";

let pool: EnginePool;
beforeAll(async () => {
  pool = await replayPool(2);
});
afterAll(async () => {
  await pool.close();
});

const homes: string[] = [];
afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

/** The evidence home: config + fixture database, engine.path = the replay engine. */
function home(): string {
  const dir = makeFixtureHome();
  homes.push(dir);
  return dir;
}

function capture(dir: string, extra: Partial<AnalyzeDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const progress: (string | null)[] = [];
  const deps: AnalyzeDeps = {
    home: dir,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    progress: (l) => progress.push(l),
    ...extra,
  };
  return { deps, out, err, progress };
}

describe("M1-05 AC7: any number of games", () => {
  it('0 new games: prints "nothing to analyse" and does not start the engine', async () => {
    const dir = home();
    const db = openDatabase(join(dir, ".chess-coach", "coach.db"));
    db.prepare("DELETE FROM plies").run();
    db.prepare("DELETE FROM games").run();
    db.close();
    let started = 0;
    const { deps, out } = capture(dir, {
      openEngine: async () => {
        started++;
        throw new Error("must not start");
      },
    });
    expect(await runAnalyze(deps)).toBeNull();
    expect(out).toEqual([NOTHING_TO_ANALYSE]);
    expect(out[0]).toMatch(/nothing to analyse/i);
    expect(started).toBe(0);
  });

  it("1 game: analyses it", async () => {
    const db = fixtureDb(["rapid-06"]);
    const counts = await analyzeGames({ db, engine: recordingEvaluator(pool) });
    expect(counts).toMatchObject({ games: 1, gamesDone: 1 });
    expect(getMoveEvals(db, gameId("rapid-06")).length).toBeGreaterThan(0);
    expect(gamesToAnalyse(db)).toEqual([]);
  });

  it("many games: coach analyze analyses all 12 fixture games, then has nothing left", async () => {
    const dir = home();
    const first = capture(dir);
    const counts = await runAnalyze(first.deps);
    expect(counts).toMatchObject({ games: ALL_GAMES.length, gamesDone: ALL_GAMES.length });
    expect(first.out[0]).toBe(`Analysed ${ALL_GAMES.length} games.`);

    const second = capture(dir, {
      openEngine: async () => {
        throw new Error("must not start");
      },
    });
    expect(await runAnalyze(second.deps)).toBeNull();
    expect(second.out).toEqual([NOTHING_TO_ANALYSE]);
  });

  it("queues positions across games: a second game's positions are searched before the first game is finished", async () => {
    const db = fixtureDb(["rapid-02", "rapid-03"]);
    const [firstGame, secondGame] = gamesToAnalyse(db);
    const log: string[] = [];
    const engine = recordingEvaluator(pool, { size: 2, log });
    await analyzeGames({
      db,
      engine,
      onEvent: (e) => e.type === "game" && log.push(`game ${e.gameId}`),
    });
    const secondOnly = new Set(
      db
        .prepare<[string, string], string>(
          `SELECT fen_key_before FROM plies WHERE game_id = ?
           EXCEPT SELECT fen_key_before FROM plies WHERE game_id = ?`,
        )
        .pluck()
        .all(secondGame ?? "", firstGame ?? ""),
    );
    const firstDone = log.indexOf(`game ${firstGame}`);
    const secondSearchedEarly = log
      .slice(0, firstDone)
      .some((line) => secondOnly.has(line.replace(/^search /, "")));
    expect(firstDone).toBeGreaterThan(0);
    expect(secondSearchedEarly).toBe(true);
  });
});

describe("M1-05 AC8: progress", () => {
  it("src/analysis reports progress as events: start, each position, each game, with running totals", async () => {
    const db = fixtureDb();
    const events: AnalysisEvent[] = [];
    const counts = await analyzeGames({
      db,
      engine: recordingEvaluator(pool),
      onEvent: (e) => events.push(e),
    });
    expect(events[0]).toEqual({
      type: "start",
      counts: {
        ...counts,
        gamesDone: 0,
        positions: 0,
        cacheHits: 0,
        engineCalls: 0,
        pass2Moves: 0,
      },
    });
    expect(events.filter((e) => e.type === "position")).toHaveLength(counts.positions);
    const games = events.filter((e) => e.type === "game");
    expect(games.map((e) => e.counts.gamesDone)).toEqual(ALL_GAMES.map((_, i) => i + 1));
    expect(events.at(-1)?.counts).toEqual(counts);
    expect(counts.cacheHits + counts.engineCalls).toBe(counts.positions);
  });

  it("the CLI draws the bar from the events and, with --verbose, prints the summary (games, positions, cache hits, engine calls)", async () => {
    const { deps, out, progress } = capture(home());
    await runAnalyze(deps, { verbose: true });
    const bars = progress.filter((l): l is string => l !== null);
    expect(bars[0]).toBe("[....................] 0/12 games, 0 positions");
    expect(bars.at(-1)).toBe("[####################] 12/12 games, 919 positions");
    expect(progress.at(-1)).toBeNull(); // the bar is cleared at the end
    expect(out.slice(0, 3)).toEqual([
      "Analysed 12 games.",
      "Positions: 919 (93 from the cache, 826 engine calls)",
      "Moves checked again in depth (pass 2): 68",
    ]);
  });
});
