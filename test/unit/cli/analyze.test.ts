import { rmSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import { analyzeCommand, progressLine, summaryLines } from "../../../src/cli/commands/analyze.ts";
import { EngineNotFoundError } from "../../../src/core/index.ts";

const counts = {
  games: 4,
  gamesDone: 1,
  positions: 81,
  cacheHits: 3,
  engineCalls: 78,
  pass2Moves: 2,
};

describe("progressLine", () => {
  it("fills the bar by games done", () => {
    expect(progressLine(counts)).toBe("[#####...............] 1/4 games, 81 positions");
    expect(progressLine({ ...counts, gamesDone: 4 }, 8)).toBe("[########] 4/4 games, 81 positions");
  });

  it("uses the singular for one game and one position", () => {
    expect(progressLine({ ...counts, games: 1, gamesDone: 0, positions: 1 }, 4)).toBe(
      "[....] 0/1 game, 1 position",
    );
  });
});

describe("summaryLines", () => {
  it("names games, positions, cache hits, engine calls and pass-2 moves", () => {
    expect(summaryLines(counts)).toEqual([
      "Analysed 1 game.",
      "Positions: 81 (3 from the cache, 78 engine calls)",
      "Moves checked again in depth (pass 2): 2",
    ]);
  });
});

describe("analyzeCommand", () => {
  it("prints an engine error with its fix and exits 1", async () => {
    const home = makeFixtureHome();
    try {
      const err: string[] = [];
      const code = await analyzeCommand({
        home,
        out: () => {},
        err: (line) => err.push(line),
        openEngine: () => Promise.reject(new EngineNotFoundError("/nowhere/stockfish")),
      });
      expect(code).toBe(1);
      expect(err).toEqual([
        "Error: Stockfish not found at /nowhere/stockfish",
        "Fix: Install Stockfish and set engine.path in ~/.chess-coach/config.json.",
      ]);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
