import { availableParallelism } from "node:os";
import { describe, expect, it } from "vitest";
import { ENGINE_POOL_MAX, ENGINE_POOL_RESERVED_CORES } from "../../../src/core/index.ts";
import { EnginePool, poolSize } from "../../../src/engine/index.ts";
import {
  commandsOf,
  E4_FEN,
  fakeEngine,
  isRunning,
  replayEngine,
  startedPids,
} from "../../unit/engine/helpers.ts";

describe("M1-04 AC6: pool", () => {
  it("sizes the pool max(1, min(cores - 1, 4)) from the constants", () => {
    expect(ENGINE_POOL_RESERVED_CORES).toBe(1);
    expect(ENGINE_POOL_MAX).toBe(4);
    expect([1, 2, 3, 4, 5, 8, 32].map((cores) => poolSize(cores))).toEqual([1, 1, 2, 3, 4, 4, 4]);
  });

  it("runs poolSize(cores) processes by default", async () => {
    const fake = fakeEngine("ok");
    const pool = await EnginePool.open(fake.options);
    await pool.close();
    expect(pool.size).toBe(poolSize(availableParallelism()));
    expect(startedPids(fake.events())).toHaveLength(pool.size);
  });

  it("runs single-threaded processes that take requests from one queue", async () => {
    const fake = fakeEngine("ok");
    const pool = await EnginePool.open({ ...fake.options, size: 3 });
    const nodes = Array.from({ length: 12 }, (_, i) => i + 1);
    const results = await Promise.all(
      nodes.map((n) => pool.search({ fen: E4_FEN, nodes: n, multipv: 1 })),
    );
    await pool.close();
    expect(results.map((r) => r.lines[0]?.nodes)).toEqual(nodes);
    const pids = startedPids(fake.events());
    expect(pids).toHaveLength(3);
    const searches = pids.map((pid) => {
      const commands = commandsOf(fake.events(), pid);
      expect(commands).toContain("setoption name Threads value 1");
      return commands.filter((c) => c.startsWith("go ")).length;
    });
    expect(searches.reduce((a, b) => a + b)).toBe(12);
    expect(searches.every((n) => n > 0)).toBe(true);
  });

  it("shuts every process down on close and refuses requests after it", async () => {
    const fake = fakeEngine("ok");
    const pool = await EnginePool.open({ ...fake.options, size: 3 });
    await pool.search({ fen: E4_FEN, nodes: 1, multipv: 1 });
    await pool.close();
    for (const pid of startedPids(fake.events())) {
      expect(commandsOf(fake.events(), pid).at(-1)).toBe("quit");
      expect(isRunning(pid)).toBe(false);
    }
    await expect(pool.search({ fen: E4_FEN, nodes: 1, multipv: 1 })).rejects.toThrow(
      "The engine pool is closed",
    );
  });

  it("on close, finishes the requests being searched and rejects those still queued", async () => {
    const pool = await EnginePool.open(replayEngine({ size: 1 }));
    const running = pool.search({ fen: E4_FEN, nodes: 1500, multipv: 1 });
    const queued = pool.search({ fen: E4_FEN, nodes: 3000, multipv: 3 });
    const closing = pool.close();
    await expect(queued).rejects.toThrow("The engine pool is closed");
    await expect(running).resolves.toMatchObject({ bestUci: "c7c5" });
    await closing;
  });
});
