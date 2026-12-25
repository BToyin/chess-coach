/** The `develop_first` habit (spec 6.5): early moves that cost something while a piece waits. */

import { parseFen } from "chessops/fen";
import { parseSquare } from "chessops/util";
import {
  type Color,
  DEVELOP_MAX_MOVE,
  HABIT_COST_MIN,
  type San,
  type Square,
  type Uci,
} from "../core/index.ts";
import type { OwnerMove } from "./load.ts";

type Minor = "knight" | "bishop";

/** Where each side's knights and bishops start. */
const HOME: Record<Color, Record<Minor, readonly Square[]>> = {
  white: { knight: ["b1", "g1"], bishop: ["c1", "f1"] },
  black: { knight: ["b8", "g8"], bishop: ["c8", "f8"] },
};

/** The slips among the owner's first `DEVELOP_MAX_MOVE` moves, in the order played. */
export function developSlips(moves: readonly OwnerMove[]): OwnerMove[] {
  const landedOn = new Set<Square>(); // every square an owner piece has moved to so far
  return moves.slice(0, DEVELOP_MAX_MOVE).filter((move) => {
    const { uci, san, side } = move.ply;
    const { bestUci, bestSan } = move.numbers;
    // The piece now on a square has moved before if any earlier move ended there.
    const movedAgain = /^[QRBN]/.test(san) && landedOn.has(uci.slice(0, 2));
    for (const square of destinations(uci, san)) landedOn.add(square);

    if (move.numbers.drop < HABIT_COST_MIN || !hasPieceAtHome(move)) return false;
    const missedDeveloping = develops(bestUci, bestSan, side) && !develops(uci, san, side);
    // When the engine wanted the same piece, only the square was wrong.
    const samePiece = bestUci.slice(0, 2) === uci.slice(0, 2);
    return missedDeveloping || (movedAgain && !san.includes("x") && !samePiece);
  });
}

export const isCastling = (san: San) => san.startsWith("O-O");

/** The square a move ends on; for castling, the rook's square as well. */
function destinations(uci: Uci, san: San): Square[] {
  const to = uci.slice(2, 4);
  if (!isCastling(san)) return [to];
  const rookFile = san.startsWith("O-O-O") ? "d" : "f";
  return [to, `${rookFile}${to[1]}`];
}

/** Developing is castling, or moving a knight or bishop off its own starting square. */
export function develops(uci: Uci, san: San, side: Color): boolean {
  const from = uci.slice(0, 2);
  return (
    isCastling(san) ||
    (san.startsWith("N") && HOME[side].knight.includes(from)) ||
    (san.startsWith("B") && HOME[side].bishop.includes(from))
  );
}

/** Whether an owner knight or bishop stands on its own starting square before the move. */
function hasPieceAtHome({ ply }: OwnerMove): boolean {
  const { board } = parseFen(ply.fenBefore).unwrap();
  return (["knight", "bishop"] as const).some((role) =>
    HOME[ply.side][role].some((name) => {
      const square = parseSquare(name);
      const piece = square === undefined ? undefined : board.get(square);
      return piece?.role === role && piece.color === ply.side;
    }),
  );
}
