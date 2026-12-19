import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";
import { PASS1_NODES, PASS2_MULTIPV } from "../../../src/core/index.ts";
import { EnginePool, type SearchRequest } from "../../../src/engine/index.ts";
import {
  CHECKMATED_FEN,
  E4_FEN,
  MATE_IN_ONE_FEN,
  MATED_IN_TWO_FEN,
  replayEngine,
  STALEMATE_FEN,
} from "../../unit/engine/helpers.ts";

/** Real Stockfish: `STOCKFISH_PATH`, else `stockfish` on PATH; null if neither exists. */
function findStockfish(): string | null {
  const candidates = process.env.STOCKFISH_PATH
    ? [process.env.STOCKFISH_PATH]
    : (process.env.PATH ?? "").split(delimiter).map((dir) => join(dir, "stockfish"));
  for (const path of candidates) {
    try {
      accessSync(path, constants.X_OK);
      return path;
    } catch {}
  }
  return null;
}

/** Evaluates `request` three times on one process, with other positions searched in between. */
async function threeTimes(pool: EnginePool, request: SearchRequest, other: SearchRequest) {
  const first = await pool.search(request);
  await pool.search(other);
  const second = await pool.search(request);
  const third = await pool.search(request);
  return [first, second, third];
}

describe("M1-04 AC3: determinism", () => {
  it("gives identical results for the same FEN and settings 3 times (replay engine)", async () => {
    const pool = await EnginePool.open(replayEngine({ size: 1 }));
    try {
      const request = { fen: E4_FEN, nodes: 3000, multipv: 3 };
      const other = { fen: MATED_IN_TWO_FEN, nodes: 200, multipv: 1 };
      const [first, ...rest] = await threeTimes(pool, request, other);
      expect(first?.lines).toHaveLength(3);
      for (const result of rest) expect(result).toEqual(first);
    } finally {
      await pool.close();
    }
  });

  const stockfish = findStockfish();
  describe.skipIf(stockfish === null)(`with real Stockfish (${stockfish ?? "not found"})`, () => {
    it("gives identical results 3 times on one process and on a fresh one, at pass-1 nodes with MultiPV 3", {
      timeout: 120_000,
    }, async () => {
      const options = { path: stockfish ?? "", size: 1 };
      const request = { fen: E4_FEN, nodes: PASS1_NODES, multipv: PASS2_MULTIPV };
      const other = { fen: MATED_IN_TWO_FEN, nodes: PASS1_NODES, multipv: 1 };
      const pool = await EnginePool.open(options);
      const fresh = await EnginePool.open(options);
      try {
        expect(pool.idName).toMatch(/^Stockfish /);
        const [first, ...rest] = await threeTimes(pool, request, other);
        expect(first?.lines).toHaveLength(PASS2_MULTIPV);
        expect(first?.lines[0]?.nodes).toBeGreaterThanOrEqual(PASS1_NODES);
        for (const result of rest) expect(result).toEqual(first);
        expect(await fresh.search(request)).toEqual(first);
      } finally {
        await Promise.all([pool.close(), fresh.close()]);
      }
    });

    it("reads id name, mate for and against, checkmate and stalemate (AC2, AC7)", async () => {
      const pool = await EnginePool.open({ path: stockfish ?? "", size: 2 });
      try {
        expect(pool.idName).toMatch(/^Stockfish \d/);
        const [mateIn1, matedIn2, checkmated, stalemate] = await Promise.all(
          [MATE_IN_ONE_FEN, MATED_IN_TWO_FEN, CHECKMATED_FEN, STALEMATE_FEN].map((fen) =>
            pool.search({ fen, nodes: 20_000, multipv: 1 }),
          ),
        );
        expect(mateIn1).toMatchObject({ bestUci: "d1d8", lines: [{ mate: 1, cp: null }] });
        expect(matedIn2?.lines[0]?.mate).toBeLessThan(0);
        expect(checkmated).toEqual({
          bestUci: null,
          lines: [{ multipv: 1, cp: null, mate: 0, depth: 0, nodes: 0, pvUci: [] }],
        });
        expect(stalemate).toEqual({
          bestUci: null,
          lines: [{ multipv: 1, cp: 0, mate: null, depth: 0, nodes: 0, pvUci: [] }],
        });
      } finally {
        await pool.close();
      }
    });
  });
});
