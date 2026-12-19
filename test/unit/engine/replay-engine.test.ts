import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadRecordings, ReplaySession } from "../../tools/replay-engine.ts";
import { E4_FEN, RECORDINGS } from "./helpers.ts";

function dirWith(meta: unknown, jsonl: string): string {
  const dir = mkdtempSync(join(tmpdir(), "coach-replay-"));
  writeFileSync(join(dir, "meta.json"), JSON.stringify(meta));
  writeFileSync(join(dir, "recordings.jsonl"), jsonl);
  return dir;
}

describe("loadRecordings", () => {
  it("reads the hand-made recordings", () => {
    const recordings = loadRecordings(RECORDINGS);
    expect(recordings.idName).toBe("Stockfish 19");
    expect(recordings.byRequest.size).toBe(6);
  });

  it("rejects a missing idName, a malformed line and a repeated request", () => {
    const line = JSON.stringify({ fenKey: "k", fen: "f", nodes: 1, multipv: 1, lines: [] });
    expect(() => loadRecordings(dirWith({}, ""))).toThrow(/no idName/);
    expect(() => loadRecordings(dirWith({ idName: "x" }, '{"fenKey":"k"}\n'))).toThrow(/line 1/);
    expect(() => loadRecordings(dirWith({ idName: "x" }, `${line}\n\n${line}\n`))).toThrow(
      /line 3 repeats k\|1\|1/,
    );
  });
});

describe("ReplaySession", () => {
  const session = () => new ReplaySession(loadRecordings(RECORDINGS));

  it("answers uci, isready, setoption, ucinewgame and quit", () => {
    const s = session();
    expect(s.handle("uci")).toEqual(["id name Stockfish 19", "id author replay engine", "uciok"]);
    expect(s.handle("isready")).toEqual(["readyok"]);
    expect(s.handle("setoption name Hash value 64")).toEqual([]);
    expect(s.handle("ucinewgame")).toEqual([]);
    expect(s.handle("quit")).toBeNull();
  });

  it("looks a search up by fen key, nodes and the current MultiPV", () => {
    const s = session();
    s.handle(`position fen ${E4_FEN}`);
    expect(s.handle("go nodes 1500")).toContain("bestmove c7c5 ponder g1f3");
    s.handle("setoption name MultiPV value 3");
    expect(s.handle("go nodes 3000")).toContain("bestmove c7c5 ponder d2d4");
  });

  it("matches on the fen key, so move counters don't matter", () => {
    const s = session();
    s.handle(`position fen ${E4_FEN.replace(/ 0 1$/, " 7 30")}`);
    expect(s.handle("go nodes 1500")).toContain("bestmove c7c5 ponder g1f3");
  });

  it("reports a miss for other nodes, MultiPV or positions, and for unsupported commands", () => {
    const s = session();
    s.handle(`position fen ${E4_FEN}`);
    expect(s.handle("go nodes 1501")).toEqual({
      miss: JSON.stringify({
        fenKey: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -",
        fen: E4_FEN,
        nodes: 1501,
        multipv: 1,
      }),
    });
    expect(s.handle("go depth 10")).toHaveProperty("miss");
    expect(s.handle("position startpos moves e2e4")).toHaveProperty("miss");
    expect(session().handle("go nodes 1500")).toHaveProperty("miss");
    const bad = session();
    bad.handle("position fen not a fen");
    expect(bad.handle("go nodes 1")).toHaveProperty("miss");
  });
});
