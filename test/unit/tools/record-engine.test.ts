/**
 * Tests for the engine recorder (M1-08) and the recordings it wrote: the tool's UCI driving and
 * arithmetic (AC1), pass-1 coverage (AC2), pass-2 coverage and candidates.json (AC3), the
 * candidate blunder list (AC4), confirmed-blunders.json (AC5) and privacy (AC6).
 */

import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  BLUNDER_DROP,
  ENGINE_HASH_MB,
  ENGINE_THREADS,
  PASS1_NODES,
  PASS2_MARGIN,
  PASS2_MULTIPV,
  PASS2_NODES,
} from "../../../src/core/constants.ts";
import { checkFile } from "../../privacy/privacy.ts";
import {
  blunderRules,
  blundersFile,
  candidatesFile,
  ENGINE_DIR,
  fenKey,
  finalScores,
  isPass2Candidate,
  loadGames,
  type MoveNumbers,
  moveNumbers,
  pass1Candidates,
  positions,
  RecordingStore,
  runRequests,
  winForMoverAfter,
  winForSideToMove,
} from "../../tools/record-engine.ts";

const games = loadGames();
const store = RecordingStore.read(join(ENGINE_DIR, "recordings.jsonl"));
const readJson = (name: string): unknown =>
  JSON.parse(readFileSync(join(ENGINE_DIR, name), "utf8"));

describe("AC1 notation and arithmetic", () => {
  it("fenKey agrees with the fenKeyBefore of every fixture ply", () => {
    for (const game of games) {
      for (const ply of game.plies) expect(fenKey(ply.fenBefore)).toBe(ply.fenKeyBefore);
    }
  });

  it("fenKey drops the clocks and an en-passant square with no legal capture", () => {
    expect(fenKey("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1")).toBe(
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -",
    );
  });

  it("finalScores takes the last scored info line per multipv, bound or not", () => {
    const lines = [
      "info depth 1 seldepth 1 multipv 1 score cp 10 nodes 5 pv e2e4",
      "info depth 1 seldepth 1 multipv 2 score cp 5 nodes 5 pv d2d4",
      "info depth 2 seldepth 2 multipv 1 score cp 30 upperbound nodes 9 pv e2e4",
      "info depth 2 seldepth 2 multipv 2 score mate -3 nodes 9 pv g1h1",
      "info string something",
      "bestmove e2e4 ponder e7e5",
    ];
    const scores = finalScores(lines);
    expect(scores.get(1)).toEqual({ cp: 30 });
    expect(scores.get(2)).toEqual({ mate: -3 });
  });

  it("finalScores reads a checkmated position's depth-0 line as line 1", () => {
    expect(finalScores(["info depth 0 score mate 0", "bestmove (none)"]).get(1)).toEqual({
      mate: 0,
    });
  });

  it("win % follows the spec 6.1 Lichess model", () => {
    expect(winForSideToMove({ cp: 0 })).toBe(50);
    expect(winForSideToMove({ cp: 100 })).toBeCloseTo(59.1, 1);
    expect(winForSideToMove({ cp: -100 })).toBeCloseTo(40.9, 1);
    expect(winForSideToMove({ cp: 615 })).toBeCloseTo(90.6, 1);
    expect(winForSideToMove({ mate: 2 })).toBe(100);
    expect(winForSideToMove({ mate: -2 })).toBe(0);
    expect(winForSideToMove({ mate: 0 })).toBe(0);
  });

  it("the after position is scored from the mover's view", () => {
    expect(winForMoverAfter({ cp: 100 })).toBeCloseTo(40.9, 1);
    expect(winForMoverAfter({ mate: 0 })).toBe(100);
    expect(winForMoverAfter({ mate: 1 })).toBe(0);
    expect(moveNumbers({ cp: 0 }, { cp: -100 }).drop).toBe(0);
    expect(moveNumbers({ cp: 0 }, { cp: 100 }).drop).toBeCloseTo(9.1, 1);
  });
});

const numbers = (n: Partial<MoveNumbers>): MoveNumbers => ({
  winBefore: 50,
  winAfter: 50,
  drop: 0,
  ...n,
});

describe("AC3 pass-2 selection", () => {
  const edge = BLUNDER_DROP - PASS2_MARGIN;
  it.each([
    ["drop at the edge", numbers({ drop: edge }), true],
    ["drop just below the edge", numbers({ drop: edge - 0.01 }), false],
    ["a mate score before", numbers({ mateBefore: 7 }), true],
    ["a mate score after", numbers({ mateAfter: -12 }), true],
  ])("%s", (_, n, expected) => {
    expect(isPass2Candidate(n)).toBe(expected);
  });
});

