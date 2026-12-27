import { rmSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeFixtureHome } from "../../../scripts/evidence.ts";
import {
  analyzeCommand,
  blunderLines,
  checkedLine,
  downloadWarning,
  moveLabel,
  progressLine,
  summaryLines,
} from "../../../src/cli/commands/analyze.ts";
import { fixFor } from "../../../src/cli/install-hint.ts";
import {
  ChessComRateLimitedError,
  ChessComUnavailableError,
  ConfigMissingError,
  EngineNotFoundError,
} from "../../../src/core/index.ts";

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

describe("blunderLines", () => {
  it("labels White's and Black's moves as in a game score", () => {
    expect(moveLabel(55, "Red1")).toBe("28. Red1");
    expect(moveLabel(32, "Na5")).toBe("16... Na5");
  });

  it("gives the total, then each game's count and moves, games with none included", () => {
    expect(
      blunderLines([
        { name: "g1", blunders: [{ ply: 1, san: "f3" }] },
        { name: "g2", blunders: [] },
        {
          name: "g3",
          blunders: [
            { ply: 4, san: "g5" },
            { ply: 10, san: "Qxf2" },
          ],
        },
      ]),
    ).toEqual([
      "Blunders found: 3",
      "  g1: 1 blunder (1. f3)",
      "  g2: 0 blunders",
      "  g3: 2 blunders (2... g5, 5... Qxf2)",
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
        platform: "linux",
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

describe("fixFor (M2-08 AC5)", () => {
  const plain = "Install Stockfish and set engine.path in ~/.chess-coach/config.json.";

  it("adds the Homebrew steps to a missing engine's fix on macOS only", () => {
    const missing = new EngineNotFoundError("/usr/bin/stockfish");
    expect(fixFor(missing, "darwin")).toBe(
      `${plain} On macOS: run "brew install stockfish", then "coach init --force".`,
    );
    expect(fixFor(missing, "linux")).toBe(plain);
    expect(fixFor(missing, "win32")).toBe(plain);
  });

  it("leaves other errors' fixes as they are", () => {
    const missing = new ConfigMissingError("/x/config.json");
    expect(fixFor(missing, "darwin")).toBe(missing.fix);
  });
});

describe("checkedLine", () => {
  it("says no new games, 1 new game or n new games", () => {
    expect(checkedLine({ newGames: 0, unreadable: 0 })).toBe("Checked chess.com: no new games.");
    expect(checkedLine({ newGames: 1, unreadable: 0 })).toBe("Checked chess.com: 1 new game.");
    expect(checkedLine({ newGames: 12, unreadable: 0 })).toBe("Checked chess.com: 12 new games.");
  });

  it("counts unreadable games in brackets in place of the full stop", () => {
    expect(checkedLine({ newGames: 2, unreadable: 1 })).toBe(
      "Checked chess.com: 2 new games (1 unreadable game skipped).",
    );
    expect(checkedLine({ newGames: 0, unreadable: 3 })).toBe(
      "Checked chess.com: no new games (3 unreadable games skipped).",
    );
  });
});

describe("downloadWarning", () => {
  it("puts the error's message in one line, without its fix", () => {
    expect(downloadWarning(new ChessComUnavailableError(502))).toBe(
      "Warning: chess.com answered with HTTP 502; new games may be missing. Analysing the games already saved.",
    );
    expect(downloadWarning(new ChessComRateLimitedError(null))).toBe(
      "Warning: chess.com is rate-limiting requests; new games may be missing. Analysing the games already saved.",
    );
  });
});
