/**
 * The reply overlooked at a `look_at_reply` slip (spec 6.5, M2-11): which piece gives check or
 * takes, what it takes, and what that costs either side. Worked out from the board and the stored
 * line, never the engine.
 */

import { makeFen } from "chessops/fen";
import { parseSquare, parseUci } from "chessops/util";
import { see } from "../analysis/see.ts";
import {
  type Fen,
  type HabitSlip,
  type MissedReply,
  PIECE_VALUES,
  type PieceRole,
  type Ply,
  type San,
  type Square,
  WINS_MATERIAL_SEE,
} from "../core/index.ts";
import { positionOf, replyUci } from "./position.ts";

/** `reply` is a check or a capture, played after `slip`; `next` is the rest of the stored line. */
export function overlookedReply(
  slip: Ply,
  reply: San,
  next: readonly San[],
): Pick<HabitSlip, "freePiece" | "reply"> {
  const fen = slip.fenAfter;
  const uci = replyUci(fen, reply);
  const taken = capturedBy(fen, reply);
  const won = see(fen, uci);
  // When it takes back the piece that just moved, what that piece had captured is taken off.
  const takesBack = uci.slice(2, 4) === slip.uci.slice(2, 4);
  const net = won - (takesBack ? worth(capturedBy(slip.fenBefore, slip.san)) : 0);
  // A move that takes nothing nets nothing, so there is a piece when this is above 0.
  const freePiece = net >= WINS_MATERIAL_SEE ? taken : null;

  const kind = kindOf(reply, net >= PIECE_VALUES.pawn);
  if (!kind) return { freePiece: null, reply: null };

  const mover = roleOn(fen, uci.slice(0, 2)) ?? "pawn";
  return {
    freePiece,
    reply: {
      kind,
      piece: kind === "capture" ? mover : checkingPiece(fen, reply),
      takes: kind === "capture" ? taken : null,
      gives: freePiece && costOf(PIECE_VALUES[freePiece] - won, mover),
      costs: kind === "check" ? takenNext(after(fen, reply), next) : null,
    },
  };
}

/** SAN marks a checkmate with `#` and a check with `+`. Null when there is nothing to name. */
function kindOf(reply: San, winsPawn: boolean): MissedReply["kind"] | null {
  if (reply.endsWith("#")) return "checkmate";
  if (winsPawn) return "capture";
  return reply.endsWith("+") ? "check" : null;
}

/** The piece that gives check after a move: the one that moved, or one that it uncovered. */
function checkingPiece(fen: Fen, reply: San): PieceRole {
  const pos = positionOf(after(fen, reply));
  const { checkers } = pos.ctx();
  const to = parseSquare(replyUci(fen, reply).slice(2, 4));
  const square = to !== undefined && checkers.has(to) ? to : checkers.first();
  const role = square === undefined ? undefined : pos.board.getRole(square);
  if (!role) throw new Error(`${reply} gives no check`);
  return role;
}

/** The piece they win with their move after the owner's answer, less what that answer captured. */
function takenNext(fen: Fen, [answer, move]: readonly San[]): PieceRole | null {
  if (answer === undefined || move === undefined) return null;
  const answered = after(fen, answer);
  const net = see(answered, replyUci(answered, move)) - worth(capturedBy(fen, answer));
  return net >= WINS_MATERIAL_SEE ? capturedBy(answered, move) : null;
}

/** What they lose in the exchange, if it is nothing or exactly the piece that took; else null. */
function costOf(lost: number, mover: PieceRole): MissedReply["gives"] {
  if (lost <= 0) return "nothing"; // less than 0: the pawn that took also promoted
  return lost === PIECE_VALUES[mover] ? mover : null;
}

/** The piece a move captures. En passant lands on an empty square: that piece is a pawn. */
function capturedBy(fen: Fen, san: San): PieceRole | null {
  return san.includes("x") ? (roleOn(fen, replyUci(fen, san).slice(2, 4)) ?? "pawn") : null;
}

const worth = (piece: PieceRole | null): number => (piece ? PIECE_VALUES[piece] : 0);

function roleOn(fen: Fen, name: Square): PieceRole | undefined {
  const square = parseSquare(name);
  return square === undefined ? undefined : positionOf(fen).board.getRole(square);
}

/** The position after a move. */
function after(fen: Fen, san: San): Fen {
  const pos = positionOf(fen);
  const move = parseUci(replyUci(fen, san));
  if (move) pos.play(move);
  return makeFen(pos.toSetup());
}
