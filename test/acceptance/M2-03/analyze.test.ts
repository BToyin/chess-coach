/**
 * M2-03 through `coach analyze` on the 12 fixture games, with the replay engine and no download:
 * AC1 to AC3 and AC5 to AC9.
 *
 * The slip games come from M2-02's table, which was worked out by hand. Newest first the games are
 * missed-rook-skewer (lost), rapid-10 (won), 09, 08 and 07 (lost), 06 (won), 05 (lost), and 04, 03,
 * 02, 01-no-clocks and 01 (won).
 */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { analyzeGames } from "../../../src/analysis/index.ts";
import {
  type AnalyzeDeps,
  analyzeCommand,
  nothingToAnalyse,
  runAnalyze,
} from "../../../src/cli/commands/analyze.ts";
import type { Focus, FocusReason, Habit, Thresholds } from "../../../src/core/index.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import { habitSummaries } from "../../../src/patterns/index.ts";
import { dumpAll, gameId, replayPool } from "../M1-05/helpers.ts";
import { blunderRows, openHomeDb } from "../M1-06/helpers.ts";
import { storedFocuses, summaries } from "./helpers.ts";

const NEWEST = { afterGameId: gameId("missed-rook-skewer"), afterEndTime: 1_769_860_800_000 };
const OLDEST = { afterGameId: gameId("rapid-01"), afterEndTime: 1_767_355_200_000 };

/** What `coach analyze --recent 5` printed before this task, and `--verbose` since M2-06. */
const RECENT_5_OUTPUT = [
  "Analysed 5 games.",
  "Positions: 554 (22 from the cache, 532 engine calls)",
  "Moves checked again in depth (pass 2): 44",
  "Blunders found: 17",
  "  2026-01-31 12:00, rapid 10 min, you played White, you lost on time: 4 blunders (4. Bc4, 5. Ne5, 28. Red1, 34. h4)",
  "  2026-01-11 12:00, rapid 10 min, you played White, you won by checkmate: 2 blunders (7. Nc3, 19. Bxf6)",
  "  2026-01-10 12:00, rapid 10 min, you played Black, you lost by checkmate: 4 blunders (11... e6, 17... Bxa1, 18... bxc4, 19... Kg7)",
  "  2026-01-09 12:00, rapid 10 min, you played White, you lost on time: 3 blunders (17. Bc4, 18. Bd2, 19. f3)",
  "  2026-01-08 12:00, rapid 10 min, you played Black, you lost by checkmate: 4 blunders (12... c5, 13... a5, 50... Kg6, 56... f4)",
];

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

function newHome(thresholds?: Partial<Thresholds>): string {
  const home = makeFixtureHome();
  homes.push(home);
  if (thresholds) {
    const path = join(home, ".chess-coach", "config.json");
    const config = JSON.parse(readFileSync(path, "utf8")) as object;
    writeFileSync(path, JSON.stringify({ ...config, thresholds }));
  }
  return home;
}

/** The deps of `coach analyze`, offline. With `failAfter`, the engine fails after that many. */
function offline(home: string, failAfter = Number.POSITIVE_INFINITY) {
  const out: string[] = [];
  const err: string[] = [];
  let searches = 0;
  const deps: AnalyzeDeps = {
    home,
    timeZone: "UTC",
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    openEngine: async () => ({
      idName: pool.idName,
      size: pool.size,
      search: (request) =>
        ++searches > failAfter ? Promise.reject(new Error("engine gone")) : pool.search(request),
      close: async () => {},
    }),
  };
  return { deps, out, err };
}

async function analyze(
  home: string,
  options: { recent?: number; all?: boolean; verbose?: boolean } = {},
) {
  const run = offline(home);
  await runAnalyze(run.deps, options);
  expect(run.err).toEqual([]);
  return run.out;
}

function withDb<T>(home: string, use: (db: Database) => T): T {
  const db = openHomeDb(home);
  try {
    return use(db);
  } finally {
    db.close();
  }
}

const focusesOf = (home: string) => withDb(home, storedFocuses);
const stored = (home: string) =>
  withDb(home, (db) => ({ ...dumpAll(db), blunders: blunderRows(db) }));

function focus(
  habit: Habit,
  reason: FocusReason,
  [slipGames, slipNotWon, windowGames]: [number, number, number],
  after = NEWEST,
) {
  const any: unknown = expect.any(Number);
  return { id: any, habit, reason, ...after, slipGames, slipNotWon, windowGames, createdAt: any };
}

/** Stores a `keep_time` focus picked when the oldest fixture game was the newest. */
function seedOldFocus(home: string): void {
  withDb(home, (db) =>
    db
      .prepare(
        `INSERT INTO focuses (habit, reason, after_game_id, after_end_time, slip_games,
           slip_not_won, window_games, created_at)
         VALUES ('keep_time', 'first', @afterGameId, @afterEndTime, 0, 0, 5, 1)`,
      )
      .run(OLDEST),
  );
}

