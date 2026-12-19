import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { EnginePool } from "../../../src/engine/index.ts";
import { MISS_EXIT_CODE } from "../../tools/replay-engine.ts";
import { E4_FEN, RECORDINGS, REPLAY_ENGINE, replayEngine } from "../../unit/engine/helpers.ts";

function run(commands: string[], dir = RECORDINGS) {
  return spawnSync(process.execPath, [REPLAY_ENGINE, dir], {
    input: `${commands.join("\n")}\n`,
    encoding: "utf8",
    timeout: 10_000,
  });
}

describe("M1-04 AC8: replay engine", () => {
  it("answers the client's UCI commands from the recordings", () => {
    const result = run([
      "uci",
      "setoption name Threads value 1",
      "setoption name Hash value 64",
      "isready",
      "setoption name MultiPV value 3",
      "ucinewgame",
      "isready",
      `position fen ${E4_FEN}`,
      "go nodes 3000",
      "quit",
    ]);
    expect(result.status).toBe(0);
    const lines = result.stdout.trim().split("\n");
    expect(lines.slice(0, 5)).toEqual([
      "id name Stockfish 19",
      "id author replay engine",
      "uciok",
      "readyok",
      "readyok",
    ]);
    expect(lines).toHaveLength(5 + 7);
    expect(lines.at(-1)).toBe("bestmove c7c5 ponder d2d4");
  });

  it("on a request with no recording, writes it to stderr and exits with code 3", () => {
    const result = run([`position fen ${E4_FEN}`, "go nodes 12345", "isready"]);
    expect(MISS_EXIT_CODE).toBe(3);
    expect(result.status).toBe(3);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe(
      `replay-engine: no recording for ${JSON.stringify({
        fenKey: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -",
        fen: E4_FEN,
        nodes: 12345,
        multipv: 1,
      })}\n`,
    );
  });

  it("exits with code 2 when the recordings can't be read", () => {
    const result = run(["uci"], "/nonexistent/recordings");
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/^replay-engine: /);
  });

  it("serves the real UCI client through the pool", async () => {
    const pool = await EnginePool.open(replayEngine({ size: 1 }));
    try {
      const result = await pool.search({ fen: E4_FEN, nodes: 1500, multipv: 1 });
      expect(result.bestUci).toBe("c7c5");
      expect(result.lines[0]).toMatchObject({ cp: -21, depth: 6, nodes: 1500 });
    } finally {
      await pool.close();
    }
  });
});
