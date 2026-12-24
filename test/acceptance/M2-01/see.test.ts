/** M2-01 acceptance tests: who wins a series of captures (SEE), spec 6.3. Cases in cases.ts. */

import { readFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeUci, parseUci } from "chessops/util";
import { describe, expect, it } from "vitest";
import { see } from "../../../src/analysis/index.ts";
import {
  EXCHANGES,
  ILLEGAL,
  PAWN_SPECIALS,
  PINS_AND_KINGS,
  QUIET,
  type SeeCase,
  XRAYS,
} from "./cases.ts";

interface FixturePosition {
  id: string;
  kind: string;
  fen: string;
  move: string;
  expected: { see: number };
  explanation: string;
}

const fixtureFile = new URL("../../fixtures/positions.json", import.meta.url);
const FIXTURES: SeeCase[] = (
  JSON.parse(readFileSync(fixtureFile, "utf8")) as { positions: FixturePosition[] }
).positions
  .filter((p) => p.kind === "see")
  .map((p) => ({
    name: p.id,
    fen: p.fen,
    move: p.move,
    see: p.expected.see,
    why: p.explanation,
  }));

const ALL = [...FIXTURES, ...EXCHANGES, ...XRAYS, ...PINS_AND_KINGS, ...PAWN_SPECIALS, ...QUIET];

/** `+ 0` turns -0 into 0, which `toBe` would otherwise tell apart. */
const run = (fen: string, move: string) => see(fen, move) + 0;

const load = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

function isLegal(fen: string, uci: string): boolean {
  const move = parseUci(uci);
  return move !== undefined && load(fen).isLegal(move);
}

/** Every legal move that captures nothing; promotions are to a queen. */
function quietMoves(fen: string): string[] {
  const pos = load(fen);
  const moves: string[] = [];
  for (const [from, dests] of pos.allDests()) {
    const pawn = pos.board.pawn.has(from);
    for (const to of dests) {
      if (pos.board.occupied.has(to)) continue; // a capture, or castling written as king takes rook
      if (pawn && from % 8 !== to % 8) continue; // en passant
      const promotes = pawn && (to < 8 || to >= 56);
      moves.push(makeUci(promotes ? { from, to, promotion: "queen" } : { from, to }));
    }
  }
  return moves;
}

const flipSquares = (text: string) => text.replace(/[1-8]/g, (rank) => String(9 - Number(rank)));

/** The same position with the board turned round and the colours swapped. */
function mirror(fen: string): string {
  const [board = "", turn, castling = "-", ep = "-", ...rest] = fen.split(" ");
  const swapCase = (s: string) =>
    s.replace(/[a-z]/gi, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
  const flipped = swapCase(board.split("/").reverse().join("/"));
  const next = turn === "w" ? "b" : "w";
  return [flipped, next, swapCase(castling), flipSquares(ep), ...rest].join(" ");
}

function checkTable(cases: SeeCase[]) {
  it.each(cases)("$name: $move is $see", ({ fen, move, see: expected, why }) => {
    expect(run(fen, move), why).toBe(expected);
  });
}

describe("M2-01 the test positions themselves", () => {
  it("has at least 30 different hand-checked positions, all with legal moves", () => {
    expect(new Set(ALL.map((c) => `${c.fen} ${c.move}`)).size).toBe(ALL.length);
    expect(new Set(ALL.map((c) => c.fen)).size).toBeGreaterThanOrEqual(30);
    for (const c of ALL) {
      expect(isLegal(c.fen, c.move), c.name).toBe(true);
      expect(isLegal(mirror(c.fen), flipSquares(c.move)), `${c.name}, mirrored`).toBe(true);
    }
    for (const c of ILLEGAL) {
      expect(isLegal(c.fen, c.legal), c.name).toBe(true);
      expect(isLegal(c.fen, c.illegal), c.name).toBe(false);
    }
  });
});

describe("M2-01 AC1 fixture positions and plain exchanges", () => {
  it("finds the see positions in positions.json", () => {
    expect(FIXTURES.length).toBeGreaterThan(0);
  });
  checkTable(FIXTURES);
  checkTable(EXCHANGES);
});

describe("M2-01 AC2 x-rays", () => {
  checkTable(XRAYS);
});

describe("M2-01 AC3 pins and the king", () => {
  checkTable(PINS_AND_KINGS);
});

describe("M2-01 AC4 en passant and promotion", () => {
  checkTable(PAWN_SPECIALS);
});

describe("M2-01 AC5 not a capture", () => {
  checkTable(QUIET);

  it("a promotion without a capture is negative when the new queen can be taken for free", () => {
    // a8=Q Rxa8. The spec doesn't settle the exact number, only that it is a loss.
    expect(run("1r4k1/P7/8/8/8/8/8/6K1 w - - 0 1", "a7a8q")).toBeLessThan(0);
  });

  it("never returns above 0 for any quiet move in any test position", () => {
    let checked = 0;
    for (const { fen } of ALL) {
      for (const move of quietMoves(fen)) {
        expect(run(fen, move), `${fen} ${move}`).toBeLessThanOrEqual(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it.each(ILLEGAL)("throws for $name: $illegal", ({ fen, illegal, legal }) => {
    expect(run(fen, legal)).toBeTypeOf("number"); // so a missing `see` can't pass this test
    expect(() => see(fen, illegal)).toThrow();
  });
});

describe("M2-01 both colours", () => {
  it.each(ALL)("mirrored, $name is still $see", ({ fen, move, see: expected, why }) => {
    expect(run(mirror(fen), flipSquares(move)), why).toBe(expected);
  });
});
