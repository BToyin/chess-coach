import { describe, expect, it } from "vitest";
import { progressLine, summaryLines } from "../../../src/cli/commands/analyze.ts";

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
