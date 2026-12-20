import { describe, expect, it } from "vitest";
import { analysisSettings, sanOf, toEval } from "../../../src/analysis/index.ts";
import { PASS1_NODES, PASS2_MULTIPV, PASS2_NODES } from "../../../src/core/index.ts";

describe("analysisSettings", () => {
  it("uses the spec 6.1 constants by default", () => {
    expect(analysisSettings()).toEqual({
      pass1Nodes: PASS1_NODES,
      pass2Nodes: PASS2_NODES,
      pass2MultiPv: PASS2_MULTIPV,
      blunderDrop: 15,
      pass2Margin: 5,
    });
  });

  it("applies config threshold overrides", () => {
    expect(
      analysisSettings({ PASS1_NODES: 1000, PASS2_NODES: 2000, BLUNDER_DROP: 20, PASS2_MARGIN: 2 }),
    ).toMatchObject({ pass1Nodes: 1000, pass2Nodes: 2000, blunderDrop: 20, pass2Margin: 2 });
  });
});

describe("toEval", () => {
  const line = (multipv: number, cp: number) => ({
    multipv,
    cp,
    mate: null,
    depth: 10,
    nodes: 300,
    pvUci: [`e2e${multipv + 2}`],
  });

  it("keeps MultiPV line 1 and the engine's best move", () => {
    const result = toEval({ bestUci: "e2e3", lines: [line(1, 40), line(2, 10)] }, "key", 7);
    expect(result).toEqual({
      fenKey: "key",
      engineConfigId: 7,
      cp: 40,
      mate: null,
      bestUci: "e2e3",
      pvUci: ["e2e3"],
      depth: 10,
      nodes: 300,
    });
  });

  it("keeps a checkmated position (mate 0, no best move)", () => {
    const mated = { multipv: 1, cp: null, mate: 0, depth: 0, nodes: 0, pvUci: [] };
    expect(toEval({ bestUci: null, lines: [mated] }, "k", 1)).toMatchObject({
      mate: 0,
      bestUci: null,
    });
  });

  it("throws when the engine printed no score", () => {
    expect(() => toEval({ bestUci: "e2e4", lines: [] }, "k", 1)).toThrow(/no score/);
  });
});

describe("sanOf", () => {
  it("writes ordinary moves, captures and promotions", () => {
    expect(sanOf("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "g1f3")).toBe("Nf3");
    expect(sanOf("4k3/1P6/8/8/8/8/8/4K3 w - - 0 1", "b7b8q")).toBe("b8=Q+");
  });

  it("writes castling given king-to-destination (Stockfish) or king-takes-rook", () => {
    const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    expect(sanOf(fen, "e1g1")).toBe("O-O");
    expect(sanOf(fen, "e1c1")).toBe("O-O-O");
    expect(sanOf(fen, "e1h1")).toBe("O-O");
  });

  it("throws on an illegal move", () => {
    expect(() => sanOf("4k3/8/8/8/8/8/8/4K3 w - - 0 1", "e1e3")).toThrow(/Illegal move/);
  });
});
