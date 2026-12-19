import { describe, expect, it } from "vitest";
import { EngineTimeoutError } from "../../../src/core/index.ts";
import { EnginePool } from "../../../src/engine/index.ts";
import { commandsOf, fakeEngine, startedPids, waitForExit } from "../../unit/engine/helpers.ts";

const REQUEST = { fen: "k7/8/K7/8/8/8/8/7R w - - 0 1", nodes: 100, multipv: 1 };
const TIMEOUT_MS = 500;

describe("M1-04 AC4: hung engine", () => {
  it("kills a hung engine after the timeout, restarts it and retries the request once", async () => {
    const fake = fakeEngine("hang-once", { requestTimeoutMs: TIMEOUT_MS });
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    try {
      const result = await pool.search(REQUEST);
      expect(result.bestUci).toBe("e2e4");
      const [hung = "", restarted = ""] = startedPids(fake.events());
      expect(startedPids(fake.events())).toHaveLength(2);
      expect(commandsOf(fake.events(), hung)).toContain("go nodes 100");
      expect(commandsOf(fake.events(), restarted)).toContain("go nodes 100");
      expect(await waitForExit(hung)).toBe(true);
    } finally {
      await pool.close();
    }
  });

  it("gives the engine-timeout error when the retry hangs too, with both processes killed", async () => {
    const fake = fakeEngine("hang", { requestTimeoutMs: TIMEOUT_MS });
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    try {
      const error = await pool.search(REQUEST).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(EngineTimeoutError);
      expect(error).toMatchObject({ code: "ENGINE_TIMEOUT", timeoutMs: TIMEOUT_MS });
      expect((error as Error).message).toBe(`Stockfish did not answer within ${TIMEOUT_MS} ms`);
      const pids = startedPids(fake.events());
      expect(pids).toHaveLength(2);
      for (const pid of pids) {
        expect(commandsOf(fake.events(), pid)).toContain("go nodes 100");
        expect(await waitForExit(pid)).toBe(true);
      }
    } finally {
      await pool.close();
    }
  });

  it("kills an engine that hangs at start-up and gives the engine-timeout error", async () => {
    const fake = fakeEngine("silent", { startupTimeoutMs: TIMEOUT_MS });
    const error = await EnginePool.open({ ...fake.options, size: 1 }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "ENGINE_TIMEOUT", timeoutMs: TIMEOUT_MS });
    const [pid = ""] = startedPids(fake.events());
    expect(await waitForExit(pid)).toBe(true);
  });
});