describe("AC4 spec 6.2 rules", () => {
  it.each([
    ["drop of exactly 15", numbers({ drop: BLUNDER_DROP }), ["drop"]],
    ["drop just below 15", numbers({ drop: BLUNDER_DROP - 0.01 }), []],
    ["allows mate in 3", numbers({ mateAfter: 3 }), ["allowed_mate"]],
    ["allows mate in 4", numbers({ mateAfter: 4 }), []],
    ["mate in 2 already there", numbers({ mateBefore: -2, mateAfter: 1 }), []],
    [
      "mate in 4 shortened to 2 (any forced mate before counts)",
      numbers({ mateBefore: -4, mateAfter: 2 }),
      [],
    ],
    ["misses mate in 2", numbers({ mateBefore: 2, drop: 5 }), ["missed_mate"]],
    ["misses mate in 1, still mates", numbers({ mateBefore: 1, mateAfter: -2 }), []],
    ["mates on the board", numbers({ mateBefore: 1, mateAfter: 0 }), []],
    ["mate in 3 lost is not rule 3", numbers({ mateBefore: 3 }), []],
    [
      "drop and allowed mate together",
      numbers({ drop: 61, mateAfter: 1 }),
      ["drop", "allowed_mate"],
    ],
  ])("%s", (_, n, expected) => {
    expect(blunderRules(n)).toEqual(expected);
  });
});