describe("M2-03 through coach analyze", () => {
  it("AC1, AC2: 12 games: the summaries, and keep_time as the first focus, dated now", async () => {
    const home = newHome();
    const before = Date.now();
    expect(await analyzeCommand(offline(home).deps)).toBe(0);
    const focuses = focusesOf(home);
    expect(focuses).toEqual([focus("keep_time", "first", [5, 4, 12])]);
    expect(focuses[0]?.createdAt).toBeGreaterThanOrEqual(before);
    expect(focuses[0]?.createdAt).toBeLessThanOrEqual(Date.now());
    // A game with several slips in a habit counts once.
    expect(withDb(home, (db) => habitSummaries(db))).toEqual(
      summaries({
        keep_time: [11, 5, 4, true],
        look_at_reply: [12, 7, 5, true],
        // Ahead in the skewer game, both rapid-01s, 02, 03, 07, 08 and 10; slips with an
        // idea in the skewer game and 08, both lost. Two slip games are too few.
        careful_when_winning: [8, 2, 2, false],
        // The skewer game, rapid-01 (twice), rapid-07 and rapid-09; the first and last two were lost.
        develop_first: [12, 5, 3, true],
      }),
    );
  });

  it("AC3, AC4: a focus with 11 later games makes way for the evidence, once", async () => {
    const home = newHome();
    seedOldFocus(home);
    await analyze(home);
    const focuses = focusesOf(home);
    expect(focuses).toHaveLength(2);
    expect(focuses[1]).toEqual(focus("look_at_reply", "evidence", [7, 5, 12]));
    await analyze(home);
    expect(focusesOf(home)).toEqual(focuses);
  });

  it("AC5, AC8: 3 games are too few; a repeat stores nothing; at 5 it ends", async () => {
    const home = newHome();
    await analyze(home, { recent: 3 });
    const tooFew = focusesOf(home);
    expect(tooFew).toEqual([focus("look_at_reply", "too_few_games", [2, 2, 3])]);
    await analyze(home, { recent: 3 });
    expect(focusesOf(home)).toEqual(tooFew);
    await analyze(home, { recent: 5 });
    expect(focusesOf(home)).toEqual([...tooFew, focus("keep_time", "first", [5, 4, 5])]);
  });

  it("AC6, AC8: five won games without clocks: nothing stands out, and a repeat stores nothing", async () => {
    const home = newHome();
    withDb(home, (db) => {
      db.exec("UPDATE plies SET clock_known = 0, clock_ms_after = NULL");
      db.exec("UPDATE games SET result = iif(my_color = 'white', '1-0', '0-1')");
    });
    await analyze(home, { recent: 5 });
    const focuses = focusesOf(home);
    expect(focuses).toEqual([focus("look_at_reply", "nothing_stands_out", [4, 0, 5])]);
    await analyze(home, { recent: 5 });
    expect(focusesOf(home)).toEqual(focuses);
  });

  // With the config's 1 instead of 5, the newest game alone gives the first focus. So this also
  // shows that the config's thresholds reach the choice.
  it("AC7: 11 older games analysed later with --all don't count towards the 10", async () => {
    const home = newHome({ MIN_ANALYSED_GAMES: 1 });
    await analyze(home, { recent: 1 });
    const focuses = focusesOf(home);
    expect(focuses).toEqual([focus("keep_time", "first", [1, 1, 1])]);
    expect((await analyze(home, { all: true }))[0]).toBe("Analysed 11 games.");
    expect(focusesOf(home)).toEqual(focuses);
  });

  it("AC8: games analysed before there was a focus: a run with nothing new to analyse picks one", async () => {
    const home = newHome();
    const db = openHomeDb(home);
    try {
      await analyzeGames({
        db,
        engine: { idName: pool.idName, size: pool.size, search: (r) => pool.search(r) },
      });
    } finally {
      db.close();
    }
    expect(focusesOf(home)).toEqual([]);
    expect(await analyze(home)).toEqual([nothingToAnalyse()]);
    const focuses = focusesOf(home);
    expect(focuses).toEqual([focus("keep_time", "first", [5, 4, 12])]);
    expect(await analyze(home)).toEqual([nothingToAnalyse()]);
    expect(focusesOf(home)).toEqual(focuses);
  });

  it("with --verbose the output is the same as before this task", async () => {
    const home = newHome();
    expect(await analyze(home, { recent: 5, verbose: true })).toEqual(RECENT_5_OUTPUT);
    expect(focusesOf(home)).toHaveLength(1);
  });

  it("AC9: when the focus can't be stored, the error shows and the analysis stays", async () => {
    const normal = newHome();
    await analyze(normal, { recent: 5 });
    const home = newHome();
    withDb(home, (db) =>
      db.exec(`CREATE TRIGGER no_focus BEFORE INSERT ON focuses
               BEGIN SELECT RAISE(ABORT, 'focuses is broken'); END`),
    );
    const run = offline(home);
    await expect(runAnalyze(run.deps, { recent: 5, verbose: true })).rejects.toThrow(
      "focuses is broken",
    );
    expect(focusesOf(home)).toEqual([]);
    expect(run.out).toEqual(RECENT_5_OUTPUT);
    const kept = stored(home);
    expect(kept.blunders).toHaveLength(17);
    expect(kept).toEqual(stored(normal));
  });

  it("an analysis that stops with an error picks no focus", async () => {
    const home = newHome();
    await expect(runAnalyze(offline(home, 600).deps)).rejects.toThrow();
    const analysed = withDb(home, (db) =>
      habitSummaries(db).find((s) => s.habit === "look_at_reply"),
    );
    expect(analysed?.games).toBeGreaterThan(0); // some games were finished
    expect(analysed?.games).toBeLessThan(12);
    expect(focusesOf(home)).toEqual([] satisfies Focus[]);
  });
});
