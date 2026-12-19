import { describe, expect, it } from "vitest";
import { EnginePool, UciEngine } from "../../../src/engine/index.ts";
import { fakeEngine, replayEngine } from "../../unit/engine/helpers.ts";

describe("M1-04 AC7: version", () => {
  it("reads the binary's id name for the eval cache key", async () => {
    const pool = await EnginePool.open(replayEngine({ size: 2 }));
    await pool.close();
    expect(pool.idName).toBe("Stockfish 19");
  });

  it("reads it from each process the client starts", async () => {
    const engine = await UciEngine.start(fakeEngine("ok").options);
    await engine.quit();
    expect(engine.idName).toBe("Fake Engine 1");
  });
});
