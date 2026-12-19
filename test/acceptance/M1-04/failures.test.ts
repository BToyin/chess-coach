import { describe, expect, it } from "vitest";
import { EngineCrashedError, EngineNotFoundError } from "../../../src/core/index.ts";
import { EnginePool } from "../../../src/engine/index.ts";
import {
  E4_FEN,
  fakeEngine,
  MATE_IN_ONE_FEN,
  replayEngine,
  startedPids,
} from "../../unit/engine/helpers.ts";

describe("M1-04 AC5: missing or crashing engine", () => {
  it('a missing binary gives "Stockfish not found at <path>" with the fix', async () => {
    const path = "/nonexistent/chess-coach/stockfish";
    const error = await EnginePool.open({ path, size: 2 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EngineNotFoundError);
    expect(error).toMatchObject({
      code: "ENGINE_NOT_FOUND",
      path,
      message: `Stockfish not found at ${path}`,
      fix: "Install Stockfish and set engine.path in ~/.chess-coach/config.json.",
    });
  });

  it("a binary that can't be executed counts as not found", async () => {
    const error = await EnginePool.open({ path: "/etc/hostname", size: 1 }).catch((e) => e);
    expect(error).toBeInstanceOf(EngineNotFoundError);
  });

  it("an engine that exits mid-request gives the engine-crashed error, and the pool replaces it", async () => {
    // The replay engine exits with code 3 on a request it has no recording for.
    const pool = await EnginePool.open(replayEngine({ size: 1 }));
    try {
      const error = await pool.search({ fen: E4_FEN, nodes: 999, multipv: 1 }).catch((e) => e);
      expect(error).toBeInstanceOf(EngineCrashedError);
      expect(error).toMatchObject({ code: "ENGINE_CRASHED", exitCode: 3 });
      expect((error as Error).message).toBe("Stockfish exited unexpectedly with code 3");
      expect(String((error as Error).cause)).toContain("no recording for");
      const next = await pool.search({ fen: MATE_IN_ONE_FEN, nodes: 200, multipv: 1 });
      expect(next.bestUci).toBe("d1d8");
    } finally {
      await pool.close();
    }
  });

  it("a crash is not retried; the next request runs on a new process", async () => {
    const fake = fakeEngine("exit-on-go");
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    const request = { fen: E4_FEN, nodes: 1, multipv: 1 };
    await expect(pool.search(request)).rejects.toMatchObject({ exitCode: 1 });
    expect(startedPids(fake.events())).toHaveLength(1);
    await expect(pool.search(request)).rejects.toBeInstanceOf(EngineCrashedError);
    expect(startedPids(fake.events())).toHaveLength(2);
    await pool.close();
  });
});
