/**
 * The reply overlooked at a `look_at_reply` slip (spec 6.5, M2-11): which piece gives check or
 * takes, what it takes, and what that costs the opponent. Worked out from the board alone.
 */

import type { Chess } from "chessops/chess";
import { parseSquare, parseUci } from "chessops/util";
import { see } from "../analysis/see.ts";
import {
  type HabitSlip,
  type MissedReply,
  PIECE_VALUES,
  type PieceRole,
  type Ply,
  type San,
  type Square,
  type Uci,
  WINS_MATERIAL_SEE,
} from "../core/index.ts";
import { positionOf, replyUci } from "./position.ts";

/** `reply` is a check or a capture, played after `slip`. */
export function overlookedReply(slip: Ply, reply: San): Pick<HabitSlip, "freePiece" | "reply"> {
  const fen = slip.fenAfter;
  const pos = positionOf(fen);
  const uci = replyUci(fen, reply);
  const target = uci.slice(2, 4);
  const taken = capturedBy(pos, uci, reply);
  const won = see(fen, uci);
  // When it takes back the piece that just moved, what that piece had captured is taken off.
  const paid = target === slip.uci.slice(2, 4) ? paidBefore(slip) : 0;
  const freePiece = taken && won - paid >= WINS_MATERIAL_SEE ? taken : null;

  const kind = kindOf(reply, won);
  // A pawn that promotes as it takes back does more than take back.
  const promotes = uci.length > 4;
  const takesBack = taken !== null && paid >= PIECE_VALUES[taken] && !promotes;
  if (kind === "capture" && takesBack) return { freePiece, reply: null };

  const mover = roleOn(pos, uci.slice(0, 2)) ?? "pawn";
  return {
    freePiece,
    reply: {
      kind,
      piece: kind === "capture" ? mover : checkingPiece(pos, uci),
      takes: kind === "capture" ? taken : null,
      gives: freePiece && costOf(PIECE_VALUES[freePiece] - won, mover),
    },
  };
}

/** SAN marks a checkmate with `#`, a check with `+` and a capture with `x`. */
function kindOf(reply: San, won: number): MissedReply["kind"] {
  if (reply.endsWith("#")) return "checkmate";
  const losingCheck = reply.endsWith("+") && won < 0;
  return reply.includes("x") && !losingCheck ? "capture" : "check";
}

/** The piece that gives check after a move: the one that moved, or one that it uncovered. */
function checkingPiece(pos: Chess, uci: Uci): PieceRole {
  const after = pos.clone();
  const move = parseUci(uci);
  if (move) after.play(move);
  const { checkers } = after.ctx();
  const square = move && checkers.has(move.to) ? move.to : checkers.first();
  const role = square === undefined ? undefined : after.board.getRole(square);
  if (!role) throw new Error(`${uci} gives no check`);
  return role;
}

/** What they lose in the exchange, if it is nothing or exactly the piece that took; else null. */
function costOf(lost: number, mover: PieceRole): MissedReply["gives"] {
  if (lost <= 0) return "nothing"; // less than 0: the pawn that took also promoted
  return lost === PIECE_VALUES[mover] ? mover : null;
}

/** The value of the piece the slip itself captured, or 0. A promotion's gain isn't counted. */
function paidBefore({ uci, san, fenBefore }: Ply): number {
  const taken = capturedBy(positionOf(fenBefore), uci, san);
  return taken ? PIECE_VALUES[taken] : 0;
}

/** The piece a move captures. En passant lands on an empty square: that piece is a pawn. */
function capturedBy(pos: Chess, uci: Uci, san: San): PieceRole | null {
  return san.includes("x") ? (roleOn(pos, uci.slice(2, 4)) ?? "pawn") : null;
}

function roleOn(pos: Chess, name: Square): PieceRole | undefined {
  const square = parseSquare(name);
  return square === undefined ? undefined : pos.board.getRole(square);
}
