/** M1-14: `coach analyze` works newest first and looks at the most recent games by default. */

import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { type AnalysisEvent, analyzeGames } from "../../../src/analysis/index.ts";
import {
  type AnalyzeDeps,
  nothingToAnalyse,
  positiveInt,
  runAnalyze,
  scopeRecent,
} from "../../../src/cli/commands/analyze.ts";
import { buildProgram } from "../../../src/cli/program.ts";
import { ANALYZE_RECENT_GAMES } from "../../../src/core/index.ts";
import { openDatabase } from "../../../src/db/index.ts";
import { gamesToAnalyse, getMoveEvals } from "../../../src/db/repos/move-evals.ts";
import type { EnginePool } from "../../../src/engine/index.ts";
import { fixtureDb, gameId, replayPool } from "../M1-05/helpers.ts";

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

function home(): string {
  const dir = makeFixtureHome();
  homes.push(dir);
  return dir;
}

function deps(dir: string): AnalyzeDeps & { lines: string[] } {
  const lines: string[] = [];
  return {
    lines,
    home: dir,
    out: (line: string) => lines.push(line),
    err: () => {},
    openEngine: async () => ({
      idName: pool.idName,
      size: pool.size,
      search: (r: Parameters<EnginePool["search"]>[0]) => pool.search(r),
      close: async () => {},
    }),
  };
}

/** Every fixture game id, newest first by end_time. */
function newestFirst(db = fixtureDb()): string[] {
  return db
    .prepare<[], { id: string }>("SELECT id FROM games ORDER BY end_time DESC, id DESC")
    .all()
    .map((r) => r.id);
}

function analysedGames(dir: string): string[] {
  const db = openDatabase(join(dir, ".chess-coach", "coach.db"));
  try {
    return [...new Set(getMoveEvals(db).map((m) => m.gameId))].sort();
  } finally {
    db.close();
  }
}

describe("M1-14 AC1: newest first", () => {
  it("queues games to analyse newest first", () => {
    const db = fixtureDb();
    expect(gamesToAnalyse(db)).toEqual(newestFirst(db));
    expect(gamesToAnalyse(db)[0]).toBe(gameId("missed-rook-skewer")); // the latest fixture game
  });

  it("analyses games in that order", async () => {
    const db = fixtureDb();
    const done: string[] = [];
    await analyzeGames({
      db,
      engine: { ...pool, idName: pool.idName, size: 1, search: (r) => pool.search(r) },
      recent: 3,
      onEvent: (e: AnalysisEvent) => {
        if (e.type === "game") done.push(e.gameId);
      },
    });
    expect(done).toEqual(newestFirst(db).slice(0, 3));
  });
});

describe("M1-14 AC2: the most recent games only, 20 by default", () => {
  it("the default window is ANALYZE_RECENT_GAMES = 20", () => {
    expect(ANALYZE_RECENT_GAMES).toBe(20);
    expect(scopeRecent()).toBe(20);
    expect(scopeRecent({ recent: 5 })).toBe(5);
    expect(scopeRecent({ all: true })).toBeUndefined();
  });

  it("with recent n, only the n most recent games are queued", () => {
    const db = fixtureDb();
    expect(gamesToAnalyse(db, 4)).toEqual(newestFirst(db).slice(0, 4));
    expect(gamesToAnalyse(db, 100)).toEqual(newestFirst(db));
  });

  it("the window counts analysed games too, so a re-run doesn't reach further back", async () => {
    const dir = home();
    await runAnalyze(deps(dir), { recent: 3 });
    const first = analysedGames(dir);
    expect(first).toEqual(newestFirst().slice(0, 3).sort());

    const again = deps(dir);
    expect(await runAnalyze(again, { recent: 3 })).toBeNull();
    expect(again.lines).toEqual([nothingToAnalyse({ recent: 3 })]);
    expect(analysedGames(dir)).toEqual(first);
  });

  it("--recent n with a larger n analyses only the older games not done yet", async () => {
    const dir = home();
    await runAnalyze(deps(dir), { recent: 2 });
    const counts = await runAnalyze(deps(dir), { recent: 5 });
    expect(counts?.games).toBe(3);
    expect(analysedGames(dir)).toEqual(newestFirst().slice(0, 5).sort());
  });

  it("--all analyses every game", async () => {
    const dir = home();
    await runAnalyze(deps(dir), { recent: 1 });
    await runAnalyze(deps(dir), { all: true });
    expect(analysedGames(dir)).toEqual(newestFirst().sort());
    const again = deps(dir);
    await runAnalyze(again, { all: true });
    expect(again.lines).toEqual([
      "Nothing to analyse: every game is analysed already (0 engine calls).",
    ]);
  });

  it("names the window when there is nothing to do", () => {
    expect(nothingToAnalyse()).toBe(
      "Nothing to analyse: your 20 most recent games are analysed already (0 engine calls). Use --recent <n> or --all for older games.",
    );
    expect(nothingToAnalyse({ recent: 1 })).toContain("your most recent game is analysed already");
  });
});

describe("M1-14 AC3: CLI options", () => {
  it("--recent takes a whole number of 1 or more", () => {
    expect(positiveInt("1")).toBe(1);
    expect(positiveInt("50")).toBe(50);
    for (const bad of ["0", "-3", "2.5", "x", "", "9223372036854775808"])
      expect(() => positiveInt(bad)).toThrow();
  });

  it("--recent and --all can't be used together", async () => {
    const program = await buildProgram();
    program.exitOverride();
    for (const cmd of program.commands) cmd.exitOverride().configureOutput({ writeErr: () => {} });
    await expect(
      program.parseAsync(["analyze", "--recent", "5", "--all"], { from: "user" }),
    ).rejects.toThrow(/cannot be used with/);
  });

  it("the help documents --recent and --all", async () => {
    const program = await buildProgram();
    const analyze = program.commands.find((c) => c.name() === "analyze");
    const flags = analyze?.options.map((o) => o.flags);
    expect(flags).toEqual(expect.arrayContaining(["--recent <n>", "--all"]));
  });
});
