import { describe, expect, it } from "vitest";
import {
  parseBestmove,
  parseIdName,
  parseInfo,
  parseSearch,
  requestCommands,
  startupCommands,
} from "../../../src/engine/uci.ts";

describe("UCI commands", () => {
  it("starts with the deterministic settings and waits for readyok", () => {
    expect(startupCommands()).toEqual([
      "setoption name Threads value 1",
      "setoption name Hash value 64",
      "isready",
    ]);
  });

  it("sets MultiPV, starts a new game and searches a fixed node count", () => {
    expect(requestCommands({ fen: "8/8/8/8/8/8/8/K6k w - - 0 1", nodes: 42, multipv: 2 })).toEqual([
      "setoption name MultiPV value 2",
      "ucinewgame",
      "isready",
      "position fen 8/8/8/8/8/8/8/K6k w - - 0 1",
      "go nodes 42",
    ]);
  });
});

describe("parseIdName", () => {
  it("reads the name and ignores other id lines", () => {
    expect(parseIdName("id name Stockfish 19")).toBe("Stockfish 19");
    expect(parseIdName("id author the Stockfish developers")).toBeNull();
    expect(parseIdName("uciok")).toBeNull();
  });
});

describe("parseInfo", () => {
  it("reads cp, depth, nodes, multipv and the pv", () => {
    expect(
      parseInfo(
        "info depth 5 seldepth 10 multipv 2 score cp -19 nodes 3000 nps 1000000 hashfull 0 tbhits 0 time 3 pv c7c5 d2d4",
      ),
    ).toEqual({ multipv: 2, cp: -19, mate: null, depth: 5, nodes: 3000, pvUci: ["c7c5", "d2d4"] });
  });

  it("reads a mate score and defaults multipv to 1", () => {
    expect(parseInfo("info depth 0 score mate 0")).toEqual({
      multipv: 1,
      cp: null,
      mate: 0,
      depth: 0,
      nodes: 0,
      pvUci: [],
    });
  });

  it("skips lowerbound and upperbound without losing the fields after them", () => {
    const lower = parseInfo("info depth 7 multipv 1 score cp 33 lowerbound nodes 900 pv e2e4");
    const upper = parseInfo("info depth 7 multipv 1 score mate -3 upperbound nodes 900 pv e2e4");
    expect(lower).toMatchObject({ cp: 33, mate: null, nodes: 900, pvUci: ["e2e4"] });
    expect(upper).toMatchObject({ cp: null, mate: -3, nodes: 900, pvUci: ["e2e4"] });
  });

  it("ignores info string, currmove lines and non-info lines", () => {
    expect(parseInfo("info string NNUE evaluation using nn.nnue score cp 5")).toBeNull();
    expect(parseInfo("info depth 12 currmove e2e4 currmovenumber 1")).toBeNull();
    expect(parseInfo("readyok")).toBeNull();
    expect(parseInfo("info depth 3 score wdl 1 2 3")).toBeNull();
  });

  it("reads lines that carry wdl as well as cp", () => {
    expect(parseInfo("info depth 3 score cp 20 wdl 50 900 50 nodes 10 pv d2d4")).toMatchObject({
      cp: 20,
      nodes: 10,
      pvUci: ["d2d4"],
    });
  });
});

describe("parseBestmove", () => {
  it("returns the move, null for (none), undefined for other lines", () => {
    expect(parseBestmove("bestmove e2e4 ponder e7e5")).toBe("e2e4");
    expect(parseBestmove("bestmove e7e8q")).toBe("e7e8q");
    expect(parseBestmove("bestmove (none)")).toBeNull();
    expect(parseBestmove("info depth 1 score cp 1")).toBeUndefined();
  });
});

describe("parseSearch", () => {
  it("keeps the final line per MultiPV index, sorted best first", () => {
    const result = parseSearch([
      "readyok",
      "info depth 1 multipv 2 score cp 5 nodes 10 pv a2a3",
      "info depth 1 multipv 1 score cp 9 nodes 10 pv e2e4",
      "info depth 2 multipv 2 score cp 4 nodes 20 pv d2d4",
      "info depth 2 multipv 1 score cp 8 nodes 20 pv e2e4 e7e5",
      "bestmove e2e4 ponder e7e5",
    ]);
    expect(result.bestUci).toBe("e2e4");
    expect(result.lines.map((l) => [l.multipv, l.cp, l.depth, l.pvUci[0]])).toEqual([
      [1, 8, 2, "e2e4"],
      [2, 4, 2, "d2d4"],
    ]);
  });

  it("stops at bestmove", () => {
    const result = parseSearch([
      "info depth 1 score cp 1 pv e2e4",
      "bestmove e2e4",
      "info depth 9 score cp 99 pv d2d4",
    ]);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.cp).toBe(1);
  });

  it("gives no lines and no best move for empty output", () => {
    expect(parseSearch([])).toEqual({ bestUci: null, lines: [] });
  });
});
