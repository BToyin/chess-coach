/**
 * Checks the constructed positions in test/fixtures/positions.json (M0-05 AC5): each FEN is
 * legal, each move is legal, and each expected answer holds. SEE is checked by brute force
 * over captures on the target square, which is slow but obviously right.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { attacks, between } from "chessops/attacks";
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import type { Role, Square } from "chessops/types";
import { parseSquare, parseUci } from "chessops/util";
import { describe, expect, it } from "vitest";

interface Position {
  id: string;
  kind: "see" | "fork" | "pin" | "skewer" | "discovered_attack";
  fen: string;
  move: string;
  expected: Record<string, unknown>;
  explanation: string;
}

const FILE = fileURLToPath(new URL("../fixtures/positions.json", import.meta.url));
const { positions } = JSON.parse(readFileSync(FILE, "utf8")) as { positions: Position[] };

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

function sq(name: unknown): Square {
  const square = parseSquare(String(name));
  if (square === undefined) throw new Error(`Bad square ${String(name)}`);
  return square;
}

/** Best material gain for the side to move from captures on `target` only. */
function seeOn(pos: Chess, target: Square): number {
  const victim = pos.board.get(target);
  if (!victim) return 0;
  let best = 0;
  for (const [from, dests] of pos.allDests()) {
    if (!dests.has(target)) continue;
    const next = pos.clone();
    next.play({ from, to: target });
    best = Math.max(best, VALUE[victim.role] - seeOn(next, target));
  }
  return best;
}

function attacksFrom(pos: Chess, from: Square) {
  const piece = pos.board.get(from);
  if (!piece) throw new Error("No piece on the attacking square");
  return attacks(piece, from, pos.board.occupied);
}

function setUp(position: Position) {
  const before = Chess.fromSetup(parseFen(position.fen).unwrap()).unwrap();
  const move = parseUci(position.move);
  if (!move || !("from" in move)) throw new Error("Bad move");
  expect(before.isLegal(move)).toBe(true);
  const after = before.clone();
  after.play(move);
  return { before, after, move };
}

describe("constructed positions", () => {
  it("has 20 positions covering SEE, forks, pins, skewers and discovered attacks", () => {
    expect(positions).toHaveLength(20);
    expect(new Set(positions.map((p) => p.id)).size).toBe(20);
    expect(new Set(positions.map((p) => p.kind))).toEqual(
      new Set(["see", "fork", "pin", "skewer", "discovered_attack"]),
    );
    expect(positions.some((p) => p.id.includes("xray"))).toBe(true);
    expect(positions.some((p) => p.kind === "skewer" && p.expected.behind === "d8")).toBe(true);
  });

  it.each(positions.map((p) => [p.id, p] as const))("%s", (_id, position) => {
    const { before, after, move } = setUp(position);
    const e = position.expected;
    switch (position.kind) {
      case "see": {
        const victim = before.board.get(move.to);
        expect((victim ? VALUE[victim.role] : 0) - seeOn(after, move.to)).toBe(e.see);
        break;
      }
      case "fork": {
        const hit = attacksFrom(after, sq(e.attacker));
        for (const target of e.targets as string[]) {
          expect(hit.has(sq(target))).toBe(true);
          expect(after.board.get(sq(target))?.color).toBe(after.turn);
        }
        break;
      }
      case "pin":
      case "skewer": {
        const front = sq(position.kind === "pin" ? e.pinned : e.front);
        const behind = sq(e.behind);
        const line = between(sq(e.attacker), behind);
        expect(attacksFrom(after, sq(e.attacker)).has(front)).toBe(true);
        expect(line.has(front)).toBe(true);
        expect(line.without(front).intersect(after.board.occupied).isEmpty()).toBe(true);
        const frontRole = after.board.get(front)?.role;
        const behindRole = after.board.get(behind)?.role;
        if (!frontRole || !behindRole) throw new Error("Missing piece on the line");
        if (position.kind === "pin") {
          expect(behindRole === "king").toBe(e.absolute);
          expect(VALUE[behindRole]).toBeGreaterThan(VALUE[frontRole]);
        } else {
          expect(VALUE[frontRole]).toBeGreaterThan(VALUE[behindRole]);
        }
        break;
      }
      case "discovered_attack": {
        const from = sq(e.revealedFrom);
        const target = sq(e.revealedTarget);
        expect(attacksFrom(before, from).has(target)).toBe(false);
        expect(attacksFrom(after, from).has(target)).toBe(true);
        if (e.movedTarget !== null) {
          expect(attacksFrom(after, sq(e.moved)).has(sq(e.movedTarget))).toBe(true);
        }
        break;
      }
    }
  });
});
