import { describe, expect, it } from "vitest";
import {
  ENGINE_HASH_MB,
  ENGINE_THREADS,
  PASS2_MULTIPV,
  PASS2_NODES,
} from "../../../src/core/index.ts";
import { EnginePool } from "../../../src/engine/index.ts";
import { commandsOf, E4_FEN, fakeEngine, startedPids } from "../../unit/engine/helpers.ts";

describe("M1-04 AC1: settings", () => {
  it("sends Threads, Hash, the request's MultiPV, ucinewgame, position fen and go nodes", async () => {
    const fake = fakeEngine("ok");
    const pool = await EnginePool.open({ ...fake.options, size: 1 });
    await pool.search({ fen: E4_FEN, nodes: PASS2_NODES, multipv: PASS2_MULTIPV });
    await pool.search({ fen: E4_FEN, nodes: 7, multipv: 1 });
    await pool.close();
    const [pid = ""] = startedPids(fake.events());
    expect(commandsOf(fake.events(), pid)).toEqual([
      "uci",
      `setoption name Threads value ${ENGINE_THREADS}`,
      `setoption name Hash value ${ENGINE_HASH_MB}`,
      "isready",
      `setoption name MultiPV value ${PASS2_MULTIPV}`,
      "ucinewgame",
      "isready",
      `position fen ${E4_FEN}`,
      `go nodes ${PASS2_NODES}`,
      "setoption name MultiPV value 1",
      "ucinewgame",
      "isready",
      `position fen ${E4_FEN}`,
      "go nodes 7",
      "quit",
    ]);
  });
});