describe("AC1 UCI driving with a fake engine", () => {
  const dir = mkdtempSync(join(tmpdir(), "record-engine-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("sets Threads and Hash, sends ucinewgame before each position and records go's output", async () => {
    const log = join(dir, "commands.log");
    const engine = join(dir, "fake-engine.mjs");
    writeFileSync(
      engine,
      `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";
let nodes = 0;
createInterface({ input: process.stdin }).on("line", (line) => {
  appendFileSync(${JSON.stringify(log)}, line + "\\n");
  if (line === "uci") console.log("id name Fake 1\\noption name Hash type spin\\nuciok");
  else if (line === "isready") console.log("info string warming up\\nreadyok");
  else if (line.startsWith("go nodes ")) {
    nodes = Number(line.slice(9));
    console.log("info depth 1 multipv 1 score cp " + (nodes / 1000) + " nodes " + nodes + " pv e2e4");
    console.log("bestmove e2e4");
  } else if (line === "quit") process.exit(0);
});
`,
    );
    chmodSync(engine, 0o755);
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const { idName, recordings } = await runRequests(
      engine,
      [
        { fen, nodes: 300_000, multipv: 1 },
        { fen, nodes: 3_000_000, multipv: 3 },
      ],
      1,
    );
    expect(idName).toBe("Fake 1");
    expect(recordings.map((r) => r.lines)).toEqual([
      ["info depth 1 multipv 1 score cp 300 nodes 300000 pv e2e4", "bestmove e2e4"],
      ["info depth 1 multipv 1 score cp 3000 nodes 3000000 pv e2e4", "bestmove e2e4"],
    ]);
    expect(recordings[0]?.fenKey).toBe(fenKey(fen));

    await new Promise((resolve) => setTimeout(resolve, 100));
    const commands = readFileSync(log, "utf8").trim().split("\n");
    expect(commands.slice(0, 3)).toEqual([
      "uci",
      `setoption name Threads value ${ENGINE_THREADS}`,
      `setoption name Hash value ${ENGINE_HASH_MB}`,
    ]);
    const search = (multipv: number, nodes: number) => [
      `setoption name MultiPV value ${multipv}`,
      "ucinewgame",
      "isready",
      `position fen ${fen}`,
      `go nodes ${nodes}`,
    ];
    expect(commands.slice(4, 14)).toEqual([...search(1, 300_000), ...search(3, 3_000_000)]);
  });

  it("imports nothing from src/ except src/core/", () => {
    const source = readFileSync(new URL("../../tools/record-engine.ts", import.meta.url), "utf8");
    const imports = [...source.matchAll(/from "([^"]+)"/g)].map((m) => m[1] ?? "");
    const fromSrc = imports.filter((i) => i.includes("/src/"));
    expect(fromSrc.length).toBeGreaterThan(0);
    for (const i of fromSrc) expect(i).toMatch(/^\.\.\/\.\.\/src\/core\//);
    expect(
      imports.every(
        (i) => i.startsWith("node:") || i.startsWith("chessops") || i.startsWith("../../src/core/"),
      ),
    ).toBe(true);
  });
});

describe("the recordings", () => {
  it("AC1 meta.json names the engine and the date", () => {
    const meta = readJson("meta.json") as Record<string, unknown>;
    expect(Object.keys(meta).sort()).toEqual(["idName", "recordedOn"]);
    expect(meta.idName).toMatch(/^Stockfish \d/);
    expect(meta.recordedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("AC1 each line is one request in the plan's format", () => {
    expect(store.byKey.size).toBeGreaterThan(0);
    for (const r of store.byKey.values()) {
      expect(Object.keys(r)).toEqual(["fenKey", "fen", "nodes", "multipv", "lines"]);
      expect(r.fenKey).toBe(fenKey(r.fen));
      expect(r.lines.at(-1)).toMatch(/^bestmove \S+/);
      expect(r.lines.slice(0, -1).every((l) => l.startsWith("info "))).toBe(true);
      expect([PASS1_NODES, PASS2_NODES]).toContain(r.nodes);
    }
    const raw = readFileSync(join(ENGINE_DIR, "recordings.jsonl"), "utf8").trim().split("\n");
    expect(raw).toHaveLength(store.byKey.size); // no duplicate requests
  });

  it("AC2 every position of every fixture game is recorded at the pass-1 settings", () => {
    for (const game of games) {
      const fens = positions(game);
      expect(fens).toHaveLength(game.plies.length + 1);
      for (const fen of fens)
        expect(store.get(fen, PASS1_NODES, 1), `${game.name} ${fen}`).toBeDefined();
    }
  });

  it("AC3 every candidate has its before (MultiPV 3) and after position at pass 2", () => {
    for (const game of games) {
      for (const c of pass1Candidates(game, store)) {
        expect(
          store.get(c.fenBefore, PASS2_NODES, PASS2_MULTIPV),
          `${game.name} ${c.ply}`,
        ).toBeDefined();
        expect(store.get(c.fenAfter, PASS2_NODES, 1), `${game.name} ${c.ply}`).toBeDefined();
      }
    }
  });

  it("AC3 candidates.json is the pass-1 selection recomputed from the recordings", () => {
    expect(readJson("candidates.json")).toEqual(
      JSON.parse(JSON.stringify(candidatesFile(games, store))),
    );
  });

  it("AC4 candidate-blunders.json is spec 6.2 on the recorded pass-2 numbers", () => {
    expect(readJson("candidate-blunders.json")).toEqual(
      JSON.parse(JSON.stringify(blundersFile(games, store))),
    );
  });

  it("AC5 confirmed-blunders.json is owner-confirmed, equals the candidates and has ply 55 of the missed-rook-skewer game", () => {
    const confirmed = readJson("confirmed-blunders.json") as {
      confirmedByOwner: boolean;
      games: { game: string; blunders: { ply: number }[] }[];
    };
    expect(confirmed.games.map((g) => g.game)).toEqual(games.map((g) => g.name));
    const skewer = confirmed.games.find((g) => g.game === "missed-rook-skewer");
    expect(skewer?.blunders.length).toBeGreaterThan(0);
    // The owner confirmed 28. Red1 (ply 55) as the missed-rook-skewer entry (PR 19).
    expect(skewer?.blunders.map((b) => b.ply)).toContain(55);
    expect(confirmed.confirmedByOwner).toBe(true);
    // Confirmed without changes, so the list equals the candidates.
    const candidates = blundersFile(games, store).games;
    expect(confirmed.games.map((g) => g.blunders.map((b) => b.ply))).toEqual(
      candidates.map((g) => g.blunders.map((b) => b.ply)),
    );
  });

  it("AC6 the engine fixtures hold FENs and engine output only and pass the privacy check", () => {
    for (const name of [
      "meta.json",
      "recordings.jsonl",
      "candidates.json",
      "candidate-blunders.json",
      "confirmed-blunders.json",
    ]) {
      const text = readFileSync(join(ENGINE_DIR, name), "utf8");
      expect(checkFile(`test/fixtures/engine/${name}`, text)).toEqual([]);
      expect(text).not.toMatch(/chess\.com|\[White |\[Black |username/i);
    }
  });
});
