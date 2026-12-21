import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EnginePool, parseSearch } from "../../../src/engine/index.ts";
import type { Recording } from "../../tools/replay-engine.ts";
import {
  CHECKMATED_FEN,
  E4_FEN,
  MATE_IN_ONE_FEN,
  MATED_IN_TWO_FEN,
  RECORDINGS,
  replayEngine,
  STALEMATE_FEN,
} from "../../unit/engine/helpers.ts";

const recorded: Recording[] = readFileSync(join(RECORDINGS, "recordings.jsonl"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));

function output(fen: string, nodes: number, multipv: number): string[] {
  const r = recorded.find((x) => x.fen === fen && x.nodes === nodes && x.multipv === multipv);
  if (!r) throw new Error(`no recording for ${fen}`);
  return r.lines;
}

describe("M1-04 AC2: parsing recorded output", () => {
  it("reads cp, depth, nodes and PV from the final line, ignoring info string lines", () => {
    expect(parseSearch(output(E4_FEN, 1500, 1))).toEqual({
      bestUci: "c7c5",
      lines: [
        {
          multipv: 1,
          cp: -21,
          mate: null,
          depth: 6,
          nodes: 1500,
          // M1-12: the final line is a bound, so the PV is the last exact line's.
          pvUci: ["c7c5", "g1f3", "b8c6", "b1c3", "d7d6"],
        },
      ],
    });
  });

  it("keeps the final line per MultiPV index, including an upperbound line", () => {
    const result = parseSearch(output(E4_FEN, 3000, 3));
    expect(result.bestUci).toBe("c7c5");
    expect(result.lines.map((l) => [l.multipv, l.cp, l.depth, l.nodes, l.pvUci.join(" ")])).toEqual(
      [
        [1, -19, 5, 3000, "c7c5 d2d4 c5d4 d1d4 b8c6"],
        [2, -37, 5, 3000, "c7c6 d2d4 d7d5 e4d5 c6d5 g1f3"], // M1-12: PV of the last exact line
        [3, -42, 4, 3000, "e7e5 g1f3 b8c6 c2c3"],
      ],
    );
  });

  it("reads a lowerbound line as its score", () => {
    const result = parseSearch([
      "info depth 9 seldepth 12 multipv 1 score cp 41 nodes 800 pv e2e4 e7e5",
      "info depth 10 seldepth 14 multipv 1 score cp 58 lowerbound nodes 1000 pv d2d4",
      "bestmove d2d4 ponder g8f6",
    ]);
    expect(result).toEqual({
      bestUci: "d2d4",
      lines: [{ multipv: 1, cp: 58, mate: null, depth: 10, nodes: 1000, pvUci: ["d2d4"] }],
    });
  });

  it("reads mate for the side to move as positive", () => {
    expect(parseSearch(output(MATE_IN_ONE_FEN, 200, 1))).toEqual({
      bestUci: "d1d8",
      lines: [{ multipv: 1, cp: null, mate: 1, depth: 10, nodes: 200, pvUci: ["d1d8"] }],
    });
  });

  it("reads mate against the side to move as negative", () => {
    const result = parseSearch(output(MATED_IN_TWO_FEN, 200, 1));
    expect(result.bestUci).toBe("a8b8");
    expect(result.lines[0]).toMatchObject({
      cp: null,
      mate: -2,
      pvUci: ["a8b8", "c1c2", "b8a8", "c2c8"],
    });
  });

  it("reads bestmove (none) when checkmated: mate 0, no move, no PV", () => {
    expect(parseSearch(output(CHECKMATED_FEN, 200, 1))).toEqual({
      bestUci: null,
      lines: [{ multipv: 1, cp: null, mate: 0, depth: 0, nodes: 0, pvUci: [] }],
    });
  });

  it("reads bestmove (none) in stalemate: cp 0, no move, no PV", () => {
    expect(parseSearch(output(STALEMATE_FEN, 200, 1))).toEqual({
      bestUci: null,
      lines: [{ multipv: 1, cp: 0, mate: null, depth: 0, nodes: 0, pvUci: [] }],
    });
  });

  describe("through the client and the replay engine", () => {
    let pool: EnginePool;
    beforeAll(async () => {
      pool = await EnginePool.open(replayEngine({ size: 2 }));
    });
    afterAll(() => pool.close());

    it("gives the same results as parsing the recorded output", async () => {
      const cases: [string, number, number][] = [
        [E4_FEN, 1500, 1],
        [E4_FEN, 3000, 3],
        [MATE_IN_ONE_FEN, 200, 1],
        [MATED_IN_TWO_FEN, 200, 1],
        [CHECKMATED_FEN, 200, 1],
        [STALEMATE_FEN, 200, 1],
      ];
      const results = await Promise.all(
        cases.map(([fen, nodes, multipv]) => pool.search({ fen, nodes, multipv })),
      );
      expect(results).toEqual(cases.map(([fen, n, m]) => parseSearch(output(fen, n, m))));
    });
  });
});
