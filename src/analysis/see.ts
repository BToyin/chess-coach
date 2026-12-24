/** Static exchange evaluation (SEE): who wins a series of captures on one square (spec 6.3). */

import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import type { Color, NormalMove, Role, Square } from "chessops/types";
import { isDrop } from "chessops/types";
import { opposite, parseUci } from "chessops/util";
import { type Fen, PIECE_VALUES, type Uci } from "../core/index.ts";

/**
 * The net material, in pawns, that the side playing `uci` gets from the captures on the square it
 * moves to. The move itself is always played. After it, each side in turn may capture there with
 * its least valuable piece that legally can, or stop when going on would lose material.
 *
 * - A move that captures nothing never scores above 0, even a promotion.
 * - Only the target square counts. En passant against a double pawn push lands on another square,
 *   so it is left out.
 *
 * Throws a RangeError for an unreadable or impossible position, or an illegal move.
 */
export function see(fen: Fen, uci: Uci): number {
  const before = position(fen);
  const move = parseUci(uci);
  if (!move || isDrop(move) || !before.isLegal(move)) {
    throw new RangeError(`Illegal move ${uci} in ${fen}`);
  }
  const after = play(before, move);
  const net = gain(before, after) - bestCapture(after, move.to);
  const opponent = opposite(before.turn);
  const captured = material(after, opponent) < material(before, opponent);
  return captured ? net : Math.min(0, net);
}

/**
 * What the side to move nets by capturing on `target`, or 0 if it can't or shouldn't. When several
 * least valuable pieces tie, it uses the one that nets most.
 */
function bestCapture(pos: Chess, target: Square): number {
  const ctx = pos.ctx();
  const capturers = [...pos.board[pos.turn]]
    .filter((from) => pos.dests(from, ctx).has(target))
    .map((from) => ({ from, order: captureOrder(pos.board.getRole(from)) }));
  const first = Math.min(...capturers.map((c) => c.order));
  const nets = capturers
    .filter((c) => c.order === first)
    .map(({ from }) => {
      const after = play(pos, { from, to: target });
      return gain(pos, after) - bestCapture(after, target);
    });
  return Math.max(0, ...nets);
}

/** Least valuable piece first; the king, which has no exchange value, comes last. */
function captureOrder(role: Role | undefined): number {
  return role === undefined || role === "king" ? Number.POSITIVE_INFINITY : PIECE_VALUES[role];
}

/** The position after a legal move. A pawn reaching the last rank becomes a queen by default. */
function play(pos: Chess, move: NormalMove): Chess {
  const lastRank = move.to < 8 || move.to >= 56;
  const promotes = lastRank && pos.board.pawn.has(move.from);
  const after = pos.clone();
  after.play(promotes ? { ...move, promotion: move.promotion ?? "queen" } : move);
  return after;
}

/** What the side that moved gained: anything captured, plus the value a promotion added. */
function gain(before: Chess, after: Chess): number {
  const us = before.turn;
  const balance = (pos: Chess) => material(pos, us) - material(pos, opposite(us));
  return balance(after) - balance(before);
}

function material(pos: Chess, color: Color): number {
  let total = 0;
  for (const square of pos.board[color]) {
    const role = pos.board.getRole(square);
    if (role) total += PIECE_VALUES[role];
  }
  return total;
}

function position(fen: Fen): Chess {
  const setup = parseFen(fen);
  if (setup.isErr) throw new RangeError(`Invalid FEN: ${fen}`);
  const pos = Chess.fromSetup(setup.value);
  if (pos.isErr) throw new RangeError(`Illegal position: ${fen}`);
  return pos.value;
}
