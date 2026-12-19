import { describe, expect, it } from "vitest";
import { ENGINE_POOL_MAX } from "../../../src/core/index.ts";
import { EnginePool, poolSize } from "../../../src/engine/index.ts";
import { fakeEngine, startedPids, waitForExit } from "./helpers.ts";

describe("poolSize", () => {
  it("is max(1, min(cores - 1, max))", () => {
    expect([1, 2, 3, 4, 5, 6, 64].map((cores) => poolSize(cores))).toEqual([1, 1, 2, 3, 4, 4, 4]);
    expect(poolSize(0)).toBe(1);
    expect(poolSize(16, 2)).toBe(2);
    expect(poolSize(16)).toBe(ENGINE_POOL_MAX);
  });
});

describe("EnginePool", () => {
  it("serves requests queued while every process is busy, in one queue", async () => {
    const fake = fakeEngine("ok");
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    try {
      const results = await Promise.all(
        [1, 2, 3].map((nodes) =>
          pool.search({ fen: "k7/8/K7/8/8/8/8/7R w - - 0 1", nodes, multipv: 1 }),
        ),
      );
      expect(results.map((r) => r.lines[0]?.nodes)).toEqual([1, 2, 3]);
    } finally {
      await pool.close();
    }
  });

  it("starts a new process for the next request after a crash", async () => {
    const fake = fakeEngine("exit-on-go");
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    const request = { fen: "k7/8/K7/8/8/8/8/7R w - - 0 1", nodes: 1, multipv: 1 };
    await expect(pool.search(request)).rejects.toMatchObject({ code: "ENGINE_CRASHED" });
    await expect(pool.search(request)).rejects.toMatchObject({ code: "ENGINE_CRASHED" });
    await pool.close();
    expect(fake.events().filter((e) => e.endsWith(" start"))).toHaveLength(2);
  });

  it("replaces a process that died while idle before giving it a request", async () => {
    const fake = fakeEngine("ok");
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    const [first = ""] = startedPids(fake.events());
    process.kill(Number(first), "SIGKILL");
    expect(await waitForExit(first)).toBe(true);
    await new Promise((r) => setTimeout(r, 50)); // let the client see the close event
    const result = await pool.search({ fen: "k7/8/K7/8/8/8/8/7R w - - 0 1", nodes: 5, multipv: 1 });
    await pool.close();
    expect(result.bestUci).toBe("e2e4");
    expect(startedPids(fake.events())).toHaveLength(2);
  });
});
